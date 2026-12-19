import { Router, type Response } from 'express';
import { GatewayUnavailableError, runGatewayWithFallback } from '../gateway/index.js';
import { buildChatMessages, parseChatReply } from '../gateway/prompts.js';
import { buildOutputControlContext } from '../lib/store.js';
import { assertSlotAccess, requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { consumeQuotaForRequest, requireDailyQuota } from '../middleware/quota.js';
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

    const access = await assertSlotAccess(slotId, req.authUser);
    if (access.error) {
      res.status(403).json({ error: access.error });
      return;
    }

    if (!message) {
      res.status(400).json({ error: 'Pesan tidak boleh kosong.' });
      return;
    }

    try {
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
          skillContext: outputControl.promptSuffix
        }),
        jsonMode: false,
        temperature: outputControl.temperature,
        maxTokens: outputControl.maxTokens,
        parse: parseChatReply
      });

      const quota = await consumeQuotaForRequest(req);
      if (!quota.allowed) {
        res.status(429).json({
          error: `Kuota harian habis (${quota.used}/${quota.limit}). Kuota akan direset pukul ${quota.resetAt}.`,
          quota: quota.status
        });
        return;
      }

      res.json({
        reply: result.data,
        thinkingLevel: ROLE_THINKING_LEVEL[roleId],
        latencyMs: result.latencyMs,
        quota: quota.status
      });
    } catch (error) {
      if (error instanceof GatewayUnavailableError) {
        res.status(503).json({ error: error.message });
        return;
      }
      res.status(503).json({ error: 'Asisten AI sedang sibuk. Coba lagi sebentar.' });
    }
  }
);

