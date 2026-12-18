import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  GithubAuthProvider,
  EmailAuthProvider,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  linkWithPopup,
  linkWithCredential,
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

const githubProvider = new GithubAuthProvider();

function translateAuthError(error: unknown): Error {
  const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
  let msg = error instanceof Error ? error.message : 'Terjadi kesalahan autentikasi.';
  if (code.includes('popup-closed-by-user') || code.includes('cancelled-popup-request')) {
    msg = 'Proses masuk dibatalkan atau popup ditutup.';
  } else if (
    code.includes('wrong-password') ||
    code.includes('invalid-credential') ||
    code.includes('user-not-found')
  ) {
    msg = 'Email atau password salah.';
  } else if (
    code.includes('email-already-in-use') ||
    code.includes('credential-already-in-use')
  ) {
    msg = 'Email sudah terdaftar. Silakan masuk.';
  } else if (code.includes('weak-password')) {
    msg = 'Password terlalu lemah. Gunakan minimal 6 karakter.';
  } else if (code.includes('operation-not-allowed')) {
    msg = 'Metode login ini belum diaktifkan di Firebase Console.';
  } else if (code.includes('network-request-failed')) {
    msg = 'Koneksi jaringan gagal. Periksa internet Anda.';
  }
  return new Error(msg);
}

export async function signInWithGoogle(): Promise<User> {
  await waitForAuthReady();
  if (!auth) throw new Error('Firebase Auth belum terkonfigurasi.');
  const currentUser = auth.currentUser;
  if (currentUser && currentUser.isAnonymous) {
    try {
      const result = await linkWithPopup(currentUser, googleProvider);
      return result.user;
    } catch (error: any) {
      const code = error?.code || '';
      if (
        code === 'auth/credential-already-in-use' ||
        code === 'auth/email-already-in-use'
      ) {
        const cred = await signInWithPopup(auth, googleProvider);
        return cred.user;
      }
      throw translateAuthError(error);
    }
  } else {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      return cred.user;
    } catch (error) {
      throw translateAuthError(error);
    }
  }
}

export async function signInWithGitHub(): Promise<User> {
  await waitForAuthReady();
  if (!auth) throw new Error('Firebase Auth belum terkonfigurasi.');
  const currentUser = auth.currentUser;
  if (currentUser && currentUser.isAnonymous) {
    try {
      const result = await linkWithPopup(currentUser, githubProvider);
      return result.user;
    } catch (error: any) {
      const code = error?.code || '';
      if (
        code === 'auth/credential-already-in-use' ||
        code === 'auth/email-already-in-use'
      ) {
        const cred = await signInWithPopup(auth, githubProvider);
        return cred.user;
      }
      throw translateAuthError(error);
    }
  } else {
    try {
      const cred = await signInWithPopup(auth, githubProvider);
      return cred.user;
    } catch (error) {
      throw translateAuthError(error);
    }
  }
}

export async function signInWithEmailPassword(
  email: string,
  pass: string
): Promise<User> {
  await waitForAuthReady();
  if (!auth) throw new Error('Firebase Auth belum terkonfigurasi.');
  const currentUser = auth.currentUser;
  if (currentUser && currentUser.isAnonymous) {
    try {
      const credential = EmailAuthProvider.credential(email, pass);
      const result = await linkWithCredential(currentUser, credential);
      return result.user;
    } catch (error: any) {
      const code = error?.code || '';
      if (
        code === 'auth/credential-already-in-use' ||
        code === 'auth/email-already-in-use'
      ) {
        const cred = await signInWithEmailAndPassword(auth, email, pass);
        return cred.user;
      }
      throw translateAuthError(error);
    }
  } else {
    try {
      const cred = await signInWithEmailAndPassword(auth, email, pass);
      return cred.user;
    } catch (error) {
      throw translateAuthError(error);
    }
  }
}

export async function signUpWithEmailPassword(
  email: string,
  pass: string
): Promise<User> {
  await waitForAuthReady();
  if (!auth) throw new Error('Firebase Auth belum terkonfigurasi.');
  const currentUser = auth.currentUser;
  if (currentUser && currentUser.isAnonymous) {
    try {
      const credential = EmailAuthProvider.credential(email, pass);
      const result = await linkWithCredential(currentUser, credential);
      return result.user;
    } catch (error: any) {
      const code = error?.code || '';
      if (
        code === 'auth/credential-already-in-use' ||
        code === 'auth/email-already-in-use'
      ) {
        const cred = await signInWithEmailAndPassword(auth, email, pass);
        return cred.user;
      }
      throw translateAuthError(error);
    }
  } else {
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, pass);
      return cred.user;
    } catch (error) {
      throw translateAuthError(error);
    }
  }
}

export async function sendPasswordReset(email: string): Promise<void> {
  await waitForAuthReady();
  if (!auth) throw new Error('Firebase Auth belum terkonfigurasi.');
  try {
    await sendPasswordResetEmail(auth, email);
  } catch (error) {
    throw translateAuthError(error);
  }
}

export async function signInAdminWithGoogle(): Promise<User> {
  return signInWithGoogle();
}

export async function signOutFirebase(): Promise<void> {
  await waitForAuthReady();
  if (!auth) return;
  await signOut(auth);
  await ensureAnonymousSignedIn();
}

