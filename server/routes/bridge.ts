import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  BRIDGE_TOKEN_PREFIX,
  assertBridgeTokenPrdScope,
  createBridgeFeedback,
  createBridgeTokenForUser,
  deleteBridgeCanvasFrame,
  deleteBridgeFeedback,
  getBridgeProject,
  handleBridgeMcpJsonRpc,
  hashBridgeToken,
  listBridgeFeedback,
  listBridgeFramesForProject,
  listBridgeProjectsForUser,
  listBridgeTokensForUser,
  revertBridgeCanvasFrame,
  revokeBridgeTokenForUser,
  saveBridgeDesignDoc,
  updateBridgeFeedbackStatus,
  upsertBridgeCanvasFrame,
  verifyBridgeToken
} from '../lib/bridge-store.js';
import { hashIp } from '../lib/crypto.js';
import { verifyFirebaseBearerToken } from '../lib/firebase-auth.js';
import { StorageUnavailableError } from '../lib/firestore-retry.js';
import { consumeRateLimitBucket } from '../lib/rate-limit-store.js';
import {
  extractBearerToken,
  isTokenRejectionError,
  requireAuth,
  requireNonAnonymousAuth,
  type AuthenticatedRequest
} from '../middleware/auth.js';
import { getSafeClientIp } from '../middleware/rate-limit.js';
import type { BridgeAuthContext, BridgeTokenScope, CanvasFeedbackStatus } from '../types.js';

interface BridgeAgentRequest extends Request {
  bridgeAuth?: BridgeAuthContext;
}

async function requireBridgeToken(
  req: BridgeAgentRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const rawToken = extractBearerToken(req);
  if (!rawToken) {
    res.status(401).json({
      error: 'Header Authorization: Bearer pa_live_... wajib disertakan.'
    });
    return;
  }

  try {
    const verified = await verifyBridgeToken(rawToken);
    if (!verified) {
      res.status(401).json({
        error: 'Token Harness tidak valid atau sudah dicabut.'
      });
      return;
    }
    req.bridgeAuth = verified;
    next();
  } catch (error) {
    console.error('[Bridge Auth Error]', error instanceof Error ? error.message : 'unknown');
    res.status(503).json({
      error: 'Gagal memverifikasi token Harness saat ini.'
    });
  }
}

export const BRIDGE_RATE_WINDOW_MS = 60_000;
export const BRIDGE_MAX_REQUESTS_PER_TOKEN_IP = 60;
export const BRIDGE_MCP_WRITE_MAX_PER_WINDOW = 15;

const MCP_WRITE_TOOL_NAMES = new Set([
  'push_canvas_frame',
  'delete_canvas_frame',
  'resolve_canvas_feedback',
  'update_design_md'
]);

function isMcpWriteToolCall(body: unknown): boolean {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  const rpc = body as Record<string, unknown>;
  if (rpc.method !== 'tools/call') return false;
  const params = rpc.params;
  if (!params || typeof params !== 'object' || Array.isArray(params)) return false;
  const name = (params as Record<string, unknown>).name;
  return typeof name === 'string' && MCP_WRITE_TOOL_NAMES.has(name.trim());
}

