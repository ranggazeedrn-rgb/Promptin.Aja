import { Router, type Response } from 'express';
import { GatewayUnavailableError, runGatewayWithFallback } from '../gateway/index.js';
import {
  buildChatMessages,
  buildPrdBriefMessages,
  parseChatReply,
  parsePrdBriefReply
} from '../gateway/prompts.js';
import {
  isPureIdentityQuestion,
  resolvePublicSlotMeta,
  sanitizeIdentityLeaks,
  STANDARD_IDENTITY_REPLY
} from '../lib/identityGuard.js';
import { buildOutputControlContext, getSystemConfig } from '../lib/store.js';
import {
  assertSlotAccess,
  isVerifiedAdmin,
  requireAuth,
  type AuthenticatedRequest
} from '../middleware/auth.js';
import {
  consumeQuotaForRequest,
  getQuotaStatusForRequest,
  refundQuotaForRequest,
  requireDailyQuota
} from '../middleware/quota.js';
import { requireAiProtection } from '../middleware/rate-limit.js';
import { cleanInputString } from '../middleware/validate.js';
import type {
  ChatRoleId,
  ChatTurnMessage,
  ProjectContextPayload,
  WorkspaceMode
} from '../types.js';

export const chatRouter = Router();

const VALID_ROLES: readonly ChatRoleId[] = [
  'general',
  'fast',
  'reasoning',
  'interactive',
  'custom'
];

const ROLE_THINKING_LEVEL: Record<ChatRoleId, string> = {
  general: 'medium',
  fast: 'low',
  reasoning: 'high',
  interactive: 'medium',
  custom: 'medium'
};

function parseRoleId(value: unknown): ChatRoleId {
  if (typeof value === 'string' && (VALID_ROLES as readonly string[]).includes(value)) {
    return value as ChatRoleId;
  }
  return 'general';
}

function parseWorkspaceMode(value: unknown): WorkspaceMode {
  return value === 'developer' ? 'developer' : 'simple';
}

function sanitizeHistory(raw: unknown): ChatTurnMessage[] {
  if (!Array.isArray(raw)) return [];
  const out: ChatTurnMessage[] = [];
  for (const item of raw.slice(-30)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const role = rec.role === 'model' ? 'model' : rec.role === 'user' ? 'user' : null;
    const text = cleanInputString(rec.text, 4000);
    if (role && text) {
      out.push({ role, text });
    }
  }
  return out;
}

const MAX_BRIEF_HISTORY_TURNS = 24;
const MAX_BRIEF_TURN_CHARS = 2000;
const MAX_BRIEF_TOTAL_CHARS = 12000;

function sanitizeBriefHistory(raw: unknown): ChatTurnMessage[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: ChatTurnMessage[] = [];
  for (const item of raw.slice(-MAX_BRIEF_HISTORY_TURNS)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const role = rec.role === 'model' ? 'model' : rec.role === 'user' ? 'user' : null;
    const text = cleanInputString(rec.text, MAX_BRIEF_TURN_CHARS);
    if (role && text) {
      cleaned.push({ role, text });
    }
  }
  // Keep the most recent turns within the total character budget so final decisions stay intact
  const bounded: ChatTurnMessage[] = [];
  let totalChars = 0;
  for (let i = cleaned.length - 1; i >= 0; i -= 1) {
    const turn = cleaned[i];
    if (bounded.length > 0 && totalChars + turn.text.length > MAX_BRIEF_TOTAL_CHARS) {
      break;
    }
    const safeText =
      turn.text.length > MAX_BRIEF_TOTAL_CHARS
        ? turn.text.slice(0, MAX_BRIEF_TOTAL_CHARS)
        : turn.text;
    bounded.unshift({ role: turn.role, text: safeText });
    totalChars += safeText.length;
  }
  return bounded;
}

function sanitizePrdContext(raw: unknown): ProjectContextPayload | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const title = cleanInputString(rec.title, 160);
  const projectType = cleanInputString(rec.projectType, 60);
  const techStack = cleanInputString(rec.techStack, 240);
  const summary = cleanInputString(rec.summary, 3000);
  const designSummary = cleanInputString(rec.designSummary, 1000);
  const workspaceMode = parseWorkspaceMode(rec.workspaceMode);
  if (!title || !summary) return null;
  return {
    title,
    projectType: projectType || 'web-crud',
    ...(techStack ? { techStack } : {}),
    summary,
    ...(designSummary ? { designSummary } : {}),
    workspaceMode
  };
}

