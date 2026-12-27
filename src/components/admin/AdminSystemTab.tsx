import {
  CheckCircle2,
  ClipboardList,
  Lock,
  RefreshCw,
  Save,
  ShieldCheck,
  ToggleLeft,
  ToggleRight,
  XCircle
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useToast } from '../../hooks/useToast';
import { updateAdminSystemFlags } from '../../services/api';
import type { AdminSystemDto, SystemConfigDto } from '../../types';
import { LatticeLoader } from '../ui/LatticeLoader';
import { SlideCommit } from '../ui/SlideCommit';

interface AdminSystemTabProps {
  system: AdminSystemDto | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

const FLAG_ITEMS: Array<{
  key: 'enableGeneratePrd' | 'enableLiveCanvas' | 'enableChatPomi' | 'enableSignup';
  label: string;
  desc: string;
}> = [
  {
    key: 'enableGeneratePrd',
    label: 'Generate PRD',
    desc: 'Izinkan pengguna membuat dokumen PRD baru lewat gateway AI.'
  },
  {
    key: 'enableLiveCanvas',
    label: 'Live Design Canvas',
    desc: 'Izinkan generasi & revisi tampilan kanvas desain berbasis AI.'
  },
  {
    key: 'enableChatPomi',
    label: 'Chat Pomi',
    desc: 'Izinkan percakapan brainstorming produk dengan asisten Pomi.'
  },
  {
    key: 'enableSignup',
    label: 'Pendaftaran User Baru',
    desc: 'Memblokir pendaftaran akun Email/Password baru di dialog masuk aplikasi ini (bukan penegakan Firebase Auth sisi server).'
  }
];

function formatAuditTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    }).format(d);
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

