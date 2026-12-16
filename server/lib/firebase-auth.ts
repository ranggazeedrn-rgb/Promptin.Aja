import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { config } from '../config.js';
import type { AuthUser } from '../types.js';

function getAdminApp(): App {
  if (getApps().length > 0) {
    return getApp();
  }
  if (!config.firebaseProjectId) {
    throw new Error('FIREBASE_PROJECT_ID is not configured');
  }
  return initializeApp({
    projectId: config.firebaseProjectId
  });
}

export async function verifyFirebaseBearerToken(token: string): Promise<AuthUser> {
  const app = getAdminApp();
  const decoded: DecodedIdToken = await getAuth(app).verifyIdToken(token);
  const email = typeof decoded.email === 'string' ? decoded.email.toLowerCase() : null;
  const emailVerified = decoded.email_verified === true;
  const signInProvider = decoded.firebase?.sign_in_provider;
  const isAnonymous = signInProvider === 'anonymous' || !email;
  const isAdmin = Boolean(
    email &&
      emailVerified &&
      !isAnonymous &&
      config.adminEmails.has(email)
  );

  return {
    uid: decoded.uid,
    email,
    emailVerified,
    isAnonymous,
    isAdmin
  };
}
