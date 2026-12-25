import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  Copy,
  RefreshCw,
  Search,
  Trash2,
  Wrench,
  X
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useToast } from '../../hooks/useToast';
import { clearAdminLogs } from '../../services/api';
import type { UsageLogDto } from '../../types';
import { SlideCommit } from '../ui/SlideCommit';

type LogStatusChip = 'all' | 'ok' | 'err' | '404' | '502' | '504';
type LogTimeRange = 'today' | '24h' | '7d';

interface AdminLogsTabProps {
  logs: UsageLogDto[];
  loading: boolean;
  onRefresh: () => void;
  onTestProviderById: (providerId: string) => void;
  pendingTests: Record<string, boolean>;
}

const KIND_LABELS: Record<UsageLogDto['kind'], string> = {
  test: 'Uji koneksi',
  clarify: 'Klarifikasi',
  generate: 'Generate PRD',
  regenerate: 'Regenerate',
  tasks: 'Task Prompt',
  export: 'Ekspor',
  design: 'Live Canvas',
  chat: 'Chat Pomi'
};

function isSameWibDay(iso: string): boolean {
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

function httpBadgeClass(status: number): string {
  if (status >= 200 && status < 300) {
    return 'bg-[#f0fdf4] text-[#166534] border-[#bbf7d0]';
  }
  if (status === 429 || status === 504 || status === 408) {
    return 'bg-[#fffbeb] text-[#b45309] border-[#fde68a]';
  }
  return 'bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]';
}

function deriveErrorCategory(log: UsageLogDto): string | null {
  if (log.statusCode >= 200 && log.statusCode < 300) return null;
  if (log.errorCategory) return log.errorCategory;
  if (log.statusCode === 404) return 'Model 404';
  if (log.statusCode === 429) return 'Rate Limit 429';
  if (log.statusCode === 502) return 'JSON Invalid / 502';
  if (log.statusCode === 503) return 'Overload 503';
  if (log.statusCode === 504 || log.statusCode === 408) return 'Timeout';
  if (log.statusCode === 401 || log.statusCode === 403) return 'Auth Error';
  return `HTTP ${log.statusCode}`;
}

function remediationSuggestion(log: UsageLogDto): string | null {
  if (log.statusCode >= 200 && log.statusCode < 300) return null;
  switch (log.statusCode) {
    case 404:
      return 'Model ID atau Base URL tidak ditemukan oleh provider. Klik "Impor Model" pada tab Provider dan pastikan nama model aktif.';
    case 401:
    case 403:
      return 'Autentikasi ke provider gagal. Periksa apakah API key masih valid dan memiliki akses ke model ini.';
    case 429:
      return 'Batas kecepatan/kuota provider tercapai. Tunggu cooldown selesai atau geser prioritas ke provider cadangan.';
    case 502:
      return 'Respons AI tidak sesuai format JSON/skema yang diharapkan atau terpotong. Coba model dengan kapasitas output lebih besar atau uji koneksi provider.';
    case 503:
      return 'Server provider sedang overload/sibuk. Aktifkan fallback atau gunakan provider cadangan sebagai utama sementara waktu.';
    case 504:
    case 408:
      return 'Permintaan melewati batas waktu (timeout). Pertimbangkan memakai model yang lebih ringan/cepat atau periksa latensi jaringan provider.';
    default:
      return 'Periksa pesan error lengkap di bawah dan uji koneksi provider untuk memastikan layanan merespons normal.';
  }
}

function formatFullTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    }).format(d) + ' WIB';
  } catch {
    return iso;
  }
}