export function AdminSystemTab({ system, loading, error, onRefresh }: AdminSystemTabProps) {
  const { showToast } = useToast();
  const [draftMsg, setDraftMsg] = useState('');
  const [savingKey, setSavingKey] = useState<string | null>(null);

  useEffect(() => {
    if (system?.systemConfig.maintenanceMessage !== undefined) {
      setDraftMsg(system.systemConfig.maintenanceMessage);
    }
  }, [system?.systemConfig.maintenanceMessage]);

  const applyPatch = async (
    keyLabel: string,
    patch: Partial<
      Pick<
        SystemConfigDto,
        | 'maintenanceMode'
        | 'maintenanceMessage'
        | 'enableGeneratePrd'
        | 'enableLiveCanvas'
        | 'enableChatPomi'
        | 'enableSignup'
      >
    >
  ) => {
    setSavingKey(keyLabel);
    try {
      await updateAdminSystemFlags(patch);
      showToast('Pengaturan sistem diperbarui.', 'success');
      onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui flag sistem.', 'error');
      throw err;
    } finally {
      setSavingKey(null);
    }
  };

  const config = system?.systemConfig;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#171717]">
            Kontrol Sistem &amp; Audit Trail
          </h2>
          <p className="text-xs text-[#525252] mt-0.5">
            Feature flags, checklist environment (boolean saja, tanpa nilai rahasia), dan riwayat aksi admin.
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

      {loading && !system ? (
        <div className="rounded-2xl border border-black/10 bg-white p-6 flex items-center justify-center">
          <LatticeLoader label="Memuat status sistem & audit…" grid={3} pattern="spiral" />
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

      {/* Maintenance mode card */}
      {config ? (
        <section
          className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${
            config.maintenanceMode
              ? 'border-[#f59e0b]/50 bg-[#fffbeb]'
              : 'border-black/10 bg-white'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck
                  size={16}
                  className={config.maintenanceMode ? 'text-[#b45309]' : 'text-[#4338ca]'}
                />
                <h3 className="text-sm font-semibold text-[#171717]">Mode Maintenance</h3>
                <span
                  className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded-md border ${
                    config.maintenanceMode
                      ? 'bg-[#fef3c7] border-[#f59e0b]/40 text-[#92400e]'
                      : 'bg-[#f0fdf4] border-[#bbf7d0] text-[#166534]'
                  }`}
                >
                  {config.maintenanceMode ? 'AKTIF' : 'NONAKTIF'}
                </span>
              </div>
              <p className="text-xs text-[#525252] mt-1">
                Saat aktif, pengguna non-admin melihat banner ramah di atas aplikasi dan generasi AI dijeda sementara.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="maintenance-msg-input" className="text-[11px] font-medium text-[#525252]">
              Pesan Banner Maintenance
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="maintenance-msg-input"
                type="text"
                maxLength={240}
                value={draftMsg}
                onChange={(e) => setDraftMsg(e.target.value)}
                placeholder="Sistem sedang pemeliharaan singkat…"
                className="flex-1 min-h-[44px] rounded-xl border border-black/15 bg-white px-3 text-xs text-[#171717]"
              />
              <button
                type="button"
                disabled={savingKey !== null}
                onClick={() => void applyPatch('msg', { maintenanceMessage: draftMsg })}
                className="min-h-[44px] px-4 rounded-xl border border-black/15 bg-white text-xs font-semibold text-[#171717] hover:bg-[#f5f4f0] disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Save size={13} />
                Simpan Pesan
              </button>
            </div>
          </div>

          {config.maintenanceMode ? (
            <button
              type="button"
              disabled={savingKey !== null}
              onClick={() => void applyPatch('maintenance', { maintenanceMode: false })}
              className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-[#16a34a] text-white text-xs font-semibold hover:bg-[#15803d] disabled:opacity-50 cursor-pointer"
            >
              Matikan Mode Maintenance
            </button>
          ) : (
            <SlideCommit
              label="Geser untuk Aktifkan Mode Maintenance"
              committedLabel="Mode Maintenance Aktif"
              variant="danger"
              disabled={savingKey !== null}
              onCommit={() => applyPatch('maintenance', { maintenanceMode: true })}
            />
          )}
        </section>
      ) : null}

      {/* Feature Flags */}
      {config ? (
        <section className="rounded-2xl border border-black/10 bg-white p-4 sm:p-5">
          <h3 className="text-sm font-semibold text-[#171717] mb-3">Feature Flags</h3>
          <div
            role="note"
            className="mb-3 rounded-xl border border-[#fde68a] bg-[#fffbeb] p-3 text-[11px] leading-relaxed text-[#92400e]"
          >
            <strong>Catatan enableSignup:</strong> toggle ini hanya memblokir pendaftaran
            Email/Password baru lewat dialog aplikasi. Toggle ini <em>bukan</em> penegakan
            Firebase Auth sisi server: pendaftaran langsung via Firebase SDK/API dan login
            Google/GitHub tetap berjalan. Untuk pembatasan penuh, pasang Firebase Auth
            blocking function (<code>beforeCreate</code>) atau aturan keamanan sisi server.
          </div>
          <div className="divide-y divide-black/[0.06]">
            {FLAG_ITEMS.map((item) => {
              const enabled = config[item.key];
              const busy = savingKey === item.key;
              return (
                <div
                  key={item.key}
                  className="py-3 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#171717]">{item.label}</p>
                    <p className="text-xs text-[#737373] mt-0.5">{item.desc}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={item.label}
                    disabled={busy || savingKey !== null}
                    onClick={() => void applyPatch(item.key, { [item.key]: !enabled })}
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
                      enabled
                        ? 'bg-[#eef2ff] text-[#4338ca] border-[#c7d2fe]'
                        : 'bg-[#f5f5f5] text-[#525252] border-[#e5e5e5]'
                    }`}
                  >
                    {enabled ? <ToggleRight size={18} /> : <ToggleLeft size={18} />}
                    {enabled ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Env Checklist (boolean only!) */}
      <section className="rounded-2xl border border-black/10 bg-white p-4 sm:p-5">
        <div className="flex items-center gap-2 mb-1">
          <Lock size={15} className="text-[#4338ca]" />
          <h3 className="text-sm font-semibold text-[#171717]">
            Checklist Environment Server
          </h3>
        </div>
        <p className="text-xs text-[#737373] mb-3">
          Hanya menampilkan status boolean <strong>Terpasang / Belum</strong>. Nilai rahasia tidak pernah dikirim ke UI.
        </p>

        {system && system.envChecklist.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {system.envChecklist.map((item) => (
              <div
                key={item.key}
                className="rounded-xl border border-black/10 bg-[#fcfbf9] p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <code className="font-mono text-xs font-semibold text-[#171717] block truncate">
                    {item.key}
                  </code>
                  <p className="text-[11px] text-[#737373] truncate">{item.label}</p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-mono text-[11px] font-semibold shrink-0 ${
                    item.configured
                      ? 'bg-[#f0fdf4] text-[#166534] border-[#bbf7d0]'
                      : 'bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]'
                  }`}
                >
                  {item.configured ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                  {item.configured ? 'Terpasang' : 'Belum'}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {/* Admin Audit Trail */}
      <section className="rounded-2xl border border-black/10 bg-white p-4 sm:p-5">
        <div className="flex items-center gap-2 mb-3">
          <ClipboardList size={15} className="text-[#4338ca]" />
          <h3 className="text-sm font-semibold text-[#171717]">Audit Trail Admin</h3>
        </div>

        {system && system.auditLogs.length > 0 ? (
          <div className="divide-y divide-black/[0.06]">
            {system.auditLogs.map((entry) => (
              <div key={entry.id} className="py-2.5 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#eef2ff] border border-[#c7d2fe] text-[#4338ca]">
                      {entry.action}
                    </span>
                    <span className="text-[#525252] truncate">{entry.actorEmail}</span>
                  </div>
                  <span className="font-mono text-[10px] text-[#737373] shrink-0">
                    {formatAuditTime(entry.createdAt)}
                  </span>
                </div>
                <p className="text-xs text-[#171717]">{entry.summary}</p>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-black/15 bg-[#fcfbf9] p-6 text-center text-xs text-[#525252]">
            Belum ada riwayat perubahan admin yang tercatat.
          </div>
        )}
      </section>
    </div>
  );
}
