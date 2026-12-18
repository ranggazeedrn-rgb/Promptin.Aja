import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { User } from 'firebase/auth';
import {
  ensureAnonymousSignedIn,
  signInWithGoogle as libSignInGoogle,
  signInWithGitHub as libSignInGitHub,
  signInWithEmailPassword,
  signUpWithEmailPassword,
  sendPasswordReset,
  signOutFirebase,
  subscribeAuthState,
  waitForAuthReady
} from '../lib/firebase';
import type { AuthUserState } from '../types';

interface AuthContextValue {
  user: AuthUserState | null;
  authReady: boolean;
  ensureAnonymous: () => Promise<AuthUserState | null>;
  signInGoogle: () => Promise<AuthUserState>;
  signInGitHub: () => Promise<AuthUserState>;
  signInEmail: (email: string, pass: string, isSignUp: boolean) => Promise<AuthUserState>;
  resetPassword: (email: string) => Promise<void>;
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

  useEffect(() => {
    let active = true;
    void waitForAuthReady().then((initial) => {
      if (!active) return;
      setUser(toAuthState(initial));
      setAuthReady(true);
    });
    const unsubscribe = subscribeAuthState((nextUser) => {
      if (!active) return;
      setUser(toAuthState(nextUser));
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const ensureAnonymous = useCallback(async () => {
    const signed = await ensureAnonymousSignedIn();
    const mapped = toAuthState(signed);
    setUser(mapped);
    return mapped;
  }, []);

  const signInGoogle = useCallback(async () => {
    const signed = await libSignInGoogle();
    const mapped = toAuthState(signed);
    if (!mapped) throw new Error('Gagal masuk dengan Google.');
    setUser(mapped);
    return mapped;
  }, []);

  const signInGitHub = useCallback(async () => {
    const signed = await libSignInGitHub();
    const mapped = toAuthState(signed);
    if (!mapped) throw new Error('Gagal masuk dengan GitHub.');
    setUser(mapped);
    return mapped;
  }, []);

  const signInEmail = useCallback(async (email: string, pass: string, isSignUp: boolean) => {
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

  const signOut = useCallback(async () => {
    await signOutFirebase();
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        ensureAnonymous,
        signInGoogle,
        signInGitHub,
        signInEmail,
        resetPassword,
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
