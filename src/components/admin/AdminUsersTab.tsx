import {
  CheckCircle2,
  Crown,
  KeyRound,
  Layers,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useToast } from '../../hooks/useToast';
import {
  resetAdminUserQuota,
  updateAdminUserPlan
} from '../../services/api';
import type { AdminUserItemDto } from '../../types';
import { LatticeLoader } from '../ui/LatticeLoader';
import { SlideCommit } from '../ui/SlideCommit';

type UserFilter = 'all' | 'free' | 'pro' | 'active_today';

interface AdminUsersTabProps {
  users: AdminUserItemDto[];
  loading: boolean;
  error: string | null;
  authUsersLoaded: boolean;
  firestoreConnected: boolean;
  onRefresh: () => void;
}

function getInitials(name: string, email: string): string {
  const source = (name || email || '?').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function isSameWibDay(iso: string | null): boolean {
  if (!iso) return false;
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    return fmt.format(new Date(iso)) === fmt.format(new Date());
  } catch {
    return iso.slice(0, 10) === new Date().toISOString().slice(0, 10);
  }
}

function formatDateTimeShort(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(d);
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

export function AdminUsersTab({
  users,
  loading,
  error,
  authUsersLoaded,
  firestoreConnected,
  onRefresh
}: AdminUsersTabProps) {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<UserFilter>('all');
  const [selectedUser, setSelectedUser] = useState<AdminUserItemDto | null>(null);
  const [durationDays, setDurationDays] = useState<string>('30');
  const [busyPlan, setBusyPlan] = useState(false);
  const [busyReset, setBusyReset] = useState(false);

  useEffect(() => {
    if (!selectedUser) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedUser(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedUser]);

  const counts = useMemo(() => {
    return {
      all: users.length,
      free: users.filter((u) => u.plan === 'free').length,
      pro: users.filter((u) => u.plan === 'pro').length,
      active_today: users.filter((u) => isSameWibDay(u.lastActiveAt) || u.quotaUsedToday > 0).length
    };
  }, [users]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (filter === 'free' && u.plan !== 'free') return false;
      if (filter === 'pro' && u.plan !== 'pro') return false;
      if (filter === 'active_today' && !isSameWibDay(u.lastActiveAt) && u.quotaUsedToday <= 0) {
        return false;
      }
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [filter, search, users]);

  const handleUpgradeToPro = async () => {
    if (!selectedUser) return;
    setBusyPlan(true);
    try {
      const daysNum = durationDays === 'lifetime' ? null : Number(durationDays);
      const res = await updateAdminUserPlan(selectedUser.uid, {
        plan: 'pro',
        durationDays: daysNum
      });
      setSelectedUser((prev) =>
        prev
          ? {
              ...prev,
              plan: 'pro',
              isPro: true,
              proExpiresAt: res.proExpiresAt
            }
          : null
      );
      showToast(`${selectedUser.displayName} diperbarui ke Pro.`, 'success');
      onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah paket user.', 'error');
    } finally {
      setBusyPlan(false);
    }
  };

  const handleDowngradeToFree = async () => {
    if (!selectedUser) return;
    setBusyPlan(true);
    try {
      await updateAdminUserPlan(selectedUser.uid, { plan: 'free' });
      setSelectedUser((prev) =>
        prev
          ? {
              ...prev,
              plan: 'free',
              isPro: false,
              proExpiresAt: null
            }
          : null
      );
      showToast(`Akses Pro untuk ${selectedUser.displayName} dicabut.`, 'success');
      onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mencabut akses Pro.', 'error');
      throw err;
    } finally {
      setBusyPlan(false);
    }
  };

  const handleResetQuota = async () => {
    if (!selectedUser) return;
    setBusyReset(true);
    try {
      const res = await resetAdminUserQuota(selectedUser.uid);
      setSelectedUser((prev) => (prev ? { ...prev, quotaUsedToday: 0 } : null));
      showToast(`Kuota harian direset (sebelumnya ${res.previousCount}).`, 'success');
      onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mereset kuota harian.', 'error');
    } finally {
      setBusyReset(false);
    }
  };

  const filterChips: Array<{ id: UserFilter; label: string; count: number }> = [
    { id: 'all', label: 'Semua', count: counts.all },
    { id: 'free', label: 'Free', count: counts.free },
    { id: 'pro', label: 'Pro', count: counts.pro },
    { id: 'active_today', label: 'Aktif Hari Ini', count: counts.active_today }
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#171717]">Pengguna &amp; Kuota</h2>
          <p className="text-xs text-[#525252] mt-0.5">
            Kelola akses paket Free/Pro dan reset kuota harian dengan jejak audit.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="min-h-[44px] px-3.5 rounded-xl border border-black/10 bg-white text-xs font-medium text-[#171717] hover:bg-[#f5f4f0] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Segarkan
        </button>
      </div>

      {!authUsersLoaded && !loading ? (
        <div className="rounded-2xl border border-[#fde68a] bg-[#fffbeb] p-3.5 text-xs text-[#92400e]">
          Daftar lengkap Firebase Auth belum dapat dimuat di lingkungan ini. Menampilkan data pengguna yang tercatat di Firestore saja.
        </div>
      ) : null}

      {/* Search + Filters */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#737373] pointer-events-none"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, email, atau UID pengguna…"
            aria-label="Cari pengguna berdasarkan nama, email, atau UID"
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-black/10 bg-white text-sm text-[#171717] placeholder:text-[#737373] focus:outline-none focus:ring-2 focus:ring-[#4338ca]/25"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {filterChips.map((chip) => {
            const active = filter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id)}
                className={`min-h-[44px] px-3.5 rounded-full text-xs font-medium whitespace-nowrap border inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#4338ca] text-white border-[#4338ca]'
                    : 'bg-white text-[#525252] border-black/10 hover:text-[#171717]'
                }`}
              >
                <span>{chip.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-white/85' : 'text-[#737373]'
                  }`}
                >
                  {chip.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {loading && users.length === 0 ? (
        <div className="rounded-2xl border border-black/10 bg-white p-6 flex items-center justify-center">
          <LatticeLoader label="Memuat daftar pengguna…" grid={3} pattern="dots" />
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-[#fecaca] bg-[#fef2f2] p-4 text-xs text-[#991b1b]"
        >
          {error}
        </div>
      ) : null}

      {!loading && !error && filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-black/15 bg-white p-8 text-center">
          <Users size={24} className="mx-auto text-[#737373] mb-2" />
          <p className="text-sm font-medium text-[#171717]">Belum ada pengguna yang cocok</p>
          <p className="text-xs text-[#737373] mt-1">
            {search || filter !== 'all'
              ? 'Coba ubah kata kunci pencarian atau filter status.'
              : 'Data pengguna akan muncul setelah ada akun terdaftar di Firebase Auth / Firestore.'}
          </p>
        </div>
      ) : null}

      {/* Mobile-first user cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filtered.map((user) => {
          const planBadge =
            user.plan === 'admin'
              ? { label: 'Admin', cls: 'bg-[#171717] text-white border-[#171717]' }
              : user.plan === 'pro'
                ? { label: 'Pro', cls: 'bg-[#eef2ff] text-[#4338ca] border-[#c7d2fe]' }
                : { label: 'Free', cls: 'bg-[#f5f5f5] text-[#525252] border-[#e5e5e5]' };
          return (
            <button
              key={user.uid}
              type="button"
              onClick={() => setSelectedUser(user)}
              className="text-left rounded-2xl border border-black/10 bg-white p-4 hover:border-[#4338ca]/40 transition-colors cursor-pointer min-w-0 min-h-[44px]"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-[#eef2ff] text-[#4338ca] font-semibold text-xs flex items-center justify-center shrink-0 overflow-hidden border border-[#4338ca]/15">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    getInitials(user.displayName, user.email)
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#171717] truncate">
                      {user.displayName}
                    </p>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold shrink-0 ${planBadge.cls}`}
                    >
                      {user.plan === 'pro' ? <Crown size={10} /> : null}
                      {user.plan === 'admin' ? <ShieldCheck size={10} /> : null}
                      {planBadge.label}
                    </span>
                  </div>
                  <p className="text-xs text-[#525252] truncate mt-0.5">{user.email}</p>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#525252]">
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2
                        size={12}
                        className={user.emailVerified ? 'text-[#16a34a]' : 'text-[#a3a3a3]'}
                      />
                      {user.emailVerified ? 'Terverifikasi' : 'Belum verif'}
                    </span>
                    <span className="font-mono tabular-nums">
                      PRD: <strong className="text-[#171717]">{user.prdCount}</strong>
                    </span>
                    <span className="font-mono tabular-nums">
                      Kuota: <strong className="text-[#171717]">{user.quotaUsedToday}</strong>/
                      {user.plan === 'admin' ? '∞' : user.quotaLimitToday}
                    </span>
                  </div>
                  <p className="mt-1.5 font-mono text-[11px] text-[#737373] truncate">
                    Aktif terakhir: {formatDateTimeShort(user.lastActiveAt)}
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* User detail bottom sheet (mobile) / modal (desktop) */}
      {selectedUser
        ? createPortal(
            <div
              className="fixed inset-0 z-[90] flex items-end md:items-center justify-center bg-black/40 backdrop-blur-[2px]"
              onClick={() => setSelectedUser(null)}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label={`Detail pengguna ${selectedUser.displayName}`}
                className="relative z-[100] w-full md:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl md:rounded-3xl bg-[#fcfbf9] border border-black/10 p-5 sm:p-6 shadow-2xl space-y-5"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-full bg-[#eef2ff] text-[#4338ca] font-semibold text-sm flex items-center justify-center shrink-0 overflow-hidden border border-[#4338ca]/15">
                      {selectedUser.photoURL ? (
                        <img
                          src={selectedUser.photoURL}
                          alt={selectedUser.displayName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        getInitials(selectedUser.displayName, selectedUser.email)
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-[#171717] truncate">
                        {selectedUser.displayName}
                      </h3>
                      <p className="text-xs text-[#525252] truncate">{selectedUser.email}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Tutup detail pengguna"
                    onClick={() => setSelectedUser(null)}
                    className="min-w-[44px] min-h-[44px] rounded-xl border border-black/10 bg-white flex items-center justify-center text-[#525252] hover:text-[#171717] shrink-0 cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>

                {/* Summary grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-black/10 bg-white p-3">
                    <p className="text-[11px] text-[#737373] inline-flex items-center gap-1">
                      <Layers size={11} /> PRD Dibuat
                    </p>
                    <p className="mt-1 font-mono text-lg font-semibold text-[#171717] tabular-nums">
                      {selectedUser.prdCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-black/10 bg-white p-3">
                    <p className="text-[11px] text-[#737373] inline-flex items-center gap-1">
                      <UserCheck size={11} /> Frame Canvas
                    </p>
                    <p className="mt-1 font-mono text-lg font-semibold text-[#171717] tabular-nums">
                      {selectedUser.canvasFrameCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-black/10 bg-white p-3 col-span-2 sm:col-span-1">
                    <p className="text-[11px] text-[#737373] inline-flex items-center gap-1">
                      <KeyRound size={11} /> Token MCP
                    </p>
                    <p className="mt-1 font-mono text-sm font-semibold text-[#171717]">
                      {selectedUser.hasActiveMcpToken
                        ? `Aktif (${selectedUser.activeMcpTokenCount})`
                        : 'Tidak ada'}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-black/10 bg-white p-3.5 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#737373]">UID</span>
                    <span className="font-mono text-[#171717] truncate max-w-[220px]">
                      {selectedUser.uid}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#737373]">Terdaftar</span>
                    <span className="font-mono text-[#171717]">
                      {formatDateTimeShort(selectedUser.createdAt)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#737373]">Aktif Terakhir</span>
                    <span className="font-mono text-[#171717]">
                      {formatDateTimeShort(selectedUser.lastActiveAt)}
                    </span>
                  </div>
                  {selectedUser.proExpiresAt ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#737373]">Pro Berakhir</span>
                      <span className="font-mono text-[#4338ca] font-semibold">
                        {formatDateTimeShort(selectedUser.proExpiresAt)}
                      </span>
                    </div>
                  ) : null}
                </div>

                {/* Reset daily quota */}
                <div className="rounded-2xl border border-black/10 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#171717]">Kuota Harian Hari Ini</p>
                    <p className="font-mono text-xs text-[#525252] mt-0.5 tabular-nums">
                      Terpakai {selectedUser.quotaUsedToday} /{' '}
                      {selectedUser.plan === 'admin' ? '∞' : selectedUser.quotaLimitToday}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyReset || selectedUser.quotaUsedToday === 0}
                    onClick={() => void handleResetQuota()}
                    className="min-h-[44px] px-3.5 rounded-xl border border-black/15 bg-[#fcfbf9] text-xs font-semibold text-[#171717] hover:bg-[#f0efe9] disabled:opacity-45 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw size={13} className={busyReset ? 'animate-spin' : ''} />
                    Reset Kuota
                  </button>
                </div>

                {/* Manual plan management */}
                {selectedUser.plan === 'admin' ? (
                  <div className="rounded-2xl border border-black/10 bg-[#f5f4f0] p-4 text-xs text-[#525252]">
                    Akun ini terdaftar sebagai <strong>Admin terverifikasi</strong> di{' '}
                    <code className="font-mono">ADMIN_EMAILS</code>. Paketnya selalu terbuka penuh.
                  </div>
                ) : (
                  <div className="rounded-2xl border border-black/10 bg-white p-4 space-y-3">
                    <div>
                      <p className="text-xs font-semibold text-[#171717]">Ubah Paket Manual</p>
                      {!firestoreConnected ? (
                        <p className="text-[11px] text-[#b45309] mt-0.5">
                          Perhatian: Firestore belum terhubung, perubahan paket mungkin ditolak server.
                        </p>
                      ) : (
                        <p className="text-[11px] text-[#737373] mt-0.5">
                          Semua perubahan disimpan di Firestore dan dicatat pada Audit Trail admin.
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <label htmlFor="user-pro-duration" className="text-[11px] font-medium text-[#525252]">
                        Durasi Akses Pro
                      </label>
                      <select
                        id="user-pro-duration"
                        value={durationDays}
                        onChange={(e) => setDurationDays(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl border border-black/15 bg-[#fcfbf9] px-3 text-xs text-[#171717]"
                      >
                        <option value="7">7 hari</option>
                        <option value="30">30 hari (1 bulan)</option>
                        <option value="90">90 hari (3 bulan)</option>
                        <option value="365">365 hari (1 tahun)</option>
                        <option value="lifetime">Tanpa batas tanggal</option>
                      </select>
                      <button
                        type="button"
                        disabled={busyPlan}
                        onClick={() => void handleUpgradeToPro()}
                        className="w-full min-h-[44px] rounded-xl bg-[#4338ca] text-white text-xs font-semibold hover:bg-[#3730a3] disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Crown size={14} />
                        {selectedUser.plan === 'pro' ? 'Perpanjang / Perbarui Pro' : 'Aktifkan Paket Pro'}
                      </button>
                    </div>

                    {selectedUser.plan === 'pro' ? (
                      <div className="pt-2 border-t border-black/10 space-y-2">
                        <p className="text-[11px] text-[#b91c1c] font-medium">
                          Geser untuk mencabut akses Pro &amp; kembali ke Free:
                        </p>
                        <SlideCommit
                          label="Geser untuk Cabut Pro"
                          committedLabel="Akses Pro Dicabut"
                          variant="danger"
                          disabled={busyPlan}
                          onCommit={handleDowngradeToFree}
                        />
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
