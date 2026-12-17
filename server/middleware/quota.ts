import type { NextFunction, Response } from 'express';
import { hashIp } from '../lib/crypto.js';
import { consumeQuotaEntry, getQuotaSnapshot } from '../lib/store.js';
import type { QuotaStatus } from '../types.js';
import type { AuthenticatedRequest } from './auth.js';

function getClientIp(req: AuthenticatedRequest): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export async function getQuotaStatusForRequest(req: AuthenticatedRequest): Promise<QuotaStatus> {
  const uid = req.authUser?.uid || 'anon';
  const ipHash = hashIp(getClientIp(req));
  const snap = await getQuotaSnapshot(uid, ipHash);
  const remaining = Math.max(0, snap.limit - snap.used);

  return {
    used: snap.used,
    limit: snap.limit,
    remaining,
    resetAt: '00.00 WIB',
    date: snap.date
  };
}

export async function consumeQuotaForRequest(req: AuthenticatedRequest): Promise<QuotaStatus> {
  const uid = req.authUser?.uid || 'anon';
  const ipHash = hashIp(getClientIp(req));
  const snap = await consumeQuotaEntry(uid, ipHash);

  return {
    used: snap.used,
    limit: snap.limit,
    remaining: Math.max(0, snap.limit - snap.used),
    resetAt: '00.00 WIB',
    date: snap.date
  };
}

export async function requireDailyQuota(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const status = await getQuotaStatusForRequest(req);
    if (status.remaining <= 0) {
      res.status(429).json({
        error: `Kuota generate harian habis (${status.used}/${status.limit}). Kuota akan direset pukul ${status.resetAt}.`,
        quota: status
      });
      return;
    }
    next();
  } catch {
    next();
  }
}