async function bridgeRateLimitMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const rawToken = extractBearerToken(req) || '';
  const tokenHash = rawToken ? hashBridgeToken(rawToken) : 'no-token';
  const ipHash = hashIp(getSafeClientIp(req));
  const now = Date.now();

  try {
    const decision = await consumeRateLimitBucket({
      key: `bridge:${tokenHash}:${ipHash}`,
      max: BRIDGE_MAX_REQUESTS_PER_TOKEN_IP,
      windowMs: BRIDGE_RATE_WINDOW_MS,
      now
    });
    if (!decision.allowed) {
      res.setHeader('Retry-After', String(decision.retryAfterSeconds));
      res.status(429).json({
        error: 'Terlalu banyak permintaan ke Bridge API. Tunggu sebentar lalu coba lagi.'
      });
      return;
    }

    const isMcpPath = req.method === 'POST' && /\/mcp\/?$/.test(req.path);
    if (isMcpPath && isMcpWriteToolCall(req.body)) {
      const writeDecision = await consumeRateLimitBucket({
        key: `bridge_mcp_write:${tokenHash}:${ipHash}`,
        max: BRIDGE_MCP_WRITE_MAX_PER_WINDOW,
        windowMs: BRIDGE_RATE_WINDOW_MS,
        now
      });
      if (!writeDecision.allowed) {
        res.setHeader('Retry-After', String(writeDecision.retryAfterSeconds));
        res.status(429).json({
          error:
            'Batas panggilan tool tulis MCP per menit tercapai. Tunggu sebentar sebelum mencoba lagi.'
        });
        return;
      }
    }
  } catch (error) {
    if (error instanceof StorageUnavailableError) {
      res.status(503).json({ error: error.message });
      return;
    }
    console.error(
      '[Bridge Rate Limit Error]',
      error instanceof Error ? error.message : 'unknown'
    );
    res.status(503).json({ error: 'Layanan pembatasan permintaan Bridge sedang tidak tersedia.' });
    return;
  }

  next();
}

export const bridgeRouter = Router();

bridgeRouter.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

bridgeRouter.use(bridgeRateLimitMiddleware);

// ==========================================
// User-authenticated Token & Sync Management
// ==========================================

bridgeRouter.get(
  '/tokens',
  requireAuth,
  requireNonAnonymousAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const tokens = await listBridgeTokensForUser(req.authUser!.uid);
      res.json({ tokens });
    } catch (error) {
      console.error('[Bridge List Tokens Error]', error instanceof Error ? error.message : 'unknown');
      res.status(503).json({ error: 'Gagal memuat daftar token Harness.' });
    }
  }
);

bridgeRouter.post(
  '/tokens',
  requireAuth,
  requireNonAnonymousAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const scope: BridgeTokenScope = body?.scope === 'project' ? 'project' : 'account';
    const prdId = typeof body?.prdId === 'string' ? body.prdId : null;
    try {
      const result = await createBridgeTokenForUser(req.authUser!.uid, body?.name, {
        scope,
        prdId
      });
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(201).json({
        token: result.data.token,
        record: result.data.record
      });
    } catch (error) {
      console.error('[Bridge Create Token Error]', error instanceof Error ? error.message : 'unknown');
      res.status(503).json({ error: 'Gagal membuat token Harness baru.' });
    }
  }
);

bridgeRouter.delete(
  '/tokens/:id',
  requireAuth,
  requireNonAnonymousAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const tokenId = String(req.params.id || '').trim();
    try {
      const result = await revokeBridgeTokenForUser(req.authUser!.uid, tokenId);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json(result.data);
    } catch (error) {
      console.error('[Bridge Revoke Token Error]', error instanceof Error ? error.message : 'unknown');
      res.status(503).json({ error: 'Gagal mencabut token Harness.' });
    }
  }
);

