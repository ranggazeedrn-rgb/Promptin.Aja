import crypto from 'node:crypto';
import { config } from '../config.js';
import { StorageUnavailableError, withFirestoreRetry } from './firestore-retry.js';
import { getAdminFirestore } from './firebase-auth.js';

const RATE_LIMITS_COLLECTION = 'rateLimits';
const memoryRateBuckets = new Map<string, number>();
const memoryGlobalDaily = new Map<string, number>();

export interface RateLimitDecision {
  allowed: boolean;
  count: number;
  limit: number;
  retryAfterSeconds: number;
}

export interface GlobalDailyDecision {
  allowed: boolean;
  count: number;
  limit: number;
  date: string;
}

function hashDocKey(raw: string): string {
  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex').slice(0, 48);
}

function rateBucketDocId(key: string, windowMs: number, windowStart: number): string {
  return `bucket_${hashDocKey(`${windowMs}:${windowStart}:${key}`)}`;
}

function globalDailyDocId(date: string): string {
  return `global_daily_ai_${date}`;
}

function pruneMemoryBuckets(nowMs: number): void {
  if (memoryRateBuckets.size < 5000) return;
  for (const key of memoryRateBuckets.keys()) {
    if (key.startsWith('exp:')) continue;
    const expiresAt = memoryRateBuckets.get(`exp:${key}`);
    if (typeof expiresAt === 'number' && expiresAt <= nowMs) {
      memoryRateBuckets.delete(key);
      memoryRateBuckets.delete(`exp:${key}`);
    }
  }
}

export async function consumeRateLimitBucket(params: {
  key: string;
  max: number;
  windowMs: number;
  now?: number;
}): Promise<RateLimitDecision> {
  const max = Math.max(1, Math.floor(params.max));
  const windowMs = Math.max(1000, Math.floor(params.windowMs));
  const now = typeof params.now === 'number' && Number.isFinite(params.now) ? params.now : Date.now();
  const windowStart = Math.floor(now / windowMs) * windowMs;
  const docId = rateBucketDocId(params.key, windowMs, windowStart);
  const retryAfterSeconds = Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000));
  const db = getAdminFirestore();

  if (db) {
    try {
      const outcome = await withFirestoreRetry('consumeRateLimitBucket', () =>
        db.runTransaction(async (tx) => {
          const ref = db.collection(RATE_LIMITS_COLLECTION).doc(docId);
          const snap = await tx.get(ref);
          const data = snap.exists ? snap.data() : null;
          const current =
            data &&
            data.windowStart === windowStart &&
            data.windowMs === windowMs &&
            typeof data.count === 'number'
              ? Math.max(0, Math.floor(data.count))
              : 0;
          if (current >= max) {
            return { allowed: false, count: current };
          }
          const next = current + 1;
          tx.set(ref, {
            kind: 'bucket',
            keyHash: hashDocKey(params.key),
            windowStart,
            windowMs,
            count: next,
            expiresAt: new Date(windowStart + windowMs * 2)
          });
          return { allowed: true, count: next };
        })
      );
      return {
        allowed: outcome.allowed,
        count: outcome.count,
        limit: max,
        retryAfterSeconds
      };
    } catch (error) {
      if (config.isProduction) {
        console.error(
          '[Promptin.Aja] Rate limit Firestore gagal:',
          error instanceof Error ? error.message : 'unknown'
        );
        throw new StorageUnavailableError(
          'Layanan pembatasan permintaan sedang tidak tersedia. Coba lagi sebentar.'
        );
      }
      console.warn(
        '[Promptin.Aja] Firestore rate limit gagal di lingkungan lokal, memakai counter memori:',
        error instanceof Error ? error.message : 'unknown'
      );
    }
  } else if (config.isProduction) {
    throw new StorageUnavailableError(
      'Firestore Admin SDK wajib dikonfigurasi di produksi untuk rate limit.'
    );
  }

  pruneMemoryBuckets(now);
  const expiresKey = `exp:${docId}`;
  const current = memoryRateBuckets.get(docId) ?? 0;
  if (current >= max) {
    return { allowed: false, count: current, limit: max, retryAfterSeconds };
  }
  const next = current + 1;
  memoryRateBuckets.set(docId, next);
  memoryRateBuckets.set(expiresKey, windowStart + windowMs * 2);
  return { allowed: true, count: next, limit: max, retryAfterSeconds };
}

