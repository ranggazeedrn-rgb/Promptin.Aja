import { Router, type Response } from 'express';
import { GatewayUnavailableError, runGatewayWithFallback } from '../gateway/index.js';
import { buildClarifyMessages, parseClarifyResponse } from '../gateway/prompts.js';
import { assertSlotAccess, requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { cleanInputString, isProjectType } from '../middleware/validate.js';

export const clarifyRouter = Router();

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
    const result = await runGatewayWithFallback({
      kind: 'clarify',
      slotId,
      messages: buildClarifyMessages(idea, projectType),
      jsonMode: true,
      temperature: 0.4,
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