chatRouter.post(
  '/chat',
  requireAuth,
  requireAiProtection,
  requireDailyQuota,
  async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid;
    if (!uid) {
      res.status(401).json({ error: 'Sesi autentikasi diperlukan.' });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const roleId = parseRoleId(body?.roleId);
    const message = cleanInputString(body?.message, 4000);
    const customSystemInstruction = cleanInputString(body?.customSystemInstruction, 1500);
    const history = sanitizeHistory(body?.history);
    const prdContext = sanitizePrdContext(body?.prdContext);
    const slotId = typeof body?.slotId === 'string' ? body.slotId : undefined;
    const rawThinkingMode =
      typeof body?.thinkingMode === 'string'
        ? body.thinkingMode
        : typeof body?.effort === 'string'
          ? body.effort
          : undefined;
    const thinkingMode: 'default' | 'plan' | 'max' =
      rawThinkingMode === 'max' || rawThinkingMode === 'high'
        ? 'max'
        : rawThinkingMode === 'plan' || rawThinkingMode === 'medium'
          ? 'plan'
          : rawThinkingMode === 'default' || rawThinkingMode === 'standard'
            ? 'default'
            : body?.thinkingEnabled === true
              ? 'max'
              : 'default';

    if (!isVerifiedAdmin(req.authUser)) {
      const sys = await getSystemConfig();
      if (sys.maintenanceMode) {
        res.status(503).json({ error: sys.maintenanceMessage });
        return;
      }
      if (!sys.enableChatPomi) {
        res.status(503).json({ error: 'Fitur Chat Pomi sedang dinonaktifkan sementara untuk perbaikan.' });
        return;
      }
    }

    const access = await assertSlotAccess(slotId, req.authUser);
    if (access.error) {
      res.status(403).json({ error: access.error });
      return;
    }

    if (!message) {
      res.status(400).json({ error: 'Pesan tidak boleh kosong.' });
      return;
    }

    const slotMeta = resolvePublicSlotMeta(slotId);

    const effectiveThinkingLevel =
      thinkingMode === 'max'
        ? 'high'
        : thinkingMode === 'plan'
          ? 'medium'
          : ROLE_THINKING_LEVEL[roleId];

    // Pre-check: respond directly as Pomi without calling LLM or burning quota
    if (isPureIdentityQuestion(message)) {
      const quota = await getQuotaStatusForRequest(req).catch(() => undefined);
      res.json({
        reply: STANDARD_IDENTITY_REPLY,
        slotKey: slotMeta.slotKey,
        slotLabel: slotMeta.slotLabel,
        thinkingLevel: effectiveThinkingLevel,
        latencyMs: 0,
        ...(quota ? { quota } : {})
      });
      return;
    }

    let quotaReserved = false;
    try {
      const quota = await consumeQuotaForRequest(req);
      if (!quota.allowed) {
        res.status(429).json({
          error: `Kuota harian habis (${quota.used}/${quota.limit}). Kuota akan direset pukul ${quota.resetAt}.`,
          quota: quota.status
        });
        return;
      }
      quotaReserved = true;

      const outputControl = await buildOutputControlContext('chat', [
        'architecture',
        'copywriting',
        'general'
      ]);
      const result = await runGatewayWithFallback({
        kind: 'chat',
        slotId,
        messages: buildChatMessages({
          roleId,
          message,
          history,
          customSystemInstruction,
          prdContext,
          skillContext: outputControl.promptSuffix,
          thinkingMode,
          quotaHint: quota.status
        }),
        jsonMode: false,
        temperature: outputControl.temperature,
        maxTokens: outputControl.maxTokens,
        parse: parseChatReply
      });

      res.json({
        reply: sanitizeIdentityLeaks(result.data),
        slotKey: slotMeta.slotKey,
        slotLabel: slotMeta.slotLabel,
        thinkingLevel: effectiveThinkingLevel,
        latencyMs: result.latencyMs,
        quota: quota.status
      });
    } catch (error) {
      if (quotaReserved) {
        await refundQuotaForRequest(req);
      }
      if (error instanceof GatewayUnavailableError) {
        res.status(503).json({ error: error.message });
        return;
      }
      res.status(503).json({ error: 'Pomi sedang sibuk. Coba lagi sebentar.' });
    }
  }
);

chatRouter.post(
  '/chat/to-prd-brief',
  requireAuth,
  requireAiProtection,
  requireDailyQuota,
  async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid;
    if (!uid) {
      res.status(401).json({ error: 'Sesi autentikasi diperlukan.' });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const history = sanitizeBriefHistory(body?.history);
    const hasUserTurn = history.some((turn) => turn.role === 'user');
    const hasModelTurn = history.some((turn) => turn.role === 'model');

    if (!hasUserTurn || !hasModelTurn) {
      res.status(400).json({
        error: 'Diperlukan minimal 1 giliran diskusi (pesan Anda dan balasan AI) sebelum merangkum brief PRD.'
      });
      return;
    }

    // Restrict summarization strictly to fast free-tier slots (ringkas / cepat)
    const fastSlotId = body?.slotId === 'cepat' ? 'cepat' : 'ringkas';
    const access = await assertSlotAccess(fastSlotId, req.authUser);
    if (access.error) {
      res.status(403).json({ error: access.error });
      return;
    }

    let quotaReserved = false;
    try {
      const quota = await consumeQuotaForRequest(req);
      if (!quota.allowed) {
        res.status(429).json({
          error: `Kuota harian habis (${quota.used}/${quota.limit}). Kuota akan direset pukul ${quota.resetAt}.`,
          quota: quota.status
        });
        return;
      }
      quotaReserved = true;

      const result = await runGatewayWithFallback({
        kind: 'chat',
        slotId: fastSlotId,
        messages: buildPrdBriefMessages({ history }),
        jsonMode: false,
        temperature: 0.2,
        maxTokens: 700,
        parse: parsePrdBriefReply
      });

      const slotMeta = resolvePublicSlotMeta(fastSlotId);
      res.json({
        brief: sanitizeIdentityLeaks(result.data),
        slotKey: slotMeta.slotKey,
        slotLabel: slotMeta.slotLabel,
        latencyMs: result.latencyMs,
        quota: quota.status
      });
    } catch (error) {
      if (quotaReserved) {
        await refundQuotaForRequest(req);
      }
      if (error instanceof GatewayUnavailableError) {
        res.status(503).json({ error: error.message });
        return;
      }
      res.status(503).json({
        error: 'Gagal menyusun brief PRD dari percakapan. Silakan coba lagi sebentar.'
      });
    }
  }
);
