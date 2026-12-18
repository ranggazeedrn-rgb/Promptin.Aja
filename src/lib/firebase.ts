import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  GithubAuthProvider,
  OAuthProvider,
  EmailAuthProvider,
  onAuthStateChanged,
  signInAnonymously,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  linkWithPopup,
  linkWithRedirect,
  linkWithCredential,
  signOut,
  type Auth,
  type AuthProvider as FirebaseAuthProvider,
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

const AUTH_REDIRECT_PENDING_KEY = 'promptin_auth_redirect_pending';

export interface AuthRedirectResultState {
  user: User | null;
  error: string | null;
  wasPending: boolean;
}

export function isMobileBrowser(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua)) {
    return true;
  }
  try {
    if (window.matchMedia?.('(pointer: coarse)')?.matches && window.innerWidth <= 900) {
      return true;
    }
  } catch {
    // Ignore matchMedia failure
  }
  return false;
}

export function hasPendingAuthRedirect(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(AUTH_REDIRECT_PENDING_KEY) === '1';
  } catch {
    return false;
  }
}

function setPendingAuthRedirectFlag(pending: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (pending) {
      window.sessionStorage.setItem(AUTH_REDIRECT_PENDING_KEY, '1');
    } else {
      window.sessionStorage.removeItem(AUTH_REDIRECT_PENDING_KEY);
    }
  } catch {
    // Ignore restricted storage
  }
}

let initialAuthPromise: Promise<User | null> | null = null;
let redirectResolutionPromise: Promise<AuthRedirectResultState> | null = null;

function extractFirebaseErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && error.code) {
    return String(error.code);
  }
  return '';
}

function formatErrorWithCode(message: string, code: string): string {
  if (!code || message.includes(code)) return message;
  return `${message} (${code})`;
}

export function resolveAuthRedirectOnce(): Promise<AuthRedirectResultState> {
  const wasPending = hasPendingAuthRedirect();
  if (!auth) {
    setPendingAuthRedirectFlag(false);
    return Promise.resolve({ user: null, error: null, wasPending });
  }

  if (!redirectResolutionPromise) {
    redirectResolutionPromise = (async (): Promise<AuthRedirectResultState> => {
      try {
        const result = await getRedirectResult(auth);
        return {
          user: result?.user ?? null,
          error: null,
          wasPending
        };
      } catch (error: unknown) {
        const code = extractFirebaseErrorCode(error);
        if (
          code === 'auth/credential-already-in-use' ||
          code === 'auth/email-already-in-use'
        ) {
          const credential =
            GoogleAuthProvider.credentialFromError(error as Parameters<typeof GoogleAuthProvider.credentialFromError>[0]) ||
            GithubAuthProvider.credentialFromError(error as Parameters<typeof GithubAuthProvider.credentialFromError>[0]) ||
            OAuthProvider.credentialFromError(error as Parameters<typeof OAuthProvider.credentialFromError>[0]);
          if (credential) {
            try {
              const signed = await signInWithCredential(auth, credential);
              return {
                user: signed.user,
                error: null,
                wasPending
              };
            } catch (credErr) {
              return {
                user: null,
                error: translateAuthError(credErr).message,
                wasPending
              };
            }
          }
        }

        return {
          user: null,
          error: translateAuthError(error).message,
          wasPending
        };
      } finally {
        setPendingAuthRedirectFlag(false);
      }
    })();
  }

  return redirectResolutionPromise;
}

