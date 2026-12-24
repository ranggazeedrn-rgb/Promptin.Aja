import {
  CheckCircle2,
  KeyRound,
  Layers,
  PlugZap,
  RefreshCw,
  Wrench,
  XCircle
} from 'lucide-react';
import type { AdminMcpStatsDto } from '../../types';
import { LatticeLoader } from '../ui/LatticeLoader';

interface AdminMcpTabProps {
  stats: AdminMcpStatsDto | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

function formatTimeShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    }).format(d);
  } catch {
    return iso.slice(0, 19).replace('T', ' ');
  }
}

export function AdminMcpTab({ stats, loading, error, onRefresh }: AdminMcpTabProps) {
  const totalFeedback = (stats?.pendingFeedback ?? 0) + (stats?.resolvedFeedback ?? 0);
  const resolvedPct =
    totalFeedback > 0
      ? Math.round(((stats?.resolvedFeedback ?? 0) / totalFeedback) * 100)
      : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#171717]">
            MCP &amp; Harness Bridge
          </h2>
          <p className="text-xs text-[#525252] mt-0.5">
            Statistik agregat token global, panggilan tool agen, dan sinkronisasi Live Canvas. Tanpa raw token.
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

      {loading && !stats ? (
        <div className="rounded-2xl border border-black/10 bg-white p-6 flex items-center justify-center">
          <LatticeLoader label="Memuat statistik MCP & Bridge…" grid={3} pattern="ripple" />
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

      {stats && !stats.dataAvailability.tokensLoaded ? (
        <div className="rounded-2xl border border-[#fde68a] bg-[#fffbeb] p-3.5 text-xs text-[#92400e]">
          Koneksi Firestore untuk koleksi token bridge belum tersedia di server. Menampilkan log panggilan tool MCP yang tercatat.
        </div>
      ) : null}

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-black/10 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#525252]">
            <span>Akun Token Global</span>
            <KeyRound size={14} className="text-[#4338ca]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#171717] tabular-nums">
            {stats?.accountsWithGlobalToken ?? '—'}
          </p>
          <p className="mt-1 font-mono text-[11px] text-[#737373] tabular-nums">
            Total token aktif: {stats?.totalActiveTokens ?? 0}
          </p>
        </div>

        <div className="rounded-2xl border border-black/10 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#525252]">
            <span>Tool Calls 24 Jam</span>
            <PlugZap size={14} className="text-[#4338ca]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#171717] tabular-nums">
            {stats?.calls24h ?? '—'}
          </p>
          <p className="mt-1 font-mono text-[11px] text-[#737373] tabular-nums">
            7 hari: {stats?.calls7d ?? 0} ({stats?.errorCalls7d ?? 0} error)
          </p>
        </div>

        <div className="rounded-2xl border border-black/10 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#525252]">
            <span>Frame Live Canvas</span>
            <Layers size={14} className="text-[#16a34a]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#171717] tabular-nums">
            {stats?.totalFrames ?? '—'}
          </p>
          <p className="mt-1 text-[11px] text-[#737373]">Total frame tersinkron</p>
        </div>

        <div className="rounded-2xl border border-black/10 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#525252]">
            <span>Revisi Canvas</span>
            <Wrench size={14} className="text-[#b45309]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#171717] tabular-nums">
            {stats?.pendingFeedback ?? '—'}{' '}
            <span className="text-xs font-sans font-normal text-[#b45309]">pending</span>
          </p>
          <p className="mt-1 font-mono text-[11px] text-[#737373] tabular-nums">
            Resolved: {stats?.resolvedFeedback ?? 0} ({resolvedPct}%)
          </p>
        </div>
      </div>

      {/* Tool Breakdown + Recent Calls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-5 rounded-2xl border border-black/10 bg-white p-4 sm:p-5">
          <h3 className="text-sm font-semibold text-[#171717] mb-3">
            Breakdown Tool MCP
          </h3>
          {stats && stats.toolBreakdown.length > 0 ? (
            <div className="space-y-3">
              {stats.toolBreakdown.map((item) => {
                const max = stats.toolBreakdown[0]?.count || 1;
                const pct = Math.max(8, Math.round((item.count / max) * 100));
                return (
                  <div key={item.toolName} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <code className="font-mono text-[#171717] truncate">{item.toolName}</code>
                      <span className="font-mono text-[11px] text-[#525252] tabular-nums shrink-0">
                        {item.count}
                        {item.errorCount > 0 ? (
                          <span className="text-[#b91c1c]"> · {item.errorCount} err</span>
                        ) : null}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-black/[0.06] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#4338ca]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-black/15 bg-[#fcfbf9] p-6 text-center text-xs text-[#525252]">
              Belum ada panggilan tool MCP yang tercatat.
            </div>
          )}
        </section>

        <section className="lg:col-span-7 rounded-2xl border border-black/10 bg-white p-4 sm:p-5">
          <h3 className="text-sm font-semibold text-[#171717] mb-3">
            Panggilan Tool Terbaru
          </h3>
          {stats && stats.recentCalls.length > 0 ? (
            <div className="divide-y divide-black/[0.06]">
              {stats.recentCalls.map((call) => (
                <div
                  key={call.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {call.ok ? (
                      <CheckCircle2 size={14} className="text-[#16a34a] shrink-0" />
                    ) : (
                      <XCircle size={14} className="text-[#dc2626] shrink-0" />
                    )}
                    <code className="font-mono text-[#171717] truncate">{call.toolName}</code>
                    <span className="px-1.5 py-0.5 rounded bg-[#f5f4f0] border border-black/10 font-mono text-[10px] text-[#525252]">
                      {call.scope === 'account' ? 'global' : 'project'}
                    </span>
                    {call.errorCategory ? (
                      <span className="px-1.5 py-0.5 rounded bg-[#fef2f2] border border-[#fecaca] font-mono text-[10px] text-[#b91c1c]">
                        {call.errorCategory}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[11px] text-[#737373] tabular-nums shrink-0">
                    <span>{call.latencyMs}ms</span>
                    <span>{formatTimeShort(call.createdAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-black/15 bg-[#fcfbf9] p-6 text-center text-xs text-[#525252]">
              Belum ada riwayat panggilan tool dari agen eksternal.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
