import { Router, type Response } from 'express';
import { GeminiChatError, sendGeminiChatTurn } from '../lib/gemini-client.js';
import { appendUsageLog } from '../lib/store.js';
import { assertSlotAccess, requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { cleanInputString } from '../middleware/validate.js';
import type { ChatRoleId, ChatTurnMessage } from '../types.js';

export const chatRouter = Router();

const VALID_ROLES: readonly ChatRoleId[] = [
  'general',
  'fast',
  'reasoning',
  'interactive',
  'custom'
];

function parseRoleId(value: unknown): ChatRoleId {
  if (typeof value === 'string' && (VALID_ROLES as readonly string[]).includes(value)) {
    return value as ChatRoleId;
  }
  return 'general';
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

function sanitizePrdContext(
  raw: unknown
): { title: string; projectType: string; summary: string } | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const title = cleanInputString(rec.title, 160);
  const projectType = cleanInputString(rec.projectType, 60);
  const summary = cleanInputString(rec.summary, 3000);
  if (!title || !summary) return null;
  return { title, projectType: projectType || 'web-crud', summary };
}

chatRouter.post('/chat', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const uid = req.authUser?.uid;
  if (!uid) {
    res.status(401).json({ error: 'Sesi autentikasi diperlukan.' });
    return;
  }

  const body = req.body as Record<string, unknown> | undefined;
  const sessionId =
    cleanInputString(body?.sessionId, 80).replace(/[^a-zA-Z0-9_-]/g, '') || 'default';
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

  const startedAt = Date.now();
  try {
    const result = await sendGeminiChatTurn({
      uid,
      sessionId,
      roleId,
      message,
      history,
      customSystemInstruction,
      prdContext
    });

    await appendUsageLog({
      providerId: `gemini-${result.model}`,
      providerName: `Gemini (${result.model})`,
      kind: 'chat',
      statusCode: 200,
      tokens: result.tokens,
      latencyMs: result.latencyMs
    });

    res.json({
      reply: result.reply,
      thinkingLevel: result.thinkingLevel,
      latencyMs: result.latencyMs
    });
  } catch (error) {
    const latencyMs = Date.now() - startedAt;
    const statusCode = error instanceof GeminiChatError ? error.statusCode : 503;
    const messageText =
      error instanceof GeminiChatError
        ? error.message
        : 'Asisten AI sedang sibuk. Coba lagi sebentar.';

    await appendUsageLog({
      providerId: 'gemini-interactions',
      providerName: 'Gemini Interactions',
      kind: 'chat',
      statusCode,
      tokens: 0,
      latencyMs
    });

    res.status(statusCode).json({ error: messageText });
  }
});
