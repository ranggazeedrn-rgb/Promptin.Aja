import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode
} from 'react';
import { clampInt, todayKey } from '../lib/formatters';
import {
  loadPrdsFromStorage,
  mergePrdDocuments,
  savePrdsToStorage
} from '../lib/chat-storage';
import { DRAFT_STORAGE_KEY, PROJECT_TYPES } from '../lib/project-data';
import { fetchHealth, fetchQuota } from '../services/api';
import { deletePrdFromFirestore, loadPrdsFromFirestore } from '../services/firestore';
import type {
  ClarifyQuestion,
  DraftState,
  GatewayHealth,
  PrdDocument,
  ProjectTypeId,
  QuotaStatus
} from '../types';
import { useAuth } from './useAuth';

interface PrdStoreContextValue {
  prds: PrdDocument[];
  prdsLoaded: boolean;
  prdsLoading: boolean;
  prdsError: string | null;
  draft: DraftState | null;
  quota: QuotaStatus;
  health: GatewayHealth;
  healthStatusText: string;
  findPrd: (id: string) => PrdDocument | null;
  upsertPrd: (prd: PrdDocument) => void;
  removePrd: (id: string) => Promise<void>;
  createDraft: (
    idea: string,
    projectType: ProjectTypeId,
    questions?: ClarifyQuestion[] | null,
    techStack?: string
  ) => DraftState;
  setDraft: (draft: DraftState) => void;
  clearDraft: () => void;
  setQuotaFromServer: (quota: QuotaStatus) => void;
  syncHealth: () => Promise<void>;
  syncQuota: () => Promise<void>;
  syncPrds: () => Promise<PrdDocument[]>;
}

const DEFAULT_QUOTA: QuotaStatus = {
  date: todayKey(),
  used: 0,
  limit: 5,
  baseLimit: 5,
  bonusLimit: 0,
  remaining: 5,
  resetAt: '00.00 WIB'
};

const DEFAULT_HEALTH: GatewayHealth = {
  active: true,
  providerCount: 0,
  readyCount: 0,
  mode: 'unknown'
};

const PrdStoreContext = createContext<PrdStoreContextValue | null>(null);

function sanitizeProjectType(value: unknown): ProjectTypeId {
  if (typeof value === 'string' && value in PROJECT_TYPES) {
    return value as ProjectTypeId;
  }
  return 'web-crud';
}

function readDraftFromStorage(): DraftState | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DraftState> | null;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.idea !== 'string') return null;
    return {
      idea: parsed.idea,
      projectType: sanitizeProjectType(parsed.projectType),
      questions: Array.isArray(parsed.questions) ? parsed.questions : null,
      answers: parsed.answers && typeof parsed.answers === 'object' ? parsed.answers : {},
      skipped: parsed.skipped && typeof parsed.skipped === 'object' ? parsed.skipped : {},
      index: clampInt(parsed.index, 0, 7, 0),
      startedAt: typeof parsed.startedAt === 'string' ? parsed.startedAt : new Date().toISOString()
    };
  } catch {
    return null;
  }
}

function writeDraftToStorage(draft: DraftState | null): void {
  try {
    if (draft) {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } else {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    }
  } catch {
    // Ignore restricted browser storage
  }
}

