import {
  Activity,
  ArrowDown,
  ArrowUp,
  Database,
  GripVertical,
  HardDrive,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2
} from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AdminAnalytics, type AdminTrendMode } from '../components/AdminAnalytics';
import { AdminSkillsPanel } from '../components/AdminSkillsPanel';
import { AppFooter } from '../components/AppFooter';
import { AppTopline } from '../components/AppTopline';
import { ProcessingCard } from '../components/ProcessingCard';
import { ProviderDialog } from '../components/ProviderDialog';
import { StatePanel } from '../components/StatePanel';
import { useAuth } from '../hooks/useAuth';
import { usePrdStore } from '../hooks/usePrdStore';
import { useToast } from '../hooks/useToast';
import { formatClock, formatDate } from '../lib/formatters';
import {
  ApiError,
  createAdminProvider,
  deleteAdminProvider,
  fetchAdminAiSlots,
  fetchAdminLogs,
  fetchAdminProviders,
  fetchAdminSkills,
  reorderAdminProviders,
  testAdminProvider,
  updateAdminAiSlots,
  updateAdminDailyLimit,
  updateAdminProvider
} from '../services/api';
import type {
  AdminAiSlotRecord,
  ProviderDto,
  ProviderFormInput,
  QuotaOverviewDto,
  SkillDto,
  StorageMode,
  UsageLogDto
} from '../types';

type AdminTab = 'providers' | 'slots' | 'skills' | 'logs' | 'quota';
type LogStatusFilter = 'all' | 'ok' | 'err';

interface ProviderStatusBadge {
  key: 'active' | 'inactive' | 'exhausted';
  label: string;
  note: string;
}

interface ProviderTestBadge {
  ok: boolean;
  statusCode: number;
  latencyMs: number;
  message: string;
}

function getProviderStatus(provider: ProviderDto): ProviderStatusBadge {
  if (!provider.isActive) {
    return { key: 'inactive', label: 'Nonaktif', note: 'Dilewati saat fallback' };
  }
  if (Number(provider.cooldownUntil) > Date.now()) {
    return { key: 'exhausted', label: 'Cooldown', note: 'Jeda sementara setelah error/limit' };
  }
  if (provider.usedToday >= provider.dailyLimit) {
    return { key: 'exhausted', label: 'Limit habis', note: 'Dilewati sampai reset harian' };
  }
  return { key: 'active', label: 'Aktif', note: 'Siap di urutan ini' };
}

function getFallbackText(providers: ProviderDto[]): string {
  if (!providers.length) {
    return 'Belum ada provider tersimpan. Jika GEMINI_API_KEY diatur di environment, backend memakainya sebagai fallback default.';
  }
  const chain = providers
    .map((provider, index) => {
      const status = getProviderStatus(provider);
      const note =
        status.key === 'inactive'
          ? 'nonaktif'
          : status.key === 'exhausted'
            ? status.label.toLowerCase()
            : 'siap';
      return `${index + 1}. ${provider.name} (${note})`;
    })
    .join(' → ');
  const hasReady = providers.some((p) => getProviderStatus(p).key === 'active');
  return `Rantai fallback: ${chain}.${
    hasReady
      ? ''
      : ' Belum ada provider siap; request akan mengembalikan status sibuk.'
  }`;
}

