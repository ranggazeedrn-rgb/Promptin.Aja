import { useMemo, useState } from 'react';
import type { ProviderDto, UsageLogDto } from '../types';
import { ActivityRibbon, type ActivityRibbonPoint } from './ui/ActivityRibbon';
import { ContextMeter, type ContextMeterItem } from './ui/ContextMeter';
import { RubberSegment } from './ui/RubberSegment';

export type AdminTrendMode = 'hourly' | 'daily';

interface AdminAnalyticsProps {
  logs: UsageLogDto[];
  allLogs: UsageLogDto[];
  providers: ProviderDto[];
  trendMode: AdminTrendMode;
  onTrendModeChange: (mode: AdminTrendMode) => void;
  providerFilter: string;
  onProviderFilterChange: (providerKey: string) => void;
  kindFilter: UsageLogDto['kind'] | 'all';
  onKindFilterChange: (kind: UsageLogDto['kind'] | 'all') => void;
  onResetFilters: () => void;
  onTestFirstProvider?: () => void;
}

interface TimeBucket {
  key: string;
  label: string;
  fullLabel: string;
  total: number;
  okCount: number;
  errCount: number;
  avgLatencyMs: number;
}

interface ProviderLatencyBar {
  id: string;
  name: string;
  totalLogs: number;
  okCount: number;
  errCount: number;
  successRate: number;
  avgLatencyMs: number;
}

const KIND_LABELS: Record<UsageLogDto['kind'], string> = {
  generate: 'Generate PRD',
  clarify: 'Klarifikasi',
  regenerate: 'Regenerate Bagian',
  tasks: 'Task Prompt',
  export: 'Ekspor',
  design: 'Live Canvas',
  chat: 'Chat Pomi',
  test: 'Uji Koneksi'
};

function formatBucketKey(iso: string, mode: AdminTrendMode): {
  key: string;
  label: string;
  fullLabel: string;
  sortMs: number;
} {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { key: 'unknown', label: '-', fullLabel: 'Waktu tidak diketahui', sortMs: 0 };
  }

  try {
    if (mode === 'daily') {
      const key = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(d);
      const label = new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: 'short'
      }).format(d);
      const fullLabel = new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      }).format(d);
      return { key, label, fullLabel, sortMs: d.getTime() };
    }

    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hour12: false
    }).formatToParts(d);
    const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
    const hour = get('hour') === '24' ? '00' : get('hour');
    const key = `${get('year')}-${get('month')}-${get('day')}T${hour}`;
    const shortDate = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short'
    }).format(d);
    return {
      key,
      label: `${hour}:00`,
      fullLabel: `${shortDate}, ${hour}:00–${hour}:59 WIB`,
      sortMs: d.getTime()
    };
  } catch {
    const key = mode === 'daily' ? iso.slice(0, 10) : iso.slice(0, 13);
    return { key, label: key, fullLabel: key, sortMs: d.getTime() };
  }
}

