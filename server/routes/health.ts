import { Router, type Request, type Response } from 'express';
import { getGatewayHealthStatus } from '../gateway/index.js';

export const healthRouter = Router();

healthRouter.get('/health', (_req: Request, res: Response) => {
  const gateway = getGatewayHealthStatus();
  res.json({
    ok: true,
    status: gateway.active ? 'Provider AI Aktif' : 'Provider AI Belum Siap',
    gateway
  });
});
