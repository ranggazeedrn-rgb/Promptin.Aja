import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  createBridgeTokenForUser,
  deleteBridgeCanvasFrame,
  getBridgeProject,
  listBridgeTokensForUser,
  revokeBridgeTokenForUser,
  saveBridgeDesignDoc,
  upsertBridgeCanvasFrame,
  verifyBridgeToken
} from '../lib/bridge-store.js';
import {
  extractBearerToken,
  requireAuth,
  requireNonAnonymousAuth,
  type AuthenticatedRequest
} from '../middleware/auth.js';

interface BridgeAgentRequest extends Request {
  bridgeAuth?: {
    tokenId: string;
    uid: string;
  };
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

export const bridgeRouter = Router();

bridgeRouter.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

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
    try {
      const result = await createBridgeTokenForUser(req.authUser!.uid, body?.name);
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
  requireAuth,
  requireNonAnonymousAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const prdId = String(req.params.prdId || '').trim();
    const body = req.body as Record<string, unknown> | undefined;
    try {
      const result = await saveBridgeDesignDoc(
        prdId,
        req.authUser!.uid,
        body?.designMarkdown
      );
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

// ==========================================
// External Agent Endpoints (Bearer pa_live_)
// ==========================================

bridgeRouter.get(
  '/projects/:prdId',
  requireBridgeToken,
  async (req: BridgeAgentRequest, res: Response) => {
    const prdId = String(req.params.prdId || '').trim();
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
