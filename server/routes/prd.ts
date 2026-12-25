import { Router, type Response } from 'express';
import {
  GatewayUnavailableError,
  runGatewayWithFallback,
  runParallelPrdBatchesWithFallback
} from '../gateway/index.js';
import {
  buildRegenerateSectionMessages,
  buildTasksMessages,
  parseRegenerateResponse,
  parseTasksResponse,
  PRD_BATCH_MAX_TOKENS
} from '../gateway/prompts.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import {
  consumeQuotaForRequest,
  getQuotaStatusForRequest,
  requireDailyQuota
} from '../middleware/quota.js';
import {
  cleanInputString,
  isProjectType,
  isSectionId,
  PRD_SECTION_DEFS,
  sanitizeAnswers,
  sanitizePrdSections
} from '../middleware/validate.js';

export const prdRouter = Router();

prdRouter.get('/quota', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const quota = await getQuotaStatusForRequest(req);
  res.json({ quota });
});

prdRouter.post(
  '/prd/generate',
  requireAuth,
  requireDailyQuota,
  async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const idea = cleanInputString(body?.idea, 1200);
    const projectType = body?.projectType;
    const answers = sanitizeAnswers(body?.answers);

    if (idea.length < 20) {
      res.status(400).json({
        error: 'Ide awal wajib diisi minimal 20 karakter.'
      });
      return;
    }

    if (!isProjectType(projectType)) {
      res.status(400).json({
        error: 'Jenis proyek tidak valid.'
      });
      return;
    }

    try {
      const result = await runParallelPrdBatchesWithFallback({
        idea,
        projectType,
        answers,
        maxTokens: PRD_BATCH_MAX_TOKENS,
        timeoutMs: 24_000
      });

      const quota = await consumeQuotaForRequest(req);

      res.json({
        prd: {
          title: result.data.title,
          projectType,
          idea,
          answers,
          sections: result.data.sections,
          currentVersion: 1
        },
        quota,
        meta: {
          latencyMs: result.latencyMs,
          tokens: result.tokens,
          batchALatencyMs: result.batchA.latencyMs,
          batchBLatencyMs: result.batchB.latencyMs
        }
      });
    } catch (error) {
      if (error instanceof GatewayUnavailableError) {
        res.status(503).json({ error: error.message });
        return;
      }
      res.status(503).json({ error: 'Server sedang sibuk, coba lagi sebentar.' });
    }
  }
);

prdRouter.post(
  '/prd/regenerate-section',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const title = cleanInputString(body?.title, 160);
    const projectType = body?.projectType;
    const idea = cleanInputString(body?.idea, 1200);
    const answers = sanitizeAnswers(body?.answers);
    const sectionId = body?.sectionId;
    const currentContent = cleanInputString(body?.currentContent, 12000);
    const instruction = cleanInputString(body?.instruction, 300);

    if (!title) {
      res.status(400).json({ error: 'Judul PRD wajib diisi.' });
      return;
    }

    if (!isProjectType(projectType)) {
      res.status(400).json({ error: 'Jenis proyek tidak valid.' });
      return;
    }

    if (!isSectionId(sectionId)) {
      res.status(400).json({ error: 'ID bagian PRD tidak valid.' });
      return;
    }

    const def = PRD_SECTION_DEFS.find((item) => item.id === sectionId);
    if (!def) {
      res.status(400).json({ error: 'Bagian PRD tidak ditemukan.' });
      return;
    }

    try {
      const result = await runGatewayWithFallback({
        kind: 'regenerate',
        messages: buildRegenerateSectionMessages({
          title,
          projectType,
          idea,
          answers,
          section: { id: def.id, title: def.title, content: currentContent },
          instruction
        }),
        jsonMode: true,
        temperature: 0.45,
        parse: parseRegenerateResponse
      });

      res.json({
        sectionId: def.id,
        title: def.title,
        content: result.data,
        meta: {
          latencyMs: result.latencyMs,
          tokens: result.tokens
        }
      });
    } catch (error) {
      if (error instanceof GatewayUnavailableError) {
        res.status(503).json({ error: error.message });
        return;
      }
      res.status(503).json({ error: 'Server sedang sibuk, coba lagi sebentar.' });
    }
  }
);

prdRouter.post(
  '/prd/tasks',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const title = cleanInputString(body?.title, 160);
    const projectType = body?.projectType;
    const sections = sanitizePrdSections(body?.sections);

    if (!title) {
      res.status(400).json({ error: 'Judul PRD wajib diisi.' });
      return;
    }

    if (!isProjectType(projectType)) {
      res.status(400).json({ error: 'Jenis proyek tidak valid.' });
      return;
    }

    if (!sections) {
      res.status(400).json({ error: 'Bagian PRD tidak lengkap atau tidak valid.' });
      return;
    }

    try {
      const result = await runGatewayWithFallback({
        kind: 'tasks',
        messages: buildTasksMessages(title, projectType, sections),
        jsonMode: true,
        temperature: 0.35,
        parse: parseTasksResponse
      });

      res.json({
        tasks: result.data,
        meta: {
          latencyMs: result.latencyMs,
          tokens: result.tokens
        }
      });
    } catch (error) {
      if (error instanceof GatewayUnavailableError) {
        res.status(503).json({ error: error.message });
        return;
      }
      res.status(503).json({ error: 'Server sedang sibuk, coba lagi sebentar.' });
    }
  }
);
