import type { NextFunction, Request, Response } from 'express';
import { getAdminFirestore, verifyFirebaseBearerToken } from '../lib/firebase-auth.js';
import { readStore } from '../lib/store.js';
import type { AiSlotRecord, AuthUser } from '../types.js';

export interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  return token.length > 0 ? token : null;
}

export async function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerToken(req);
  if (token) {
    try {
      req.authUser = await verifyFirebaseBearerToken(token);
    } catch {
      // Ignore invalid token on optional endpoints
    }
  }
  next();
}

export function isVerifiedAdmin(authUser?: AuthUser): boolean {
  return Boolean(
    authUser &&
      authUser.isAdmin === true &&
      authUser.emailVerified === true &&
      !authUser.isAnonymous &&
      typeof authUser.email === 'string' &&
      authUser.email.trim().length > 0
  );
}

export async function isUserPro(authUser?: AuthUser): Promise<boolean> {
  if (!authUser) return false;
  if (isVerifiedAdmin(authUser)) return true;
  const db = getAdminFirestore();
  if (!db) return false;
  try {
    const userDoc = await db.collection('users').doc(authUser.uid).get();
    if (userDoc.exists) {
      const data = userDoc.data();
      const flaggedPro = data?.isPro === true || data?.tier === 'pro' || data?.plan === 'pro';
      if (flaggedPro) {
        if (typeof data?.proExpiresAt === 'string' && data.proExpiresAt.trim()) {
          const expMs = new Date(data.proExpiresAt).getTime();
          if (Number.isFinite(expMs) && expMs <= Date.now()) {
            return false;
          }
        }
        return true;
      }
    }
  } catch (err) {
    console.warn('[isUserPro check error]', err);
  }
  return false;
}

export async function assertSlotAccess(
  slotId: unknown,
  authUser?: AuthUser
): Promise<{ slot: AiSlotRecord | null; error?: string }> {
  if (!slotId || typeof slotId !== 'string') {
    return { slot: null };
  }
  const store = await readStore();
  const slot = (store.aiSlots || []).find((s) => s.id === slotId);
  if (!slot) {
    return { slot: null };
  }
  if (slot.tier === 'pro') {
    const pro = await isUserPro(authUser);
    if (!pro) {
      return {
        slot,
        error: 'Model ini khusus pengguna Pro. Silakan upgrade paket untuk menggunakannya.'
      };
    }
  }
  return { slot };
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      error: 'Sesi autentikasi diperlukan. Muat ulang halaman untuk melanjutkan.'
    });
    return;
  }

  try {
    const authUser = await verifyFirebaseBearerToken(token);
    req.authUser = authUser;
    next();
  } catch {
    res.status(401).json({
      error: 'Sesi tidak valid atau sudah kedaluwarsa. Muat ulang halaman dan coba lagi.'
    });
  }
}

export function requireNonAnonymousAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Autentikasi diperlukan.' });
    return;
  }
  if (req.authUser.isAnonymous) {
    res.status(403).json({
      error: 'Silakan login dengan akun Google, GitHub, atau Email untuk menggunakan Harness Bridge.'
    });
    return;
  }
  next();
}

export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Autentikasi diperlukan.' });
    return;
  }
  if (!isVerifiedAdmin(req.authUser)) {
    res.status(403).json({
      error: 'Akses ditolak. Akun ini tidak terdaftar sebagai admin atau email belum terverifikasi.'
    });
    return;
  }
  next();
}
