import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { User } from 'firebase/auth';
import {
  ensureAnonymousSignedIn,
  hasPendingAuthRedirect,
  resolveAuthRedirectOnce,
  signInWithGoogle as libSignInGoogle,
  signInWithGitHub as libSignInGitHub,
  signInWithEmailPassword,
  signUpWithEmailPassword,
  sendPasswordReset,
  resendVerificationEmail,
  signOutFirebase,
  subscribeAuthState,
  waitForAuthReady
} from '../lib/firebase';
import type { AuthUserState } from '../types';

interface AuthContextValue {
  user: AuthUserState | null;
  authReady: boolean;
  redirectPending: boolean;
  redirectError: string | null;
  clearRedirectError: () => void;
  ensureAnonymous: () => Promise<AuthUserState | null>;
  signInGoogle: () => Promise<AuthUserState | null>;
  signInGitHub: () => Promise<AuthUserState | null>;
  signInEmail: (email: string, pass: string, isSignUp: boolean) => Promise<AuthUserState>;
  resetPassword: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function toAuthState(user: User | null): AuthUserState | null {
  if (!user) return null;
  const providerData = user.providerData?.[0];
  const provider = user.isAnonymous
    ? 'anonymous'
    : providerData?.providerId || 'password';
  return {
    uid: user.uid,
    email: user.email,
    emailVerified: user.emailVerified,
    isAnonymous: user.isAnonymous,
    provider
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUserState | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [redirectPending, setRedirectPending] = useState<boolean>(() => hasPendingAuthRedirect());
  const [redirectError, setRedirectError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};

    const initAuth = async () => {
      const redirectRes = await resolveAuthRedirectOnce();
      if (!active) return;

      if (redirectRes.error) {
        setRedirectError(redirectRes.error);
      }

      const initial = redirectRes.user ?? (await waitForAuthReady());
      if (!active) return;

      setUser(toAuthState(initial));
      setRedirectPending(false);
      setAuthReady(true);

      unsubscribe = subscribeAuthState((nextUser) => {
        if (!active) return;
        setUser(toAuthState(nextUser));
      });
    };

    void initAuth();

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const clearRedirectError = useCallback(() => {
    setRedirectError(null);
  }, []);

  const ensureAnonymous = useCallback(async () => {
    const signed = await ensureAnonymousSignedIn();
    const mapped = toAuthState(signed);
    setUser(mapped);
    return mapped;
  }, []);

  const signInGoogle = useCallback(async () => {
    setRedirectError(null);
    const signed = await libSignInGoogle();
    if (!signed) {
      setRedirectPending(true);
      return null;
    }
    const mapped = toAuthState(signed);
    if (!mapped) throw new Error('Gagal masuk dengan Google.');
    setUser(mapped);
    return mapped;
  }, []);

  const signInGitHub = useCallback(async () => {
    setRedirectError(null);
    const signed = await libSignInGitHub();
    if (!signed) {
      setRedirectPending(true);
      return null;
    }
    const mapped = toAuthState(signed);
    if (!mapped) throw new Error('Gagal masuk dengan GitHub.');
    setUser(mapped);
    return mapped;
  }, []);

  const signInEmail = useCallback(async (email: string, pass: string, isSignUp: boolean) => {
    setRedirectError(null);
    const signed = isSignUp
      ? await signUpWithEmailPassword(email, pass)
      : await signInWithEmailPassword(email, pass);
    const mapped = toAuthState(signed);
    if (!mapped) throw new Error('Gagal autentikasi email.');
    setUser(mapped);
    return mapped;
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordReset(email);
  }, []);

  const resendVerification = useCallback(async () => {
    await resendVerificationEmail();
  }, []);

  const signOut = useCallback(async () => {
    await signOutFirebase();
    setUser(null);
    try {
      window.localStorage.removeItem('promptin_user_cache');
      window.sessionStorage.removeItem('promptin_auth_redirect_pending');
    } catch {}
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        redirectPending,
        redirectError,
        clearRedirectError,
        ensureAnonymous,
        signInGoogle,
        signInGitHub,
        signInEmail,
        resetPassword,
        resendVerification,
        signOut
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
