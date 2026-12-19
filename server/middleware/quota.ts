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
  const isAdmin = Boolean(req.authUser?.isAdmin);
  const uid = req.authUser?.uid || 'anon';
  const ipHash = hashIp(getClientIp(req));
  const snap = await getQuotaSnapshot(uid, ipHash);
  const isAuthenticated = Boolean(req.authUser && !req.authUser.isAnonymous);
  const baseLimit = isAdmin ? 999 : snap.limit;
  const bonusLimit = isAdmin ? 0 : (isAuthenticated ? 2 : 0);
  const limit = baseLimit + bonusLimit;
  const remaining = isAdmin ? 999 : Math.max(0, limit - snap.used);

  return {
    used: isAdmin ? 0 : snap.used,
    limit,
    baseLimit,
    bonusLimit,
    remaining,
    resetAt: '00.00 WIB',
    date: snap.date,
    isAuthenticated,
    isAdmin,
    provider: req.authUser?.provider || (isAuthenticated ? 'google.com' : 'anonymous')
  };
}

export interface ConsumeQuotaResult {
  allowed: boolean;
  used: number;
  limit: number;
  resetAt: string;
  status: QuotaStatus;
}

export async function consumeQuotaForRequest(
  req: AuthenticatedRequest
): Promise<ConsumeQuotaResult> {
  const isAdmin = Boolean(req.authUser?.isAdmin);
  if (isAdmin) {
    const status = await getQuotaStatusForRequest(req);
    return {
      allowed: true,
      used: status.used,
      limit: status.limit,
      resetAt: status.resetAt,
      status
    };
  }
  const uid = req.authUser?.uid || 'anon';
  const ipHash = hashIp(getClientIp(req));
  const isAuthenticated = Boolean(req.authUser && !req.authUser.isAnonymous);
  const bonusLimit = isAuthenticated ? 2 : 0;
  const snap = await consumeQuotaEntry(uid, ipHash, bonusLimit);
  const baseLimit = snap.limit;
  const limit = baseLimit + bonusLimit;
  const remaining = Math.max(0, limit - snap.used);

  const status: QuotaStatus = {
    used: snap.used,
    limit,
    baseLimit,
    bonusLimit,
    remaining,
    resetAt: '00.00 WIB',
    date: snap.date,
    isAuthenticated,
    isAdmin: false,
    provider: req.authUser?.provider || (isAuthenticated ? 'google.com' : 'anonymous')
  };

  return {
    allowed: snap.allowed,
    used: snap.used,
    limit,
    resetAt: status.resetAt,
    status
  };
}

export async function requireDailyQuota(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (req.authUser?.isAdmin) {
    return next();
  }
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
    res.status(503).json({
      error: 'Layanan pemeriksaan kuota sedang sibuk. Coba lagi sebentar.'
    });
  }
}
