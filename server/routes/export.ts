import { Router, type Response } from 'express';
import { GatewayUnavailableError, runGatewayWithFallback } from '../gateway/index.js';
import {
  buildDesignCanvasMessages,
  buildExportAgentsMessages,
  buildExportDesignMessages,
  parseDesignCanvasHtmlResponse,
  parseExportAgentsResponse,
  parseExportDesignResponse
} from '../gateway/prompts.js';
import {
  ensureAgentsDesignFirstGate,
  ensureDesignFirstGate
} from '../lib/design-first-gate.js';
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
  refundQuotaForRequest,
  requireDailyQuota
} from '../middleware/quota.js';
import { requireAiProtection } from '../middleware/rate-limit.js';
import {
  cleanInputString,
  isDesignStylePreset,
  isProjectType,
  sanitizePrdSections
} from '../middleware/validate.js';

export const exportRouter = Router();

exportRouter.post('/export/agents', requireAuth, requireAiProtection, async (req: AuthenticatedRequest, res: Response) => {
  const body = req.body as Record<string, unknown> | undefined;
  const format = body?.format === 'claude' ? 'claude' : body?.format === 'agents' ? 'agents' : null;
  const title = cleanInputString(body?.title, 160);
  const projectType = body?.projectType;
  const sections = sanitizePrdSections(body?.sections);
  const prdId = cleanInputString(body?.prdId, 120) || null;
  const slotId = typeof body?.slotId === 'string' ? body.slotId : undefined;

  const access = await assertSlotAccess(slotId, req.authUser);
  if (access.error) {
    res.status(403).json({ error: access.error });
    return;
  }

  if (!format) {
    res.status(400).json({ error: 'Format ekspor harus "agents" atau "claude".' });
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

  const filename = format === 'claude' ? 'CLAUDE.md' : 'AGENTS.md';

  try {
    const taskId = format === 'claude' ? 'claude' : 'agents';
    const outputControl = await buildOutputControlContext(taskId, ['architecture', 'general']);
    const result = await runGatewayWithFallback({
      kind: 'export',
      slotId,
      messages: buildExportAgentsMessages(format, title, projectType, sections, outputControl.promptSuffix),
      jsonMode: true,
      temperature: outputControl.temperature,
      maxTokens: outputControl.maxTokens,
      parse: parseExportAgentsResponse
    });

    const slotMeta = resolvePublicSlotMeta(slotId);
    res.json({
      format,
      filename,
      content: ensureAgentsDesignFirstGate(result.data, prdId),
      meta: {
        slotKey: slotMeta.slotKey,
        slotLabel: slotMeta.slotLabel,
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

exportRouter.post('/export/design', requireAuth, requireAiProtection, async (req: AuthenticatedRequest, res: Response) => {
  const body = req.body as Record<string, unknown> | undefined;
  const title = cleanInputString(body?.title, 160);
  const projectType = body?.projectType;
  const sections = sanitizePrdSections(body?.sections);
  const stylePreset = isDesignStylePreset(body?.stylePreset) ? body.stylePreset : null;
  const direction = cleanInputString(body?.direction, 240);
  const prdId = cleanInputString(body?.prdId, 120) || null;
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
    const outputControl = await buildOutputControlContext('design', ['ui-design', 'copywriting', 'general']);
    const result = await runGatewayWithFallback({
      kind: 'export',
      slotId,
      messages: buildExportDesignMessages({
        title,
        projectType,
        sections,
        stylePreset,
        direction,
        skillContext: outputControl.promptSuffix
      }),
      jsonMode: true,
      temperature: outputControl.temperature,
      maxTokens: outputControl.maxTokens,
      parse: parseExportDesignResponse
    });

    const slotMeta = resolvePublicSlotMeta(slotId);
    res.json({
      format: 'design',
      filename: 'DESIGN.md',
      stylePreset,
      content: ensureDesignFirstGate(result.data, { title, prdId }),
      meta: {
        slotKey: slotMeta.slotKey,
        slotLabel: slotMeta.slotLabel,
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

exportRouter.post(
  '/design/canvas',
  requireAuth,
  requireAiProtection,
  requireDailyQuota,
  async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const title = cleanInputString(body?.title, 160);
    const projectType = body?.projectType;
    const sections = sanitizePrdSections(body?.sections);
    const stylePreset = isDesignStylePreset(body?.stylePreset) ? body.stylePreset : null;
    const direction = cleanInputString(body?.direction, 240);
    const designMd = cleanInputString(body?.designMd, 15000);
    const revisionPrompt = cleanInputString(body?.revisionPrompt, 400);
    const slotId = typeof body?.slotId === 'string' ? body.slotId : undefined;

    if (!isVerifiedAdmin(req.authUser)) {
      const sys = await getSystemConfig();
      if (sys.maintenanceMode) {
        res.status(503).json({ error: sys.maintenanceMessage });
        return;
      }
      if (!sys.enableLiveCanvas) {
        res.status(503).json({ error: 'Fitur Live Canvas sedang dinonaktifkan sementara untuk perbaikan.' });
        return;
      }
    }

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

      const outputControl = await buildOutputControlContext('canvas', ['ui-design', 'copywriting', 'general']);
      const result = await runGatewayWithFallback({
        kind: 'design',
        slotId,
        messages: buildDesignCanvasMessages({
          title,
          projectType,
          sections,
          stylePreset,
          direction,
          designMd,
          revisionPrompt,
          skillContext: outputControl.promptSuffix
        }),
        jsonMode: true,
        temperature: outputControl.temperature,
        maxTokens: outputControl.maxTokens,
        parse: parseDesignCanvasHtmlResponse
      });

      const slotMeta = resolvePublicSlotMeta(slotId);
      res.json({
        html: result.data,
        stylePreset,
        quota: quota.status,
        meta: {
          slotKey: slotMeta.slotKey,
          slotLabel: slotMeta.slotLabel,
          latencyMs: result.latencyMs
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