export async function consumeGlobalDailyAiCounter(
  date: string,
  limit: number
): Promise<GlobalDailyDecision> {
  const safeLimit = Math.max(1, Math.floor(limit));
  const docId = globalDailyDocId(date);
  const db = getAdminFirestore();

  if (db) {
    try {
      const outcome = await withFirestoreRetry('consumeGlobalDailyAiCounter', () =>
        db.runTransaction(async (tx) => {
          const ref = db.collection(RATE_LIMITS_COLLECTION).doc(docId);
          const snap = await tx.get(ref);
          const data = snap.exists ? snap.data() : null;
          const current =
            data && data.date === date && typeof data.count === 'number'
              ? Math.max(0, Math.floor(data.count))
              : 0;
          if (current >= safeLimit) {
            return { allowed: false, count: current };
          }
          const next = current + 1;
          tx.set(ref, {
            kind: 'global_daily_ai',
            date,
            count: next,
            expiresAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
          });
          return { allowed: true, count: next };
        })
      );
      return { allowed: outcome.allowed, count: outcome.count, limit: safeLimit, date };
    } catch (error) {
      if (config.isProduction) {
        console.error(
          '[Promptin.Aja] Counter global harian Firestore gagal:',
          error instanceof Error ? error.message : 'unknown'
        );
        throw new StorageUnavailableError(
          'Layanan batas harian AI sedang tidak tersedia. Coba lagi sebentar.'
        );
      }
      console.warn(
        '[Promptin.Aja] Firestore counter global gagal di lingkungan lokal, memakai counter memori:',
        error instanceof Error ? error.message : 'unknown'
      );
    }
  } else if (config.isProduction) {
    throw new StorageUnavailableError(
      'Firestore Admin SDK wajib dikonfigurasi di produksi untuk batas harian AI.'
    );
  }

  const current = memoryGlobalDaily.get(date) ?? 0;
  if (current >= safeLimit) {
    return { allowed: false, count: current, limit: safeLimit, date };
  }
  const next = current + 1;
  memoryGlobalDaily.set(date, next);
  return { allowed: true, count: next, limit: safeLimit, date };
}

export async function refundGlobalDailyAiCounter(date: string): Promise<void> {
  const docId = globalDailyDocId(date);
  const db = getAdminFirestore();

  if (db) {
    try {
      await withFirestoreRetry('refundGlobalDailyAiCounter', () =>
        db.runTransaction(async (tx) => {
          const ref = db.collection(RATE_LIMITS_COLLECTION).doc(docId);
          const snap = await tx.get(ref);
          const data = snap.exists ? snap.data() : null;
          if (!data || data.date !== date || typeof data.count !== 'number') return;
          const current = Math.max(0, Math.floor(data.count));
          if (current <= 0) return;
          tx.set(ref, {
            ...data,
            kind: 'global_daily_ai',
            date,
            count: current - 1
          });
        })
      );
      return;
    } catch (error) {
      if (config.isProduction) {
        console.error(
          '[Promptin.Aja] Refund counter global Firestore gagal:',
          error instanceof Error ? error.message : 'unknown'
        );
        throw new StorageUnavailableError(
          'Layanan batas harian AI sedang tidak tersedia. Coba lagi sebentar.'
        );
      }
      console.warn(
        '[Promptin.Aja] Firestore refund counter global gagal di lingkungan lokal, memakai counter memori:',
        error instanceof Error ? error.message : 'unknown'
      );
    }
  } else if (config.isProduction) {
    throw new StorageUnavailableError(
      'Firestore Admin SDK wajib dikonfigurasi di produksi untuk batas harian AI.'
    );
  }

  const current = memoryGlobalDaily.get(date) ?? 0;
  if (current > 0) {
    memoryGlobalDaily.set(date, current - 1);
  }
}

export function resetRateLimitStoreForTest(): void {
  memoryRateBuckets.clear();
  memoryGlobalDaily.clear();
}

export function getGlobalDailyAiCountForTest(date: string): number {
  return memoryGlobalDaily.get(date) ?? 0;
}