bridgeRouter.put(
  '/projects/:prdId/design',
  async (req: Request, res: Response) => {
    const prdId = String(req.params.prdId || '').trim();
    const rawToken = extractBearerToken(req);
    if (!rawToken) {
      res.status(401).json({
        error: 'Header Authorization Bearer (sesi user atau token pa_live_) wajib disertakan.'
      });
      return;
    }

    let uid = '';
    let updatedBy: 'user' | 'agent' = 'user';

    try {
      if (rawToken.startsWith(BRIDGE_TOKEN_PREFIX)) {
        const verified = await verifyBridgeToken(rawToken);
        if (!verified) {
          res.status(401).json({ error: 'Token Harness tidak valid atau sudah dicabut.' });
          return;
        }
        const scopeCheck = assertBridgeTokenPrdScope(verified, prdId);
        if (!scopeCheck.ok) {
          res.status(scopeCheck.status).json({ error: scopeCheck.error });
          return;
        }
        uid = verified.uid;
        updatedBy = 'agent';
      } else {
        const authUser = await verifyFirebaseBearerToken(rawToken);
        if (authUser.isAnonymous) {
          res.status(403).json({
            error: 'Silakan login dengan akun Google, GitHub, atau Email untuk menyinkronkan DESIGN.md.'
          });
          return;
        }
        uid = authUser.uid;
        updatedBy = 'user';
      }
    } catch (error) {
      if (error instanceof StorageUnavailableError) {
        res.status(503).json({ error: error.message });
        return;
      }
      if (!isTokenRejectionError(error)) {
        res.status(503).json({
          error: 'Layanan autentikasi sedang tidak tersedia. Coba lagi sebentar.'
        });
        return;
      }
      res.status(401).json({ error: 'Token otorisasi tidak valid atau kedaluwarsa.' });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const content = body?.designMarkdown ?? body?.content ?? body?.markdown;
    try {
      const result = await saveBridgeDesignDoc(prdId, uid, content, updatedBy);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json(result.data);
    } catch (error) {
      console.error('[Bridge Save Design Doc Error]', error instanceof Error ? error.message : 'unknown');
      res.status(503).json({ error: 'Gagal menyinkronkan DESIGN.md ke Bridge.' });
    }
  }
);

bridgeRouter.get(
  '/user/projects/:prdId/frames',
  requireAuth,
  requireNonAnonymousAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const prdId = String(req.params.prdId || '').trim();
    try {
      const result = await listBridgeFramesForProject(prdId, req.authUser!.uid);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json(result.data);
    } catch (error) {
      console.error('[Bridge User List Frames Error]', error instanceof Error ? error.message : 'unknown');
      res.status(503).json({ error: 'Gagal memuat frame live dari server.' });
    }
  }
);

bridgeRouter.post(
  '/user/projects/:prdId/frames/:frameId/revert',
  requireAuth,
  requireNonAnonymousAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const prdId = String(req.params.prdId || '').trim();
    const frameId = String(req.params.frameId || '').trim();
    try {
      const result = await revertBridgeCanvasFrame(prdId, req.authUser!.uid, frameId);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ frame: result.data });
    } catch (error) {
      console.error('[Bridge User Revert Frame Error]', error instanceof Error ? error.message : 'unknown');
      res.status(503).json({ error: 'Gagal mengembalikan versi frame sebelumnya.' });
    }
  }
);

bridgeRouter.delete(
  '/user/projects/:prdId/frames/:frameId',
  requireAuth,
  requireNonAnonymousAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const prdId = String(req.params.prdId || '').trim();
    const frameId = String(req.params.frameId || '').trim();
    try {
      const result = await deleteBridgeCanvasFrame(prdId, req.authUser!.uid, frameId);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json(result.data);
    } catch (error) {
      console.error('[Bridge User Delete Frame Error]', error instanceof Error ? error.message : 'unknown');
      res.status(503).json({ error: 'Gagal menghapus frame dari canvas.' });
    }
  }
);

bridgeRouter.get(
  '/user/projects/:prdId/feedback',
  requireAuth,
  requireNonAnonymousAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const prdId = String(req.params.prdId || '').trim();
    const rawStatus = typeof req.query.status === 'string' ? req.query.status.trim() : 'all';
    const statusFilter: 'pending' | 'resolved' | 'all' =
      rawStatus === 'pending' || rawStatus === 'open'
        ? 'pending'
        : rawStatus === 'resolved'
        ? 'resolved'
        : 'all';
    try {
      const result = await listBridgeFeedback(prdId, req.authUser!.uid, statusFilter);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ feedback: result.data });
    } catch (error) {
      console.error('[Bridge User List Feedback Error]', error instanceof Error ? error.message : 'unknown');
      res.status(503).json({ error: 'Gagal membaca daftar catatan revisi.' });
    }
  }
);

bridgeRouter.post(
  '/user/projects/:prdId/feedback',
  requireAuth,
  requireNonAnonymousAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const prdId = String(req.params.prdId || '').trim();
    try {
      const result = await createBridgeFeedback(prdId, req.authUser!.uid, req.body);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(201).json({ feedback: result.data });
    } catch (error) {
      console.error('[Bridge User Create Feedback Error]', error instanceof Error ? error.message : 'unknown');
      res.status(503).json({ error: 'Gagal mengirim catatan revisi ke Harness.' });
    }
  }
);