function todayWibKey(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function logDayWib(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

const LOG_KIND_MAP: Record<UsageLogDto['kind'], string> = {
  test: 'Uji koneksi',
  clarify: 'Klarifikasi',
  generate: 'Generate PRD',
  regenerate: 'Regenerate',
  tasks: 'Task Prompt',
  export: 'Ekspor',
  design: 'Live Canvas',
  chat: 'Chatbot'
};

export function Admin() {
  const { user, signInGoogle, signOut } = useAuth();
  const { quota, syncHealth, syncQuota } = usePrdStore();
  const { showToast } = useToast();

  const googleAdmin = user && !user.isAnonymous ? user : null;

  const [activeTab, setActiveTab] = useState<AdminTab>('providers');
  const [providers, setProviders] = useState<ProviderDto[]>([]);
  const [skills, setSkills] = useState<SkillDto[]>([]);
  const [aiSlots, setAiSlots] = useState<AdminAiSlotRecord[]>([]);
  const [savingSlots, setSavingSlots] = useState(false);
  const [logs, setLogs] = useState<UsageLogDto[]>([]);
  const [quotaOverview, setQuotaOverview] = useState<QuotaOverviewDto | null>(null);
  const [storageMode, setStorageMode] = useState<StorageMode>('local');

  const [trendMode, setTrendMode] = useState<AdminTrendMode>('hourly');
  const [providerFilter, setProviderFilter] = useState<string>('all');
  const [kindFilter, setKindFilter] = useState<UsageLogDto['kind'] | 'all'>('all');
  const [logStatusFilter, setLogStatusFilter] = useState<LogStatusFilter>('all');
  const [logSearch, setLogSearch] = useState('');

  const [dailyLimitInput, setDailyLimitInput] = useState('5');
  const [savedDailyLimit, setSavedDailyLimit] = useState(5);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [pendingTests, setPendingTests] = useState<Record<string, boolean>>({});
  const [testResults, setTestResults] = useState<Record<string, ProviderTestBadge>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [quotaMsg, setQuotaMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [quotaInvalid, setQuotaInvalid] = useState(false);
  const [savingQuota, setSavingQuota] = useState(false);

  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingProvider, setEditingProvider] = useState<ProviderDto | null>(null);

  const adminTabsRef = useRef<HTMLElement | null>(null);
  const adminHasPlacedIndicatorRef = useRef(false);
  const [adminTabIndicator, setAdminTabIndicator] = useState({
    left: 0,
    top: 0,
    width: 0,
    ready: false
  });
  const [adminTabIndicatorAnimated, setAdminTabIndicatorAnimated] = useState(false);

  useLayoutEffect(() => {
    const navEl = adminTabsRef.current;
    if (!navEl) {
      adminHasPlacedIndicatorRef.current = false;
      setAdminTabIndicatorAnimated(false);
      return;
    }

    const measure = () => {
      const activeEl = navEl.querySelector<HTMLElement>('.admin-tab.is-active');
      if (!activeEl) return;
      setAdminTabIndicator({
        left: activeEl.offsetLeft,
        top: activeEl.offsetTop + activeEl.offsetHeight - 2,
        width: activeEl.offsetWidth,
        ready: true
      });
      if (!adminHasPlacedIndicatorRef.current) {
        adminHasPlacedIndicatorRef.current = true;
        window.requestAnimationFrame(() => {
          setAdminTabIndicatorAnimated(true);
        });
      }
    };

    measure();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure);
      observer.observe(navEl);
      const activeEl = navEl.querySelector<HTMLElement>('.admin-tab.is-active');
      if (activeEl) observer.observe(activeEl);
    }

    window.addEventListener('resize', measure);
    let cancelled = false;
    if (document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) measure();
      });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, [activeTab, providers.length, skills.length, logs.length]);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setForbidden(false);
    setLoadError(null);
    try {
      const [provRes, logsRes, skillsRes, slotsRes] = await Promise.all([
        fetchAdminProviders(),
        fetchAdminLogs(),
        fetchAdminSkills(),
        fetchAdminAiSlots().catch(() => ({ slots: [] as AdminAiSlotRecord[] }))
      ]);
      setProviders(Array.isArray(provRes.providers) ? provRes.providers : []);
      setSkills(Array.isArray(skillsRes.skills) ? skillsRes.skills : []);
      if (slotsRes?.slots && Array.isArray(slotsRes.slots)) {
        setAiSlots(slotsRes.slots);
      }
      if (typeof provRes.dailyLimit === 'number') {
        setDailyLimitInput(String(provRes.dailyLimit));
        setSavedDailyLimit(provRes.dailyLimit);
      }
      if (provRes.storageMode) {
        setStorageMode(provRes.storageMode);
      } else if (logsRes.storageMode) {
        setStorageMode(logsRes.storageMode);
      }
      setLogs(Array.isArray(logsRes.logs) ? logsRes.logs : []);
      setQuotaOverview(logsRes.quotaOverview ?? null);
      setLoaded(true);
      await syncQuota();
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        setForbidden(true);
      } else {
        setLoadError(error instanceof Error ? error.message : 'Gagal memuat data admin.');
      }
    } finally {
      setLoading(false);
    }
  }, [syncQuota]);

  useEffect(() => {
    if (!googleAdmin) {
      setLoaded(false);
      setForbidden(false);
      setLoadError(null);
      setProviders([]);
      setSkills([]);
      setAiSlots([]);
      setLogs([]);
      return;
    }
    void loadAdminData();
  }, [googleAdmin?.uid, loadAdminData]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInGoogle();
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Gagal masuk dengan Google.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    setLoaded(false);
    setForbidden(false);
    setProviders([]);
    setSkills([]);
    setLogs([]);
  };

  if (!googleAdmin) {
    return (
      <div className="app-main">
        <div className="app-wrap app-wrap--narrow">
          <AppTopline label="ADMIN" meta="AUTENTIKASI ADMIN" />
          <StatePanel
            eyebrow="KHUSUS ADMIN"
            title={
              <>
                Masuk dengan akun <em>Google Admin.</em>
              </>
            }
            copy="Halaman ini dilindungi oleh Firebase Auth dan daftar email admin di server. Masuk dengan akun Google terdaftar untuk mengelola provider AI dan log pemakaian."
            errorText={authError}
            actions={
              <>
                <button
                  className="btn btn--primary"
                  type="button"
                  id="admin-google-signin"
                  disabled={signingIn}
                  onClick={() => {
                    void handleGoogleSignIn();
                  }}
                >
                  {signingIn ? 'Membuka Google...' : 'Masuk dengan Google'}
                </button>
                <Link className="btn btn--outline" to="/buat">
                  Kembali ke Buat PRD
                </Link>
              </>
            }
          />
          <AppFooter />
        </div>
      </div>
    );
  }

  if (forbidden) {
    return (
      <div className="app-main">
        <div className="app-wrap app-wrap--narrow">
          <AppTopline label="ADMIN" meta="AKSES DITOLAK" />
          <StatePanel
            eyebrow="403 · AKSES DITOLAK"
            title={
              <>
                Akun ini bukan <em>admin</em> terdaftar.
              </>
            }
            copy={
              <>
                Kamu masuk sebagai <strong>{googleAdmin.email || 'pengguna'}</strong>, tetapi email
                tersebut tidak ada di konfigurasi <code>ADMIN_EMAILS</code> server.
              </>
            }
            actions={
              <>
                <button
                  className="btn btn--primary"
                  type="button"
                  id="admin-signout"
                  onClick={() => {
                    void handleSignOut();
                  }}
                >
                  Keluar akun
                </button>
                <Link className="btn btn--outline" to="/">
                  Kembali ke beranda
                </Link>
              </>
            }
          />
          <AppFooter />
        </div>
      </div>
    );
  }

  if (loading && !loaded) {
    return (
      <div className="app-main">
        <div className="app-wrap app-wrap--narrow">
          <AppTopline label="ADMIN" meta="MEMUAT DATA SERVER" />
          <ProcessingCard
            statusLabel="MEMVERIFIKASI ADMIN"
            title={
              <>
                Memuat daftar <em>provider</em> dan log.
              </>
            }
            copy="Mengambil konfigurasi gateway AI terenkripsi dari server."
          />
          <AppFooter />
        </div>
      </div>
    );
  }

  if (loadError && !loaded) {
    return (
      <div className="app-main">
        <div className="app-wrap app-wrap--narrow">
          <AppTopline label="ADMIN" meta="GAGAL MEMUAT" />
          <StatePanel
            eyebrow="ADMIN · PROVIDER AI"
            title={
              <>
                Data admin belum berhasil <em>dimuat.</em>
              </>
            }
            copy={loadError}
            actions={
              <>
                <button
                  className="btn btn--primary"
                  type="button"
                  id="admin-retry"
                  onClick={() => {
                    void loadAdminData();
                  }}
                >
                  Coba lagi
                </button>
                <button
                  className="btn btn--outline"
                  type="button"
                  id="admin-signout"
                  onClick={() => {
                    void handleSignOut();
                  }}
                >
                  Keluar akun
                </button>
              </>
            }
          />
          <AppFooter />
        </div>
      </div>
    );
  }

  const persistReorder = async (
    nextList: ProviderDto[],
    movedName: string,
    newIndex: number
  ) => {
    setProviders(nextList);
    try {
      const res = await reorderAdminProviders(nextList.map((p) => p.id));
      if (Array.isArray(res.providers)) {
        setProviders(res.providers);
      }
      if (res.storageMode) setStorageMode(res.storageMode);
      showToast(
        `Prioritas diperbarui: ${movedName} sekarang di urutan ${String(newIndex + 1).padStart(
          2,
          '0'
        )}.`
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal mengubah prioritas.');
      void loadAdminData();
    }
  };

  const handleMoveProvider = (id: string, delta: -1 | 1) => {
    const list = providers.slice();
    const from = list.findIndex((p) => p.id === id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= list.length) return;
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    void persistReorder(list, moved.name, to);
  };

  const handleDropProvider = (draggedId: string, targetId: string) => {
    const list = providers.slice();
    const from = list.findIndex((p) => p.id === draggedId);
    const to = list.findIndex((p) => p.id === targetId);
    if (from < 0 || to < 0 || from === to) return;
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    setDragId(null);
    setDragOverId(null);
    void persistReorder(list, moved.name, to);
  };

  const handleRunTest = async (provider: ProviderDto) => {
    if (pendingTests[provider.id]) return;
    setPendingTests((prev) => ({ ...prev, [provider.id]: true }));
    setTestResults((prev) => {
      const next = { ...prev };
      delete next[provider.id];
      return next;
    });

    try {
      const res = await testAdminProvider(provider.id);
      setTestResults((prev) => ({
        ...prev,
        [provider.id]: {
          ok: res.ok,
          statusCode: res.statusCode,
          latencyMs: res.latencyMs,
          message: res.message || 'Uji koneksi berhasil.'
        }
      }));
      showToast(`Uji koneksi selesai untuk ${provider.name} (${res.statusCode} · ${res.latencyMs} ms).`);
    } catch (error) {
      const apiErr = error instanceof ApiError ? error : null;
      const errData = apiErr?.data as { statusCode?: number; latencyMs?: number; message?: string; error?: string } | null;
      const message =
        errData?.message ||
        errData?.error ||
        (error instanceof Error ? error.message : 'Uji koneksi gagal.');
      setTestResults((prev) => ({
        ...prev,
        [provider.id]: {
          ok: false,
          statusCode: errData?.statusCode || apiErr?.status || 502,
          latencyMs: errData?.latencyMs || 0,
          message
        }
      }));
      showToast(`Uji koneksi gagal untuk ${provider.name}.`);
    } finally {
      setPendingTests((prev) => {
        const next = { ...prev };
        delete next[provider.id];
        return next;
      });
      try {
        const logsRes = await fetchAdminLogs();
        if (Array.isArray(logsRes.logs)) setLogs(logsRes.logs);
      } catch {
        // Ignore silent log refresh failure
      }
    }
  };

  const handleToggleActive = async (provider: ProviderDto) => {
    try {
      const res = await updateAdminProvider(provider.id, { isActive: !provider.isActive });
      if (res.provider) {
        setProviders((prev) =>
          prev.map((p) => (p.id === provider.id ? res.provider : p))
        );
        if (res.storageMode) setStorageMode(res.storageMode);
        showToast(
          res.provider.isActive
            ? `${provider.name} diaktifkan.`
            : `${provider.name} dinonaktifkan dan dilewati saat fallback.`
        );
        void syncHealth();
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal mengubah status provider.');
    }
  };

  const handleDeleteProvider = async (provider: ProviderDto) => {
    try {
      const res = await deleteAdminProvider(provider.id);
      setProviders((prev) => prev.filter((p) => p.id !== provider.id));
      if (res.storageMode) setStorageMode(res.storageMode);
      setConfirmDeleteId(null);
      showToast(`Provider "${provider.name}" dihapus.`);
      void syncHealth();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal menghapus provider.');
    }
  };

  const handleProviderDialogSubmit = async (
    payload: ProviderFormInput,
    existingId: string | null
  ) => {
    if (existingId) {
      const res = await updateAdminProvider(existingId, payload);
      if (res.provider) {
        setProviders((prev) =>
          prev.map((p) => (p.id === existingId ? res.provider : p))
        );
      }
      if (res.storageMode) setStorageMode(res.storageMode);
      showToast(`Provider "${payload.name}" diperbarui.`);
    } else {
      const res = await createAdminProvider(payload);
      if (res.provider) {
        setProviders((prev) => [...prev, res.provider]);
      }
      if (res.storageMode) setStorageMode(res.storageMode);
      showToast(`Provider "${payload.name}" ditambahkan.`);
    }
    void syncHealth();
  };

  const handleProviderBatchCreate = async (items: ProviderFormInput[]) => {
    const created: ProviderDto[] = [];
    let latestStorageMode: StorageMode | undefined;
    for (const item of items) {
      const res = await createAdminProvider(item);
      if (res.provider) {
        created.push(res.provider);
      }
      if (res.storageMode) {
        latestStorageMode = res.storageMode;
      }
    }
    if (created.length) {
      setProviders((prev) => [...prev, ...created]);
      showToast(`${created.length} provider model ditambahkan berurutan.`);
    }
    if (latestStorageMode) {
      setStorageMode(latestStorageMode);
    }
    void syncHealth();
  };

  const handleSlotFieldChange = (
    slotId: string,
    field: keyof AdminAiSlotRecord,
    value: string | boolean | number
  ) => {
    setAiSlots((prev) =>
      prev.map((slot) => (slot.id === slotId ? { ...slot, [field]: value } : slot))
    );
  };

  const handleSaveAiSlots = async () => {
    if (savingSlots) return;
    setSavingSlots(true);
    try {
      const res = await updateAdminAiSlots(aiSlots);
      if (res?.slots && Array.isArray(res.slots)) {
        setAiSlots(res.slots);
      }
      showToast('Konfigurasi 5 slot model AI berhasil disimpan.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal menyimpan konfigurasi slot.');
    } finally {
      setSavingSlots(false);
    }
  };

  const handleQuotaSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (savingQuota) return;
    const raw = dailyLimitInput.trim();
    const value = Number(raw);
    if (!raw || !Number.isInteger(value) || value < 1 || value > 20) {
      setQuotaInvalid(true);
      setQuotaMsg({ text: 'Masukkan angka bulat 1 sampai 20.', isError: true });
      return;
    }
    setQuotaInvalid(false);
    setSavingQuota(true);
    try {
      const res = await updateAdminDailyLimit(value);
      setDailyLimitInput(String(res.dailyLimit));
      setSavedDailyLimit(res.dailyLimit);
      if (res.storageMode) setStorageMode(res.storageMode);
      await syncQuota();
      setQuotaMsg({
        text: `Batas harian disimpan permanen: ${res.dailyLimit} PRD per pengguna.`,
        isError: false
      });
      showToast(`Batas generate harian diatur ke ${res.dailyLimit} PRD.`);
    } catch (error) {
      setQuotaMsg({
        text: error instanceof Error ? error.message : 'Gagal menyimpan batas harian.',
        isError: true
      });
    } finally {
      setSavingQuota(false);
    }
  };

  // Top KPI calculations
  const activeReadyCount = providers.filter((p) => getProviderStatus(p).key === 'active').length;
  const activeEnabledCount = providers.filter((p) => p.isActive).length;
  const todayStr = todayWibKey();
  const requestsTodayFromLogs = logs.filter((l) => logDayWib(l.createdAt) === todayStr).length;
  const requestsToday = Math.max(
    requestsTodayFromLogs,
    quotaOverview?.totalGeneratesToday ?? 0
  );
  const totalErrorLogs = logs.filter((l) => Number(l.statusCode) >= 400).length;
  const overallSuccessRate = logs.length
    ? Math.round(((logs.length - totalErrorLogs) / logs.length) * 1000) / 10
    : 100;

  // Logs filtering
  const analyticsFilteredLogs = logs.filter((log) => {
    if (providerFilter !== 'all') {
      const logKey = log.providerId || log.providerName;
      if (logKey !== providerFilter) return false;
    }
    if (kindFilter !== 'all' && log.kind !== kindFilter) {
      return false;
    }
    return true;
  });

  const normalizedQuery = logSearch.trim().toLowerCase();
  const tableFilteredLogs = analyticsFilteredLogs.filter((log) => {
    const ok = Number(log.statusCode) < 400;
    if (logStatusFilter === 'ok' && !ok) return false;
    if (logStatusFilter === 'err' && ok) return false;

    if (normalizedQuery) {
      const kindLabel = (LOG_KIND_MAP[log.kind] || log.kind).toLowerCase();
      const provName = (log.providerName || log.providerId || '').toLowerCase();
      const codeStr = String(log.statusCode);
      if (
        !provName.includes(normalizedQuery) &&
        !kindLabel.includes(normalizedQuery) &&
        !codeStr.includes(normalizedQuery)
      ) {
        return false;
      }
    }
    return true;
  });

  const sortedLogs = tableFilteredLogs
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const storageLabel =
    storageMode === 'firestore'
      ? 'Cloud Firestore (permanen)'
      : storageMode === 'tmp'
        ? 'Sementara (/tmp)'
        : 'File Lokal (dev)';

  const storageDesc =
    storageMode === 'firestore'
      ? 'Daftar provider terenkripsi, kuota harian pengguna, pengaturan, dan hingga 200 log pemakaian terakhir tersimpan permanen di Cloud Firestore (default).'
      : storageMode === 'tmp'
        ? 'Variabel lingkungan FIREBASE_SERVICE_ACCOUNT_KEY belum diisi di Vercel. Data fallback ke /tmp dan akan ter-reset saat server cold start.'
        : 'Berjalan dalam mode pengembangan lokal (server/data/store.json). Isi FIREBASE_SERVICE_ACCOUNT_KEY di environment untuk mengaktifkan Cloud Firestore permanen.';

  return (
    <div className="app-main">
      <div className="app-wrap admin-wrap">
        <AppTopline label="ADMIN" meta={googleAdmin.email || 'AUTENTIKASI ADMIN'} />

        <header className="admin-head admin-head--compact">
          <div>
            <h1 className="page-title">
              Kelola provider, <em>jaga layanan tetap hidup.</em>
            </h1>
            <p className="page-lede">
              Masuk sebagai <strong>{googleAdmin.email || ''}</strong> · Penyimpanan aktif:{' '}
              <strong className={storageMode === 'firestore' ? 'admin-storage-inline is-ok' : 'admin-storage-inline'}>
                {storageLabel}
              </strong>{' '}
              ·{' '}
              <button
                className="inline-link"
                type="button"
                id="admin-signout"
                onClick={() => {
                  void handleSignOut();
                }}
              >
                Keluar
              </button>
            </p>
          </div>
          <button
            className="btn btn--outline btn--sm"
            type="button"
            id="admin-refresh-all"
            disabled={loading}
            onClick={() => {
              void loadAdminData();
            }}
          >
            <RefreshCw size={14} aria-hidden="true" />
            {loading ? 'Menyegarkan...' : 'Muat ulang'}
          </button>
        </header>

        {/* 4 KPI cards: 2x2 mobile, 4 cols desktop */}
        <section className="admin-kpi-grid" aria-label="Ringkasan statistik admin">
          <article className="admin-kpi-card">
            <span className="mono admin-kpi-card__label">PROVIDER AKTIF</span>
            <strong className="admin-kpi-card__value tabular-nums">
              {activeReadyCount} / {providers.length}
            </strong>
            <span className="admin-kpi-card__sub">
              {providers.length === 0
                ? 'Fallback ke konfigurasi env default'
                : `${activeEnabledCount} diaktifkan · ${Math.max(0, activeEnabledCount - activeReadyCount)} jeda`}
            </span>
          </article>

          <article className="admin-kpi-card">
            <span className="mono admin-kpi-card__label">REQUEST HARI INI</span>
            <strong className="admin-kpi-card__value tabular-nums">
              {requestsToday.toLocaleString('id-ID')}
            </strong>
            <span className="admin-kpi-card__sub">
              {quotaOverview
                ? `${quotaOverview.activeUsersToday} pengguna aktif hari ini`
                : 'Tercatat zona WIB'}
            </span>
          </article>

          <article className="admin-kpi-card">
            <span className="mono admin-kpi-card__label">TINGKAT BERHASIL</span>
            <strong className="admin-kpi-card__value tabular-nums">
              {overallSuccessRate.toLocaleString('id-ID')}%
            </strong>
            <span className="admin-kpi-card__sub">
              {logs.length === 0
                ? 'Belum ada log pemakaian'
                : `${logs.length - totalErrorLogs} sukses · ${totalErrorLogs} gagal`}
            </span>
          </article>

          <article className="admin-kpi-card">
            <span className="mono admin-kpi-card__label">KUOTA HARIAN / USER</span>
            <strong className="admin-kpi-card__value tabular-nums">{savedDailyLimit} PRD</strong>
            <span className="admin-kpi-card__sub">Reset otomatis pukul 00.00 WIB</span>
          </article>
        </section>

        {/* Tab Navigation */}
        <nav className="admin-tabs" ref={adminTabsRef} role="tablist" aria-label="Navigasi dashboard admin">
          <span
            className={`admin-tabs__indicator${adminTabIndicatorAnimated ? ' is-animated' : ''}`}
            style={{
              transform: `translate3d(${adminTabIndicator.left}px, ${adminTabIndicator.top}px, 0)`,
              width: `${adminTabIndicator.width}px`,
              opacity: adminTabIndicator.ready ? 1 : 0
            }}
            aria-hidden="true"
          />
          <button
            type="button"
            role="tab"
            id="tab-btn-providers"
            aria-selected={activeTab === 'providers'}
            aria-controls="tab-panel-providers"
            className={`admin-tab${activeTab === 'providers' ? ' is-active' : ''}`}
            onClick={() => setActiveTab('providers')}
          >
            <span>Provider AI</span>
            <span className="mono admin-tab__count tabular-nums">{providers.length}</span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-btn-slots"
            aria-selected={activeTab === 'slots'}
            aria-controls="tab-panel-slots"
            className={`admin-tab${activeTab === 'slots' ? ' is-active' : ''}`}
            onClick={() => setActiveTab('slots')}
          >
            <span>Slot Model</span>
            <span className="mono admin-tab__count tabular-nums">{aiSlots.length || 5}</span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-btn-skills"
            aria-selected={activeTab === 'skills'}
            aria-controls="tab-panel-skills"
            className={`admin-tab${activeTab === 'skills' ? ' is-active' : ''}`}
            onClick={() => setActiveTab('skills')}
          >
            <span>Skill AI</span>
            <span className="mono admin-tab__count tabular-nums">{skills.length}</span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-btn-logs"
            aria-selected={activeTab === 'logs'}
            aria-controls="tab-panel-logs"
            className={`admin-tab${activeTab === 'logs' ? ' is-active' : ''}`}
            onClick={() => setActiveTab('logs')}
          >
            <span>Log Pemakaian</span>
            <span className="mono admin-tab__count tabular-nums">{logs.length}</span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-btn-quota"
            aria-selected={activeTab === 'quota'}
            aria-controls="tab-panel-quota"
            className={`admin-tab${activeTab === 'quota' ? ' is-active' : ''}`}
            onClick={() => setActiveTab('quota')}
          >
            <span>Kuota &amp; Pengaturan</span>
          </button>
        </nav>

        {/* TAB 1: PROVIDER AI */}
        {activeTab === 'providers' ? (
          <section
            key="tab-providers"
            id="tab-panel-providers"
            role="tabpanel"
            aria-labelledby="tab-btn-providers"
            className="admin-tab-panel tab-panel-enter"
          >
            <div className="admin-panel-head">
              <div>
                <h2 className="admin-h2">
                  Urutan prioritas dan <em>fallback.</em>
                </h2>
                <p className="admin-copy">
                  Dipanggil dari prioritas atas ke bawah (OpenAI-compatible). API key dienkripsi
                  AES-256-GCM di server.
                </p>
              </div>
              <button
                className="btn btn--primary btn--sm"
                type="button"
                id="add-provider"
                onClick={() => {
                  setEditingProvider(null);
                  setDialogOpen(true);
                }}
              >
                <Plus size={15} aria-hidden="true" />
                Tambah Provider
              </button>
            </div>

            {providers.length === 0 ? (
              <div className="provider-empty-card">
                <p className="provider-empty-card__title">Belum ada provider AI tersimpan.</p>
                <p className="provider-empty-card__copy">
                  Tambahkan Gemini, NVIDIA NIM, atau endpoint OpenAI-compatible lain agar request
                  mengikuti rantai prioritas dan fallback otomatis.
                </p>
                <button
                  className="btn btn--primary btn--sm"
                  type="button"
                  onClick={() => {
                    setEditingProvider(null);
                    setDialogOpen(true);
                  }}
                >
                  <Plus size={15} aria-hidden="true" />
                  Tambah Provider Pertama
                </button>
              </div>
            ) : (
              <ol
                className="provider-cards"
                id="provider-list"
                aria-label="Daftar provider berdasarkan prioritas"
              >
                {providers.map((provider, index) => {
                  const status = getProviderStatus(provider);
                  const pending = Boolean(pendingTests[provider.id]);
                  const testResult = testResults[provider.id];
                  const num = String(index + 1).padStart(2, '0');
                  const used = Math.max(0, Number(provider.usedToday) || 0);
                  const limit = Math.max(1, Number(provider.dailyLimit) || 1);
                  const usagePct = Math.min(100, Math.round((used / limit) * 100));
                  const isDeletingConfirm = confirmDeleteId === provider.id;

                  return (
                    <li
                      key={provider.id}
                      className={`provider-card${!provider.isActive ? ' is-inactive' : ''}${
                        dragId === provider.id ? ' is-dragging' : ''
                      }${dragOverId === provider.id ? ' is-drag-over' : ''}`}
                      onDragOver={(event: DragEvent<HTMLLIElement>) => {
                        if (!dragId || dragId === provider.id) return;
                        event.preventDefault();
                        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
                        setDragOverId(provider.id);
                      }}
                      onDragLeave={(event: DragEvent<HTMLLIElement>) => {
                        const related = event.relatedTarget;
                        if (related instanceof Node && event.currentTarget.contains(related)) return;
                        if (dragOverId === provider.id) setDragOverId(null);
                      }}
                      onDrop={(event: DragEvent<HTMLLIElement>) => {
                        event.preventDefault();
                        setDragOverId(null);
                        const draggedId =
                          dragId || event.dataTransfer?.getData('text/plain') || '';
                        if (draggedId && draggedId !== provider.id) {
                          handleDropProvider(draggedId, provider.id);
                        }
                      }}
                    >
                      <div className="provider-card__head">
                        <div className="provider-card__title-group">
                          <span
                            className="drag-handle"
                            draggable
                            title="Seret untuk mengubah prioritas"
                            aria-hidden="true"
                            onDragStart={(event: DragEvent<HTMLSpanElement>) => {
                              setDragId(provider.id);
                              if (event.dataTransfer) {
                                event.dataTransfer.effectAllowed = 'move';
                                try {
                                  event.dataTransfer.setData('text/plain', provider.id);
                                } catch {
                                  // Ignore restricted dataTransfer
                                }
                              }
                            }}
                            onDragEnd={() => {
                              setDragId(null);
                              setDragOverId(null);
                            }}
                          >
                            <GripVertical size={16} strokeWidth={1.75} aria-hidden="true" />
                          </span>

                          <div className="provider-card__identity">
                            <div className="provider-card__eyebrow-row">
                              <span className="mono provider-card__priority">PRIORITAS {num}</span>
                              <span className="mono provider-card__key">{provider.keyMask}</span>
                            </div>
                            <h3 className="provider-card__name">{provider.name}</h3>
                            <p className="provider-card__model">{provider.model}</p>
                          </div>
                        </div>

                        <div className="provider-card__status-group">
                          <span className={`status status--${status.key}`}>
                            {status.label.toUpperCase()}
                          </span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={provider.isActive}
                            className={`provider-switch${provider.isActive ? ' is-on' : ''}`}
                            onClick={() => {
                              void handleToggleActive(provider);
                            }}
                          >
                            <span className="provider-switch__track" aria-hidden="true">
                              <span className="provider-switch__thumb" />
                            </span>
                            <span className="provider-switch__label">
                              {provider.isActive ? 'Aktif' : 'Nonaktif'}
                            </span>
                          </button>
                        </div>
                      </div>

                      <div className="provider-card__details">
                        <div className="provider-card__url">
                          <span className="mono provider-card__meta-label">ENDPOINT</span>
                          <span className="provider-card__meta-val">{provider.baseUrl}</span>
                        </div>

                        <div className="provider-card__usage">
                          <div className="provider-card__usage-top">
                            <span className="mono provider-card__meta-label">PEMAKAIAN HARIAN</span>
                            <span className="provider-card__usage-num tabular-nums">
                              {used.toLocaleString('id-ID')} / {limit.toLocaleString('id-ID')} ({usagePct}%)
                            </span>
                          </div>
                          <div
                            className="provider-usage-track"
                            role="progressbar"
                            aria-valuenow={usagePct}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-label={`Pemakaian harian ${provider.name}`}
                          >
                            <div
                              className={`provider-usage-fill${usagePct >= 90 ? ' is-high' : ''}`}
                              style={{ width: `${usagePct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      {testResult ? (
                        <div
                          className={`provider-card__test-banner${
                            testResult.ok ? ' is-ok' : ' is-err'
                          }`}
                          role="status"
                        >
                          <span className="mono provider-card__test-code tabular-nums">
                            HTTP {testResult.statusCode} · {testResult.latencyMs} MS
                          </span>
                          <span className="provider-card__test-msg">{testResult.message}</span>
                        </div>
                      ) : null}

                      <div className="provider-card__actions">
                        <div className="provider-card__actions-left">
                          <button
                            className="btn btn--line btn--xs"
                            type="button"
                            disabled={pending}
                            onClick={() => {
                              void handleRunTest(provider);
                            }}
                          >
                            <Activity size={13} aria-hidden="true" />
                            {pending ? 'Menguji...' : 'Uji Koneksi'}
                          </button>
                          <button
                            className="btn btn--line btn--xs"
                            type="button"
                            aria-label={`Naikkan prioritas ${provider.name}`}
                            disabled={index === 0}
                            onClick={() => handleMoveProvider(provider.id, -1)}
                          >
                            <ArrowUp size={13} aria-hidden="true" />
                            Naik
                          </button>
                          <button
                            className="btn btn--line btn--xs"
                            type="button"
                            aria-label={`Turunkan prioritas ${provider.name}`}
                            disabled={index === providers.length - 1}
                            onClick={() => handleMoveProvider(provider.id, 1)}
                          >
                            <ArrowDown size={13} aria-hidden="true" />
                            Turun
                          </button>
                        </div>

                        <div className="provider-card__actions-right">
                          <button
                            className="btn btn--line btn--xs"
                            type="button"
                            onClick={() => {
                              setEditingProvider(provider);
                              setDialogOpen(true);
                            }}
                          >
                            <Pencil size={13} aria-hidden="true" />
                            Edit
                          </button>

                          {isDeletingConfirm ? (
                            <div className="provider-delete-confirm">
                              <button
                                className="btn btn--danger btn--xs"
                                type="button"
                                onClick={() => {
                                  void handleDeleteProvider(provider);
                                }}
                              >
                                Ya, Hapus
                              </button>
                              <button
                                className="btn btn--ghost btn--xs"
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              className="btn btn--line btn--xs provider-delete-btn"
                              type="button"
                              onClick={() => setConfirmDeleteId(provider.id)}
                            >
                              <Trash2 size={13} aria-hidden="true" />
                              Hapus
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}

            <p className="admin-hint" id="fallback-chain">
              {getFallbackText(providers)}
            </p>
          </section>
        ) : null}

        {/* TAB: SLOT MODEL */}
        {activeTab === 'slots' ? (
          <section
            key="tab-slots"
            id="tab-panel-slots"
            role="tabpanel"
            aria-labelledby="tab-btn-slots"
            className="admin-tab-panel tab-panel-enter"
          >
            <div className="admin-panel-head">
              <div>
                <h2 className="admin-h2">
                  Pemetaan 5 Slot <em>Model AI.</em>
                </h2>
                <p className="admin-lede">
                  Hubungkan slot publik pengguna (Gratis vs. Pro) ke provider tersimpan dan tentukan model backend. Nama mentah model (seperti gpt-4o atau gemini-2.5-pro) dirahasiakan dan tidak pernah dibocorkan ke frontend publik.
                </p>
              </div>
              <div className="admin-actions">
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={savingSlots}
                  onClick={() => {
                    void handleSaveAiSlots();
                  }}
                >
                  <RefreshCw
                    size={14}
                    className={savingSlots ? 'animate-spin' : ''}
                    aria-hidden="true"
                  />
                  <span>{savingSlots ? 'Menyimpan...' : 'Simpan Konfigurasi Slot'}</span>
                </button>
              </div>
            </div>

            <div className="space-y-4">
              {aiSlots
                .slice()
                .sort((a, b) => a.order - b.order)
                .map((slot) => {
                  const isPro = slot.tier === 'pro';
                  return (
                    <div
                      key={slot.id}
                      className="rounded-xl border border-[#e5e5e5] bg-white p-4 sm:p-5 shadow-xs transition hover:border-[#d4d4d4]"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#f0f0f0] pb-3 mb-4">
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-xs font-semibold text-[#888888]">
                            0{slot.order}
                          </span>
                          <h3 className="text-base font-bold text-[#171717]">{slot.label}</h3>
                          <span
                            className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${
                              isPro
                                ? 'bg-[#eef2ff] text-[#4338ca] border border-[#c7d2fe]'
                                : 'bg-[#f0fdf4] text-[#166534] border border-[#bbf7d0]'
                            }`}
                          >
                            {isPro ? 'PRO / UPGRADE' : 'GRATIS'}
                          </span>
                        </div>
                        <p className="text-xs text-[#666666] italic">{slot.description}</p>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {/* Provider Gateway Selection */}
                        <div>
                          <label
                            htmlFor={`slot-provider-${slot.id}`}
                            className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-[#666666] mb-1"
                          >
                            Provider Gateway
                          </label>
                          <select
                            id={`slot-provider-${slot.id}`}
                            value={slot.providerId || ''}
                            onChange={(e) =>
                              handleSlotFieldChange(slot.id, 'providerId', e.target.value)
                            }
                            className="w-full rounded-lg border border-[#e5e5e5] bg-white px-3 py-2 text-xs text-[#171717] focus:border-[#4338ca] focus:outline-none focus:ring-1 focus:ring-[#4338ca]"
                          >
                            <option value="">Default Gateway (Otomatis)</option>
                            {providers.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({p.model}) {!p.isActive ? '· [Nonaktif]' : ''}
                              </option>
                            ))}
                          </select>
                          <span className="block mt-1 text-[11px] text-[#888888]">
                            Provider yang diprioritaskan saat slot ini dipanggil.
                          </span>
                        </div>

                        {/* Model ID Override */}
                        <div>
                          <label
                            htmlFor={`slot-model-${slot.id}`}
                            className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-[#666666] mb-1"
                          >
                            Model Server ID (Khusus Backend)
                          </label>
                          <input
                            type="text"
                            id={`slot-model-${slot.id}`}
                            value={slot.modelId || ''}
                            placeholder="e.g. gpt-4o, gemini-2.5-flash"
                            onChange={(e) =>
                              handleSlotFieldChange(slot.id, 'modelId', e.target.value)
                            }
                            className="w-full rounded-lg border border-[#e5e5e5] bg-white px-3 py-2 text-xs text-[#171717] focus:border-[#4338ca] focus:outline-none focus:ring-1 focus:ring-[#4338ca]"
                          />
                          <span className="block mt-1 text-[11px] text-[#888888]">
                            Kosongkan untuk memakai model bawaan provider.
                          </span>
                        </div>

                        {/* Status Toggle */}
                        <div className="flex flex-col justify-start">
                          <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-[#666666] mb-1">
                            Status Slot
                          </span>
                          <label className="inline-flex items-center gap-2 cursor-pointer pt-2">
                            <input
                              type="checkbox"
                              checked={slot.enabled}
                              onChange={(e) =>
                                handleSlotFieldChange(slot.id, 'enabled', e.target.checked)
                              }
                              className="h-4 w-4 rounded border-[#cccccc] text-[#4338ca] focus:ring-[#4338ca]"
                            />
                            <span className="text-xs font-medium text-[#171717]">
                              {slot.enabled ? 'Aktif (Tersedia untuk pengguna)' : 'Nonaktif'}
                            </span>
                          </label>
                          <span className="block mt-1 text-[11px] text-[#888888]">
                            Slot nonaktif akan disembunyikan dari pemilih model publik.
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>

            <p className="admin-hint mt-6">
              Rantai isolasi tier: jika provider utama slot mengalami kegagalan atau cooldown, gateway secara otomatis beralih ke kandidat aktif lain yang setara dengan tier slot (pengguna slot Gratis tidak akan pernah diarahkan ke provider model Pro).
            </p>
          </section>
        ) : null}

        {/* TAB: SKILL AI */}
        {activeTab === 'skills' ? (
          <AdminSkillsPanel
            skills={skills}
            onSkillsChange={setSkills}
            onStorageMode={setStorageMode}
            onToast={showToast}
          />
        ) : null}

        {/* TAB 2: LOG PEMAKAIAN */}
        {activeTab === 'logs' ? (
          <section
            key="tab-logs"
            id="tab-panel-logs"
            role="tabpanel"
            aria-labelledby="tab-btn-logs"
            className="admin-tab-panel tab-panel-enter"
          >
            <AdminAnalytics
              logs={analyticsFilteredLogs}
              allLogs={logs}
              providers={providers}
              quotaOverview={quotaOverview}
              trendMode={trendMode}
              onTrendModeChange={setTrendMode}
              providerFilter={providerFilter}
              onProviderFilterChange={setProviderFilter}
              kindFilter={kindFilter}
              onKindFilterChange={setKindFilter}
              onResetFilters={() => {
                setProviderFilter('all');
                setKindFilter('all');
                setLogStatusFilter('all');
                setLogSearch('');
              }}
              onTestFirstProvider={
                providers[0]
                  ? () => {
                      void handleRunTest(providers[0]);
                    }
                  : undefined
              }
            />

            <div className="admin-logs-toolbar">
              <div className="admin-logs-toolbar__left">
                <div className="analytics-segmented" role="group" aria-label="Filter status HTTP">
                  {(
                    [
                      { id: 'all', label: 'Semua' },
                      { id: 'ok', label: 'Berhasil' },
                      { id: 'err', label: 'Gagal' }
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`analytics-seg-btn${
                        logStatusFilter === item.id ? ' is-active' : ''
                      }`}
                      onClick={() => setLogStatusFilter(item.id)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <label className="admin-log-search" htmlFor="admin-log-search-input">
                  <Search size={14} aria-hidden="true" />
                  <input
                    id="admin-log-search-input"
                    type="search"
                    placeholder="Cari provider atau endpoint..."
                    value={logSearch}
                    onChange={(event) => setLogSearch(event.target.value)}
                  />
                </label>
              </div>

              <button
                className="btn btn--outline btn--xs"
                type="button"
                id="refresh-logs"
                onClick={() => {
                  void loadAdminData();
                }}
              >
                <RefreshCw size={13} aria-hidden="true" />
                Muat ulang log
              </button>
            </div>

            <div className="log-table-wrap">
              <table className="log-table">
                <caption className="sr-only">Log pemakaian provider AI</caption>
                <thead>
                  <tr>
                    <th scope="col">Waktu (WIB)</th>
                    <th scope="col">Provider</th>
                    <th scope="col">Endpoint</th>
                    <th scope="col">Status HTTP</th>
                    <th scope="col">Token</th>
                    <th scope="col">Latensi</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6}>
                        <span className="log-empty">
                          {logs.length === 0
                            ? 'Belum ada log pemakaian. Uji koneksi salah satu provider atau buat PRD untuk mencatat log.'
                            : 'Tidak ada log yang cocok dengan filter pencarian saat ini.'}
                        </span>
                      </td>
                    </tr>
                  ) : (
                    sortedLogs.map((log) => {
                      const ok = Number(log.statusCode) < 400;
                      const kindLabel = LOG_KIND_MAP[log.kind] || log.kind;
                      return (
                        <tr key={log.id}>
                          <td data-label="Waktu (WIB)">
                            <span className="log-time">{formatClock(log.createdAt)} WIB</span>
                            <span className="log-date">{formatDate(log.createdAt)}</span>
                          </td>
                          <td data-label="Provider">
                            <span className="log-provider">{log.providerName}</span>
                          </td>
                          <td data-label="Endpoint">{kindLabel}</td>
                          <td data-label="Status HTTP">
                            <span className={`log-code ${ok ? 'log-code--ok' : 'log-code--err'}`}>
                              {log.statusCode}
                            </span>
                          </td>
                          <td data-label="Token" className="tabular-nums">
                            {(Number(log.tokens) || 0).toLocaleString('id-ID')}
                          </td>
                          <td data-label="Latensi" className="tabular-nums">
                            {(Number(log.latencyMs) || 0).toLocaleString('id-ID')} ms
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {/* TAB 3: KUOTA & PENGATURAN */}
        {activeTab === 'quota' ? (
          <section
            key="tab-quota"
            id="tab-panel-quota"
            role="tabpanel"
            aria-labelledby="tab-btn-quota"
            className="admin-tab-panel tab-panel-enter"
          >
            <div className="admin-settings-grid">
              <form className="admin-quota" id="quota-form" onSubmit={handleQuotaSubmit} noValidate>
                <h2 className="admin-h2">
                  Kuota harian <em>pengguna.</em>
                </h2>
                <p className="admin-copy">
                  Mengatur batas maksimal pembuatan PRD baru (<code>DAILY_GENERATE_LIMIT</code>)
                  per pengguna per hari.
                </p>

                <div className="admin-quota__row">
                  <div className="field">
                    <label className="field__label" htmlFor="quota-input">
                      Batas generate per hari (1–20 PRD)
                    </label>
                    <input
                      className="input"
                      id="quota-input"
                      name="dailyLimit"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={20}
                      step={1}
                      value={dailyLimitInput}
                      aria-invalid={quotaInvalid ? 'true' : undefined}
                      aria-describedby="quota-hint quota-msg"
                      onChange={(event) => {
                        setDailyLimitInput(event.target.value);
                        if (quotaInvalid) setQuotaInvalid(false);
                      }}
                    />
                  </div>
                  <button
                    className="btn btn--primary btn--sm"
                    type="submit"
                    disabled={savingQuota}
                  >
                    {savingQuota ? 'Menyimpan...' : 'Simpan batas'}
                  </button>
                </div>

                <p className="field__hint" id="quota-hint">
                  Kuota akun admin saat ini: {quota.used} dari {quota.limit} terpakai (
                  {quota.remaining} tersisa). Direset otomatis pukul <strong>00.00 WIB</strong>.
                </p>

                {quotaMsg ? (
                  <p
                    className={`admin-quota__msg${quotaMsg.isError ? ' is-error' : ''}`}
                    id="quota-msg"
                    role="status"
                  >
                    {quotaMsg.text}
                  </p>
                ) : null}
              </form>

              <div className="admin-storage-stack">
                <article className="admin-storage-card">
                  <div className="admin-storage-card__head">
                    <span className="mono eyebrow">MODE PENYIMPANAN SERVER</span>
                    <span
                      className={`admin-storage-pill${
                        storageMode === 'firestore' ? ' is-firestore' : ' is-fallback'
                      }`}
                    >
                      {storageMode === 'firestore' ? (
                        <Database size={13} aria-hidden="true" />
                      ) : (
                        <HardDrive size={13} aria-hidden="true" />
                      )}
                      {storageLabel}
                    </span>
                  </div>
                  <p className="admin-storage-card__copy">{storageDesc}</p>
                </article>

                <article className="admin-storage-card">
                  <span className="mono eyebrow">MEKANISME KUOTA &amp; RESET</span>
                  <h3 className="admin-storage-card__title">Penegakan UID + Hash IP</h3>
                  <p className="admin-storage-card__copy">
                    Batas harian ditegakkan di backend per UID sesi Firebase Auth dan hash alamat
                    IP, serta otomatis kembali penuh setiap pukul <strong>00.00 WIB</strong>.
                  </p>
                </article>
              </div>
            </div>
          </section>
        ) : null}

        <ProviderDialog
          open={dialogOpen}
          provider={editingProvider}
          onClose={() => setDialogOpen(false)}
          onSubmit={handleProviderDialogSubmit}
          onCreateBatch={handleProviderBatchCreate}
        />

        <AppFooter />
      </div>
    </div>
  );
}
