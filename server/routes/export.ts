import { Router, type Response } from 'express';
import { GatewayUnavailableError, runGatewayWithFallback } from '../gateway/index.js';
import {
  buildExportAgentsMessages,
  buildExportDesignMessages,
  parseExportAgentsResponse,
  parseExportDesignResponse
} from '../gateway/prompts.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import {
  cleanInputString,
  isDesignStylePreset,
  isProjectType,
  sanitizePrdSections
} from '../middleware/validate.js';

export const exportRouter = Router();

exportRouter.post('/export/agents', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const body = req.body as Record<string, unknown> | undefined;
  const format = body?.format === 'claude' ? 'claude' : body?.format === 'agents' ? 'agents' : null;
  const title = cleanInputString(body?.title, 160);
  const projectType = body?.projectType;
  const sections = sanitizePrdSections(body?.sections);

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
    const result = await runGatewayWithFallback({
      kind: 'export',
      messages: buildExportAgentsMessages(format, title, projectType, sections),
      jsonMode: true,
      temperature: 0.3,
      parse: parseExportAgentsResponse
    });

    res.json({
      format,
      filename,
      content: result.data,
      meta: {
        provider: result.providerName,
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

exportRouter.post('/export/design', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const body = req.body as Record<string, unknown> | undefined;
  const title = cleanInputString(body?.title, 160);
  const projectType = body?.projectType;
  const sections = sanitizePrdSections(body?.sections);
  const stylePreset = isDesignStylePreset(body?.stylePreset) ? body.stylePreset : 'otomatis';
  const direction = cleanInputString(body?.direction, 240);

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
      kind: 'export',
      messages: buildExportDesignMessages({
        title,
        projectType,
        sections,
        stylePreset,
        direction
      }),
      jsonMode: true,
      temperature: 0.35,
      parse: parseExportDesignResponse
    });

    res.json({
      format: 'design',
      filename: 'DESIGN.md',
      stylePreset,
      content: result.data,
      meta: {
        provider: result.providerName,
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

