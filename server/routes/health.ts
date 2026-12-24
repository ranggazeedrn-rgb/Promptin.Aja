import { Router, type Request, type Response } from 'express';
import { getGatewayHealthStatus } from '../gateway/index.js';
import { getSystemConfig } from '../lib/store.js';

export const healthRouter = Router();

healthRouter.get('/health', async (_req: Request, res: Response) => {
  const [gateway, sys] = await Promise.all([
    getGatewayHealthStatus(),
    getSystemConfig().catch(() => null)
  ]);
  res.json({
    ok: true,
    status: sys?.maintenanceMode
      ? 'Mode Pemeliharaan'
      : gateway.active
        ? 'Layanan AI Aktif'
        : 'Layanan AI Belum Siap',
    gateway: {
      active: gateway.active,
      providerCount: gateway.providerCount,
      readyCount: gateway.readyCount,
      mode: gateway.active ? 'ready' : 'unconfigured'
    },
    ...(sys
      ? {
          systemFlags: {
            maintenanceMode: sys.maintenanceMode,
            maintenanceMessage: sys.maintenanceMessage,
            enableGeneratePrd: sys.enableGeneratePrd,
            enableLiveCanvas: sys.enableLiveCanvas,
            enableChatPomi: sys.enableChatPomi,
            enableSignup: sys.enableSignup
          }
        }
      : {})
  });
});

healthRouter.get('/system/status', async (_req: Request, res: Response) => {
  const sys = await getSystemConfig();
  res.json({
    maintenanceMode: sys.maintenanceMode,
    maintenanceMessage: sys.maintenanceMessage,
    enableGeneratePrd: sys.enableGeneratePrd,
    enableLiveCanvas: sys.enableLiveCanvas,
    enableChatPomi: sys.enableChatPomi,
    enableSignup: sys.enableSignup
  });
});
