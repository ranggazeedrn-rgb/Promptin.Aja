import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react';
import { loadUserWorkspaceMode, saveUserWorkspaceMode } from '../services/firestore';
import type { WorkspaceMode } from '../types';
import { useAuth } from './useAuth';

const WORKSPACE_MODE_KEY = 'promptin_workspace_mode';

function readStoredMode(): WorkspaceMode {
  if (typeof window === 'undefined') return 'simple';
  try {
    const raw = window.localStorage.getItem(WORKSPACE_MODE_KEY);
    return raw === 'developer' ? 'developer' : 'simple';
  } catch {
    return 'simple';
  }
}

function writeStoredMode(mode: WorkspaceMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WORKSPACE_MODE_KEY, mode);
  } catch {
    // Ignore storage quota errors
  }
}

interface WorkspaceModeContextValue {
  mode: WorkspaceMode;
  isDeveloperMode: boolean;
  setMode: (next: WorkspaceMode) => void;
  toggleMode: () => void;
}

const WorkspaceModeContext = createContext<WorkspaceModeContextValue | null>(null);

export function WorkspaceModeProvider({ children }: { children: ReactNode }) {
  const { user, authReady } = useAuth();
  const [mode, setModeState] = useState<WorkspaceMode>(readStoredMode);
  const syncedUidRef = useRef<string | null>(null);
  const userToggledRef = useRef(false);

  const isPermanentUser = Boolean(user && !user.isAnonymous);

  useEffect(() => {
    if (!authReady || !isPermanentUser || !user?.uid) {
      if (!isPermanentUser) {
        syncedUidRef.current = null;
      }
      return;
    }

    if (syncedUidRef.current === user.uid) return;
    syncedUidRef.current = user.uid;

    let cancelled = false;
    void loadUserWorkspaceMode()
      .then((cloudMode) => {
        if (cancelled || !cloudMode || userToggledRef.current) return;
        setModeState(cloudMode);
        writeStoredMode(cloudMode);
      })
      .catch(() => {
        // Keep local preference if Firestore sync is temporarily unavailable
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, isPermanentUser, user?.uid]);

  const setMode = useCallback(
    (next: WorkspaceMode) => {
      const normalized: WorkspaceMode = next === 'developer' ? 'developer' : 'simple';
      userToggledRef.current = true;
      setModeState(normalized);
      writeStoredMode(normalized);
      if (isPermanentUser && user?.uid) {
        void saveUserWorkspaceMode(normalized).catch(() => {
          // Local preference remains active even if cloud write fails
        });
      }
    },
    [isPermanentUser, user?.uid]
  );

  const toggleMode = useCallback(() => {
    setMode(mode === 'developer' ? 'simple' : 'developer');
  }, [mode, setMode]);

  const value = useMemo<WorkspaceModeContextValue>(
    () => ({
      mode,
      isDeveloperMode: mode === 'developer',
      setMode,
      toggleMode
    }),
    [mode, setMode, toggleMode]
  );

  return (
    <WorkspaceModeContext.Provider value={value}>{children}</WorkspaceModeContext.Provider>
  );
}

export function useWorkspaceMode(): WorkspaceModeContextValue {
  const ctx = useContext(WorkspaceModeContext);
  if (!ctx) {
    throw new Error('useWorkspaceMode must be used inside WorkspaceModeProvider.');
  }
  return ctx;
}
