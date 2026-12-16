import { useCallback, useEffect, useState, type DragEvent, type FormEvent } from 'react';
import { GripVertical } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AdminAnalytics, type AdminTrendMode } from '../components/AdminAnalytics';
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
  fetchAdminLogs,
  fetchAdminProviders,
  reorderAdminProviders,
  testAdminProvider,
  updateAdminDailyLimit,
  updateAdminProvider
} from '../services/api';
import type { ProviderDto, ProviderFormInput, QuotaOverviewDto, UsageLogDto } from '../types';

interface ProviderStatusBadge {
  key: 'active' | 'inactive' | 'exhausted';
  label: string;
  note: string;
}

function getProviderStatus(provider: ProviderDto): ProviderStatusBadge {
  if (!provider.isActive) {
    return { key: 'inactive', label: 'Nonaktif', note: 'Dilewati saat fallback' };
  }
  if (Number(provider.cooldownUntil) > Date.now()) {
    return { key: 'exhausted', label: 'Cooldown', note: 'Sedang jeda setelah error/limit' };
  }
  if (provider.usedToday >= provider.dailyLimit) {
    return { key: 'exhausted', label: 'Limit habis', note: 'Dilewati sampai batas direset' };
  }
  return { key: 'active', label: 'Aktif', note: 'Siap di urutan ini' };
}

function getFallbackText(providers: ProviderDto[]): string {
  if (!providers.length) {
    return 'Belum ada provider tersimpan di server. Jika GEMINI_API_KEY diatur di environment, backend memakainya sebagai provider utama default.';
  }
  const chain = providers
    .map((provider, index) => {
      const status = getProviderStatus(provider);
      const note =
        status.key === 'inactive'
          ? 'nonaktif, dilewati'
          : status.key === 'exhausted'
            ? `${status.label.toLowerCase()}, dilewati`
            : 'siap';
      return `${index + 1}. ${provider.name} (${note})`;
    })
    .join(' → ');
  const hasReady = providers.some((p) => getProviderStatus(p).key === 'active');
  return `Rantai fallback aktif: ${chain}.${
    hasReady
      ? ''
      : ' Tidak ada provider siap, sehingga request akan mengembalikan pesan server sibuk.'
  }`;
}

const LOG_KIND_MAP: Record<UsageLogDto['kind'], string> = {
  test: 'Uji koneksi',
  clarify: 'Klarifikasi',
  generate: 'Generate PRD',
  regenerate: 'Regenerate',
  tasks: 'Task Prompt',
  export: 'Ekspor',
  chat: 'Chatbot'
};