bridgeRouter.patch(
  '/user/projects/:prdId/feedback/:feedbackId',
  requireAuth,
  requireNonAnonymousAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const prdId = String(req.params.prdId || '').trim();
    const feedbackId = String(req.params.feedbackId || '').trim();
    const body = req.body as Record<string, unknown> | undefined;
    const status: CanvasFeedbackStatus =
      body?.status === 'pending' || body?.status === 'open' ? 'pending' : 'resolved';
    try {
      const result = await updateBridgeFeedbackStatus(
        prdId,
        req.authUser!.uid,
        feedbackId,
        status,
        status === 'resolved' ? req.authUser!.uid : null
      );
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ feedback: result.data });
    } catch (error) {
      console.error('[Bridge User Update Feedback Error]', error instanceof Error ? error.message : 'unknown');
      res.status(503).json({ error: 'Gagal memperbarui status catatan revisi.' });
    }
  }
);

bridgeRouter.delete(
  '/user/projects/:prdId/feedback/:feedbackId',
  requireAuth,
  requireNonAnonymousAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const prdId = String(req.params.prdId || '').trim();
    const feedbackId = String(req.params.feedbackId || '').trim();
    try {
      const result = await deleteBridgeFeedback(prdId, req.authUser!.uid, feedbackId);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json(result.data);
    } catch (error) {
      console.error('[Bridge User Delete Feedback Error]', error instanceof Error ? error.message : 'unknown');
      res.status(503).json({ error: 'Gagal menghapus catatan revisi.' });
    }
  }
);

// ==========================================
// External Agent Endpoints (Bearer pa_live_)
// ==========================================

bridgeRouter.get(
  '/projects',
  requireBridgeToken,
  async (req: BridgeAgentRequest, res: Response) => {
    try {
      const allowedPrdId =
        req.bridgeAuth!.scope === 'project' ? req.bridgeAuth!.prdId : null;
      const result = await listBridgeProjectsForUser(req.bridgeAuth!.uid, { allowedPrdId });
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ projects: result.data });
    } catch (error) {
      console.error('[Bridge List Projects Error]', error instanceof Error ? error.message : 'unknown');
      res.status(503).json({ error: 'Gagal mengambil daftar proyek dari server.' });
    }
  }
);

bridgeRouter.get(
  '/projects/:prdId',
  requireBridgeToken,
  async (req: BridgeAgentRequest, res: Response) => {
    const prdId = String(req.params.prdId || '').trim();
    const scopeCheck = assertBridgeTokenPrdScope(req.bridgeAuth!, prdId);
    if (!scopeCheck.ok) {
      res.status(scopeCheck.status).json({ error: scopeCheck.error });
      return;
    }
    try {
      const result = await getBridgeProject(prdId, req.bridgeAuth!.uid);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json(result.data);
    } catch (error) {
      console.error('[Bridge Get Project Error]', error instanceof Error ? error.message : 'unknown');
      res.status(503).json({ error: 'Gagal mengambil data proyek dari server.' });
    }
  }
);

bridgeRouter.post(
  '/projects/:prdId/frames',
  requireBridgeToken,
  async (req: BridgeAgentRequest, res: Response) => {
    const prdId = String(req.params.prdId || '').trim();
    const scopeCheck = assertBridgeTokenPrdScope(req.bridgeAuth!, prdId);
    if (!scopeCheck.ok) {
      res.status(scopeCheck.status).json({ error: scopeCheck.error });
      return;
    }
    try {
      const result = await upsertBridgeCanvasFrame(prdId, req.bridgeAuth!.uid, req.body);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ frame: result.data });
    } catch (error) {
      console.error('[Bridge Upsert Frame Error]', error instanceof Error ? error.message : 'unknown');
      res.status(503).json({ error: 'Gagal menyimpan frame ke Live Design Canvas.' });
    }
  }
);

