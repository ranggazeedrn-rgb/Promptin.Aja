import type { NextFunction, Response } from 'express';
import { StorageUnavailableError } from '../lib/firestore-retry.js';
import { getSystemConfig } from '../lib/store.js';
import type { SystemConfig } from '../types.js';
import { isVerifiedAdmin, type AuthenticatedRequest } from './auth.js';
import type { ConsumeQuotaResult } from './quota.js';
import { consumeQuotaForRequest, getQuotaStatusForRequest, refundQuotaForRequest } from './quota.js';
import {
  checkAndIncrementGlobalDaily,
  refundGlobalDailyAi
} from './rate-limit.js';

export type AiFeatureKey = 'generatePrd' | 'liveCanvas' | 'chatPomi';

const FEATURE_CONFIG: Record<
  AiFeatureKey,
  { flag: keyof Pick<SystemConfig, 'enableGeneratePrd' | 'enableLiveCanvas' | 'enableChatPomi'>; disabledMessage: string }
> = {
  generatePrd: {
    flag: 'enableGeneratePrd',
    disabledMessage: 'Fitur Generate PRD sedang dinonaktifkan sementara untuk perbaikan.'
  },
  liveCanvas: {
    flag: 'enableLiveCanvas',
    disabledMessage: 'Fitur Live Canvas sedang dinonaktifkan sementara untuk perbaikan.'
  },
  chatPomi: {
    flag: 'enableChatPomi',
    disabledMessage: 'Fitur Chat Pomi sedang dinonaktifkan sementara untuk perbaikan.'
  }
};

export function requireAiAccess(feature: AiFeatureKey) {
  const featureConfig = FEATURE_CONFIG[feature];
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    if (isVerifiedAdmin(req.authUser)) {
      next();
      return;
    }

    try {
      const sys = await getSystemConfig();
      if (sys.maintenanceMode) {
        res.status(503).json({ error: sys.maintenanceMessage });
        return;
      }
      if (!sys[featureConfig.flag]) {
        res.status(503).json({ error: featureConfig.disabledMessage });
        return;
      }

      const status = await getQuotaStatusForRequest(req);
      if (status.remaining <= 0) {
        res.status(429).json({
          error: `Kuota generate harian habis (${status.used}/${status.limit}). Kuota akan direset pukul ${status.resetAt}.`,
          quota: status
        });
        return;
      }

      next();
    } catch (error) {
      if (error instanceof StorageUnavailableError) {
        res.status(503).json({ error: error.message });
        return;
      }
      res.status(503).json({
        error: 'Layanan pemeriksaan akses AI sedang sibuk. Coba lagi sebentar.'
      });
    }
  };
}

export interface AiUsageGuard {
  quota: ConsumeQuotaResult;
  markGatewayStarted(): void;
  fail(): Promise<void>;
  succeed(): void;
}

export async function reserveAiUsage(
  req: AuthenticatedRequest,
  res: Response
): Promise<AiUsageGuard | null> {
  let quota: ConsumeQuotaResult;
  try {
    quota = await consumeQuotaForRequest(req);
  } catch (error) {
    if (error instanceof StorageUnavailableError) {
      res.status(503).json({ error: error.message });
      return null;
    }
    throw error;
  }

  if (!quota.allowed) {
    res.status(429).json({
      error: `Kuota harian habis (${quota.used}/${quota.limit}). Kuota akan direset pukul ${quota.resetAt}.`,
      quota: quota.status
    });
    return null;
  }

  const isAdmin = isVerifiedAdmin(req.authUser);
  let globalDate: string | null = null;
  if (!isAdmin) {
    try {
      const global = await checkAndIncrementGlobalDaily();
      if (!global.allowed) {
        await refundQuotaForRequest(req);
        res.status(429).json({
          error:
            'Layanan AI sedang mencapai batas harian sementara untuk menjaga stabilitas. Coba lagi nanti.'
        });
        return null;
      }
      globalDate = global.date;
    } catch (error) {
      await refundQuotaForRequest(req);
      if (error instanceof StorageUnavailableError) {
        res.status(503).json({ error: error.message });
        return null;
      }
      throw error;
    }
  }

  let gatewayStarted = false;
  let settled = false;

  return {
    quota,
    markGatewayStarted() {
      gatewayStarted = true;
    },
    async fail() {
      if (settled) return;
      settled = true;
      await refundQuotaForRequest(req);
      if (globalDate && !gatewayStarted) {
        try {
          await refundGlobalDailyAi(globalDate);
        } catch (error) {
          console.warn(
            '[Promptin.Aja] Gagal mengembalikan counter global AI:',
            error instanceof Error ? error.message : 'unknown'
          );
        }
      }
    },
    succeed() {
      settled = true;
    }
  };
}