export function PrdStoreProvider({ children }: { children: ReactNode }) {
  const { user, authReady, ensureAnonymous } = useAuth();
  const [prds, setPrds] = useState<PrdDocument[]>(() => loadPrdsFromStorage());
  const [prdsLoaded, setPrdsLoaded] = useState(() => loadPrdsFromStorage().length > 0);
  const [prdsLoading, setPrdsLoading] = useState(false);
  const [prdsError, setPrdsError] = useState<string | null>(null);
  const [draft, setDraftState] = useState<DraftState | null>(() => readDraftFromStorage());
  const [quota, setQuota] = useState<QuotaStatus>(DEFAULT_QUOTA);
  const [health, setHealth] = useState<GatewayHealth>(DEFAULT_HEALTH);
  const [healthStatusText, setHealthStatusText] = useState('Layanan AI Aktif');

  const setQuotaFromServer = useCallback((next: QuotaStatus) => {
    if (!next || typeof next !== 'object') return;
    const limit = clampInt(next.limit, 1, 100, 5);
    const used = clampInt(next.used, 0, 100000, 0);
    const remaining = clampInt(next.remaining, 0, 100000, Math.max(0, limit - used));
    const baseLimit = next.baseLimit !== undefined ? clampInt(next.baseLimit, 1, 100, 5) : 5;
    const bonusLimit = next.bonusLimit !== undefined ? clampInt(next.bonusLimit, 0, 50, 0) : 0;
    setQuota({
      date: String(next.date || todayKey()),
      used,
      limit,
      baseLimit,
      bonusLimit,
      remaining,
      resetAt: String(next.resetAt || '00.00 WIB'),
      isAuthenticated: next.isAuthenticated,
      provider: next.provider
    });
  }, []);

  const syncHealth = useCallback(async () => {
    try {
      const res = await fetchHealth();
      if (res?.gateway) {
        setHealth(res.gateway);
        setHealthStatusText(res.status || 'Layanan AI Aktif');
      }
    } catch {
      // Keep optimistic fallback when server health check is unreachable
    }
  }, []);

  const syncQuota = useCallback(async () => {
    try {
      const res = await fetchQuota();
      if (res?.quota) {
        setQuotaFromServer(res.quota);
      }
    } catch {
      // Ignore if anonymous auth is not active yet
    }
  }, [setQuotaFromServer]);

  const syncPrds = useCallback(async (): Promise<PrdDocument[]> => {
    const localSnapshot = loadPrdsFromStorage();
    setPrdsLoading(true);
    setPrdsError(null);
    try {
      const cloudList = await loadPrdsFromFirestore();
      const merged = mergePrdDocuments(cloudList, localSnapshot);
      setPrds(merged);
      savePrdsToStorage(merged);
      setPrdsLoaded(true);
      return merged;
    } catch (error) {
      if (localSnapshot.length > 0) {
        setPrds(localSnapshot);
        setPrdsLoaded(true);
        return localSnapshot;
      }
      setPrdsError(error instanceof Error ? error.message : 'Gagal memuat riwayat PRD.');
      return [];
    } finally {
      setPrdsLoading(false);
    }
  }, []);

  useEffect(() => {
    void syncHealth();
  }, [syncHealth]);

  useEffect(() => {
    if (!authReady) return;
    if (user) {
      void syncQuota();
      void syncPrds();
      return;
    }

    // Ensure guest/anonymous session initializes automatically when available,
    // while keeping any locally cached PRDs immediately accessible.
    const localCached = loadPrdsFromStorage();
    if (localCached.length > 0) {
      setPrds(localCached);
      setPrdsLoaded(true);
    }
    void ensureAnonymous().catch(() => {
      setPrdsLoaded(true);
    });
  }, [authReady, user, ensureAnonymous, syncQuota, syncPrds]);

  const findPrd = useCallback(
    (id: string): PrdDocument | null => {
      return prds.find((item) => item.id === id) ?? null;
    },
    [prds]
  );

  const upsertPrd = useCallback((prd: PrdDocument) => {
    setPrds((prev) => {
      const idx = prev.findIndex((item) => item.id === prd.id);
      const next = idx === -1 ? [prd, ...prev] : prev.map((item, i) => (i === idx ? prd : item));
      savePrdsToStorage(next);
      return next;
    });
  }, []);

  const removePrd = useCallback(async (id: string) => {
    if (!id || id === 'sample') return;
    await deletePrdFromFirestore(id);
    setPrds((prev) => {
      const next = prev.filter((item) => item.id !== id);
      savePrdsToStorage(next);
      return next;
    });
  }, []);

  const createDraft = useCallback(
    (
      idea: string,
      projectType: ProjectTypeId,
      questions?: ClarifyQuestion[] | null,
      techStack?: string
    ): DraftState => {
      const cleanedStack =
        typeof techStack === 'string'
          ? techStack.replace(/\s+/g, ' ').trim().slice(0, 240)
          : '';
      return {
        idea: idea.trim(),
        projectType: sanitizeProjectType(projectType),
        ...(cleanedStack ? { techStack: cleanedStack } : {}),
        questions: Array.isArray(questions) && questions.length ? questions : null,
        answers: {},
        skipped: {},
        index: 0,
        startedAt: new Date().toISOString()
      };
    },
    []
  );

  const setDraft = useCallback((nextDraft: DraftState) => {
    setDraftState(nextDraft);
    writeDraftToStorage(nextDraft);
  }, []);

  const clearDraft = useCallback(() => {
    setDraftState(null);
    writeDraftToStorage(null);
  }, []);

  return (
    <PrdStoreContext.Provider
      value={{
        prds,
        prdsLoaded,
        prdsLoading,
        prdsError,
        draft,
        quota,
        health,
        healthStatusText,
        findPrd,
        upsertPrd,
        removePrd,
        createDraft,
        setDraft,
        clearDraft,
        setQuotaFromServer,
        syncHealth,
        syncQuota,
        syncPrds
      }}
    >
      {children}
    </PrdStoreContext.Provider>
  );
}

export function usePrdStore(): PrdStoreContextValue {
  const ctx = useContext(PrdStoreContext);
  if (!ctx) throw new Error('usePrdStore must be used inside PrdStoreProvider');
  return ctx;
}