export function AdminLogsTab({
  logs,
  loading,
  onRefresh,
  onTestProviderById,
  pendingTests
}: AdminLogsTabProps) {
  const { showToast } = useToast();
  const [statusChip, setStatusChip] = useState<LogStatusChip>('all');
  const [timeRange, setTimeRange] = useState<LogTimeRange>('7d');
  const [search, setSearch] = useState('');
  const [selectedLog, setSelectedLog] = useState<UsageLogDto | null>(null);
  const [copied, setCopied] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearDays, setClearDays] = useState<0 | 7 | 30>(7);

  useEffect(() => {
    if (!selectedLog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedLog(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedLog]);

  const filtered = useMemo(() => {
    const now = Date.now();
    const q = search.trim().toLowerCase();
    return logs.filter((log) => {
      const ms = new Date(log.createdAt).getTime();
      if (timeRange === 'today' && !isSameWibDay(log.createdAt)) return false;
      if (timeRange === '24h' && (!Number.isFinite(ms) || now - ms > 24 * 60 * 60 * 1000)) {
        return false;
      }
      if (timeRange === '7d' && (!Number.isFinite(ms) || now - ms > 7 * 24 * 60 * 60 * 1000)) {
        return false;
      }

      if (statusChip === 'ok' && log.statusCode >= 400) return false;
      if (statusChip === 'err' && log.statusCode < 400) return false;
      if (statusChip === '404' && log.statusCode !== 404) return false;
      if (statusChip === '502' && log.statusCode !== 502) return false;
      if (statusChip === '504' && log.statusCode !== 504 && log.statusCode !== 408) return false;

      if (!q) return true;
      return (
        log.providerName.toLowerCase().includes(q) ||
        (log.modelId || '').toLowerCase().includes(q) ||
        (log.errorMessage || '').toLowerCase().includes(q) ||
        (log.errorCategory || '').toLowerCase().includes(q) ||
        (KIND_LABELS[log.kind] || log.kind).toLowerCase().includes(q) ||
        String(log.statusCode).includes(q)
      );
    });
  }, [logs, search, statusChip, timeRange]);

  const hasFilters = statusChip !== 'all' || timeRange !== '7d' || search.trim().length > 0;

  const handleCopyDetail = async (log: UsageLogDto) => {
    const category = deriveErrorCategory(log);
    const lines = [
      `Action: ${KIND_LABELS[log.kind] || log.kind} (${log.kind})`,
      `HTTP Status: ${log.statusCode}${category ? ` (${category})` : ''}`,
      `Provider: ${log.providerName}`,
      `Model ID: ${log.modelId || '-'}`,
      `Slot: ${log.slotId || '-'}`,
      `Latency: ${log.latencyMs} ms`,
      `Tokens: ${log.tokens}`,
      `Fallback: ${log.fallbackTriggered ? `Ya (dari ${log.fallbackFromProvider || '-'})` : 'Tidak'}`,
      `Timestamp: ${formatFullTimestamp(log.createdAt)}`,
      log.errorMessage ? `Error: ${log.errorMessage}` : null,
      log.responseSnippet ? `Response Snippet (disanitasi): ${log.responseSnippet}` : null
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      showToast('Detail log disalin.', 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast('Tidak dapat menyalin log di browser ini.', 'error');
    }
  };

  const handleClearLogs = async () => {
    setClearing(true);
    try {
      const res = await clearAdminLogs(clearDays);
      showToast(
        `${res.removed} log dibersihkan (${res.remaining} tersisa).`,
        'success'
      );
      onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membersihkan log.', 'error');
      throw err;
    } finally {
      setClearing(false);
    }
  };

  const chips: Array<{ id: LogStatusChip; label: string }> = [
    { id: 'all', label: 'Semua' },
    { id: 'ok', label: 'Sukses' },
    { id: 'err', label: 'Gagal' },
    { id: '404', label: '404' },
    { id: '502', label: '502' },
    { id: '504', label: '504' }
  ];

  const ranges: Array<{ id: LogTimeRange; label: string }> = [
    { id: 'today', label: 'Hari ini' },
    { id: '24h', label: '24 jam' },
    { id: '7d', label: '7 hari' }
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#171717]">Log Request AI</h2>
          <p className="text-xs text-[#525252] mt-0.5">
            Ketuk log mana saja untuk membuka detail error, saran perbaikan, dan uji ulang provider.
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

      {/* Filters */}
      <div className="space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#737373] pointer-events-none"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari provider, model ID, HTTP code, error…"
              aria-label="Cari log provider, model ID, HTTP code, atau error"
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-black/10 bg-white text-sm text-[#171717] placeholder:text-[#737373] focus:outline-none focus:ring-2 focus:ring-[#4338ca]/25"
            />
          </div>
          <div className="inline-flex rounded-xl border border-black/10 bg-white p-1 shrink-0">
            {ranges.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setTimeRange(r.id)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  timeRange === r.id
                    ? 'bg-[#171717] text-white'
                    : 'text-[#525252] hover:text-[#171717]'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {chips.map((chip) => {
            const active = statusChip === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setStatusChip(chip.id)}
                className={`min-h-[44px] px-3.5 rounded-full text-xs font-medium whitespace-nowrap border shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#4338ca] text-white border-[#4338ca]'
                    : 'bg-white text-[#525252] border-black/10 hover:text-[#171717]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
          {hasFilters ? (
            <button
              type="button"
              onClick={() => {
                setStatusChip('all');
                setTimeRange('7d');
                setSearch('');
              }}
              className="min-h-[44px] px-3 rounded-full text-xs font-medium text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reset Filter
            </button>
          ) : null}
        </div>
      </div>

      {/* Results count */}
      <p className="font-mono text-[11px] text-[#737373] tabular-nums">
        Menampilkan {filtered.length} dari {logs.length} log
      </p>

      {/* Logs list */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-black/15 bg-white p-8 text-center text-xs text-[#525252]">
          {logs.length === 0
            ? 'Belum ada log panggilan AI yang tercatat.'
            : 'Tidak ada log yang cocok dengan filter saat ini.'}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((log) => {
            const errCat = deriveErrorCategory(log);
            return (
              <button
                key={log.id}
                type="button"
                onClick={() => setSelectedLog(log)}
                className="w-full text-left rounded-2xl border border-black/10 bg-white p-3.5 sm:p-4 hover:border-[#4338ca]/40 transition-colors cursor-pointer min-w-0"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span
                      className={`font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md border ${httpBadgeClass(
                        log.statusCode
                      )}`}
                    >
                      {log.statusCode}
                    </span>
                    <span className="text-sm font-semibold text-[#171717]">
                      {KIND_LABELS[log.kind] || log.kind}
                    </span>
                    {errCat ? (
                      <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c]">
                        {errCat}
                      </span>
                    ) : null}
                    {log.fallbackTriggered ? (
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#eef2ff] border border-[#c7d2fe] text-[#4338ca]">
                        <ArrowRightLeft size={10} />
                        Fallback
                      </span>
                    ) : null}
                  </div>
                  <span className="font-mono text-[11px] text-[#525252] tabular-nums shrink-0">
                    {log.latencyMs} ms
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#525252]">
                  <span className="font-medium text-[#171717]">{log.providerName}</span>
                  {log.modelId ? (
                    <code className="font-mono text-[11px] text-[#525252] break-all">
                      {log.modelId}
                    </code>
                  ) : null}
                  {log.slotId ? (
                    <span className="font-mono text-[11px] text-[#737373]">slot:{log.slotId}</span>
                  ) : null}
                </div>

                {log.errorMessage ? (
                  <p className="mt-1.5 font-mono text-[11px] text-[#b91c1c] line-clamp-2 break-words">
                    {log.errorMessage}
                  </p>
                ) : null}

                <p className="mt-1.5 font-mono text-[10px] text-[#737373]">
                  {formatFullTimestamp(log.createdAt)}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* Clear old logs section */}
      <section className="rounded-2xl border border-black/10 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trash2 size={15} className="text-[#b91c1c]" />
            <h3 className="text-xs font-semibold text-[#171717]">Bersihkan Log Lama</h3>
          </div>
          <select
            aria-label="Rentang usia log yang dihapus"
            value={String(clearDays)}
            onChange={(e) => setClearDays(Number(e.target.value) as 0 | 7 | 30)}
            className="min-h-[40px] rounded-xl border border-black/15 bg-[#fcfbf9] px-3 text-xs text-[#171717]"
          >
            <option value="30">Lebih dari 30 hari</option>
            <option value="7">Lebih dari 7 hari</option>
            <option value="0">Semua log AI</option>
          </select>
        </div>
        <SlideCommit
          label={
            clearDays === 0
              ? 'Geser untuk Hapus Semua Log'
              : `Geser untuk Hapus Log > ${clearDays} Hari`
          }
          committedLabel="Log Dibersihkan"
          variant="danger"
          disabled={clearing || logs.length === 0}
          onCommit={handleClearLogs}
        />
      </section>

      {/* Log Detail Sheet / Modal */}
      {selectedLog
        ? createPortal(
            <div
              className="fixed inset-0 z-[90] flex items-end md:items-center justify-center bg-black/40 backdrop-blur-[2px]"
              onClick={() => setSelectedLog(null)}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Detail Log Request AI"
                className="relative z-[100] w-full md:max-w-xl max-h-[90vh] overflow-y-auto rounded-t-3xl md:rounded-3xl bg-[#fcfbf9] border border-black/10 p-5 sm:p-6 shadow-2xl space-y-4"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-mono text-xs font-semibold px-2 py-0.5 rounded-md border ${httpBadgeClass(
                          selectedLog.statusCode
                        )}`}
                      >
                        HTTP {selectedLog.statusCode}
                      </span>
                      <span className="text-sm font-semibold text-[#171717]">
                        {KIND_LABELS[selectedLog.kind] || selectedLog.kind}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-[#737373]">
                      {formatFullTimestamp(selectedLog.createdAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Tutup detail log"
                    onClick={() => setSelectedLog(null)}
                    className="min-w-[44px] min-h-[44px] rounded-xl border border-black/10 bg-white flex items-center justify-center text-[#525252] shrink-0 cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="rounded-xl border border-black/10 bg-white p-3.5 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[#737373]">Provider</span>
                    <span className="font-medium text-[#171717]">{selectedLog.providerName}</span>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-[#737373] shrink-0">Model ID</span>
                    <code className="font-mono text-[#171717] break-all text-right">
                      {selectedLog.modelId || '—'}
                    </code>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[#737373]">Slot</span>
                    <span className="font-mono text-[#171717]">{selectedLog.slotId || '—'}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[#737373]">Latensi / Token</span>
                    <span className="font-mono text-[#171717] tabular-nums">
                      {selectedLog.latencyMs} ms · {selectedLog.tokens} tok
                    </span>
                  </div>
                  {selectedLog.fallbackTriggered ? (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[#737373]">Fallback</span>
                      <span className="font-mono text-[#4338ca] font-medium">
                        Dari {selectedLog.fallbackFromProvider || 'provider utama'}
                      </span>
                    </div>
                  ) : null}
                </div>

                {remediationSuggestion(selectedLog) ? (
                  <div className="rounded-xl border border-[#fde68a] bg-[#fffbeb] p-3.5 flex items-start gap-2.5 text-xs text-[#92400e]">
                    <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">Saran Perbaikan</p>
                      <p className="mt-0.5 leading-relaxed">{remediationSuggestion(selectedLog)}</p>
                    </div>
                  </div>
                ) : null}

                {selectedLog.errorMessage ? (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-[#525252] uppercase tracking-wider">
                      Pesan Error Lengkap
                    </p>
                    <pre className="rounded-xl border border-[#fecaca] bg-[#fef2f2] p-3 font-mono text-[11px] text-[#991b1b] whitespace-pre-wrap break-words max-h-48 overflow-y-auto">
                      {selectedLog.errorMessage}
                    </pre>
                  </div>
                ) : null}

                {selectedLog.responseSnippet ? (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-[#525252] uppercase tracking-wider">
                      Cuplikan Respons (Disanitasi)
                    </p>
                    <pre className="rounded-xl border border-black/10 bg-white p-3 font-mono text-[11px] text-[#171717] whitespace-pre-wrap break-words max-h-48 overflow-y-auto">
                      {selectedLog.responseSnippet}
                    </pre>
                  </div>
                ) : null}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleCopyDetail(selectedLog)}
                    className="min-h-[44px] px-4 rounded-xl border border-black/15 bg-white text-xs font-semibold text-[#171717] hover:bg-[#f5f4f0] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copied ? <Check size={14} className="text-[#16a34a]" /> : <Copy size={14} />}
                    {copied ? 'Disalin!' : 'Salin Detail Log'}
                  </button>
                  <button
                    type="button"
                    disabled={!selectedLog.providerId || pendingTests[selectedLog.providerId]}
                    onClick={() => onTestProviderById(selectedLog.providerId)}
                    className="min-h-[44px] px-4 rounded-xl bg-[#4338ca] text-white text-xs font-semibold hover:bg-[#3730a3] disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Wrench size={14} />
                    {pendingTests[selectedLog.providerId] ? 'Menguji…' : 'Uji Provider Ini'}
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
