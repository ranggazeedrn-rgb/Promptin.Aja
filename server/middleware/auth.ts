import type { NextFunction, Request, Response } from 'express';
import { verifyFirebaseBearerToken } from '../lib/firebase-auth.js';
import type { AuthUser } from '../types.js';

export interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  return token.length > 0 ? token : null;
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

export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Autentikasi diperlukan.' });
    return;
  }
  if (!req.authUser.isAdmin) {
    res.status(403).json({
      error: 'Akses ditolak. Akun ini tidak terdaftar sebagai admin.'
    });
    return;
  }
  next();
}
