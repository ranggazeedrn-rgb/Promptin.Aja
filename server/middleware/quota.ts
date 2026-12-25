import type { NextFunction, Response } from 'express';
import { hashIp } from '../lib/crypto.js';
import { consumeQuotaEntry, getQuotaSnapshot, refundQuotaEntry } from '../lib/store.js';
import type { QuotaStatus } from '../types.js';
import { isVerifiedAdmin, type AuthenticatedRequest } from './auth.js';
import { getSafeClientIp } from './rate-limit.js';

export const REGISTERED_DAILY_BONUS_PRD = 2;

export async function getQuotaStatusForRequest(req: AuthenticatedRequest): Promise<QuotaStatus> {
  const isAdmin = isVerifiedAdmin(req.authUser);
  const uid = req.authUser?.uid || 'anon';
  const ipHash = hashIp(getSafeClientIp(req));
  const snap = await getQuotaSnapshot(uid, ipHash);
  const isAuthenticated = Boolean(req.authUser && !req.authUser.isAnonymous);
  const baseLimit = isAdmin ? 999 : snap.limit;
  const bonusLimit = isAdmin ? 0 : (isAuthenticated ? REGISTERED_DAILY_BONUS_PRD : 0);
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
  const isAdmin = isVerifiedAdmin(req.authUser);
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
  const ipHash = hashIp(getSafeClientIp(req));
  const isAuthenticated = Boolean(req.authUser && !req.authUser.isAnonymous);
  const bonusLimit = isAuthenticated ? REGISTERED_DAILY_BONUS_PRD : 0;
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

export async function refundQuotaForRequest(req: AuthenticatedRequest): Promise<void> {
  if (isVerifiedAdmin(req.authUser)) return;
  const uid = req.authUser?.uid || 'anon';
  const ipHash = hashIp(getSafeClientIp(req));
  try {
    await refundQuotaEntry(uid, ipHash);
  } catch {
    // Best-effort refund; never mask original response
  }
}

export async function requireDailyQuota(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (isVerifiedAdmin(req.authUser)) {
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
