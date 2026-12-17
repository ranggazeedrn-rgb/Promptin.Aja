import { Router, type Request, type Response } from 'express';
import { getGatewayHealthStatus } from '../gateway/index.js';

export const healthRouter = Router();

healthRouter.get('/health', async (_req: Request, res: Response) => {
  const gateway = await getGatewayHealthStatus();
  res.json({
    ok: true,
    status: gateway.active ? 'Layanan AI Aktif' : 'Layanan AI Belum Siap',
    gateway: {
      active: gateway.active,
      providerCount: gateway.providerCount,
      readyCount: gateway.readyCount,
      mode: gateway.active ? 'ready' : 'unconfigured'
    }
  });
});
