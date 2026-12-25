import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BarChart3,
  ChevronDown,
  Cpu,
  Database,
  Download,
  GripVertical,
  HardDrive,
  Pencil,
  PlugZap,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ScrollText,
  Settings2,
  Sparkles,
  Trash2,
  Users,
  X
} from 'lucide-react';
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type DragEvent,
  type FormEvent
} from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { AdminMcpTab } from '../components/admin/AdminMcpTab';
import { AdminSystemTab } from '../components/admin/AdminSystemTab';
import { AuthDialog } from '../components/AuthDialog';
import { type AdminTrendMode } from '../components/AdminAnalytics';

const AdminLogsTab = lazy(() =>
  import('../components/admin/AdminLogsTab').then((m) => ({ default: m.AdminLogsTab }))
);
const AdminOverviewTab = lazy(() =>
  import('../components/admin/AdminOverviewTab').then((m) => ({ default: m.AdminOverviewTab }))
);
const AdminUsersTab = lazy(() =>
  import('../components/admin/AdminUsersTab').then((m) => ({ default: m.AdminUsersTab }))
);
import { AdminOutputConfigPanel } from '../components/AdminOutputConfigPanel';
import { AdminSkillsPanel } from '../components/AdminSkillsPanel';
import { AppFooter } from '../components/AppFooter';
import { AppTopline } from '../components/AppTopline';
import { Dialog } from '../components/Dialog';
import { ProcessingCard } from '../components/ProcessingCard';
import { ProviderDialog } from '../components/ProviderDialog';
import { StatePanel } from '../components/StatePanel';
import { ContextMeter, type ContextMeterItem } from '../components/ui/ContextMeter';
import { LatticeLoader } from '../components/ui/LatticeLoader';
import { RubberSegment } from '../components/ui/RubberSegment';
import { SlideCommit } from '../components/ui/SlideCommit';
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
  fetchAdminMcpStats,
  fetchAdminOutputConfig,
  fetchAdminOverview,
  fetchAdminProviderModels,
  fetchAdminProviders,
  fetchAdminSkills,
  fetchAdminSystem,
  fetchAdminUsers,
  reorderAdminProviders,
  testAdminProvider,
  updateAdminAiSlots,
  updateAdminDailyLimit,
  updateAdminProvider
} from '../services/api';
import type {
  AdminAiSlotRecord,
  AdminMcpStatsDto,
  AdminOverviewDto,
  AdminSystemDto,
  AdminUserItemDto,
  OutputConfigDto,
  ProviderDto,
  ProviderFormInput,
  QuotaOverviewDto,
  SkillDto,
  StorageMode,
  UsageLogDto
} from '../types';

type AdminTab = 'overview' | 'users' | 'providers' | 'output' | 'mcp' | 'logs' | 'system';
type ProviderSubTab = 'providers' | 'slots';
type OutputSubTab = 'output' | 'skills';

const FALLBACK_OUTPUT_CONFIG: OutputConfigDto = {
  globalStyleRules:
    'Gunakan bahasa Indonesia yang natural, jernih, lugas, dan konkret sesuai konteks pengguna. Hindari kalimat klise promosi atau klaim berlebihan tanpa bukti.',
  bannedPhrases: [
    'revolusioner',
    'tercanggih',
    'tanpa batas',
    'buka potensi penuh',
    'transformasi total',
    'solusi all-in-one terbaik',
    'di era digital saat ini'
  ],
  tasks: {
    clarify: { systemPrompt: '', temperature: 0.4, maxTokens: 2048 },
    prd: { systemPrompt: '', temperature: 0.35, maxTokens: 4096 },
    design: { systemPrompt: '', temperature: 0.35, maxTokens: 4096 },
    canvas: { systemPrompt: '', temperature: 0.45, maxTokens: 4096 },
    agents: { systemPrompt: '', temperature: 0.3, maxTokens: 4096 },
    claude: { systemPrompt: '', temperature: 0.3, maxTokens: 4096 },
    chat: { systemPrompt: '', temperature: 0.5, maxTokens: 2048 }
  }
};

interface ProviderStatusBadge {
  key: 'healthy' | 'cooldown' | 'error' | 'exhausted' | 'inactive';
  label: string;
  badgeClass: string;
  note: string;
}

interface ProviderTestBadge {
  ok: boolean;
  statusCode: number;
  latencyMs: number;
  message: string;
}

function getProviderStatus(
  provider: ProviderDto,
  latestTest?: ProviderTestBadge
): ProviderStatusBadge {
  if (!provider.isActive) {
    return {
      key: 'inactive',
      label: 'Nonaktif',
      badgeClass: 'bg-[#f5f5f5] text-[#525252] border-[#e5e5e5]',
      note: 'Dilewati saat fallback'
    };
  }
  if (Number(provider.cooldownUntil) > Date.now()) {
    return {
      key: 'cooldown',
      label: 'Cooldown',
      badgeClass: 'bg-[#fffbeb] text-[#b45309] border-[#fde68a]',
      note: 'Jeda sementara setelah error/limit'
    };
  }
  if (latestTest && !latestTest.ok) {
    return {
      key: 'error',
      label: latestTest.statusCode === 504 ? 'Timeout' : `Error ${latestTest.statusCode}`,
      badgeClass: 'bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]',
      note: 'Uji koneksi terakhir gagal'
    };
  }
  if (!latestTest && provider.lastTestOk === false) {
    const code = provider.lastTestStatusCode || 502;
    return {
      key: 'error',
      label: code === 504 ? 'Timeout' : `Error ${code}`,
      badgeClass: 'bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]',
      note: 'Uji koneksi tersimpan gagal'
    };
  }
  if (provider.usedToday >= provider.dailyLimit) {
    return {
      key: 'exhausted',
      label: 'Limit habis',
      badgeClass: 'bg-[#fffbeb] text-[#b45309] border-[#fde68a]',
      note: 'Dilewati sampai reset harian'
    };
  }
  return {
    key: 'healthy',
    label: 'Sehat',
    badgeClass: 'bg-[#f0fdf4] text-[#166534] border-[#bbf7d0]',
    note: 'Siap di urutan ini'
  };
}

function getPersistentHealthBadge(
  provider: ProviderDto,
  latestTest?: ProviderTestBadge
): { label: string; cls: string; timestamp?: string } {
  if (latestTest) {
    const secs = latestTest.latencyMs > 0 ? ` · ${(latestTest.latencyMs / 1000).toFixed(1)}s` : '';
    if (latestTest.ok) {
      return {
        label: `Sehat${secs}`,
        cls: 'bg-[#f0fdf4] text-[#166534] border-[#bbf7d0]',
        timestamp: 'Baru saja'
      };
    }
    return {
      label: latestTest.statusCode === 504 ? 'Timeout' : `Error ${latestTest.statusCode}`,
      cls: 'bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]',
      timestamp: 'Baru saja'
    };
  }
  if (provider.lastTestOk === true) {
    const secs =
      typeof provider.lastTestLatencyMs === 'number' && provider.lastTestLatencyMs > 0
        ? ` · ${(provider.lastTestLatencyMs / 1000).toFixed(1)}s`
        : '';
    return {
      label: `Sehat${secs}`,
      cls: 'bg-[#f0fdf4] text-[#166534] border-[#bbf7d0]',
      timestamp: provider.lastTestAt
        ? `${formatDate(provider.lastTestAt)} ${formatClock(provider.lastTestAt)}`
        : undefined
    };
  }
  if (provider.lastTestOk === false) {
    const code = provider.lastTestStatusCode || 502;
    return {
      label: code === 504 ? 'Timeout' : `Error ${code}`,
      cls: 'bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]',
      timestamp: provider.lastTestAt
        ? `${formatDate(provider.lastTestAt)} ${formatClock(provider.lastTestAt)}`
        : undefined
    };
  }
  return {
    label: 'Belum diuji',
    cls: 'bg-[#f5f5f5] text-[#525252] border-[#e5e5e5]'
  };
}

const LOG_KIND_MAP: Record<UsageLogDto['kind'], string> = {
  test: 'Uji koneksi',
  clarify: 'Klarifikasi',
  generate: 'Generate PRD',
  regenerate: 'Regenerate',
  tasks: 'Task Prompt',
  export: 'Ekspor',
  design: 'Live Canvas',
  chat: 'Chat Pomi'
};

