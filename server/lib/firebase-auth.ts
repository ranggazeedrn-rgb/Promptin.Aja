import { cert, getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { config } from '../config.js';
import type { AuthUser } from '../types.js';

let cachedFirestore: Firestore | null = null;
let testFirestoreOverride: Firestore | null = null;

export function setAdminFirestoreForTest(db: Firestore | null): void {
  testFirestoreOverride = db;
}

export function getAdminApp(): App {
  if (getApps().length > 0) {
    return getApp();
  }
  if (config.firebaseServiceAccount) {
    return initializeApp({
      credential: cert(config.firebaseServiceAccount),
      projectId: config.firebaseProjectId || config.firebaseServiceAccount.projectId
    });
  }
  if (!config.firebaseProjectId) {
    throw new Error('FIREBASE_PROJECT_ID is not configured');
  }
  return initializeApp({
    projectId: config.firebaseProjectId
  });
}

export function isFirestoreStorageConfigured(): boolean {
  return Boolean(testFirestoreOverride || config.firebaseServiceAccount);
}

export function getAdminFirestore(): Firestore | null {
  if (testFirestoreOverride) {
    return testFirestoreOverride;
  }
  if (!config.firebaseServiceAccount) {
    return null;
  }
  if (cachedFirestore) {
    return cachedFirestore;
  }
  const app = getAdminApp();
  const dbId = config.firebaseDatabaseId;
  cachedFirestore =
    dbId && dbId !== '(default)' ? getFirestore(app, dbId) : getFirestore(app);
  return cachedFirestore;
}

export async function verifyFirebaseBearerToken(token: string): Promise<AuthUser> {
  const app = getAdminApp();
  const decoded: DecodedIdToken = await getAuth(app).verifyIdToken(token);
  const email =
    typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : null;
  const emailVerified = decoded.email_verified === true;
  const signInProvider =
    typeof decoded.firebase?.sign_in_provider === 'string'
      ? decoded.firebase.sign_in_provider
      : 'anonymous';
  const isAnonymous =
    signInProvider === 'anonymous' ||
    (signInProvider !== 'google.com' &&
      signInProvider !== 'github.com' &&
      signInProvider !== 'password');
  const isAdmin = Boolean(
    email && emailVerified && !isAnonymous && config.adminEmails.has(email)
  );

  return {
    uid: decoded.uid,
    email,
    emailVerified,
    isAnonymous,
    isAdmin,
    provider: signInProvider
  };
}
