import { Router, type Response } from 'express';
import { config } from '../config.js';
import { GatewayUnavailableError, runGatewayWithFallback } from '../gateway/index.js';
import {
  buildGeneratePrdMessages,
  buildRegenerateSectionMessages,
  buildTasksMessages,
  parseGeneratePrdResponse,
  parseGeneratePrdResponseDetailed,
  parseRegenerateResponse,
  parseTasksResponse
} from '../gateway/prompts.js';
import { resolvePublicSlotMeta } from '../lib/identityGuard.js';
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
  requireAiProtection,
  requireDailyQuota,
  async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const idea = cleanInputString(body?.idea, 1200);
    const projectType = body?.projectType;
    const answers = sanitizeAnswers(body?.answers);
    const slotId = typeof body?.slotId === 'string' ? body.slotId : undefined;

    if (!isVerifiedAdmin(req.authUser)) {
      const sys = await getSystemConfig();
      if (sys.maintenanceMode) {
        res.status(503).json({ error: sys.maintenanceMessage });
        return;
      }
      if (!sys.enableGeneratePrd) {
        res.status(503).json({ error: 'Fitur Generate PRD sedang dinonaktifkan sementara untuk perbaikan.' });
        return;
      }
    }

    const access = await assertSlotAccess(slotId, req.authUser);
    if (access.error) {
      res.status(403).json({ error: access.error });
      return;
    }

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

    let quotaReserved = false;
    try {
      const quota = await consumeQuotaForRequest(req);
      if (!quota.allowed) {
        res.status(429).json({
          error: `Kuota generate harian habis (${quota.used}/${quota.limit}). Kuota akan direset pukul ${quota.resetAt}.`,
          quota: quota.status
        });
        return;
      }
      quotaReserved = true;

      const outputControl = await buildOutputControlContext('prd', ['architecture', 'copywriting', 'general']);
      const result = await runGatewayWithFallback({
        kind: 'generate',
        slotId,
        messages: buildGeneratePrdMessages(idea, projectType, answers, outputControl.promptSuffix),
        jsonMode: true,
        disableThinkingForJson: true,
        temperature: outputControl.temperature,
        maxTokens: Math.max(8192, outputControl.maxTokens),
        minJsonMaxTokens: 8192,
        totalBudgetMs: config.generateGatewayTimeoutMs,
        primaryAttemptTimeoutMs: config.generatePrimaryTimeoutMs,
        fallbackAttemptTimeoutMs: config.generateFallbackTimeoutMs,
        parse: parseGeneratePrdResponse,
        parseDetailed: parseGeneratePrdResponseDetailed
      });

      const slotMeta = resolvePublicSlotMeta(slotId);
      res.json({
        prd: {
          title: result.data.title,
          projectType,
          idea,
          answers,
          sections: result.data.sections,
          currentVersion: 1
        },
        quota: quota.status,
        meta: {
          slotKey: slotMeta.slotKey,
          slotLabel: slotMeta.slotLabel,
          latencyMs: result.latencyMs,
          tokens: result.tokens
        }
      });
    } catch (error) {
      if (quotaReserved) {
        await refundQuotaForRequest(req);
      }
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
  requireAiProtection,
  async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const title = cleanInputString(body?.title, 160);
    const projectType = body?.projectType;
    const idea = cleanInputString(body?.idea, 1200);
    const answers = sanitizeAnswers(body?.answers);
    const sectionId = body?.sectionId;
    const currentContent = cleanInputString(body?.currentContent, 12000);
    const instruction = cleanInputString(body?.instruction, 300);
    const slotId = typeof body?.slotId === 'string' ? body.slotId : undefined;

    const access = await assertSlotAccess(slotId, req.authUser);
    if (access.error) {
      res.status(403).json({ error: access.error });
      return;
    }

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
      const outputControl = await buildOutputControlContext('prd', ['architecture', 'copywriting', 'general']);
      const result = await runGatewayWithFallback({
        kind: 'regenerate',
        slotId,
        messages: buildRegenerateSectionMessages({
          title,
          projectType,
          idea,
          answers,
          section: { id: def.id, title: def.title, content: currentContent },
          instruction,
          skillContext: outputControl.promptSuffix
        }),
        jsonMode: true,
        temperature: outputControl.temperature,
        maxTokens: outputControl.maxTokens,
        parse: parseRegenerateResponse
      });

      const slotMeta = resolvePublicSlotMeta(slotId);
      res.json({
        sectionId: def.id,
        title: def.title,
        content: result.data,
        meta: {
          slotKey: slotMeta.slotKey,
          slotLabel: slotMeta.slotLabel,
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
  requireAiProtection,
  async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const title = cleanInputString(body?.title, 160);
    const projectType = body?.projectType;
    const sections = sanitizePrdSections(body?.sections);
    const slotId = typeof body?.slotId === 'string' ? body.slotId : undefined;

    const access = await assertSlotAccess(slotId, req.authUser);
    if (access.error) {
      res.status(403).json({ error: access.error });
      return;
    }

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
      const outputControl = await buildOutputControlContext('prd', ['architecture', 'general']);
      const result = await runGatewayWithFallback({
        kind: 'tasks',
        slotId,
        messages: buildTasksMessages(title, projectType, sections, outputControl.promptSuffix),
        jsonMode: true,
        temperature: outputControl.temperature,
        maxTokens: outputControl.maxTokens,
        parse: parseTasksResponse
      });

      const slotMeta = resolvePublicSlotMeta(slotId);
      res.json({
        tasks: result.data,
        meta: {
          slotKey: slotMeta.slotKey,
          slotLabel: slotMeta.slotLabel,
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