bridgeRouter.delete(
  '/projects/:prdId/frames/:frameId',
  requireBridgeToken,
  async (req: BridgeAgentRequest, res: Response) => {
    const prdId = String(req.params.prdId || '').trim();
    const frameId = String(req.params.frameId || '').trim();
    const scopeCheck = assertBridgeTokenPrdScope(req.bridgeAuth!, prdId);
    if (!scopeCheck.ok) {
      res.status(scopeCheck.status).json({ error: scopeCheck.error });
      return;
    }
    try {
      const result = await deleteBridgeCanvasFrame(prdId, req.bridgeAuth!.uid, frameId);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json(result.data);
    } catch (error) {
      console.error('[Bridge Delete Frame Error]', error instanceof Error ? error.message : 'unknown');
      res.status(503).json({ error: 'Gagal menghapus frame dari Live Design Canvas.' });
    }
  }
);

bridgeRouter.get(
  '/projects/:prdId/feedback',
  requireBridgeToken,
  async (req: BridgeAgentRequest, res: Response) => {
    const prdId = String(req.params.prdId || '').trim();
    const scopeCheck = assertBridgeTokenPrdScope(req.bridgeAuth!, prdId);
    if (!scopeCheck.ok) {
      res.status(scopeCheck.status).json({ error: scopeCheck.error });
      return;
    }
    const rawStatus = typeof req.query.status === 'string' ? req.query.status.trim() : 'pending';
    const statusFilter: 'pending' | 'resolved' | 'all' =
      rawStatus === 'resolved' || rawStatus === 'all' ? rawStatus : 'pending';
    try {
      const result = await listBridgeFeedback(prdId, req.bridgeAuth!.uid, statusFilter);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ feedback: result.data });
    } catch (error) {
      console.error('[Bridge Agent List Feedback Error]', error instanceof Error ? error.message : 'unknown');
      res.status(503).json({ error: 'Gagal membaca daftar catatan revisi.' });
    }
  }
);

bridgeRouter.patch(
  '/projects/:prdId/feedback/:feedbackId',
  requireBridgeToken,
  async (req: BridgeAgentRequest, res: Response) => {
    const prdId = String(req.params.prdId || '').trim();
    const feedbackId = String(req.params.feedbackId || '').trim();
    const scopeCheck = assertBridgeTokenPrdScope(req.bridgeAuth!, prdId);
    if (!scopeCheck.ok) {
      res.status(scopeCheck.status).json({ error: scopeCheck.error });
      return;
    }
    const body = req.body as Record<string, unknown> | undefined;
    const nextStatus: CanvasFeedbackStatus =
      body?.status === 'pending' || body?.status === 'open' ? 'pending' : 'resolved';
    const resolvedBy =
      typeof body?.resolvedBy === 'string' && body.resolvedBy.trim()
        ? body.resolvedBy.trim()
        : 'agent_mcp';
    try {
      const result = await updateBridgeFeedbackStatus(
        prdId,
        req.bridgeAuth!.uid,
        feedbackId,
        nextStatus,
        nextStatus === 'resolved' ? resolvedBy : null
      );
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ feedback: result.data });
    } catch (error) {
      console.error('[Bridge Agent Update Feedback Error]', error instanceof Error ? error.message : 'unknown');
      res.status(503).json({ error: 'Gagal memperbarui status catatan revisi.' });
    }
  }
);

bridgeRouter.post(
  '/mcp',
  requireBridgeToken,
  async (req: BridgeAgentRequest, res: Response) => {
    try {
      const rpc = await handleBridgeMcpJsonRpc(req.bridgeAuth!, req.body);
      if (rpc.body === null) {
        res.status(rpc.statusCode).end();
        return;
      }
      res.status(rpc.statusCode).json(rpc.body);
    } catch (error) {
      if (error instanceof StorageUnavailableError) {
        res.status(503).json({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32603, message: error.message }
        });
        return;
      }
      console.error('[Bridge MCP Error]', error instanceof Error ? error.message : 'unknown');
      res.status(500).json({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32603, message: 'Internal MCP bridge error.' }
      });
    }
  }
);
