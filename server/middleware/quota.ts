import type { NextFunction, Response } from 'express';
import { hashIp } from '../lib/crypto.js';
import { readStore, todayKey, writeStore } from '../lib/store.js';
import type { QuotaStatus } from '../types.js';
import type { AuthenticatedRequest } from './auth.js';

function getClientIp(req: AuthenticatedRequest): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function pruneOldQuotas(map: Record<string, { date: string; count: number }>, today: string): void {
  for (const key of Object.keys(map)) {
    if (map[key]?.date !== today) {
      delete map[key];
    }
  }
}

export function getQuotaStatusForRequest(req: AuthenticatedRequest): QuotaStatus {
  const store = readStore();
  const today = todayKey();
  const uid = req.authUser?.uid || 'anon';
  const ipHash = hashIp(getClientIp(req));

  const uidEntry = store.quotasByUid[uid]?.date === today ? store.quotasByUid[uid] : { date: today, count: 0 };
  const ipEntry = store.quotasByIp[ipHash]?.date === today ? store.quotasByIp[ipHash] : { date: today, count: 0 };

  const used = Math.max(uidEntry.count, ipEntry.count);
  const limit = store.dailyLimit;
  const remaining = Math.max(0, limit - used);

  return {
    used,
    limit,
    remaining,
    resetAt: '00.00 WIB',
    date: today
  };
}

export function consumeQuotaForRequest(req: AuthenticatedRequest): QuotaStatus {
  const store = readStore();
  const today = todayKey();
  const uid = req.authUser?.uid || 'anon';
  const ipHash = hashIp(getClientIp(req));

  pruneOldQuotas(store.quotasByUid, today);
  pruneOldQuotas(store.quotasByIp, today);

  const prevUid = store.quotasByUid[uid]?.date === today ? store.quotasByUid[uid].count : 0;
  const prevIp = store.quotasByIp[ipHash]?.date === today ? store.quotasByIp[ipHash].count : 0;

  store.quotasByUid[uid] = { date: today, count: prevUid + 1 };
  store.quotasByIp[ipHash] = { date: today, count: prevIp + 1 };
  writeStore(store);

  const used = Math.max(prevUid + 1, prevIp + 1);
  const limit = store.dailyLimit;
  return {
    used,
    limit,
    remaining: Math.max(0, limit - used),
    resetAt: '00.00 WIB',
    date: today
  };
}

export function requireDailyQuota(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const status = getQuotaStatusForRequest(req);
  if (status.remaining <= 0) {
    res.status(429).json({
      error: `Kuota generate harian habis (${status.used}/${status.limit}). Kuota akan direset pukul ${status.resetAt}.`,
      quota: status
    });
    return;
  }
  next();
}