export function Admin() {
  const { user, authReady, redirectPending, redirectError, clearRedirectError, signInGoogle, signOut } = useAuth();
  const navigate = useNavigate();
  const { syncHealth, syncQuota } = usePrdStore();
  const { showToast } = useToast();

  const googleAdmin = user && !user.isAnonymous ? user : null;
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [providerSubTab, setProviderSubTab] = useState<ProviderSubTab>('providers');
  const [outputSubTab, setOutputSubTab] = useState<OutputSubTab>('output');
  const [providers, setProviders] = useState<ProviderDto[]>([]);
  const [skills, setSkills] = useState<SkillDto[]>([]);
  const [aiSlots, setAiSlots] = useState<AdminAiSlotRecord[]>([]);
  const [outputConfig, setOutputConfig] = useState<OutputConfigDto>(FALLBACK_OUTPUT_CONFIG);
  const [defaultOutputConfig, setDefaultOutputConfig] = useState<OutputConfigDto>(
    FALLBACK_OUTPUT_CONFIG
  );
  const [savingSlots, setSavingSlots] = useState(false);
  const [manualSlotModels, setManualSlotModels] = useState<Record<string, boolean>>({});
  const [logs, setLogs] = useState<UsageLogDto[]>([]);
  const [quotaOverview, setQuotaOverview] = useState<QuotaOverviewDto | null>(null);
  const [storageMode, setStorageMode] = useState<StorageMode>('local');

  // New Control Center states
  const [overview, setOverview] = useState<AdminOverviewDto | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [usersList, setUsersList] = useState<AdminUserItemDto[]>([]);
  const [usersMeta, setUsersMeta] = useState<{ authUsersLoaded: boolean; firestoreConnected: boolean }>({
    authUsersLoaded: true,
    firestoreConnected: true
  });
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [mcpStats, setMcpStats] = useState<AdminMcpStatsDto | null>(null);
  const [mcpLoading, setMcpLoading] = useState(false);
  const [mcpError, setMcpError] = useState<string | null>(null);
  const [systemData, setSystemData] = useState<AdminSystemDto | null>(null);
  const [systemLoading, setSystemLoading] = useState(false);
  const [systemError, setSystemError] = useState<string | null>(null);
  const [testingAllProviders, setTestingAllProviders] = useState(false);

  // Overview & Logs filters
  const [trendMode, setTrendMode] = useState<AdminTrendMode>('hourly');
  const [providerFilter, setProviderFilter] = useState<string>('all');
  const [kindFilter, setKindFilter] = useState<UsageLogDto['kind'] | 'all'>('all');
  const [selectedLog, setSelectedLog] = useState<UsageLogDto | null>(null);

  // Daily quota settings
  const [dailyLimitInput, setDailyLimitInput] = useState('5');
  const [savedDailyLimit, setSavedDailyLimit] = useState(5);
  const [quotaMsg, setQuotaMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [quotaInvalid, setQuotaInvalid] = useState(false);
  const [savingQuota, setSavingQuota] = useState(false);

  // Loading & auth states
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  // Provider actions states
  const [pendingTests, setPendingTests] = useState<Record<string, boolean>>({});
  const [pendingModelImports, setPendingModelImports] = useState<Record<string, boolean>>({});
  const [pendingCooldownResets, setPendingCooldownResets] = useState<Record<string, boolean>>({});
  const [testResults, setTestResults] = useState<Record<string, ProviderTestBadge>>({});
  const [deleteProviderTarget, setDeleteProviderTarget] = useState<ProviderDto | null>(null);
  const [deletingProvider, setDeletingProvider] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [expandedProviderIds, setExpandedProviderIds] = useState<Record<string, boolean>>({});
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingProvider, setEditingProvider] = useState<ProviderDto | null>(null);

  const toggleProviderExpanded = (providerId: string) => {
    setExpandedProviderIds((prev) => ({
      ...prev,
      [providerId]: !prev[providerId]
    }));
  };

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    setOverviewError(null);
    try {
      const data = await fetchAdminOverview();
      setOverview(data);
    } catch (err) {
      setOverviewError(err instanceof Error ? err.message : 'Gagal memuat ringkasan analitik.');
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    setUsersError(null);
    try {
      const res = await fetchAdminUsers();
      setUsersList(Array.isArray(res.users) ? res.users : []);
      setUsersMeta({
        authUsersLoaded: res.authUsersLoaded,
        firestoreConnected: res.firestoreConnected
      });
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : 'Gagal memuat daftar pengguna.');
    } finally {
      setUsersLoading(false);
    }
  }, []);

  const loadMcpStats = useCallback(async () => {
    setMcpLoading(true);
    setMcpError(null);
    try {
      const res = await fetchAdminMcpStats();
      setMcpStats(res);
    } catch (err) {
      setMcpError(err instanceof Error ? err.message : 'Gagal memuat statistik MCP.');
    } finally {
      setMcpLoading(false);
    }
  }, []);

  const loadSystemData = useCallback(async () => {
    setSystemLoading(true);
    setSystemError(null);
    try {
      const res = await fetchAdminSystem();
      setSystemData(res);
    } catch (err) {
      setSystemError(err instanceof Error ? err.message : 'Gagal memuat status sistem.');
    } finally {
      setSystemLoading(false);
    }
  }, []);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setForbidden(false);
    setLoadError(null);
    try {
      const [provRes, logsRes, skillsRes, slotsRes, outputRes] = await Promise.all([
        fetchAdminProviders(),
        fetchAdminLogs(),
        fetchAdminSkills(),
        fetchAdminAiSlots().catch(() => ({ slots: [] as AdminAiSlotRecord[] })),
        fetchAdminOutputConfig().catch(() => null)
      ]);
      setProviders(Array.isArray(provRes.providers) ? provRes.providers : []);
      setSkills(Array.isArray(skillsRes.skills) ? skillsRes.skills : []);
      if (slotsRes?.slots && Array.isArray(slotsRes.slots)) {
        setAiSlots(slotsRes.slots);
      }
      if (outputRes?.outputConfig) {
        setOutputConfig(outputRes.outputConfig);
      }
      if (outputRes?.defaultConfig) {
        setDefaultOutputConfig(outputRes.defaultConfig);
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
      void loadOverview();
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
  }, [loadOverview, syncQuota]);

  useEffect(() => {
    if (!authReady || !googleAdmin) {
      setLoaded(false);
      setForbidden(false);
      setLoadError(null);
      setProviders([]);
      setSkills([]);
      setAiSlots([]);
      setLogs([]);
      setOverview(null);
      setUsersList([]);
      setMcpStats(null);
      setSystemData(null);
      return;
    }
    void loadAdminData();
  }, [authReady, googleAdmin?.uid, loadAdminData]);

  useEffect(() => {
    if (!loaded) return;
    if (activeTab === 'users' && usersList.length === 0 && !usersLoading) {
      void loadUsers();
    } else if (activeTab === 'mcp' && !mcpStats && !mcpLoading) {
      void loadMcpStats();
    } else if (activeTab === 'system' && !systemData && !systemLoading) {
      void loadSystemData();
    }
  }, [
    activeTab,
    loaded,
    loadMcpStats,
    loadSystemData,
    loadUsers,
    mcpLoading,
    mcpStats,
    systemData,
    systemLoading,
    usersList.length,
    usersLoading
  ]);

  useEffect(() => {
    if (!selectedLog) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedLog(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedLog]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    clearRedirectError();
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
    showToast('Keluar sesi berhasil.');
    navigate('/');
  };

  // Filtered logs for Overview analytics
  const analyticsFilteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (providerFilter !== 'all') {
        const logKey = log.providerId || log.providerName;
        if (logKey !== providerFilter) return false;
      }
      if (kindFilter !== 'all' && log.kind !== kindFilter) {
        return false;
      }
      return true;
    });
  }, [logs, providerFilter, kindFilter]);

  const slotTokenItems = useMemo<ContextMeterItem[]>(() => {
    const palette: Record<string, string> = {
      ringkas: '#16a34a',
      cepat: '#0ea5e9',
      standar: '#4338ca',
      arsitek: '#7c3aed',
      frontier: '#db2777'
    };
    const bySlot = new Map<string, { tokens: number; reqs: number }>();
    for (const log of logs) {
      const t = Math.max(0, Number(log.tokens) || 0);
      if (t <= 0) continue;
      const key = (log.slotId || '').toLowerCase();
      if (!key) continue;
      const cur = bySlot.get(key) ?? { tokens: 0, reqs: 0 };
      cur.tokens += t;
      cur.reqs += 1;
      bySlot.set(key, cur);
    }
    return Array.from(bySlot.entries()).map(([slot, stat]) => ({
      id: slot,
      label: slot.charAt(0).toUpperCase() + slot.slice(1),
      tokens: stat.tokens,
      meta: `${stat.reqs} req`,
      color: palette[slot] || '#525252'
    }));
  }, [logs]);

  if (!authReady) {
    return (
      <div className="app-main">
        <div className="app-wrap app-wrap--narrow">
          <AppTopline label="ADMIN" meta="MEMUAT SESI" />
          <StatePanel
            eyebrow="MEMERIKSA SESI"
            title={<>Memeriksa autentikasi...</>}
            copy="Menunggu status sesi Firebase Auth..."
          />
          <AppFooter />
        </div>
      </div>
    );
  }

  if (!googleAdmin) {
    return (
      <div className="app-main">
        <div className="app-wrap app-wrap--narrow">
          <AppTopline label="ADMIN" meta="AUTENTIKASI ADMIN" />
          <StatePanel
            eyebrow="KHUSUS ADMIN"
            title={
              <>
                Masuk sebagai <em>Admin.</em>
              </>
            }
            copy="Halaman ini dilindungi oleh Firebase Auth dan daftar email admin di server. Masuk dengan akun terdaftar untuk mengelola provider AI dan log pemakaian."
            errorText={authError || redirectError}
            actions={
              <>
                <button
                  className="btn btn--primary"
                  type="button"
                  id="admin-google-signin"
                  disabled={signingIn || redirectPending}
                  onClick={() => {
                    void handleGoogleSignIn();
                  }}
                >
                  {redirectPending
                    ? 'Menyelesaikan proses masuk…'
                    : signingIn
                      ? 'Membuka Google...'
                      : 'Masuk dengan Google'}
                </button>
                <button
                  className="btn btn--outline"
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                >
                  Masuk sebagai Admin
                </button>
                <Link className="btn btn--outline" to="/">
                  Kembali ke Beranda
                </Link>
              </>
            }
          />
          <AppFooter />
        </div>
        <AuthDialog open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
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
                Memuat <em>Admin Panel</em> dan konfigurasi gateway.
              </>
            }
            copy="Mengambil data provider, slot model, skill AI, dan log pemakaian dari server."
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
            eyebrow="ADMIN · GATEWAY AI"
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
      showToast(error instanceof Error ? error.message : 'Gagal mengubah prioritas.', 'error');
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
      showToast(
        res.ok
          ? `Uji koneksi selesai untuk ${provider.name} (${res.statusCode} · ${res.latencyMs} ms).`
          : `Uji koneksi gagal untuk ${provider.name}.`,
        res.ok ? 'success' : 'error'
      );
    } catch (error) {
      const apiErr = error instanceof ApiError ? error : null;
      const errData = apiErr?.data as {
        statusCode?: number;
        latencyMs?: number;
        message?: string;
        error?: string;
      } | null;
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
      showToast(`Uji koneksi gagal untuk ${provider.name}.`, 'error');
    } finally {
      setPendingTests((prev) => {
        const next = { ...prev };
        delete next[provider.id];
        return next;
      });
      try {
        const [logsRes, provRes] = await Promise.all([
          fetchAdminLogs(),
          fetchAdminProviders()
        ]);
        if (Array.isArray(logsRes.logs)) setLogs(logsRes.logs);
        if (Array.isArray(provRes.providers)) setProviders(provRes.providers);
      } catch {
        // Ignore silent refresh failure
      }
    }
  };

  const handleTestAllActiveProviders = async () => {
    const active = providers.filter((p) => p.isActive);
    if (active.length === 0 || testingAllProviders) return;
    setTestingAllProviders(true);
    try {
      await Promise.allSettled(active.map((p) => handleRunTest(p)));
      void loadOverview();
    } finally {
      setTestingAllProviders(false);
    }
  };

  const handleImportModelsForProvider = async (provider: ProviderDto) => {
    if (pendingModelImports[provider.id]) return;
    setPendingModelImports((prev) => ({ ...prev, [provider.id]: true }));
    try {
      const res = await fetchAdminProviderModels({
        baseUrl: provider.baseUrl,
        providerId: provider.id
      });
      const models = Array.isArray(res.models) ? res.models : [];
      setProviders((prev) =>
        prev.map((p) => (p.id === provider.id ? { ...p, availableModels: models } : p))
      );
      showToast(`${models.length} model diimpor dan disimpan untuk ${provider.name}.`);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : `Gagal mengimpor model dari ${provider.name}.`,
        'error'
      );
    } finally {
      setPendingModelImports((prev) => {
        const next = { ...prev };
        delete next[provider.id];
        return next;
      });
    }
  };

  const handleResetCooldown = async (provider: ProviderDto) => {
    if (pendingCooldownResets[provider.id]) return;
    setPendingCooldownResets((prev) => ({ ...prev, [provider.id]: true }));
    try {
      const res = await updateAdminProvider(provider.id, { resetCooldown: true });
      if (res.provider) {
        setProviders((prev) => prev.map((p) => (p.id === provider.id ? res.provider : p)));
      }
      showToast(`Cooldown untuk ${provider.name} berhasil direset.`);
      void syncHealth();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal mereset cooldown.', 'error');
    } finally {
      setPendingCooldownResets((prev) => {
        const next = { ...prev };
        delete next[provider.id];
        return next;
      });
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
      showToast(error instanceof Error ? error.message : 'Gagal mengubah status provider.', 'error');
    }
  };

  const handleDeleteProvider = async (provider: ProviderDto) => {
    setDeletingProvider(true);
    try {
      const res = await deleteAdminProvider(provider.id);
      setProviders((prev) => prev.filter((p) => p.id !== provider.id));
      if (res.storageMode) setStorageMode(res.storageMode);
      showToast(`Provider "${provider.name}" dihapus.`);
      void syncHealth();
      window.setTimeout(() => {
        setDeleteProviderTarget(null);
        setDeletingProvider(false);
      }, 360);
    } catch (error) {
      setDeletingProvider(false);
      showToast(error instanceof Error ? error.message : 'Gagal menghapus provider.', 'error');
      throw error;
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
    const existingKeys = new Set(
      providers.map((p) => `${p.baseUrl.trim().toLowerCase()}::${p.model.trim()}`)
    );
    const createdModels: string[] = [];
    let firstError: string | null = null;

    for (const item of items) {
      const dedupeKey = `${item.baseUrl.trim().toLowerCase()}::${item.model.trim()}`;
      if (existingKeys.has(dedupeKey)) {
        createdModels.push(item.model);
        continue;
      }
      try {
        const res = await createAdminProvider(item);
        if (res.provider) {
          existingKeys.add(dedupeKey);
          createdModels.push(item.model);
          setProviders((prev) => [...prev, res.provider!]);
        }
        if (res.storageMode) {
          setStorageMode(res.storageMode);
        }
      } catch (error) {
        if (!firstError) {
          firstError =
            error instanceof Error && error.message
              ? error.message
              : `Gagal menambahkan model ${item.model}.`;
        }
      }
    }

    if (createdModels.length) {
      if (firstError) {
        showToast(
          `${createdModels.length} dari ${items.length} provider berhasil ditambahkan; sisa model gagal.`,
          'error'
        );
      } else {
        showToast(`${createdModels.length} provider model ditambahkan berurutan.`);
      }
      void syncHealth();
    }

    return { createdModels, firstError };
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
      showToast(
        error instanceof Error ? error.message : 'Gagal menyimpan konfigurasi slot.',
        'error'
      );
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
        text: `Batas harian disimpan: ${res.dailyLimit} PRD per pengguna.`,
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

  const storageLabel =
    storageMode === 'firestore'
      ? 'Cloud Firestore · Permanen'
      : storageMode === 'tmp'
        ? 'Sementara (/tmp)'
        : 'File Lokal (dev)';

  const sortedSlots = aiSlots.slice().sort((a, b) => a.order - b.order);
  const freeSlots = sortedSlots.filter((s) => s.tier === 'free');
  const proSlots = sortedSlots.filter((s) => s.tier === 'pro');

  const renderSlotCard = (slot: AdminAiSlotRecord) => {
    const isPro = slot.tier === 'pro';
    const matchedProvider = providers.find((p) => p.id === slot.providerId);
    const modelOptions = matchedProvider
      ? Array.from(
          new Set(
            [matchedProvider.model, ...(matchedProvider.availableModels || [])].filter(Boolean)
          )
        )
      : [];
    const hasModelChoices = modelOptions.length > 0;
    const isManualMode =
      !hasModelChoices ||
      Boolean(manualSlotModels[slot.id]) ||
      (Boolean(slot.modelId) && !modelOptions.includes(slot.modelId));
    const activeChainCount = providers.filter((p) => p.isActive).length;
    const hasInactiveAssigned = Boolean(slot.providerId && (!matchedProvider || !matchedProvider.isActive));
    const noFallbackWarning = slot.enabled && activeChainCount < 2;

    return (
      <div
        key={slot.id}
        className="rounded-2xl border border-[#e5e5e5] bg-white p-4 sm:p-5 space-y-4"
      >
        {hasInactiveAssigned || noFallbackWarning ? (
          <div className="rounded-xl border border-[#fde68a] bg-[#fffbeb] px-3 py-2 flex items-start gap-2 text-xs text-[#92400e]">
            <AlertTriangle size={14} className="shrink-0 mt-0.5" />
            <span>
              {hasInactiveAssigned
                ? 'Provider yang dipilih sedang nonaktif atau sudah dihapus — slot ini berisiko gagal.'
                : 'Belum ada provider cadangan aktif (minimal 2 provider aktif untuk fallback otomatis).'}
            </span>
          </div>
        ) : null}

        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#f0ede6] pb-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-medium text-[#737373] tabular-nums">
                0{slot.order}
              </span>
              <h4 className="text-base font-semibold text-[#171717]">{slot.label}</h4>
              <span className="font-mono text-[11px] text-[#4338ca]">
                · {isPro ? 'Pro / Upgrade' : 'Gratis'}
              </span>
            </div>
            <p className="text-xs text-[#666666] mt-0.5">{slot.description}</p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={slot.enabled}
            aria-label={`Aktifkan slot ${slot.label}`}
            onClick={() => handleSlotFieldChange(slot.id, 'enabled', !slot.enabled)}
            className={`inline-flex items-center gap-2 min-h-[40px] px-3 rounded-full border text-xs font-medium transition shrink-0 ${
              slot.enabled
                ? 'bg-[#f0fdf4] border-[#bbf7d0] text-[#166534]'
                : 'bg-[#f5f5f5] border-[#e5e5e5] text-[#525252]'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${slot.enabled ? 'bg-[#16a34a]' : 'bg-[#a3a3a3]'}`}
              aria-hidden="true"
            />
            <span>{slot.enabled ? 'Aktif' : 'Nonaktif'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor={`slot-provider-${slot.id}`}
              className="block text-xs font-semibold text-[#171717] mb-1.5"
            >
              Provider
            </label>
            <select
              id={`slot-provider-${slot.id}`}
              value={slot.providerId || ''}
              onChange={(e) => {
                const nextProvId = e.target.value;
                handleSlotFieldChange(slot.id, 'providerId', nextProvId);
                setManualSlotModels((prev) => ({ ...prev, [slot.id]: false }));
              }}
              className="min-h-[42px] w-full rounded-xl border border-[#e5e5e5] bg-white px-3 py-2 text-xs text-[#171717] focus:border-[#4338ca] focus:outline-none"
            >
              <option value="">Default Gateway (Otomatis)</option>
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.model}){!p.isActive ? ' · Nonaktif' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor={`slot-model-${slot.id}`}
                className="text-xs font-semibold text-[#171717]"
              >
                Model ID
              </label>
              {hasModelChoices ? (
                <button
                  type="button"
                  onClick={() =>
                    setManualSlotModels((prev) => ({
                      ...prev,
                      [slot.id]: !isManualMode
                    }))
                  }
                  className="text-[11px] font-medium text-[#4338ca] hover:underline"
                >
                  {isManualMode ? 'Pilih dari daftar model' : 'Input manual'}
                </button>
              ) : null}
            </div>

            {!isManualMode && hasModelChoices ? (
              <select
                id={`slot-model-${slot.id}`}
                value={slot.modelId || ''}
                onChange={(e) => {
                  if (e.target.value === '__manual__') {
                    setManualSlotModels((prev) => ({ ...prev, [slot.id]: true }));
                    return;
                  }
                  handleSlotFieldChange(slot.id, 'modelId', e.target.value);
                }}
                className="min-h-[42px] w-full rounded-xl border border-[#e5e5e5] bg-white px-3 py-2 font-mono text-xs text-[#171717] focus:border-[#4338ca] focus:outline-none"
              >
                <option value="">Bawaan provider ({matchedProvider?.model})</option>
                {modelOptions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
                <option value="__manual__">+ Ketik Model ID manual...</option>
              </select>
            ) : (
              <input
                type="text"
                id={`slot-model-${slot.id}`}
                value={slot.modelId || ''}
                placeholder="Kosongkan untuk model bawaan provider"
                onChange={(e) => handleSlotFieldChange(slot.id, 'modelId', e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-[#e5e5e5] bg-white px-3 py-2 font-mono text-xs text-[#171717] focus:border-[#4338ca] focus:outline-none"
              />
            )}
          </div>
        </div>
      </div>
    );
  };

  const activeFallbackChain = providers.filter((p) => p.isActive);

  const tabs: Array<{ id: AdminTab; label: string; icon: typeof BarChart3; count?: number }> = [
    { id: 'overview', label: 'Ringkasan', icon: BarChart3 },
    { id: 'users', label: 'Pengguna', icon: Users, count: usersList.length || undefined },
    { id: 'providers', label: 'Provider', icon: Cpu, count: providers.length },
    { id: 'output', label: 'Output AI', icon: Sparkles },
    { id: 'mcp', label: 'MCP', icon: PlugZap },
    { id: 'logs', label: 'Log', icon: ScrollText, count: logs.length },
    { id: 'system', label: 'Sistem', icon: Settings2 }
  ];

  return (
    <div className="min-h-[100dvh] bg-[#fcfbf9] text-[#171717] overflow-x-clip">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-[calc(var(--header-h)+1.25rem)] pb-16">
        {/* Compact Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#666666]">
              <Link to="/" className="hover:text-[#171717] transition">
                Promptin.Aja
              </Link>
              <span aria-hidden="true">/</span>
              <span className="text-[#171717] font-medium">Admin</span>
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[#171717] tracking-tight [text-wrap:balance]">
              Admin Panel
            </h1>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#666666]">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-[#171717]">
                {storageMode === 'firestore' ? (
                  <Database size={12} className="text-[#16a34a] shrink-0" aria-hidden="true" />
                ) : (
                  <HardDrive size={12} className="text-[#b45309] shrink-0" aria-hidden="true" />
                )}
                <span>{storageLabel}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate max-w-[220px] sm:max-w-none">{googleAdmin.email || ''}</span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                id="admin-signout"
                onClick={() => {
                  void handleSignOut();
                }}
                className="text-[#4338ca] font-medium hover:underline"
              >
                Keluar
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              id="admin-refresh-all"
              disabled={loading}
              aria-label="Refresh data admin"
              onClick={() => {
                void loadAdminData();
              }}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-full border border-[#e5e5e5] bg-white text-xs font-medium text-[#171717] hover:border-[#171717] transition disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw
                size={14}
                className={loading ? 'animate-spin' : ''}
                aria-hidden="true"
              />
              <span>{loading ? 'Menyegarkan...' : 'Refresh Data'}</span>
            </button>
          </div>
        </header>

        {/* Sticky Horizontal Scrollable 7-Tab Bar */}
        <nav
          className="sticky top-[var(--header-h)] z-30 -mx-4 sm:-mx-6 px-4 sm:px-6 bg-[#fcfbf9]/95 backdrop-blur-md flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-[#e5e5e5] mb-6"
          role="tablist"
          aria-label="Navigasi Admin Panel"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`tab-btn-${tab.id}`}
                aria-selected={active}
                aria-controls={`tab-panel-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`relative inline-flex items-center gap-1.5 min-h-[44px] px-3 sm:px-3.5 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition cursor-pointer ${
                  active
                    ? 'border-[#4338ca] text-[#171717]'
                    : 'border-transparent text-[#666666] hover:text-[#171717]'
                }`}
              >
                <Icon size={14} className={active ? 'text-[#4338ca]' : 'text-[#737373]'} aria-hidden="true" />
                <span>{tab.label}</span>
                {typeof tab.count === 'number' ? (
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? 'text-[#4338ca]' : 'text-[#8c8c8c]'
                    }`}
                  >
                    {tab.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* TAB 1: RINGKASAN */}
        {activeTab === 'overview' ? (
          <section
            key="tab-overview"
            id="tab-panel-overview"
            role="tabpanel"
            aria-labelledby="tab-btn-overview"
            className="admin-tab-enter"
          >
            <Suspense
              fallback={
                <div className="py-12 flex justify-center">
                  <LatticeLoader grid={3} pattern="pulse" shape="round" color="#4338ca" label="Memuat ringkasan…" />
                </div>
              }
            >
              <AdminOverviewTab
                overview={overview}
                overviewLoading={overviewLoading}
                overviewError={overviewError}
                onRefreshOverview={() => void loadOverview()}
                providers={providers}
                allLogs={logs}
                filteredLogs={analyticsFilteredLogs}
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
                }}
                onTestFirstProvider={
                  providers[0]
                    ? () => {
                        void handleRunTest(providers[0]);
                      }
                    : undefined
                }
                onNavigateTab={(t) => setActiveTab(t)}
                dailyLimitInput={dailyLimitInput}
                savedDailyLimit={savedDailyLimit}
                quotaMsg={quotaMsg}
                quotaInvalid={quotaInvalid}
                savingQuota={savingQuota}
                onDailyLimitInputChange={(v) => {
                  setDailyLimitInput(v);
                  if (quotaInvalid) setQuotaInvalid(false);
                }}
                onSaveDailyLimit={handleQuotaSubmit}
              />
            </Suspense>
          </section>
        ) : null}

        {/* TAB 2: PENGGUNA & KUOTA */}
        {activeTab === 'users' ? (
          <section
            key="tab-users"
            id="tab-panel-users"
            role="tabpanel"
            aria-labelledby="tab-btn-users"
            className="admin-tab-enter"
          >
            <Suspense
              fallback={
                <div className="py-12 flex justify-center">
                  <LatticeLoader grid={3} pattern="pulse" shape="round" color="#4338ca" label="Memuat pengguna…" />
                </div>
              }
            >
              <AdminUsersTab
                users={usersList}
                loading={usersLoading}
                error={usersError}
                authUsersLoaded={usersMeta.authUsersLoaded}
                firestoreConnected={usersMeta.firestoreConnected}
                onRefresh={() => void loadUsers()}
              />
            </Suspense>
          </section>
        ) : null}
        {/* TAB 3: PROVIDER AI & SLOT AI */}
        {activeTab === 'providers' ? (
          <section
            key="tab-providers"
            id="tab-panel-providers"
            role="tabpanel"
            aria-labelledby="tab-btn-providers"
            className="space-y-5 admin-tab-enter"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <RubberSegment
                ariaLabel="Sub-tab Provider dan Slot AI"
                value={providerSubTab}
                onChange={setProviderSubTab}
                options={[
                  { value: 'providers', label: `Provider (${providers.length})` },
                  { value: 'slots', label: `Slot AI (${aiSlots.length || 5})` }
                ]}
              />

              {providerSubTab === 'providers' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={testingAllProviders || activeFallbackChain.length === 0}
                    onClick={() => void handleTestAllActiveProviders()}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-full border border-[#c7d2fe] bg-[#eef2ff] text-[#4338ca] text-xs font-semibold hover:bg-[#e0e7ff] transition disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <Activity size={14} aria-hidden="true" />
                    <span>
                      {testingAllProviders ? 'Menguji Semua…' : 'Uji Semua Provider Aktif'}
                    </span>
                  </button>
                  <button
                    type="button"
                    id="add-provider"
                    onClick={() => {
                      setEditingProvider(null);
                      setDialogOpen(true);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 rounded-full bg-[#171717] text-white text-xs font-medium hover:bg-[#4338ca] transition shrink-0 whitespace-nowrap cursor-pointer"
                  >
                    <Plus size={15} aria-hidden="true" />
                    <span>Tambah Provider</span>
                  </button>
                </div>
              ) : null}
            </div>

            {/* Compact 1-row visual fallback chain */}
            {activeFallbackChain.length > 0 ? (
              <div className="rounded-2xl border border-black/10 bg-white px-4 py-3 overflow-x-auto">
                <div className="flex items-center gap-2 min-w-max">
                  <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#737373] mr-1">
                    Alur Fallback:
                  </span>
                  {activeFallbackChain.map((prov, idx) => (
                    <div key={prov.id} className="inline-flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium ${
                          idx === 0
                            ? 'bg-[#eef2ff] border-[#c7d2fe] text-[#4338ca]'
                            : 'bg-[#fcfbf9] border-black/10 text-[#171717]'
                        }`}
                      >
                        <span className="font-mono text-[10px] opacity-75">
                          {idx === 0 ? 'Utama' : `Cadangan ${idx}`}
                        </span>
                        <span className="font-semibold">{prov.name}</span>
                      </span>
                      {idx < activeFallbackChain.length - 1 ? (
                        <ArrowRight size={13} className="text-[#a3a3a3] shrink-0" />
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {providerSubTab === 'providers' ? (
              <>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <h2 className="font-serif text-xl sm:text-2xl font-normal text-[#171717]">
                  Provider AI &amp; Urutan Fallback
                </h2>
                <p className="text-xs sm:text-sm text-[#666666] mt-0.5">
                  Dipanggil dari prioritas atas ke bawah. API key terenkripsi AES-256-GCM dan tidak pernah dikirim ulang ke browser.
                </p>
              </div>
            </div>

            {providers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#d4d4d4] bg-white p-6 sm:p-8 text-center space-y-3">
                <p className="font-serif text-xl text-[#171717]">Belum ada provider AI tersimpan</p>
                <p className="text-xs sm:text-sm text-[#666666] max-w-md mx-auto">
                  Tambahkan Gemini, NVIDIA NIM, atau endpoint OpenAI-compatible lain untuk mengaktifkan fallback otomatis dan pemetaan 5 slot model.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setEditingProvider(null);
                    setDialogOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-5 rounded-full bg-[#171717] text-white text-xs font-medium hover:bg-[#4338ca] transition"
                >
                  <Plus size={15} aria-hidden="true" />
                  <span>Tambah Provider Pertama</span>
                </button>
              </div>
            ) : (
              <ol className="space-y-3.5" id="provider-list" aria-label="Daftar provider berdasarkan prioritas">
                {providers.map((provider, index) => {
                  const status = getProviderStatus(provider, testResults[provider.id]);
                  const isCooldown = Number(provider.cooldownUntil) > Date.now();
                  const pendingTest = Boolean(pendingTests[provider.id]);
                  const pendingImport = Boolean(pendingModelImports[provider.id]);
                  const pendingReset = Boolean(pendingCooldownResets[provider.id]);
                  const testResult = testResults[provider.id];
                  const savedModelsCount = provider.availableModels?.length
                    ? provider.availableModels.length
                    : 1;
                  const used = Math.max(0, Number(provider.usedToday) || 0);
                  const limit = Math.max(1, Number(provider.dailyLimit) || 1);
                  const usagePct = Math.min(100, Math.round((used / limit) * 100));
                  const isExpanded = Boolean(expandedProviderIds[provider.id]);
                  const providerLogs = logs
                    .filter((l) => l.providerId === provider.id || l.providerName === provider.name)
                    .slice(0, 5);
                  const modelList =
                    provider.availableModels && provider.availableModels.length > 0
                      ? provider.availableModels
                      : [provider.model];

                  return (
                    <li
                      key={provider.id}
                      className={`provider-card bg-white ${
                        dragId === provider.id ? 'is-dragging' : ''
                      } ${dragOverId === provider.id ? 'is-drag-over' : ''} ${
                        isExpanded ? 'is-expanded' : ''
                      } ${!provider.isActive ? 'is-inactive opacity-80' : ''}`}
                      onClick={(event) => {
                        const target = event.target as HTMLElement | null;
                        if (
                          target?.closest(
                            'button, a, input, select, textarea, [data-stop-card-toggle="true"]'
                          )
                        ) {
                          return;
                        }
                        toggleProviderExpanded(provider.id);
                      }}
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
                        const draggedId = dragId || event.dataTransfer?.getData('text/plain') || '';
                        if (draggedId && draggedId !== provider.id) {
                          handleDropProvider(draggedId, provider.id);
                        }
                      }}
                    >
                      {/* Top Row */}
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            className="hidden sm:inline-flex items-center justify-center w-7 h-7 mt-0.5 rounded-lg text-[#a3a3a3] hover:text-[#171717] hover:bg-[#f3f0e8] cursor-grab shrink-0"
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
                                  // Ignore
                                }
                              }
                            }}
                            onDragEnd={() => {
                              setDragId(null);
                              setDragOverId(null);
                            }}
                          >
                            <GripVertical size={15} />
                          </span>

                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-medium text-[#737373] tabular-nums">
                                #{String(index + 1).padStart(2, '0')}
                              </span>
                              <h3 className="text-base font-semibold text-[#171717] truncate">
                                {provider.name}
                              </h3>
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-mono text-[11px] font-medium ${status.badgeClass}`}
                              >
                                {status.label}
                              </span>
                              {(() => {
                                const health = getPersistentHealthBadge(provider, testResult);
                                return (
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono text-[10px] font-medium ${health.cls}`}
                                    title={health.timestamp ? `Uji terakhir: ${health.timestamp}` : 'Belum pernah diuji'}
                                  >
                                    {health.label}
                                    {health.timestamp ? (
                                      <span className="opacity-70">({health.timestamp})</span>
                                    ) : null}
                                  </span>
                                );
                              })()}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#666666] font-mono">
                              <span className="text-[#171717]">{provider.model}</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{savedModelsCount} model tersimpan</span>
                              <span aria-hidden="true">·</span>
                              <span>Tersimpan · terenkripsi ({provider.keyMask})</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={provider.isActive}
                            onClick={() => {
                              void handleToggleActive(provider);
                            }}
                            className={`inline-flex items-center gap-2 min-h-[40px] px-3 rounded-full border text-xs font-medium transition ${
                              provider.isActive
                                ? 'bg-[#f0fdf4] border-[#bbf7d0] text-[#166534]'
                                : 'bg-[#f5f5f5] border-[#e5e5e5] text-[#525252]'
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${
                                provider.isActive ? 'bg-[#16a34a]' : 'bg-[#a3a3a3]'
                              }`}
                              aria-hidden="true"
                            />
                            <span>{provider.isActive ? 'Aktif' : 'Nonaktif'}</span>
                          </button>

                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            aria-controls={`provider-extra-${provider.id}`}
                            aria-label={
                              isExpanded
                                ? `Tutup detail ${provider.name}`
                                : `Lihat metadata & log ${provider.name}`
                            }
                            onClick={() => toggleProviderExpanded(provider.id)}
                            className={`inline-flex items-center justify-center w-9 h-9 rounded-full border transition ${
                              isExpanded
                                ? 'border-[#4338ca]/40 bg-indigo-50 text-[#4338ca]'
                                : 'border-[#e5e5e5] bg-[#fcfbf9] text-[#525252] hover:border-[#171717] hover:text-[#171717]'
                            }`}
                          >
                            <ChevronDown
                              size={15}
                              aria-hidden="true"
                              className={`transition-transform duration-200 ${
                                isExpanded ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      {/* Endpoint & Quota Usage */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#f0ede6] text-xs">
                        <div className="min-w-0">
                          <span className="block font-mono text-[10px] uppercase tracking-[0.06em] text-[#737373]">
                            Endpoint
                          </span>
                          <span className="font-mono text-xs text-[#525252] truncate block mt-0.5">
                            {provider.baseUrl}
                          </span>
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between font-mono text-[11px] text-[#525252] tabular-nums">
                            <span>Pemakaian harian</span>
                            <span>
                              {used.toLocaleString('id-ID')} / {limit.toLocaleString('id-ID')} ({usagePct}%)
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[#f3f0e8] overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                usagePct >= 90 ? 'bg-[#dc2626]' : 'bg-[#4338ca]'
                              }`}
                              style={{ width: `${usagePct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Connection Test / Model Import LatticeLoader */}
                      {pendingTest || pendingImport ? (
                        <div className="rounded-xl border border-[#c7d2fe] bg-[#eef2ff] px-3.5 py-2.5">
                          <LatticeLoader
                            grid={3}
                            pattern={pendingTest ? 'orbit' : 'dots'}
                            shape="round"
                            color="#4338ca"
                            cellSize={5}
                            gap={2}
                            fontSize={12}
                            label={
                              pendingTest
                                ? `Menguji koneksi ${provider.name}...`
                                : `Mengimpor daftar model ${provider.name}...`
                            }
                          />
                        </div>
                      ) : testResult ? (
                        <div
                          role="status"
                          className={`rounded-xl border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
                            testResult.ok
                              ? 'bg-[#f0fdf4] border-[#bbf7d0] text-[#166534]'
                              : 'bg-[#fef2f2] border-[#fecaca] text-[#991b1b]'
                          }`}
                        >
                          <span className="font-mono font-medium tabular-nums">
                            HTTP {testResult.statusCode} · {testResult.latencyMs} ms
                          </span>
                          <span className="break-words">{testResult.message}</span>
                        </div>
                      ) : null}

                      {/* Actions Row */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#f0ede6]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={pendingTest}
                            onClick={() => {
                              void handleRunTest(provider);
                            }}
                            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-[#e5e5e5] bg-[#fcfbf9] text-xs font-medium text-[#171717] hover:border-[#171717] transition disabled:opacity-50"
                          >
                            <Activity size={13} aria-hidden="true" />
                            <span>{pendingTest ? 'Menguji...' : 'Uji Koneksi'}</span>
                          </button>

                          <button
                            type="button"
                            disabled={pendingImport}
                            onClick={() => {
                              void handleImportModelsForProvider(provider);
                            }}
                            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-[#e5e5e5] bg-[#fcfbf9] text-xs font-medium text-[#171717] hover:border-[#171717] transition disabled:opacity-50"
                          >
                            <Download size={13} aria-hidden="true" />
                            <span>{pendingImport ? 'Mengimpor...' : 'Impor Model'}</span>
                          </button>

                          <button
                            type="button"
                            aria-label={`Naikkan prioritas ${provider.name}`}
                            disabled={index === 0}
                            onClick={() => handleMoveProvider(provider.id, -1)}
                            className="inline-flex items-center justify-center gap-1 min-h-[40px] px-3 rounded-xl border border-[#e5e5e5] bg-white text-xs font-medium text-[#171717] hover:border-[#171717] transition disabled:opacity-35"
                          >
                            <ArrowUp size={13} aria-hidden="true" />
                            <span>Naik</span>
                          </button>

                          <button
                            type="button"
                            aria-label={`Turunkan prioritas ${provider.name}`}
                            disabled={index === providers.length - 1}
                            onClick={() => handleMoveProvider(provider.id, 1)}
                            className="inline-flex items-center justify-center gap-1 min-h-[40px] px-3 rounded-xl border border-[#e5e5e5] bg-white text-xs font-medium text-[#171717] hover:border-[#171717] transition disabled:opacity-35"
                          >
                            <ArrowDown size={13} aria-hidden="true" />
                            <span>Turun</span>
                          </button>

                          {isCooldown ? (
                            <button
                              type="button"
                              disabled={pendingReset}
                              onClick={() => {
                                void handleResetCooldown(provider);
                              }}
                              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-[#fde68a] bg-[#fffbeb] text-xs font-medium text-[#b45309] hover:border-[#b45309] transition disabled:opacity-50"
                            >
                              <RotateCcw size={13} aria-hidden="true" />
                              <span>{pendingReset ? 'Mereset...' : 'Reset Cooldown'}</span>
                            </button>
                          ) : null}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProvider(provider);
                              setDialogOpen(true);
                            }}
                            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-[#e5e5e5] bg-white text-xs font-medium text-[#171717] hover:border-[#171717] transition"
                          >
                            <Pencil size={13} aria-hidden="true" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeleteProviderTarget(provider)}
                            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-[#e5e5e5] bg-white text-xs font-medium text-[#b91c1c] hover:border-[#fca5a5] transition"
                          >
                            <Trash2 size={13} aria-hidden="true" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </div>

                      {/* Expandable Extra Metadata & Provider Logs */}
                      <div
                        id={`provider-extra-${provider.id}`}
                        className={`provider-card__drawer${isExpanded ? ' is-open' : ''}`}
                        aria-hidden={!isExpanded}
                      >
                        <div className="provider-card__drawer-inner">
                          <div
                            data-stop-card-toggle="true"
                            className="pt-3 mt-1 border-t border-[#f0ede6] space-y-3.5"
                          >
                            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                              <div className="rounded-xl bg-[#fcfbf9] border border-[#f0ede6] p-2.5 min-w-0">
                                <dt className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#737373]">
                                  ID Provider
                                </dt>
                                <dd className="font-mono text-[11px] text-[#171717] mt-1 truncate">
                                  {provider.id}
                                </dd>
                              </div>
                              <div className="rounded-xl bg-[#fcfbf9] border border-[#f0ede6] p-2.5 min-w-0">
                                <dt className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#737373]">
                                  Prioritas &amp; Jeda
                                </dt>
                                <dd className="font-mono text-[11px] text-[#171717] mt-1 truncate tabular-nums">
                                  #{String(index + 1).padStart(2, '0')} ·{' '}
                                  {isCooldown
                                    ? `Hingga ${formatClock(new Date(provider.cooldownUntil).toISOString())}`
                                    : 'Siap pakai'}
                                </dd>
                              </div>
                              <div className="rounded-xl bg-[#fcfbf9] border border-[#f0ede6] p-2.5 min-w-0">
                                <dt className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#737373]">
                                  Dibuat
                                </dt>
                                <dd className="font-mono text-[11px] text-[#171717] mt-1 truncate tabular-nums">
                                  {formatDate(provider.createdAt)} · {formatClock(provider.createdAt)}
                                </dd>
                              </div>
                              <div className="rounded-xl bg-[#fcfbf9] border border-[#f0ede6] p-2.5 min-w-0">
                                <dt className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#737373]">
                                  Diperbarui
                                </dt>
                                <dd className="font-mono text-[11px] text-[#171717] mt-1 truncate tabular-nums">
                                  {formatDate(provider.updatedAt)} · {formatClock(provider.updatedAt)}
                                </dd>
                              </div>
                            </dl>

                            <div className="space-y-1.5">
                              <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#737373]">
                                Daftar Model ({modelList.length})
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {modelList.slice(0, 12).map((modelName) => (
                                  <span
                                    key={modelName}
                                    className={`inline-flex items-center px-2 py-0.5 rounded-lg border font-mono text-[11px] ${
                                      modelName === provider.model
                                        ? 'bg-indigo-50 border-[#4338ca]/30 text-[#4338ca] font-medium'
                                        : 'bg-[#fcfbf9] border-[#e5e5e5] text-[#525252]'
                                    }`}
                                  >
                                    {modelName}
                                  </span>
                                ))}
                                {modelList.length > 12 ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-[#f5f4f0] font-mono text-[11px] text-[#666666]">
                                    +{modelList.length - 12} lainnya
                                  </span>
                                ) : null}
                              </div>
                            </div>

                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#737373]">
                                  Log Terbaru ({providerLogs.length})
                                </p>
                                {providerLogs.length > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveTab('logs');
                                    }}
                                    className="font-mono text-[11px] text-[#4338ca] hover:underline"
                                  >
                                    Lihat semua di tab Log
                                  </button>
                                ) : null}
                              </div>

                              {providerLogs.length === 0 ? (
                                <p className="text-xs text-[#737373] rounded-xl bg-[#fcfbf9] border border-[#f0ede6] px-3 py-2.5">
                                  Belum ada log pemakaian untuk provider ini.
                                </p>
                              ) : (
                                <ul className="divide-y divide-[#f0ede6] rounded-xl border border-[#e5e5e5] bg-[#fcfbf9] overflow-hidden">
                                  {providerLogs.map((logItem) => {
                                    const ok = Number(logItem.statusCode) < 400;
                                    const kindLabel = LOG_KIND_MAP[logItem.kind] || logItem.kind;
                                    return (
                                      <li key={logItem.id}>
                                        <button
                                          type="button"
                                          onClick={() => setSelectedLog(logItem)}
                                          className="w-full px-3 py-2 text-left flex flex-wrap items-center justify-between gap-2 hover:bg-white transition text-xs"
                                        >
                                          <div className="min-w-0 flex items-center gap-2">
                                            <span
                                              className={`inline-flex items-center px-1.5 py-0.5 rounded-md border font-mono text-[10px] tabular-nums shrink-0 ${
                                                ok
                                                  ? 'bg-[#f0fdf4] border-[#bbf7d0] text-[#166534]'
                                                  : 'bg-[#fef2f2] border-[#fecaca] text-[#991b1b]'
                                              }`}
                                            >
                                              {logItem.statusCode}
                                            </span>
                                            <span className="font-medium text-[#171717] truncate">
                                              {kindLabel}
                                            </span>
                                            {logItem.slotId ? (
                                              <span className="font-mono text-[10px] text-[#666666] truncate hidden sm:inline">
                                                · {logItem.slotId}
                                              </span>
                                            ) : null}
                                          </div>
                                          <div className="font-mono text-[11px] text-[#525252] tabular-nums shrink-0">
                                            {(Number(logItem.latencyMs) || 0).toLocaleString('id-ID')} ms ·{' '}
                                            {formatClock(logItem.createdAt)}
                                          </div>
                                        </button>
                                      </li>
                                    );
                                  })}
                                </ul>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
              </>
            ) : (
              <div className="space-y-6">
            <div>
              <h2 className="font-serif text-xl sm:text-2xl font-normal text-[#171717]">
                Slot Model AI (Gratis vs Pro)
              </h2>
              <p className="text-xs sm:text-sm text-[#666666] mt-1 max-w-2xl">
                Petakan 5 pilihan AI ke provider tersimpan dan tentukan Model ID backend. Nama model mentah tetap tersembunyi dari frontend publik.
              </p>
            </div>

            <ContextMeter
              title="Distribusi Token per Slot Model"
              subtitle="Klik untuk rincian Ringkas, Cepat, Standar, Arsitek, & Frontier"
              items={slotTokenItems}
              segments={48}
              radius={22}
              surfaceColor="#fcfbf9"
              color="#171717"
            />

            {/* Group 1: Gratis */}
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-[#e5e5e5] pb-2">
                <h3 className="font-mono text-xs font-semibold uppercase tracking-[0.06em] text-[#166534]">
                  Gratis · Ringkas, Cepat, Standar
                </h3>
                <span className="font-mono text-xs text-[#666666] tabular-nums">
                  {freeSlots.length} slot
                </span>
              </div>
              <div className="space-y-3">{freeSlots.map(renderSlotCard)}</div>
            </div>

            {/* Group 2: Pro / Upgrade */}
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-[#e5e5e5] pb-2">
                <h3 className="font-mono text-xs font-semibold uppercase tracking-[0.06em] text-[#4338ca]">
                  Pro / Upgrade · Arsitek &amp; Frontier
                </h3>
                <span className="font-mono text-xs text-[#666666] tabular-nums">
                  {proSlots.length} slot
                </span>
              </div>
              <div className="space-y-3">{proSlots.map(renderSlotCard)}</div>
            </div>

            {/* Sticky Save Bar */}
            <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e5e5e5] bg-white/95 backdrop-blur-md px-4 py-3 shadow-[0_12px_32px_rgba(23,23,23,0.08)]">
              <p className="text-xs text-[#666666]">
                Pengguna slot Gratis tidak akan pernah diarahkan ke provider slot Pro.
              </p>
              <button
                type="button"
                disabled={savingSlots}
                onClick={() => {
                  void handleSaveAiSlots();
                }}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 rounded-full bg-[#171717] text-white text-xs font-medium hover:bg-[#4338ca] transition disabled:opacity-50 w-full sm:w-auto"
              >
                <Save size={14} aria-hidden="true" />
                <span>{savingSlots ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
              </button>
              </div>
            </div>
            )}
          </section>
        ) : null}

        {/* TAB 4: OUTPUT AI & SKILL AI */}
        {activeTab === 'output' ? (
          <section
            key="tab-output"
            id="tab-panel-output"
            role="tabpanel"
            aria-labelledby="tab-btn-output"
            className="space-y-5 admin-tab-enter"
          >
            <RubberSegment
              ariaLabel="Sub-tab Output AI dan Skill AI"
              value={outputSubTab}
              onChange={setOutputSubTab}
              options={[
                { value: 'output', label: 'Output AI' },
                { value: 'skills', label: `Skill AI (${skills.length})` }
              ]}
            />
            {outputSubTab === 'output' ? (
              <AdminOutputConfigPanel
                outputConfig={outputConfig}
                defaultConfig={defaultOutputConfig}
                onConfigChange={setOutputConfig}
                onStorageMode={setStorageMode}
                onToast={showToast}
              />
            ) : (
              <AdminSkillsPanel
                skills={skills}
                onSkillsChange={setSkills}
                onStorageMode={setStorageMode}
                onToast={showToast}
              />
            )}
          </section>
        ) : null}

        {/* TAB 5: MCP & HARNESS BRIDGE */}
        {activeTab === 'mcp' ? (
          <section
            key="tab-mcp"
            id="tab-panel-mcp"
            role="tabpanel"
            aria-labelledby="tab-btn-mcp"
            className="admin-tab-enter"
          >
            <AdminMcpTab
              stats={mcpStats}
              loading={mcpLoading}
              error={mcpError}
              onRefresh={() => void loadMcpStats()}
            />
          </section>
        ) : null}

        {/* TAB 6: LOG AI */}
        {activeTab === 'logs' ? (
          <section
            key="tab-logs"
            id="tab-panel-logs"
            role="tabpanel"
            aria-labelledby="tab-btn-logs"
            className="admin-tab-enter"
          >
            <Suspense
              fallback={
                <div className="py-12 flex justify-center">
                  <LatticeLoader grid={3} pattern="pulse" shape="round" color="#4338ca" label="Memuat log AI…" />
                </div>
              }
            >
              <AdminLogsTab
                logs={logs}
                loading={loading}
                onRefresh={() => void loadAdminData()}
                onTestProviderById={(providerId) => {
                  const prov = providers.find((p) => p.id === providerId);
                  if (prov) {
                    void handleRunTest(prov);
                  } else {
                    showToast('Provider tidak ditemukan di daftar saat ini.', 'error');
                  }
                }}
                pendingTests={pendingTests}
              />
            </Suspense>
          </section>
        ) : null}

        {/* TAB 7: SISTEM & AUDIT TRAIL */}
        {activeTab === 'system' ? (
          <section
            key="tab-system"
            id="tab-panel-system"
            role="tabpanel"
            aria-labelledby="tab-btn-system"
            className="admin-tab-enter"
          >
            <AdminSystemTab
              system={systemData}
              loading={systemLoading}
              error={systemError}
              onRefresh={() => void loadSystemData()}
            />
          </section>
        ) : null}

        <ProviderDialog
          open={dialogOpen}
          provider={editingProvider}
          onClose={() => setDialogOpen(false)}
          onSubmit={handleProviderDialogSubmit}
          onCreateBatch={handleProviderBatchCreate}
        />

        {/* Log Detail Portal Bottom-Sheet / Modal */}
        {selectedLog && typeof document !== 'undefined'
          ? createPortal(
              <div
                className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center sm:p-4 bg-[#171717]/45 backdrop-blur-xs"
                role="presentation"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setSelectedLog(null);
                }}
              >
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="log-detail-title"
                  className="z-[100] w-full sm:max-w-lg h-auto max-h-[88dvh] flex flex-col bg-white border border-[#e5e5e5] rounded-t-3xl sm:rounded-3xl shadow-[0_24px_64px_rgba(23,23,23,0.18)] overflow-hidden"
                >
                  <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-4 border-b border-[#e5e5e5]">
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#4338ca]">
                        DETAIL LOG GATEWAY
                      </p>
                      <h3
                        id="log-detail-title"
                        className="font-serif text-2xl font-normal text-[#171717] mt-0.5"
                      >
                        {LOG_KIND_MAP[selectedLog.kind] || selectedLog.kind}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedLog(null)}
                      aria-label="Tutup detail log"
                      className="w-10 h-10 shrink-0 rounded-full border border-[#e5e5e5] bg-[#fcfbf9] text-[#171717] flex items-center justify-center hover:border-[#171717] transition"
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  </div>

                  <div className="overflow-y-auto px-5 py-4 space-y-3 text-xs">
                    <dl className="grid grid-cols-2 gap-3">
                      <div className="rounded-xl bg-[#fcfbf9] border border-[#f0ede6] p-3">
                        <dt className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#737373]">
                          Waktu (WIB)
                        </dt>
                        <dd className="font-mono text-[#171717] mt-1 tabular-nums">
                          {formatDate(selectedLog.createdAt)} · {formatClock(selectedLog.createdAt)}
                        </dd>
                      </div>

                      <div className="rounded-xl bg-[#fcfbf9] border border-[#f0ede6] p-3">
                        <dt className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#737373]">
                          Status HTTP
                        </dt>
                        <dd className="font-mono mt-1 tabular-nums">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] ${
                              Number(selectedLog.statusCode) < 400
                                ? 'bg-[#f0fdf4] border-[#bbf7d0] text-[#166534]'
                                : 'bg-[#fef2f2] border-[#fecaca] text-[#991b1b]'
                            }`}
                          >
                            HTTP {selectedLog.statusCode}
                          </span>
                        </dd>
                      </div>

                      <div className="rounded-xl bg-[#fcfbf9] border border-[#f0ede6] p-3">
                        <dt className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#737373]">
                          Latensi &amp; Token
                        </dt>
                        <dd className="font-mono text-[#171717] mt-1 tabular-nums">
                          {(Number(selectedLog.latencyMs) || 0).toLocaleString('id-ID')} ms ·{' '}
                          {(Number(selectedLog.tokens) || 0).toLocaleString('id-ID')} tok
                        </dd>
                      </div>

                      <div className="rounded-xl bg-[#fcfbf9] border border-[#f0ede6] p-3">
                        <dt className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#737373]">
                          Provider
                        </dt>
                        <dd className="text-[#171717] font-medium mt-1 truncate">
                          {selectedLog.providerName}
                        </dd>
                      </div>
                    </dl>

                    <div className="rounded-xl bg-[#fcfbf9] border border-[#f0ede6] p-3">
                      <span className="block font-mono text-[10px] uppercase tracking-[0.06em] text-[#737373]">
                        Slot / Model ID
                      </span>
                      <span className="block font-mono text-xs text-[#171717] mt-1 break-all">
                        {selectedLog.slotId ? `Slot: ${selectedLog.slotId} · ` : ''}
                        {selectedLog.modelId || 'Model bawaan provider'}
                      </span>
                    </div>

                    {selectedLog.errorMessage ? (
                      <div className="rounded-xl bg-[#fef2f2] border border-[#fecaca] p-3.5 space-y-1">
                        <span className="block font-mono text-[10px] uppercase tracking-[0.06em] text-[#b91c1c]">
                          Pesan Error Lengkap
                        </span>
                        <p className="font-mono text-xs text-[#991b1b] whitespace-pre-wrap break-words">
                          {selectedLog.errorMessage}
                        </p>
                      </div>
                    ) : null}
                  </div>

                  <div className="flex justify-end px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] border-t border-[#e5e5e5] bg-[#fcfbf9]">
                    <button
                      type="button"
                      onClick={() => setSelectedLog(null)}
                      className="min-h-[42px] px-5 rounded-full bg-[#171717] text-white text-xs font-medium hover:bg-[#4338ca] transition w-full sm:w-auto"
                    >
                      Tutup
                    </button>
                  </div>
                </div>
              </div>,
              document.body
            )
          : null}

        <div className="mt-12">
          <AppFooter />
        </div>
      </div>

      <Dialog
        open={Boolean(deleteProviderTarget)}
        onClose={() => {
          if (!deletingProvider) setDeleteProviderTarget(null);
        }}
        narrow
        eyebrow="HAPUS PROVIDER AI"
        title="Hapus provider & API key?"
      >
        <div className="dialog__body space-y-4">
          <p className="text-sm leading-relaxed text-[#525252]">
            Provider <strong className="text-[#171717]">{deleteProviderTarget?.name}</strong> beserta
            API key terenkripsi (<code className="font-mono text-[#171717]">{deleteProviderTarget?.keyMask}</code>) akan
            dihapus dari rantai fallback.
          </p>
          <SlideCommit
            key={deleteProviderTarget?.id || 'delete-provider'}
            variant="danger"
            label="Geser untuk hapus provider"
            committedLabel="Provider dihapus"
            disabled={deletingProvider}
            onCommit={async () => {
              if (!deleteProviderTarget) return;
              await handleDeleteProvider(deleteProviderTarget);
            }}
          />
          <div className="flex justify-end">
            <button
              type="button"
              className="btn btn--outline btn--sm"
              disabled={deletingProvider}
              onClick={() => setDeleteProviderTarget(null)}
            >
              Batal
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
