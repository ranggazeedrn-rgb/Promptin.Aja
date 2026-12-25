import type { NextFunction, Request, Response } from 'express';
import { config } from '../config.js';
import { hashIp } from '../lib/crypto.js';
import { todayKey } from '../lib/store.js';
import { isVerifiedAdmin, type AuthenticatedRequest } from './auth.js';

export const RATE_WINDOW_MS = 60_000;
export const MAX_UID_REQ_PER_WINDOW = 12;
export const MAX_IP_REQ_PER_WINDOW = 20;
export const MAX_CONCURRENT_PER_KEY = 2;
const MAX_TRACKED_KEYS = 5_000;

const uidHits = new Map<string, number[]>();
const ipHits = new Map<string, number[]>();
const inFlightByUid = new Map<string, number>();
const inFlightByIp = new Map<string, number>();

let globalDay = todayKey();
let globalCount = 0;

export function getSafeClientIp(req: Request): string {
  // Express resolves req.ip safely using app.set('trust proxy', 1), avoiding spoofed X-Forwarded-For prefixes
  const ip = typeof req.ip === 'string' ? req.ip.trim() : '';
  if (ip) return ip;
  const socketIp = req.socket?.remoteAddress;
  return typeof socketIp === 'string' && socketIp.trim() ? socketIp.trim() : 'unknown';
}

function pruneWindowHits(map: Map<string, number[]>, now: number): void {
  if (map.size <= MAX_TRACKED_KEYS) return;
  for (const [key, timestamps] of map.entries()) {
    const fresh = timestamps.filter((ts) => now - ts < RATE_WINDOW_MS);
    if (fresh.length === 0) {
      map.delete(key);
    } else if (fresh.length !== timestamps.length) {
      map.set(key, fresh);
    }
  }
}

function recordAndCheckRate(map: Map<string, number[]>, key: string, max: number, now: number): boolean {
  const existing = map.get(key) ?? [];
  const fresh = existing.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (fresh.length >= max) {
    map.set(key, fresh);
    return false;
  }
  fresh.push(now);
  map.set(key, fresh);
  pruneWindowHits(map, now);
  return true;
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

function checkAndIncrementGlobalDaily(): boolean {
  const today = todayKey();
  if (globalDay !== today) {
    globalDay = today;
    globalCount = 0;
  }
  if (globalCount >= config.globalDailyAiLimit) {
    return false;
  }
  globalCount += 1;
  return true;
}

export function requireAiProtection(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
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

  if (!recordAndCheckRate(uidHits, uidKey, MAX_UID_REQ_PER_WINDOW, now)) {
    res.status(429).json({
      error: 'Terlalu banyak permintaan dalam 1 menit. Tunggu sebentar lalu coba lagi.'
    });
    return;
  }

  if (!recordAndCheckRate(ipHits, ipKey, MAX_IP_REQ_PER_WINDOW, now)) {
    res.status(429).json({
      error: 'Terlalu banyak permintaan dari jaringan ini. Tunggu sebentar lalu coba lagi.'
    });
    return;
  }

  if (!checkAndIncrementGlobalDaily()) {
    res.status(429).json({
      error: 'Layanan AI sedang mencapai batas harian sementara untuk menjaga stabilitas. Coba lagi nanti.'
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
