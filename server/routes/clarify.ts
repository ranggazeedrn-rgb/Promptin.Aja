import { Router, type Response } from 'express';
import { GatewayUnavailableError, runGatewayWithFallback } from '../gateway/index.js';
import { buildClarifyMessages, parseClarifyResponse } from '../gateway/prompts.js';
import { buildOutputControlContext, DEFAULT_AI_SLOTS, readStore } from '../lib/store.js';
import {
  assertSlotAccess,
  isUserPro,
  optionalAuth,
  requireAuth,
  type AuthenticatedRequest
} from '../middleware/auth.js';
import { cleanInputString, isProjectType } from '../middleware/validate.js';

export const clarifyRouter = Router();

const THINKING_MODEL_PATTERN =
  /(?:thinking|reasoner|reasoning|gemini-2\.5-pro|gemini-3|o1(?:-|$)|o3(?:-|$)|o4(?:-|$)|deepseek-r1|r1(?:-|$)|claude-3\.7|claude-sonnet-4|claude-opus-4)/i;

function resolveSlotSupportsThinking(slot: {
  supportsThinking?: boolean;
  modelId?: string;
}): boolean {
  if (typeof slot.supportsThinking === 'boolean') {
    return slot.supportsThinking;
  }
  return Boolean(slot.modelId && THINKING_MODEL_PATTERN.test(slot.modelId));
}

clarifyRouter.get('/ai/slots', optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
  const store = await readStore();
  const isAdmin = Boolean(req.authUser?.isAdmin);
  const canUsePro = await isUserPro(req.authUser);

  const slots = (store.aiSlots || DEFAULT_AI_SLOTS).map((s) => ({
    id: s.id,
    label: s.label,
    description: s.description,
    tier: s.tier,
    order: s.order,
    locked: s.tier === 'pro' ? !canUsePro : false,
    supportsThinking: resolveSlotSupportsThinking(s)
  }));

  res.json({ slots, isAdmin, isPro: canUsePro });
});

clarifyRouter.post('/clarify', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const body = req.body as Record<string, unknown> | undefined;
  const idea = cleanInputString(body?.idea, 1200);
  const projectType = body?.projectType;
  const slotId = typeof body?.slotId === 'string' ? body.slotId : undefined;

  const access = await assertSlotAccess(slotId, req.authUser);
  if (access.error) {
    res.status(403).json({ error: access.error });
    return;
  }

  if (idea.length < 20) {
    res.status(400).json({
      error: 'Tulis ide minimal 20 karakter agar pertanyaan klarifikasi cukup spesifik.'
    });
    return;
  }

  if (!isProjectType(projectType)) {
    res.status(400).json({
      error: 'Jenis proyek tidak valid. Pilih web-crud, mobile-app, landing-page, atau chatbot.'
    });
    return;
  }

  try {
    const outputControl = await buildOutputControlContext('clarify', ['architecture', 'general']);
    const result = await runGatewayWithFallback({
      kind: 'clarify',
      slotId,
      messages: buildClarifyMessages(idea, projectType, outputControl.promptSuffix),
      jsonMode: true,
      temperature: outputControl.temperature,
      maxTokens: outputControl.maxTokens,
      parse: parseClarifyResponse
    });

    res.json({
      questions: result.data,
      meta: {
        latencyMs: result.latencyMs
      }
    });
  } catch (error) {
    if (error instanceof GatewayUnavailableError) {
      res.status(503).json({ error: error.message });
      return;
    }
    res.status(503).json({ error: 'Server sedang sibuk, coba lagi sebentar.' });
  }
});
