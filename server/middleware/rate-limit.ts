import type { NextFunction, Request, Response } from 'express';
import { config } from '../config.js';
import { hashIp } from '../lib/crypto.js';
import { StorageUnavailableError } from '../lib/firestore-retry.js';
import {
  consumeGlobalDailyAiCounter,
  consumeRateLimitBucket,
  refundGlobalDailyAiCounter
} from '../lib/rate-limit-store.js';
import { todayKey } from '../lib/store.js';
import { isVerifiedAdmin, type AuthenticatedRequest } from './auth.js';

export const RATE_WINDOW_MS = 60_000;
export const MAX_UID_REQ_PER_WINDOW = 12;
export const MAX_IP_REQ_PER_WINDOW = 20;
export const MAX_CONCURRENT_PER_KEY = 2;

const inFlightByUid = new Map<string, number>();
const inFlightByIp = new Map<string, number>();

export function getSafeClientIp(req: Request): string {
  // Express resolves req.ip safely using app.set('trust proxy', 1), avoiding spoofed X-Forwarded-For prefixes
  const ip = typeof req.ip === 'string' ? req.ip.trim() : '';
  if (ip) return ip;
  const socketIp = req.socket?.remoteAddress;
  return typeof socketIp === 'string' && socketIp.trim() ? socketIp.trim() : 'unknown';
}

function incrementInFlight(map: Map<string, number>, key: string): void {
  map.set(key, (map.get(key) ?? 0) + 1);
}

function decrementInFlight(map: Map<string, number>, key: string): void {
  const current = map.get(key) ?? 0;
  if (current <= 1) {
    map.delete(key);
  } else {
    map.set(key, current - 1);
  }
}

export interface GlobalDailyCheck {
  allowed: boolean;
  date: string;
  count: number;
  limit: number;
}

export async function checkAndIncrementGlobalDaily(): Promise<GlobalDailyCheck> {
  const date = todayKey();
  const decision = await consumeGlobalDailyAiCounter(date, config.globalDailyAiLimit);
  return {
    allowed: decision.allowed,
    date: decision.date,
    count: decision.count,
    limit: decision.limit
  };
}

export async function refundGlobalDailyAi(date: string): Promise<void> {
  await refundGlobalDailyAiCounter(date);
}

export async function requireAiProtection(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (isVerifiedAdmin(req.authUser)) {
    next();
    return;
  }

  const now = Date.now();
  const uidKey = req.authUser?.uid || 'anon';
  const ipKey = hashIp(getSafeClientIp(req));

  if (
    (inFlightByUid.get(uidKey) ?? 0) >= MAX_CONCURRENT_PER_KEY ||
    (inFlightByIp.get(ipKey) ?? 0) >= MAX_CONCURRENT_PER_KEY
  ) {
    res.status(429).json({
      error: 'Permintaan AI sebelumnya masih diproses. Tunggu sebentar sebelum mengirim lagi.'
    });
    return;
  }

  try {
    const uidDecision = await consumeRateLimitBucket({
      key: `ai_uid:${uidKey}`,
      max: MAX_UID_REQ_PER_WINDOW,
      windowMs: RATE_WINDOW_MS,
      now
    });
    if (!uidDecision.allowed) {
      res.setHeader('Retry-After', String(uidDecision.retryAfterSeconds));
      res.status(429).json({
        error: 'Terlalu banyak permintaan dalam 1 menit. Tunggu sebentar lalu coba lagi.'
      });
      return;
    }

    const ipDecision = await consumeRateLimitBucket({
      key: `ai_ip:${ipKey}`,
      max: MAX_IP_REQ_PER_WINDOW,
      windowMs: RATE_WINDOW_MS,
      now
    });
    if (!ipDecision.allowed) {
      res.setHeader('Retry-After', String(ipDecision.retryAfterSeconds));
      res.status(429).json({
        error: 'Terlalu banyak permintaan dari jaringan ini. Tunggu sebentar lalu coba lagi.'
      });
      return;
    }
  } catch (error) {
    if (error instanceof StorageUnavailableError) {
      res.status(503).json({ error: error.message });
      return;
    }
    res.status(503).json({
      error: 'Layanan pembatasan permintaan sedang sibuk. Coba lagi sebentar.'
    });
    return;
  }

  incrementInFlight(inFlightByUid, uidKey);
  incrementInFlight(inFlightByIp, ipKey);

  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    decrementInFlight(inFlightByUid, uidKey);
    decrementInFlight(inFlightByIp, ipKey);
  };

  res.on('finish', release);
  res.on('close', release);

  next();
}