export function Admin() {
  const { user, signInGoogle, signOut } = useAuth();
  const { quota, syncHealth, syncQuota } = usePrdStore();
  const { showToast } = useToast();

  const googleAdmin = user && !user.isAnonymous ? user : null;

  const [providers, setProviders] = useState<ProviderDto[]>([]);
  const [logs, setLogs] = useState<UsageLogDto[]>([]);
  const [quotaOverview, setQuotaOverview] = useState<QuotaOverviewDto | null>(null);
  const [trendMode, setTrendMode] = useState<AdminTrendMode>('hourly');
  const [providerFilter, setProviderFilter] = useState<string>('all');
  const [kindFilter, setKindFilter] = useState<UsageLogDto['kind'] | 'all'>('all');
  const [dailyLimitInput, setDailyLimitInput] = useState('5');
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [pendingTests, setPendingTests] = useState<Record<string, boolean>>({});
  const [testResults, setTestResults] = useState<
    Record<string, { text: string; isError: boolean }>
  >({});

  const [quotaMsg, setQuotaMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [quotaInvalid, setQuotaInvalid] = useState(false);

  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingProvider, setEditingProvider] = useState<ProviderDto | null>(null);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setForbidden(false);
    setLoadError(null);
    try {
      const [provRes, logsRes] = await Promise.all([
        fetchAdminProviders(),
        fetchAdminLogs()
      ]);
      setProviders(Array.isArray(provRes.providers) ? provRes.providers : []);
      if (typeof provRes.dailyLimit === 'number') {
        setDailyLimitInput(String(provRes.dailyLimit));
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
          text: res.message || 'Uji koneksi berhasil.',
          isError: !res.ok
        }
      }));
      showToast(`Uji koneksi selesai untuk ${provider.name}.`);
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.data?.message || error.message
          : error instanceof Error
            ? error.message
            : 'Uji koneksi gagal.';
      setTestResults((prev) => ({
        ...prev,
        [provider.id]: { text: message, isError: true }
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
        showToast(
          res.provider.isActive
            ? 'Provider diaktifkan.'
            : 'Provider dinonaktifkan dan dilewati saat fallback.'
        );
        void syncHealth();
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal mengubah status provider.');
    }
  };

  const handleDeleteProvider = async (provider: ProviderDto) => {
    try {
      await deleteAdminProvider(provider.id);
      setProviders((prev) => prev.filter((p) => p.id !== provider.id));
      showToast('Provider dihapus.');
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
      showToast(`Provider "${payload.name}" diperbarui.`);
    } else {
      const res = await createAdminProvider(payload);
      if (res.provider) {
        setProviders((prev) => [...prev, res.provider]);
      }
      showToast(`Provider "${payload.name}" ditambahkan.`);
    }
    void syncHealth();
  };

  const handleQuotaSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const raw = dailyLimitInput.trim();
    const value = Number(raw);
    if (!raw || !Number.isInteger(value) || value < 1 || value > 20) {
      setQuotaInvalid(true);
      setQuotaMsg({ text: 'Masukkan angka bulat 1 sampai 20.', isError: true });
      return;
    }
    setQuotaInvalid(false);
    try {
      const res = await updateAdminDailyLimit(value);
      setDailyLimitInput(String(res.dailyLimit));
      await syncQuota();
      setQuotaMsg({
        text: `Batas harian disimpan: ${value} PRD per pengguna.`,
        isError: false
      });
      showToast(`Batas generate harian diatur ke ${value} PRD.`);
    } catch (error) {
      setQuotaMsg({
        text: error instanceof Error ? error.message : 'Gagal menyimpan batas harian.',
        isError: true
      });
    }
  };

  const filteredLogs = logs.filter((log) => {
    if (providerFilter !== 'all') {
      const logKey = log.providerId || log.providerName;
      if (logKey !== providerFilter) return false;
    }
    if (kindFilter !== 'all' && log.kind !== kindFilter) {
      return false;
    }
    return true;
  });

  const sortedLogs = filteredLogs
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const errorCount = filteredLogs.filter((log) => Number(log.statusCode) >= 400).length;
  const avgLatency = filteredLogs.length
    ? Math.round(
        filteredLogs.reduce((sum, log) => sum + (Number(log.latencyMs) || 0), 0) /
          filteredLogs.length
      )
    : 0;
  const usedProviders = new Set(filteredLogs.map((log) => log.providerId || log.providerName)).size;

  return (
    <div className="app-main">
      <div className="app-wrap admin-wrap">
        <AppTopline label="ADMIN" meta={`PROVIDER AI · ${googleAdmin.email || 'ADMIN'}`} />

        <header className="admin-head">
          <span className="mono eyebrow">ADMIN · PROVIDER AI</span>
          <h1 className="page-title">
            Kelola provider, <em>jaga layanan tetap hidup.</em>
          </h1>
          <p className="page-lede">
            Atur urutan provider, batas pemakaian, dan pantau log request dari backend. Masuk
            sebagai <strong>{googleAdmin.email || ''}</strong>.{' '}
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
        </header>

        <div className="notice admin-notice">
          <span className="notice__mark" aria-hidden="true" />
          <div>
            Provider dipanggil berurutan dari atas ke bawah. API key dienkripsi dengan AES-256-GCM
            di server dan hanya dikembalikan dalam bentuk tersamarkan.
          </div>
        </div>

        <section className="admin-section admin-section--first" aria-labelledby="providers-title">
          <div className="admin-section__head">
            <div className="admin-section__intro">
              <span className="mono eyebrow">DAFTAR PROVIDER</span>
              <h2 className="admin-h2" id="providers-title">
                Urutan prioritas dan <em>fallback.</em>
              </h2>
              <p className="admin-copy">
                Provider dipanggil dari atas ke bawah melalui format OpenAI-compatible. Jika
                provider aktif gagal (429/5xx/timeout), backend menandai cooldown lalu mencoba
                provider berikutnya.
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
              Tambah Provider
            </button>
          </div>

          <ol
            className="provider-list"
            id="provider-list"
            aria-label="Daftar provider berdasarkan prioritas"
          >
            {providers.length === 0 ? (
              <li className="provider-empty">
                Belum ada provider tersimpan. Gunakan tombol Tambah Provider untuk menambahkan
                provider AI.
              </li>
            ) : (
              providers.map((provider, index) => {
                const status = getProviderStatus(provider);
                const pending = Boolean(pendingTests[provider.id]);
                const result = testResults[provider.id];
                const num = String(index + 1).padStart(2, '0');
                const usageText = `${(Number(provider.usedToday) || 0).toLocaleString(
                  'id-ID'
                )} / ${(Number(provider.dailyLimit) || 0).toLocaleString('id-ID')} hari ini`;

                return (
                  <li
                    key={provider.id}
                    className={`provider-row${dragId === provider.id ? ' is-dragging' : ''}${
                      dragOverId === provider.id ? ' is-drag-over' : ''
                    }`}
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
                    <div className="provider-row__top">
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

                      <div className="provider-row__id">
                        <span className="mono provider-row__priority">PRIORITAS {num}</span>
                        <h3 className="provider-row__name">{provider.name}</h3>
                      </div>

                      <div className="provider-row__status">
                        <span className={`status status--${status.key}`}>{status.label}</span>
                        <span className="status-note">{status.note}</span>
                      </div>
                    </div>

                    <dl className="provider-row__meta">
                      <div>
                        <dt>BASE URL</dt>
                        <dd>{provider.baseUrl}</dd>
                      </div>
                      <div>
                        <dt>MODEL</dt>
                        <dd>{provider.model}</dd>
                      </div>
                      <div>
                        <dt>API KEY (DISAMARKAN)</dt>
                        <dd>{provider.keyMask}</dd>
                      </div>
                      <div>
                        <dt>PEMAKAIAN</dt>
                        <dd>{usageText}</dd>
                      </div>
                    </dl>

                    <div className="provider-row__actions">
                      <button
                        className="btn btn--line btn--xs"
                        type="button"
                        disabled={pending}
                        onClick={() => {
                          void handleRunTest(provider);
                        }}
                      >
                        {pending ? 'Menguji...' : 'Uji koneksi'}
                      </button>
                      <button
                        className="btn btn--line btn--xs"
                        type="button"
                        onClick={() => {
                          setEditingProvider(provider);
                          setDialogOpen(true);
                        }}
                      >
                        Ubah
                      </button>
                      <button
                        className="btn btn--line btn--xs"
                        type="button"
                        aria-label={`Naikkan prioritas ${provider.name}`}
                        disabled={index === 0}
                        onClick={() => handleMoveProvider(provider.id, -1)}
                      >
                        Naik
                      </button>
                      <button
                        className="btn btn--line btn--xs"
                        type="button"
                        aria-label={`Turunkan prioritas ${provider.name}`}
                        disabled={index === providers.length - 1}
                        onClick={() => handleMoveProvider(provider.id, 1)}
                      >
                        Turun
                      </button>
                      <button
                        className="btn btn--line btn--xs"
                        type="button"
                        onClick={() => {
                          void handleToggleActive(provider);
                        }}
                      >
                        {provider.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                      <button
                        className="btn btn--line btn--xs"
                        type="button"
                        onClick={() => {
                          void handleDeleteProvider(provider);
                        }}
                      >
                        Hapus
                      </button>
                    </div>

                    <p
                      className={`provider-row__result${result?.isError ? ' is-error' : ''}`}
                      role="status"
                    >
                      {result?.text ?? ''}
                    </p>
                  </li>
                );
              })
            )}
          </ol>
          <p className="admin-hint" id="fallback-chain">
            {getFallbackText(providers)}
          </p>
        </section>

        <section className="admin-section" aria-labelledby="quota-title">
          <div className="admin-section__head">
            <div className="admin-section__intro">
              <span className="mono eyebrow">BATAS GENERATE</span>
              <h2 className="admin-h2" id="quota-title">
                Atur kuota harian <em>pengguna.</em>
              </h2>
              <p className="admin-copy">
                Batasi berapa PRD baru yang bisa dibuat per pengguna per hari di backend. Nilai awal
                di PRD adalah 5 PRD per hari.
              </p>
            </div>
          </div>

          <div className="admin-two">
            <form className="admin-quota" id="quota-form" onSubmit={handleQuotaSubmit} noValidate>
              <div className="admin-quota__row">
                <div className="field">
                  <label className="field__label" htmlFor="quota-input">
                    Batas generate harian pengguna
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
                <button className="btn btn--primary btn--sm" type="submit">
                  Simpan batas
                </button>
              </div>
              <p className="field__hint" id="quota-hint">
                Masukkan angka bulat 1 sampai 20. Kuota akun ini hari ini: {quota.used} dari{' '}
                {quota.limit} terpakai, {quota.remaining} tersisa.
              </p>
              <p
                className={`admin-quota__msg${quotaMsg?.isError ? ' is-error' : ''}`}
                id="quota-msg"
                role="status"
              >
                {quotaMsg?.text ?? ''}
              </p>
            </form>

            <div>
              <p className="admin-quota-label">Cara kerja kuota harian</p>
              <p className="admin-quota-value">
                Batas ini ditegakkan di backend per UID anonim dan hash IP, serta direset otomatis
                pukul 00.00 WIB.
              </p>
            </div>
          </div>
        </section>

        <AdminAnalytics
          logs={filteredLogs}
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
          }}
          onTestFirstProvider={
            providers[0]
              ? () => {
                  void handleRunTest(providers[0]);
                }
              : undefined
          }
        />

        <section className="admin-section" aria-labelledby="logs-title">
          <div className="admin-section__head">
            <div className="admin-section__intro">
              <span className="mono eyebrow">LOG PEMAKAIAN</span>
              <h2 className="admin-h2" id="logs-title">
                Pantau request dan <em>latensi.</em>
              </h2>
              <p className="admin-copy">
                Tabel di bawah mencatat setiap panggilan provider AI di backend. Menjalankan Uji
                koneksi menambah baris log baru.
              </p>
            </div>
            <button
              className="btn btn--outline btn--sm"
              type="button"
              id="refresh-logs"
              onClick={() => {
                void loadAdminData();
              }}
            >
              Muat ulang log
            </button>
          </div>

          <div className="log-summary" aria-label="Ringkasan log">
            <span>
              <strong>{filteredLogs.length}</strong>{' '}
              {filteredLogs.length === logs.length ? 'total request' : `dari ${logs.length} request`}
            </span>
            <span>
              <strong>{errorCount}</strong> error
            </span>
            <span>
              <strong>{avgLatency.toLocaleString('id-ID')} ms</strong> rata-rata latensi
            </span>
            <span>
              <strong>{usedProviders}</strong> provider terpakai
            </span>
          </div>

          <div className="log-table-wrap">
            <table className="log-table">
              <caption className="sr-only">Log pemakaian provider AI</caption>
              <thead>
                <tr>
                  <th scope="col">Waktu</th>
                  <th scope="col">Provider</th>
                  <th scope="col">Jenis</th>
                  <th scope="col">Status</th>
                  <th scope="col">Latensi</th>
                  <th scope="col">Token</th>
                </tr>
              </thead>
              <tbody>
                {sortedLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      <span className="log-empty">
                        Belum ada log pemakaian. Uji koneksi salah satu provider atau buat PRD
                        untuk mencatat log.
                      </span>
                    </td>
                  </tr>
                ) : (
                  sortedLogs.map((log) => {
                    const ok = Number(log.statusCode) < 400;
                    const kindLabel = LOG_KIND_MAP[log.kind] || 'Generate';
                    return (
                      <tr key={log.id}>
                        <td data-label="Waktu">
                          <span className="log-time">{formatClock(log.createdAt)}</span>
                          <span className="log-date">{formatDate(log.createdAt)}</span>
                        </td>
                        <td data-label="Provider">
                          <span className="log-provider">{log.providerName}</span>
                        </td>
                        <td data-label="Jenis">{kindLabel}</td>
                        <td data-label="Status">
                          <span className={`log-code ${ok ? 'log-code--ok' : 'log-code--err'}`}>
                            {log.statusCode}
                          </span>
                        </td>
                        <td data-label="Latensi">
                          {(Number(log.latencyMs) || 0).toLocaleString('id-ID')} ms
                        </td>
                        <td data-label="Token">
                          {(Number(log.tokens) || 0).toLocaleString('id-ID')}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <ProviderDialog
          open={dialogOpen}
          provider={editingProvider}
          onClose={() => setDialogOpen(false)}
          onSubmit={handleProviderDialogSubmit}
        />

        <AppFooter />
      </div>
    </div>
  );
}