export function AdminAnalytics({
  logs,
  allLogs,
  providers,
  trendMode,
  onTrendModeChange,
  providerFilter,
  onProviderFilterChange,
  kindFilter,
  onKindFilterChange,
  onResetFilters,
  onTestFirstProvider
}: AdminAnalyticsProps) {
  const [hoveredBucketKey, setHoveredBucketKey] = useState<string | null>(null);
  const [hoveredProvId, setHoveredProvId] = useState<string | null>(null);
  const [ribbonRange, setRibbonRange] = useState<'24h' | '7d' | '30d'>('7d');
  const [ribbonMetric, setRibbonMetric] = useState<'requests' | 'tokens'>('requests');

  const providerOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of providers) {
      map.set(p.id, p.name);
    }
    for (const l of allLogs) {
      const id = l.providerId || l.providerName;
      if (id && !map.has(id)) {
        map.set(id, l.providerName || id);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [providers, allLogs]);

  const metrics = useMemo(() => {
    const total = logs.length;
    const errorCount = logs.filter((l) => Number(l.statusCode) >= 400).length;
    const okCount = total - errorCount;
    const successRate = total > 0 ? Math.round((okCount / total) * 1000) / 10 : 0;
    const failRate = total > 0 ? Math.round((errorCount / total) * 1000) / 10 : 0;
    return { total, okCount, errorCount, successRate, failRate };
  }, [logs]);

  const buckets = useMemo<TimeBucket[]>(() => {
    const bucketMap = new Map<
      string,
      {
        key: string;
        label: string;
        fullLabel: string;
        sortMs: number;
        total: number;
        okCount: number;
        errCount: number;
        latencySum: number;
      }
    >();

    for (const log of logs) {
      const info = formatBucketKey(log.createdAt, trendMode);
      const existing = bucketMap.get(info.key);
      const isOk = Number(log.statusCode) < 400;
      const latency = Math.max(0, Number(log.latencyMs) || 0);

      if (existing) {
        existing.total += 1;
        if (isOk) existing.okCount += 1;
        else existing.errCount += 1;
        existing.latencySum += latency;
        existing.sortMs = Math.min(existing.sortMs, info.sortMs);
      } else {
        bucketMap.set(info.key, {
          key: info.key,
          label: info.label,
          fullLabel: info.fullLabel,
          sortMs: info.sortMs,
          total: 1,
          okCount: isOk ? 1 : 0,
          errCount: isOk ? 0 : 1,
          latencySum: latency
        });
      }
    }

    return Array.from(bucketMap.values())
      .sort((a, b) => a.sortMs - b.sortMs)
      .slice(-12)
      .map((item) => ({
        key: item.key,
        label: item.label,
        fullLabel: item.fullLabel,
        total: item.total,
        okCount: item.okCount,
        errCount: item.errCount,
        avgLatencyMs: Math.round(item.latencySum / item.total)
      }));
  }, [logs, trendMode]);

  const providerLatencyBars = useMemo<ProviderLatencyBar[]>(() => {
    const byId = new Map<
      string,
      { id: string; name: string; totalLogs: number; okCount: number; errCount: number; latencySum: number }
    >();

    for (const log of logs) {
      const key = log.providerId || log.providerName || 'unknown';
      const cur = byId.get(key) ?? {
        id: key,
        name: log.providerName || key,
        totalLogs: 0,
        okCount: 0,
        errCount: 0,
        latencySum: 0
      };
      cur.totalLogs += 1;
      if (Number(log.statusCode) < 400) cur.okCount += 1;
      else cur.errCount += 1;
      cur.latencySum += Math.max(0, Number(log.latencyMs) || 0);
      byId.set(key, cur);
    }

    return Array.from(byId.values())
      .map((item) => ({
        id: item.id,
        name: item.name,
        totalLogs: item.totalLogs,
        okCount: item.okCount,
        errCount: item.errCount,
        successRate: item.totalLogs > 0 ? Math.round((item.okCount / item.totalLogs) * 1000) / 10 : 0,
        avgLatencyMs: item.totalLogs > 0 ? Math.round(item.latencySum / item.totalLogs) : 0
      }))
      .sort((a, b) => b.totalLogs - a.totalLogs)
      .slice(0, 6);
  }, [logs]);

  const activeBucket =
    buckets.find((b) => b.key === hoveredBucketKey) ?? buckets[buckets.length - 1] ?? null;
  const activeProvBar =
    providerLatencyBars.find((p) => p.id === hoveredProvId) ?? providerLatencyBars[0] ?? null;

  const hasActiveFilters = providerFilter !== 'all' || kindFilter !== 'all';

  const ribbonPoints = useMemo<ActivityRibbonPoint[]>(() => {
    const now = Date.now();
    const windowMs =
      ribbonRange === '24h'
        ? 24 * 60 * 60 * 1000
        : ribbonRange === '7d'
          ? 7 * 24 * 60 * 60 * 1000
          : 30 * 24 * 60 * 60 * 1000;
    const cutoff = now - windowMs;
    const inRange = logs.filter((l) => {
      const t = new Date(l.createdAt).getTime();
      return Number.isFinite(t) && t >= cutoff;
    });
    if (inRange.length === 0) return [];

    const bucketMode: AdminTrendMode = ribbonRange === '24h' ? 'hourly' : 'daily';
    const map = new Map<
      string,
      { label: string; sortMs: number; requests: number; tokens: number; errors: number }
    >();
    for (const log of inRange) {
      const info = formatBucketKey(log.createdAt, bucketMode);
      const cur = map.get(info.key) ?? {
        label: info.label,
        sortMs: info.sortMs,
        requests: 0,
        tokens: 0,
        errors: 0
      };
      cur.requests += 1;
      cur.tokens += Math.max(0, Number(log.tokens) || 0);
      if (Number(log.statusCode) >= 400) cur.errors += 1;
      cur.sortMs = Math.min(cur.sortMs, info.sortMs);
      map.set(info.key, cur);
    }

    return Array.from(map.values())
      .sort((a, b) => a.sortMs - b.sortMs)
      .slice(-24)
      .map((item) => ({
        label: item.label,
        value: ribbonMetric === 'tokens' ? item.tokens : item.requests,
        detail:
          ribbonMetric === 'tokens'
            ? `${item.requests} req · ${item.errors} gagal`
            : `${item.tokens.toLocaleString('id-ID')} tok · ${item.errors} gagal`
      }));
  }, [logs, ribbonMetric, ribbonRange]);

  const tokenByKindItems = useMemo<ContextMeterItem[]>(() => {
    const palette: Record<string, string> = {
      generate: '#4338ca',
      design: '#6366f1',
      chat: '#0f766e',
      tasks: '#d97706',
      clarify: '#2563eb',
      regenerate: '#7c3aed',
      export: '#059669',
      test: '#737373'
    };
    const totals = new Map<string, number>();
    for (const log of logs) {
      const t = Math.max(0, Number(log.tokens) || 0);
      if (t <= 0) continue;
      totals.set(log.kind, (totals.get(log.kind) || 0) + t);
    }
    return Array.from(totals.entries()).map(([kind, tokens]) => ({
      id: kind,
      label: KIND_LABELS[kind as UsageLogDto['kind']] || kind,
      tokens,
      color: palette[kind] || '#4338ca'
    }));
  }, [logs]);

  const tokenBySlotItems = useMemo<ContextMeterItem[]>(() => {
    const palette: Record<string, string> = {
      ringkas: '#16a34a',
      cepat: '#0ea5e9',
      standar: '#4338ca',
      arsitek: '#7c3aed',
      frontier: '#db2777'
    };
    const totals = new Map<string, { tokens: number; reqs: number }>();
    for (const log of logs) {
      const t = Math.max(0, Number(log.tokens) || 0);
      if (t <= 0) continue;
      const key = (log.slotId || 'default').toLowerCase();
      const cur = totals.get(key) ?? { tokens: 0, reqs: 0 };
      cur.tokens += t;
      cur.reqs += 1;
      totals.set(key, cur);
    }
    return Array.from(totals.entries()).map(([slot, stat]) => ({
      id: slot,
      label: slot === 'default' ? 'Bawaan Provider' : slot.charAt(0).toUpperCase() + slot.slice(1),
      tokens: stat.tokens,
      meta: `${stat.reqs} req`,
      color: palette[slot] || '#525252'
    }));
  }, [logs]);

  // Geometry for SVG Chart 1: Sukses vs Gagal trend
  const barSvgW = 560;
  const barSvgH = 200;
  const barPad = { top: 16, right: 14, bottom: 30, left: 34 };
  const barPlotW = barSvgW - barPad.left - barPad.right;
  const barPlotH = barSvgH - barPad.top - barPad.bottom;
  const maxBucketTotal = Math.max(1, ...buckets.map((b) => b.total));

  // Geometry for SVG Chart 2: Average Latency per Provider
  const latSvgW = 560;
  const latRowH = 34;
  const latPad = { top: 10, right: 64, bottom: 10, left: 136 };
  const latRowsCount = Math.max(1, providerLatencyBars.length);
  const latSvgH = latPad.top + latPad.bottom + latRowsCount * latRowH;
  const latPlotW = latSvgW - latPad.left - latPad.right;
  const maxProvLatency = Math.max(200, ...providerLatencyBars.map((p) => p.avgLatencyMs));

  return (
    <section className="space-y-4" aria-labelledby="analytics-title">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl sm:text-2xl font-normal text-[#171717]" id="analytics-title">
            Grafik Performa Gateway
          </h2>
          <p className="text-xs text-[#666666] mt-0.5">
            Dihitung langsung dari log pemakaian server tanpa data dummy.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter grafik analitik">
          <div className="inline-flex items-center p-0.5 rounded-full bg-[#f3f0e8] border border-[#e5e5e5]" role="tablist" aria-label="Interval waktu tren">
            <button
              type="button"
              role="tab"
              aria-selected={trendMode === 'hourly'}
              onClick={() => onTrendModeChange('hourly')}
              className={`min-h-[34px] px-3 rounded-full text-xs font-medium transition whitespace-nowrap ${
                trendMode === 'hourly' ? 'bg-white text-[#171717] shadow-xs' : 'text-[#666666] hover:text-[#171717]'
              }`}
            >
              Per Jam
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={trendMode === 'daily'}
              onClick={() => onTrendModeChange('daily')}
              className={`min-h-[34px] px-3 rounded-full text-xs font-medium transition whitespace-nowrap ${
                trendMode === 'daily' ? 'bg-white text-[#171717] shadow-xs' : 'text-[#666666] hover:text-[#171717]'
              }`}
            >
              Per Hari
            </button>
          </div>

          <select
            aria-label="Filter provider pada grafik"
            value={providerFilter}
            onChange={(event) => onProviderFilterChange(event.target.value)}
            className="min-h-[38px] px-3 rounded-full border border-[#e5e5e5] bg-white text-xs text-[#171717] focus:outline-none focus:border-[#4338ca]"
          >
            <option value="all">Semua provider</option>
            {providerOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter fitur pada grafik"
            value={kindFilter}
            onChange={(event) =>
              onKindFilterChange(event.target.value as UsageLogDto['kind'] | 'all')
            }
            className="min-h-[38px] px-3 rounded-full border border-[#e5e5e5] bg-white text-xs text-[#171717] focus:outline-none focus:border-[#4338ca]"
          >
            <option value="all">Semua fitur</option>
            {(Object.keys(KIND_LABELS) as Array<UsageLogDto['kind']>).map((k) => (
              <option key={k} value={k}>
                {KIND_LABELS[k]}
              </option>
            ))}
          </select>

          {hasActiveFilters ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="min-h-[38px] px-3 rounded-full border border-[#e5e5e5] bg-white text-xs font-medium text-[#4338ca] hover:border-[#4338ca] transition whitespace-nowrap"
            >
              Reset
            </button>
          ) : null}
        </div>
      </div>

      {allLogs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#d4d4d4] bg-white p-6 sm:p-8 text-center space-y-2.5">
          <p className="font-serif text-xl text-[#171717]">Belum ada log request AI</p>
          <p className="text-xs sm:text-sm text-[#666666] max-w-md mx-auto">
            Distribusi status sukses/gagal dan rata-rata latensi per provider akan otomatis muncul setelah ada permintaan AI atau uji koneksi provider.
          </p>
          {providers.length > 0 && onTestFirstProvider ? (
            <div className="pt-2">
              <button
                type="button"
                onClick={onTestFirstProvider}
                className="min-h-[42px] px-5 rounded-full bg-[#171717] text-white text-xs font-medium hover:bg-[#4338ca] transition"
              >
                Uji Koneksi Provider Pertama
              </button>
            </div>
          ) : null}
        </div>
      ) : logs.length === 0 ? (
        <div className="rounded-2xl border border-[#e5e5e5] bg-white p-6 text-center space-y-2">
          <p className="font-serif text-lg text-[#171717]">Tidak ada data untuk filter ini</p>
          <p className="text-xs text-[#666666]">
            Ubah pilihan provider atau jenis fitur untuk menampilkan grafik.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="min-h-[40px] px-4 rounded-full border border-[#e5e5e5] bg-[#fcfbf9] text-xs font-medium text-[#171717] hover:border-[#171717] transition"
          >
            Reset filter
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Interactive ActivityRibbon + Range/Metric RubberSegment */}
          <article className="admin-kpi-card rounded-2xl border border-[#e5e5e5] bg-white p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0">
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#4338ca]">
                  SCRUBBABLE ACTIVITY RIBBON
                </p>
                <h3 className="text-base font-semibold text-[#171717] mt-0.5">
                  Penggunaan {ribbonMetric === 'tokens' ? 'Token AI' : 'Request AI'}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <RubberSegment
                  ariaLabel="Pilih metrik grafik aktivitas"
                  size="sm"
                  radius={12}
                  inset={3}
                  value={ribbonMetric}
                  onChange={setRibbonMetric}
                  options={[
                    { value: 'requests', label: 'Request' },
                    { value: 'tokens', label: 'Token' }
                  ]}
                />
                <RubberSegment
                  ariaLabel="Pilih rentang waktu aktivitas"
                  size="md"
                  radius={13}
                  inset={4}
                  value={ribbonRange}
                  onChange={setRibbonRange}
                  options={[
                    { value: '24h', label: '24 Jam' },
                    { value: '7d', label: '7 Hari' },
                    { value: '30d', label: '30 Hari' }
                  ]}
                />
              </div>
            </div>

            <ActivityRibbon
              data={ribbonPoints}
              label={
                ribbonMetric === 'tokens'
                  ? `Token AI · ${ribbonRange === '24h' ? '24 Jam' : ribbonRange === '7d' ? '7 Hari' : '30 Hari'}`
                  : `Request AI · ${ribbonRange === '24h' ? '24 Jam' : ribbonRange === '7d' ? '7 Hari' : '30 Hari'}`
              }
              unit={ribbonMetric === 'tokens' ? 'tok' : 'req'}
              color="#4338ca"
              height={130}
              strokeWidth={2.25}
              rounded
              showGrid
              showDelta
              showRange
              emptyLabel="Belum ada data aktivitas"
              emptyHint={`Belum ada request pada rentang ${
                ribbonRange === '24h' ? '24 jam' : ribbonRange === '7d' ? '7 hari' : '30 hari'
              } terakhir untuk filter aktif.`}
            />
          </article>

          {/* Token Breakdown ContextMeters */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ContextMeter
              title="Komposisi Token per Output"
              subtitle="Klik untuk rincian per fitur (PRD, DESIGN, Chat, dll.)"
              items={tokenByKindItems}
              segments={48}
              radius={22}
              surfaceColor="#fcfbf9"
              color="#171717"
            />
            <ContextMeter
              title="Komposisi Token per Slot Model"
              subtitle="Klik untuk rincian Ringkas, Cepat, Standar, Arsitek, Frontier"
              items={tokenBySlotItems}
              segments={48}
              radius={22}
              surfaceColor="#fcfbf9"
              color="#171717"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Chart 1: Sukses vs Gagal */}
          <article className="rounded-2xl border border-[#e5e5e5] bg-white p-4 sm:p-5 flex flex-col gap-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#666666]">
                  DISTRIBUSI STATUS · {trendMode === 'hourly' ? 'PER JAM (WIB)' : 'PER HARI'}
                </p>
                <h3 className="text-base font-semibold text-[#171717] mt-0.5">
                  Sukses vs Gagal
                </h3>
              </div>
              <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                <span className="inline-flex items-center gap-1.5 text-[#166534]">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#16a34a]" aria-hidden="true" />
                  {metrics.okCount} Sukses ({metrics.successRate}%)
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#991b1b]">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#dc2626]" aria-hidden="true" />
                  {metrics.errorCount} Gagal
                </span>
              </div>
            </div>

            {/* Proportion Bar */}
            <div className="h-2 w-full rounded-full bg-[#f3f0e8] overflow-hidden flex" aria-hidden="true">
              {metrics.okCount > 0 ? (
                <div
                  className="h-full bg-[#16a34a]"
                  style={{ width: `${metrics.successRate}%` }}
                />
              ) : null}
              {metrics.errorCount > 0 ? (
                <div
                  className="h-full bg-[#dc2626]"
                  style={{ width: `${metrics.failRate}%` }}
                />
              ) : null}
            </div>

            <div className="w-full overflow-hidden">
              <svg
                className="w-full h-auto block"
                viewBox={`0 0 ${barSvgW} ${barSvgH}`}
                role="img"
                aria-label="Diagram batang distribusi status sukses dan gagal"
              >
                {[0, 0.5, 1].map((ratio) => {
                  const y = barPad.top + barPlotH - ratio * barPlotH;
                  const tickVal = Math.round(maxBucketTotal * ratio);
                  return (
                    <g key={ratio}>
                      <line
                        x1={barPad.left}
                        x2={barSvgW - barPad.right}
                        y1={y}
                        y2={y}
                        stroke="#ece9e2"
                        strokeDasharray={ratio === 0 ? undefined : '3 3'}
                      />
                      <text
                        x={barPad.left - 8}
                        y={y + 3.5}
                        textAnchor="end"
                        fill="#737373"
                        fontSize="10"
                        fontFamily="var(--font-mono)"
                      >
                        {tickVal}
                      </text>
                    </g>
                  );
                })}

                {buckets.map((bucket, idx) => {
                  const slotW = barPlotW / Math.max(1, buckets.length);
                  const barW = Math.min(30, Math.max(10, slotW * 0.54));
                  const x = barPad.left + idx * slotW + (slotW - barW) / 2;
                  const totalH = (bucket.total / maxBucketTotal) * barPlotH;
                  const okH = (bucket.okCount / maxBucketTotal) * barPlotH;
                  const errH = Math.max(0, totalH - okH);
                  const okY = barPad.top + barPlotH - okH;
                  const errY = okY - errH;
                  const isFocused = activeBucket?.key === bucket.key;
                  const showXTick =
                    buckets.length <= 6 || idx % 2 === 0 || idx === buckets.length - 1;

                  return (
                    <g
                      key={bucket.key}
                      tabIndex={0}
                      role="button"
                      className="cursor-pointer outline-none"
                      aria-label={`${bucket.fullLabel}: ${bucket.okCount} sukses, ${bucket.errCount} gagal`}
                      onMouseEnter={() => setHoveredBucketKey(bucket.key)}
                      onFocus={() => setHoveredBucketKey(bucket.key)}
                      onClick={() => setHoveredBucketKey(bucket.key)}
                    >
                      <rect
                        x={barPad.left + idx * slotW}
                        y={barPad.top}
                        width={slotW}
                        height={barPlotH}
                        fill={isFocused ? 'rgba(67, 56, 202, 0.05)' : 'transparent'}
                      />
                      {bucket.okCount > 0 ? (
                        <rect
                          x={x}
                          y={okY}
                          width={barW}
                          height={Math.max(2, okH)}
                          rx={2}
                          fill={isFocused ? '#15803d' : '#16a34a'}
                        />
                      ) : null}
                      {bucket.errCount > 0 ? (
                        <rect
                          x={x}
                          y={errY}
                          width={barW}
                          height={Math.max(2, errH)}
                          rx={2}
                          fill="#dc2626"
                        />
                      ) : null}
                      {showXTick ? (
                        <text
                          x={x + barW / 2}
                          y={barSvgH - 8}
                          textAnchor="middle"
                          fill="#737373"
                          fontSize="10"
                          fontFamily="var(--font-mono)"
                        >
                          {bucket.label}
                        </text>
                      ) : null}
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="text-xs text-[#525252] border-t border-[#f0ede6] pt-2.5 flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums" aria-live="polite">
              {activeBucket ? (
                <>
                  <span className="font-medium text-[#171717]">{activeBucket.fullLabel}</span>
                  <span>
                    {activeBucket.okCount} sukses · {activeBucket.errCount} gagal · {activeBucket.avgLatencyMs.toLocaleString('id-ID')} ms
                  </span>
                </>
              ) : (
                <span>Pilih batang grafik untuk rincian.</span>
              )}
            </div>
          </article>

          {/* Chart 2: Rata-rata Latensi per Provider */}
          <article className="rounded-2xl border border-[#e5e5e5] bg-white p-4 sm:p-5 flex flex-col gap-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#666666]">
                  LATENSI PER PROVIDER
                </p>
                <h3 className="text-base font-semibold text-[#171717] mt-0.5">
                  Rata-rata waktu respons (ms)
                </h3>
              </div>
              <span className="font-mono text-[11px] text-[#666666] tabular-nums">
                {providerLatencyBars.length} provider tercatat
              </span>
            </div>

            <div className="w-full overflow-hidden flex-1 flex items-center">
              <svg
                className="w-full h-auto block"
                viewBox={`0 0 ${latSvgW} ${latSvgH}`}
                role="img"
                aria-label="Diagram batang horizontal rata-rata latensi per provider"
              >
                {providerLatencyBars.map((prov, idx) => {
                  const y = latPad.top + idx * latRowH;
                  const barH = 14;
                  const barY = y + (latRowH - barH) / 2;
                  const barW = Math.max(6, (prov.avgLatencyMs / maxProvLatency) * latPlotW);
                  const isFocused = activeProvBar?.id === prov.id;
                  const shortName =
                    prov.name.length > 18 ? `${prov.name.slice(0, 17)}…` : prov.name;

                  return (
                    <g
                      key={prov.id}
                      tabIndex={0}
                      role="button"
                      className="cursor-pointer outline-none"
                      aria-label={`${prov.name}: rata-rata ${prov.avgLatencyMs} ms, ${prov.successRate}% sukses`}
                      onMouseEnter={() => setHoveredProvId(prov.id)}
                      onFocus={() => setHoveredProvId(prov.id)}
                      onClick={() => setHoveredProvId(prov.id)}
                    >
                      <rect
                        x={0}
                        y={y}
                        width={latSvgW}
                        height={latRowH}
                        rx={6}
                        fill={isFocused ? 'rgba(67, 56, 202, 0.05)' : 'transparent'}
                      />
                      <text
                        x={latPad.left - 10}
                        y={y + latRowH / 2 + 4}
                        textAnchor="end"
                        fill="#171717"
                        fontSize="11.5"
                        fontWeight={isFocused ? '600' : '500'}
                        fontFamily="var(--font-sans)"
                      >
                        {shortName}
                      </text>
                      <rect
                        x={latPad.left}
                        y={barY}
                        width={latPlotW}
                        height={barH}
                        rx={7}
                        fill="#f3f0e8"
                      />
                      <rect
                        x={latPad.left}
                        y={barY}
                        width={barW}
                        height={barH}
                        rx={7}
                        fill={isFocused ? '#3730a3' : '#4338ca'}
                      />
                      <text
                        x={latSvgW - 6}
                        y={y + latRowH / 2 + 4}
                        textAnchor="end"
                        fill="#525252"
                        fontSize="11"
                        fontFamily="var(--font-mono)"
                      >
                        {prov.avgLatencyMs.toLocaleString('id-ID')} ms
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="text-xs text-[#525252] border-t border-[#f0ede6] pt-2.5 flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums" aria-live="polite">
              {activeProvBar ? (
                <>
                  <span className="font-medium text-[#171717] truncate max-w-[14rem]">
                    {activeProvBar.name}
                  </span>
                  <span>
                    {activeProvBar.totalLogs} req · {activeProvBar.successRate}% sukses · {activeProvBar.avgLatencyMs.toLocaleString('id-ID')} ms
                  </span>
                </>
              ) : (
                <span>Menunggu log per provider.</span>
              )}
            </div>
          </article>
          </div>
        </div>
      )}
    </section>
  );
}