export function waitForAuthReady(): Promise<User | null> {
  if (!auth) return Promise.resolve(null);
  if (!initialAuthPromise) {
    initialAuthPromise = resolveAuthRedirectOnce().then(
      (redirectState) =>
        new Promise<User | null>((resolve) => {
          const unsubscribe = onAuthStateChanged(auth, (user) => {
            unsubscribe();
            resolve(redirectState.user ?? user);
          });
        })
    );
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
  const existing = await waitForAuthReady();
  if (!auth) return null;
  if (existing) return existing;
  if (auth.currentUser) return auth.currentUser;
  try {
    const cred = await signInAnonymously(auth);
    return cred.user;
  } catch (error) {
    const code = extractFirebaseErrorCode(error);
    if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
      throw new Error(`Anonymous Auth belum diaktifkan di Firebase Console. (${code})`);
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
  const code = extractFirebaseErrorCode(error);
  let msg = error instanceof Error ? error.message : 'Terjadi kesalahan autentikasi.';
  if (code.includes('popup-closed-by-user') || code.includes('cancelled-popup-request')) {
    msg = 'Proses masuk dibatalkan atau jendela masuk ditutup.';
  } else if (code.includes('popup-blocked')) {
    msg = 'Pop-up diblokir browser. Mengalihkan ke halaman masuk…';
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
    msg = 'Akun sudah terdaftar dengan email ini. Silakan beralih ke tab Masuk.';
  } else if (code.includes('account-exists-with-different-credential')) {
    msg = 'Email akun ini sudah terdaftar dengan metode login lain (mis. Google atau Email).';
  } else if (code.includes('weak-password')) {
    msg = 'Password terlalu lemah. Gunakan minimal 6 karakter.';
  } else if (code.includes('operation-not-allowed')) {
    msg = 'Metode login ini belum diaktifkan di Firebase Console.';
  } else if (code.includes('too-many-requests')) {
    msg = 'Terlalu banyak percobaan masuk. Coba beberapa saat lagi.';
  } else if (code.includes('unauthorized-domain')) {
    msg = 'Domain aplikasi belum diizinkan di Firebase Console.';
  } else if (code.includes('network-request-failed')) {
    msg = 'Koneksi jaringan gagal. Periksa internet Anda.';
  } else if (code.startsWith('auth/')) {
    msg = 'Gagal menyelesaikan proses autentikasi.';
  }
  return new Error(formatErrorWithCode(msg, code));
}

function isPopupFallbackCode(code: string): boolean {
  return (
    code === 'auth/popup-blocked' ||
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request'
  );
}

async function beginOAuthRedirect(
  provider: FirebaseAuthProvider,
  currentUser: User | null
): Promise<null> {
  if (!auth) throw new Error('Firebase Auth belum terkonfigurasi.');
  setPendingAuthRedirectFlag(true);
  try {
    if (currentUser && currentUser.isAnonymous) {
      await linkWithRedirect(currentUser, provider);
    } else {
      await signInWithRedirect(auth, provider);
    }
    return null;
  } catch (error) {
    setPendingAuthRedirectFlag(false);
    throw translateAuthError(error);
  }
}

async function authenticateWithOAuthProvider(provider: FirebaseAuthProvider): Promise<User | null> {
  await waitForAuthReady();
  if (!auth) throw new Error('Firebase Auth belum terkonfigurasi.');
  const currentUser = auth.currentUser;

  if (isMobileBrowser()) {
    return beginOAuthRedirect(provider, currentUser);
  }

  if (currentUser && currentUser.isAnonymous) {
    try {
      const result = await linkWithPopup(currentUser, provider);
      return result.user;
    } catch (error: unknown) {
      const code = extractFirebaseErrorCode(error);
      if (isPopupFallbackCode(code)) {
        return beginOAuthRedirect(provider, currentUser);
      }
      if (
        code === 'auth/credential-already-in-use' ||
        code === 'auth/email-already-in-use'
      ) {
        const credential =
          GoogleAuthProvider.credentialFromError(error as Parameters<typeof GoogleAuthProvider.credentialFromError>[0]) ||
          GithubAuthProvider.credentialFromError(error as Parameters<typeof GithubAuthProvider.credentialFromError>[0]) ||
          OAuthProvider.credentialFromError(error as Parameters<typeof OAuthProvider.credentialFromError>[0]);
        if (credential) {
          const signed = await signInWithCredential(auth, credential);
          return signed.user;
        }
        try {
          const cred = await signInWithPopup(auth, provider);
          return cred.user;
        } catch (popupErr) {
          const popupCode = extractFirebaseErrorCode(popupErr);
          if (isPopupFallbackCode(popupCode)) {
            return beginOAuthRedirect(provider, null);
          }
          throw translateAuthError(popupErr);
        }
      }
      throw translateAuthError(error);
    }
  } else {
    try {
      const cred = await signInWithPopup(auth, provider);
      return cred.user;
    } catch (error) {
      const code = extractFirebaseErrorCode(error);
      if (isPopupFallbackCode(code)) {
        return beginOAuthRedirect(provider, null);
      }
      throw translateAuthError(error);
    }
  }
}

export async function signInWithGoogle(): Promise<User | null> {
  return authenticateWithOAuthProvider(googleProvider);
}

export async function signInWithGitHub(): Promise<User | null> {
  return authenticateWithOAuthProvider(githubProvider);
}

export async function linkWithGoogle(): Promise<User | null> {
  return authenticateWithOAuthProvider(googleProvider);
}

export async function linkWithGitHub(): Promise<User | null> {
  return authenticateWithOAuthProvider(githubProvider);
}

export async function signInWithEmailPassword(
  email: string,
  pass: string
): Promise<User> {
  await waitForAuthReady();
  if (!auth) throw new Error('Firebase Auth belum terkonfigurasi.');
  const cleanEmail = email.trim();
  if (!cleanEmail || !pass) {
    throw new Error('Email dan password wajib diisi.');
  }
  const currentUser = auth.currentUser;
  if (currentUser && currentUser.isAnonymous) {
    try {
      const credential = EmailAuthProvider.credential(cleanEmail, pass);
      const result = await linkWithCredential(currentUser, credential);
      return result.user;
    } catch (error: any) {
      const code = error?.code || '';
      if (
        code === 'auth/credential-already-in-use' ||
        code === 'auth/email-already-in-use'
      ) {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, pass);
        return cred.user;
      }
      throw translateAuthError(error);
    }
  } else {
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, pass);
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
  const cleanEmail = email.trim();
  if (!cleanEmail || !pass || pass.length < 6) {
    throw new Error('Email wajib diisi dan password minimal 6 karakter.');
  }
  const currentUser = auth.currentUser;
  let user: User;
  if (currentUser && currentUser.isAnonymous) {
    try {
      const credential = EmailAuthProvider.credential(cleanEmail, pass);
      const result = await linkWithCredential(currentUser, credential);
      user = result.user;
    } catch (error: any) {
      const code = error?.code || '';
      if (
        code === 'auth/credential-already-in-use' ||
        code === 'auth/email-already-in-use'
      ) {
        throw new Error('Akun sudah terdaftar dengan email ini. Silakan beralih ke tab Masuk. (auth/email-already-in-use)');
      }
      throw translateAuthError(error);
    }
  } else {
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, pass);
      user = cred.user;
    } catch (error) {
      throw translateAuthError(error);
    }
  }

  try {
    if (user && !user.emailVerified) {
      await sendEmailVerification(user);
    }
  } catch (verErr) {
    console.warn('Gagal mengirim email verifikasi:', verErr);
  }

  return user;
}

export async function sendPasswordReset(email: string): Promise<void> {
  await waitForAuthReady();
  if (!auth) throw new Error('Firebase Auth belum terkonfigurasi.');
  const cleanEmail = email.trim();
  if (!cleanEmail) {
    throw new Error('Email wajib diisi.');
  }
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
  } catch (error) {
    throw translateAuthError(error);
  }
}

export async function resendVerificationEmail(): Promise<void> {
  await waitForAuthReady();
  if (!auth) throw new Error('Firebase Auth belum terkonfigurasi.');
  const user = auth.currentUser;
  if (!user) throw new Error('Tidak ada pengguna yang sedang masuk.');
  if (user.emailVerified) throw new Error('Email Anda sudah terverifikasi.');
  try {
    await sendEmailVerification(user);
  } catch (error) {
    throw translateAuthError(error);
  }
}

export async function signInAdminWithGoogle(): Promise<User | null> {
  return signInWithGoogle();
}

export async function signOutFirebase(): Promise<void> {
  await waitForAuthReady();
  if (!auth) return;
  await signOut(auth);
  await ensureAnonymousSignedIn();
}

