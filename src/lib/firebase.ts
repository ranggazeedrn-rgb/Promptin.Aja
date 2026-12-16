import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signOut,
  type Auth,
  type User
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  type Firestore
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  authInfo: {
    userId: string | null;
    email: string | null;
    emailVerified: boolean | null;
    isAnonymous: boolean | null;
    tenantId: string | null;
    providerInfo: Array<{ providerId: string; email: string | null }>;
  };
  operationType: OperationType;
  path: string;
}

const isConfigured =
  Boolean(firebaseConfig.projectId) &&
  firebaseConfig.projectId !== 'remixed-project-id' &&
  Boolean(firebaseConfig.apiKey);

const app: FirebaseApp | null = isConfigured ? initializeApp(firebaseConfig) : null;
export const auth: Auth | null = app ? getAuth(app) : null;
export const db: Firestore | null = app
  ? firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId !== '(default)'
    ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
    : getFirestore(app)
  : null;

const googleProvider = new GoogleAuthProvider();

let connectionTested = false;

export async function testFirestoreConnectionOnce(): Promise<void> {
  if (!db || connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore sedang offline atau konfigurasi Firebase perlu diperiksa.');
    }
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string
): never {
  const user = auth?.currentUser ?? null;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: user?.uid ?? null,
      email: user?.email ?? null,
      emailVerified: user?.emailVerified ?? null,
      isAnonymous: user?.isAnonymous ?? null,
      tenantId: user?.tenantId ?? null,
      providerInfo:
        user?.providerData.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email
        })) ?? []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error('Gagal mengakses data PRD. Coba lagi sebentar.');
}

let initialAuthPromise: Promise<User | null> | null = null;

export function waitForAuthReady(): Promise<User | null> {
  if (!auth) return Promise.resolve(null);
  if (!initialAuthPromise) {
    initialAuthPromise = new Promise<User | null>((resolve) => {
      const unsubscribe = onAuthStateChanged(auth, (user) => {
        unsubscribe();
        resolve(user);
      });
    });
  }
  return initialAuthPromise;
}

export function subscribeAuthState(callback: (user: User | null) => void): () => void {
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

export async function ensureAnonymousSignedIn(): Promise<User | null> {
  await waitForAuthReady();
  if (!auth) return null;
  if (auth.currentUser) return auth.currentUser;
  try {
    const cred = await signInAnonymously(auth);
    return cred.user;
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
    if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
      throw new Error('Anonymous Auth belum diaktifkan di Firebase Console.');
    }
    throw error instanceof Error ? error : new Error('Gagal memulai sesi anonim.');
  }
}

export async function getFirebaseIdToken(options?: {
  allowAnonymous?: boolean;
  forceRefresh?: boolean;
}): Promise<string | null> {
  await waitForAuthReady();
  if (!auth) return null;
  let user = auth.currentUser;
  if (!user && options?.allowAnonymous !== false) {
    user = await ensureAnonymousSignedIn();
  }
  if (!user) return null;
  return user.getIdToken(Boolean(options?.forceRefresh));
}

export async function signInAdminWithGoogle(): Promise<User> {
  await waitForAuthReady();
  if (!auth) throw new Error('Firebase Auth belum terkonfigurasi.');
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutFirebase(): Promise<void> {
  await waitForAuthReady();
  if (!auth) return;
  await signOut(auth);
}
