import { useMemo, useState } from 'react';
import type { ProviderDto, QuotaOverviewDto, UsageLogDto } from '../types';

export type AdminTrendMode = 'hourly' | 'daily';

interface AdminAnalyticsProps {
  logs: UsageLogDto[];
  allLogs: UsageLogDto[];
  providers: ProviderDto[];
  quotaOverview: QuotaOverviewDto | null;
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
  tokens: number;
}

interface KindMetric {
  kind: UsageLogDto['kind'];
  label: string;
  count: number;
  sharePct: number;
  okCount: number;
  avgLatencyMs: number;
}

interface ProviderMetric {
  id: string;
  name: string;
  totalLogs: number;
  okCount: number;
  errCount: number;
  successRate: number;
  avgLatencyMs: number;
  usedToday: number | null;
  dailyLimit: number | null;
  statusLabel: string;
  statusTone: 'active' | 'inactive' | 'exhausted';
}

const KIND_LABELS: Record<UsageLogDto['kind'], string> = {
  generate: 'Generate PRD',
  clarify: 'Klarifikasi',
  regenerate: 'Regenerate Bagian',
  tasks: 'Task Prompt',
  export: 'Ekspor',
  design: 'Live Canvas',
  chat: 'Chatbot Gemini',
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

function formatShortClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }).format(d);
  } catch {
    return iso.slice(11, 19);
  }
}

export function AdminAnalytics({
  logs,
  allLogs,
  providers,
  quotaOverview,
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
  const [hoveredPointId, setHoveredPointId] = useState<string | null>(null);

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

    const latencies = logs
      .map((l) => Math.max(0, Number(l.latencyMs) || 0))
      .sort((a, b) => a - b);
    const avgLatency = total
      ? Math.round(latencies.reduce((sum, v) => sum + v, 0) / total)
      : 0;
    const p95Latency = total
      ? latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95))]
      : 0;
    const minLatency = total ? latencies[0] : 0;
    const totalTokens = logs.reduce((sum, l) => sum + (Number(l.tokens) || 0), 0);

    return {
      total,
      okCount,
      errorCount,
      successRate,
      avgLatency,
      p95Latency,
      minLatency,
      totalTokens
    };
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
        tokens: number;
      }
    >();

    for (const log of logs) {
      const info = formatBucketKey(log.createdAt, trendMode);
      const existing = bucketMap.get(info.key);
      const isOk = Number(log.statusCode) < 400;
      const latency = Math.max(0, Number(log.latencyMs) || 0);
      const tokens = Math.max(0, Number(log.tokens) || 0);

      if (existing) {
        existing.total += 1;
        if (isOk) existing.okCount += 1;
        else existing.errCount += 1;
        existing.latencySum += latency;
        existing.tokens += tokens;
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
          latencySum: latency,
          tokens
        });
      }
    }

    return Array.from(bucketMap.values())
      .sort((a, b) => a.sortMs - b.sortMs)
      .slice(-14)
      .map((item) => ({
        key: item.key,
        label: item.label,
        fullLabel: item.fullLabel,
        total: item.total,
        okCount: item.okCount,
        errCount: item.errCount,
        avgLatencyMs: Math.round(item.latencySum / item.total),
        tokens: item.tokens
      }));
  }, [logs, trendMode]);

  const latencySeries = useMemo(() => {
    return logs
      .slice()
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
      .slice(-28);
  }, [logs]);

  const kindMetrics = useMemo<KindMetric[]>(() => {
    const counts = new Map<
      UsageLogDto['kind'],
      { count: number; okCount: number; latencySum: number }
    >();
    for (const log of logs) {
      const cur = counts.get(log.kind) ?? { count: 0, okCount: 0, latencySum: 0 };
      cur.count += 1;
      if (Number(log.statusCode) < 400) cur.okCount += 1;
      cur.latencySum += Math.max(0, Number(log.latencyMs) || 0);
      counts.set(log.kind, cur);
    }

    const total = logs.length || 1;
    return Array.from(counts.entries())
      .map(([kind, stat]) => ({
        kind,
        label: KIND_LABELS[kind] || kind,
        count: stat.count,
        sharePct: Math.round((stat.count / total) * 1000) / 10,
        okCount: stat.okCount,
        avgLatencyMs: Math.round(stat.latencySum / stat.count)
      }))
      .sort((a, b) => b.count - a.count);
  }, [logs]);

  const providerMetrics = useMemo<ProviderMetric[]>(() => {
    const byId = new Map<
      string,
      {
        id: string;
        name: string;
        totalLogs: number;
        okCount: number;
        errCount: number;
        latencySum: number;
      }
    >();

    for (const p of providers) {
      byId.set(p.id, {
        id: p.id,
        name: p.name,
        totalLogs: 0,
        okCount: 0,
        errCount: 0,
        latencySum: 0
      });
    }

    for (const log of logs) {
      const key = log.providerId || log.providerName;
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

    const now = Date.now();
    return Array.from(byId.values())
      .map((item) => {
        const stored = providers.find((p) => p.id === item.id);
        let statusLabel = 'Tercatat di log';
        let statusTone: 'active' | 'inactive' | 'exhausted' = 'active';
        if (stored) {
          if (!stored.isActive) {
            statusLabel = 'Nonaktif';
            statusTone = 'inactive';
          } else if (Number(stored.cooldownUntil) > now) {
            statusLabel = 'Cooldown';
            statusTone = 'exhausted';
          } else if (stored.usedToday >= stored.dailyLimit) {
            statusLabel = 'Limit habis';
            statusTone = 'exhausted';
          } else {
            statusLabel = 'Aktif';
            statusTone = 'active';
          }
        }
        return {
          id: item.id,
          name: item.name,
          totalLogs: item.totalLogs,
          okCount: item.okCount,
          errCount: item.errCount,
          successRate:
            item.totalLogs > 0 ? Math.round((item.okCount / item.totalLogs) * 1000) / 10 : 100,
          avgLatencyMs: item.totalLogs > 0 ? Math.round(item.latencySum / item.totalLogs) : 0,
          usedToday: stored ? Number(stored.usedToday) || 0 : null,
          dailyLimit: stored ? Number(stored.dailyLimit) || 0 : null,
          statusLabel,
          statusTone
        };
      })
      .filter((item) => item.totalLogs > 0 || item.usedToday !== null)
      .sort((a, b) => b.totalLogs - a.totalLogs);
  }, [logs, providers]);

  const activeBucket =
    buckets.find((b) => b.key === hoveredBucketKey) ?? buckets[buckets.length - 1] ?? null;
  const activePoint =
    latencySeries.find((l) => l.id === hoveredPointId) ??
    latencySeries[latencySeries.length - 1] ??
    null;

  const hasActiveFilters = providerFilter !== 'all' || kindFilter !== 'all';

  // Geometry constants for SVG charts
  const barSvgW = 640;
  const barSvgH = 220;
  const barPad = { top: 18, right: 16, bottom: 34, left: 38 };
  const barPlotW = barSvgW - barPad.left - barPad.right;
  const barPlotH = barSvgH - barPad.top - barPad.bottom;
  const maxBucketTotal = Math.max(1, ...buckets.map((b) => b.total));

  const lineSvgW = 640;
  const lineSvgH = 220;
  const linePad = { top: 18, right: 18, bottom: 34, left: 52 };
  const linePlotW = lineSvgW - linePad.left - linePad.right;
  const linePlotH = lineSvgH - linePad.top - linePad.bottom;
  const maxLatencyVal = Math.max(500, ...latencySeries.map((l) => Number(l.latencyMs) || 0));

  const lineCoords = latencySeries.map((item, index) => {
    const x =
      latencySeries.length <= 1
        ? linePad.left + linePlotW / 2
        : linePad.left + (index / (latencySeries.length - 1)) * linePlotW;
    const val = Math.max(0, Number(item.latencyMs) || 0);
    const y = linePad.top + linePlotH - (val / maxLatencyVal) * linePlotH;
    return { item, x, y, val };
  });

  const polylinePoints = lineCoords.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');
  const areaPath =
    lineCoords.length >= 2
      ? `M ${lineCoords[0].x.toFixed(1)} ${(linePad.top + linePlotH).toFixed(1)} ` +
        lineCoords.map((pt) => `L ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ') +
        ` L ${lineCoords[lineCoords.length - 1].x.toFixed(1)} ${(linePad.top + linePlotH).toFixed(1)} Z`
      : '';
  const avgLineY = linePad.top + linePlotH - (metrics.avgLatency / maxLatencyVal) * linePlotH;
  const chartAnimKey = `${trendMode}:${providerFilter}:${kindFilter}:${logs.length}`;

  return (
    <section className="admin-section" aria-labelledby="analytics-title">
      <div className="admin-section__head">
        <div className="admin-section__intro">
          <span className="mono eyebrow">ANALITIK & TREN</span>
          <h2 className="admin-h2" id="analytics-title">
            Pantau pola pemakaian dan <em>stabilitas gateway.</em>
          </h2>
          <p className="admin-copy">
            Visualisasi tren volume request, rasio keberhasilan, distribusi latensi, dan kapasitas
            provider secara real-time berdasarkan data log server.
          </p>
        </div>

        <div className="analytics-controls" role="group" aria-label="Filter grafik analitik">
          <div className="analytics-segmented" role="tablist" aria-label="Interval waktu tren">
            <button
              type="button"
              role="tab"
              aria-selected={trendMode === 'hourly'}
              className={`analytics-seg-btn${trendMode === 'hourly' ? ' is-active' : ''}`}
              onClick={() => onTrendModeChange('hourly')}
            >
              Per Jam
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={trendMode === 'daily'}
              className={`analytics-seg-btn${trendMode === 'daily' ? ' is-active' : ''}`}
              onClick={() => onTrendModeChange('daily')}
            >
              Per Hari
            </button>
          </div>

          <label className="sr-only" htmlFor="analytics-provider-filter">
            Filter berdasarkan provider
          </label>
          <select
            id="analytics-provider-filter"
            className="select analytics-select"
            value={providerFilter}
            onChange={(event) => onProviderFilterChange(event.target.value)}
          >
            <option value="all">Semua provider</option>
            {providerOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.name}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="analytics-kind-filter">
            Filter berdasarkan jenis fitur
          </label>
          <select
            id="analytics-kind-filter"
            className="select analytics-select"
            value={kindFilter}
            onChange={(event) =>
              onKindFilterChange(event.target.value as UsageLogDto['kind'] | 'all')
            }
          >
            <option value="all">Semua jenis fitur</option>
            {(Object.keys(KIND_LABELS) as Array<UsageLogDto['kind']>).map((k) => (
              <option key={k} value={k}>
                {KIND_LABELS[k]}
              </option>
            ))}
          </select>

          {hasActiveFilters ? (
            <button
              type="button"
              className="btn btn--line btn--xs"
              onClick={onResetFilters}
            >
              Reset filter
            </button>
          ) : null}
        </div>
      </div>

      {/* 4-column KPI overview strip */}
      <div className="analytics-kpi-grid" aria-label="Metrik ringkasan analitik">
        <div className="analytics-kpi">
          <span className="mono analytics-kpi__label">TOTAL REQUEST</span>
          <strong className="analytics-kpi__value tabular-nums">
            {metrics.total.toLocaleString('id-ID')}
          </strong>
          <span className="analytics-kpi__sub tabular-nums">
            {metrics.okCount.toLocaleString('id-ID')} sukses ·{' '}
            {metrics.errorCount.toLocaleString('id-ID')} gagal
          </span>
        </div>

        <div className="analytics-kpi">
          <span className="mono analytics-kpi__label">TINGKAT SUKSES</span>
          <strong className="analytics-kpi__value tabular-nums">
            {metrics.total > 0 ? `${metrics.successRate.toLocaleString('id-ID')}%` : '—'}
          </strong>
          <span className="analytics-kpi__sub">
            {metrics.errorCount === 0 && metrics.total > 0
              ? 'Semua panggilan berhasil'
              : metrics.total === 0
                ? 'Belum ada data'
                : `${metrics.errorCount} fallback / error tercatat`}
          </span>
        </div>

        <div className="analytics-kpi">
          <span className="mono analytics-kpi__label">RATA-RATA & P95 LATENSI</span>
          <strong className="analytics-kpi__value tabular-nums">
            {metrics.total > 0 ? `${metrics.avgLatency.toLocaleString('id-ID')} ms` : '—'}
          </strong>
          <span className="analytics-kpi__sub tabular-nums">
            {metrics.total > 0
              ? `Tercepat ${metrics.minLatency.toLocaleString('id-ID')} ms · P95 ${metrics.p95Latency.toLocaleString('id-ID')} ms`
              : 'Menunggu request AI'}
          </span>
        </div>

        <div className="analytics-kpi">
          <span className="mono analytics-kpi__label">TOKEN & KUOTA HARI INI</span>
          <strong className="analytics-kpi__value tabular-nums">
            {metrics.totalTokens.toLocaleString('id-ID')}
          </strong>
          <span className="analytics-kpi__sub tabular-nums">
            {quotaOverview
              ? `${quotaOverview.totalGeneratesToday} generate PRD · ${quotaOverview.activeUsersToday} pengguna hari ini`
              : 'Token tercatat dari log'}
          </span>
        </div>
      </div>

      {allLogs.length === 0 ? (
        <div className="analytics-empty">
          <p className="analytics-empty__title">
            Belum ada data tren untuk <em>ditampilkan.</em>
          </p>
          <p className="analytics-empty__copy">
            Grafik aktivitas, latensi, dan distribusi fitur akan otomatis terisi setelah ada
            panggilan AI (Klarifikasi, Generate PRD, Chatbot, atau Uji Koneksi).
          </p>
          {providers.length > 0 && onTestFirstProvider ? (
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={onTestFirstProvider}
            >
              Uji koneksi provider pertama
            </button>
          ) : null}
        </div>
      ) : logs.length === 0 ? (
        <div className="analytics-empty">
          <p className="analytics-empty__title">
            Tidak ada log yang cocok dengan <em>filter aktif.</em>
          </p>
          <p className="analytics-empty__copy">
            Ubah pilihan provider atau jenis fitur untuk melihat kembali tren pemakaian.
          </p>
          <button type="button" className="btn btn--outline btn--sm" onClick={onResetFilters}>
            Reset filter
          </button>
        </div>
      ) : (
        <>
          <div className="analytics-charts-grid">
            {/* Chart 1: Stacked Request Volume & Status Trend */}
            <article className="analytics-card" aria-label="Grafik tren volume dan status request">
              <div className="analytics-card__head">
                <div>
                  <span className="mono analytics-card__eyebrow">
                    TREN VOLUME · {trendMode === 'hourly' ? 'PER JAM (WIB)' : 'PER HARI'}
                  </span>
                  <h3 className="analytics-card__title">Aktivitas &amp; status request</h3>
                </div>
                <div className="analytics-legend" aria-label="Legenda grafik volume">
                  <span className="analytics-legend__item">
                    <span className="analytics-swatch analytics-swatch--ok" aria-hidden="true" />
                    Sukses (&lt;400)
                  </span>
                  <span className="analytics-legend__item">
                    <span className="analytics-swatch analytics-swatch--err" aria-hidden="true" />
                    Error (&ge;400)
                  </span>
                </div>
              </div>

              <div className="analytics-chart-box">
                <svg
                  key={`bar-${chartAnimKey}`}
                  className="analytics-svg"
                  viewBox={`0 0 ${barSvgW} ${barSvgH}`}
                  role="img"
                  aria-label="Diagram batang tren volume request sukses dan gagal"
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
                          stroke="#e5e5e5"
                          strokeDasharray={ratio === 0 ? undefined : '3 3'}
                        />
                        <text
                          x={barPad.left - 8}
                          y={y + 3.5}
                          textAnchor="end"
                          className="analytics-axis-text"
                        >
                          {tickVal}
                        </text>
                      </g>
                    );
                  })}

                  {buckets.map((bucket, idx) => {
                    const slotW = barPlotW / Math.max(1, buckets.length);
                    const barW = Math.min(34, Math.max(12, slotW * 0.54));
                    const x = barPad.left + idx * slotW + (slotW - barW) / 2;
                    const totalH = (bucket.total / maxBucketTotal) * barPlotH;
                    const okH = (bucket.okCount / maxBucketTotal) * barPlotH;
                    const errH = Math.max(0, totalH - okH);
                    const okY = barPad.top + barPlotH - okH;
                    const errY = okY - errH;
                    const isFocused = activeBucket?.key === bucket.key;
                    const showXTick =
                      buckets.length <= 7 || idx % 2 === 0 || idx === buckets.length - 1;

                    return (
                      <g
                        key={bucket.key}
                        className="analytics-bar-group"
                        tabIndex={0}
                        role="button"
                        aria-label={`${bucket.fullLabel}: ${bucket.okCount} sukses, ${bucket.errCount} error, rata-rata latensi ${bucket.avgLatencyMs} ms`}
                        onMouseEnter={() => setHoveredBucketKey(bucket.key)}
                        onFocus={() => setHoveredBucketKey(bucket.key)}
                        onClick={() => setHoveredBucketKey(bucket.key)}
                      >
                        <rect
                          x={barPad.left + idx * slotW}
                          y={barPad.top}
                          width={slotW}
                          height={barPlotH}
                          fill={isFocused ? 'rgba(67, 56, 202, 0.06)' : 'transparent'}
                        />
                        <g
                          className="analytics-bar-col"
                          style={{
                            transformOrigin: `${(x + barW / 2).toFixed(1)}px ${(barPad.top + barPlotH).toFixed(1)}px`,
                            animationDelay: `${Math.min(idx * 45, 420)}ms`
                          }}
                        >
                          {bucket.okCount > 0 ? (
                            <rect
                              x={x}
                              y={okY}
                              width={barW}
                              height={Math.max(2, okH)}
                              rx={2}
                              fill={isFocused ? '#3730a3' : '#4338ca'}
                            />
                          ) : null}
                          {bucket.errCount > 0 ? (
                            <rect
                              x={x}
                              y={errY}
                              width={barW}
                              height={Math.max(2, errH)}
                              rx={2}
                              fill="#b91c1c"
                            />
                          ) : null}
                        </g>
                        {showXTick ? (
                          <text
                            x={x + barW / 2}
                            y={barSvgH - 10}
                            textAnchor="middle"
                            className="analytics-axis-text"
                          >
                            {bucket.label}
                          </text>
                        ) : null}
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="analytics-readout tabular-nums" aria-live="polite">
                {activeBucket ? (
                  <>
                    <span className="analytics-readout__title">{activeBucket.fullLabel}</span>
                    <span>
                      <strong>{activeBucket.total}</strong> total ({activeBucket.okCount} sukses,{' '}
                      {activeBucket.errCount} error) · rata-rata{' '}
                      <strong>{activeBucket.avgLatencyMs.toLocaleString('id-ID')} ms</strong>
                    </span>
                  </>
                ) : (
                  <span>Arahkan kursor atau fokus ke batang grafik untuk detail.</span>
                )}
              </div>
            </article>

            {/* Chart 2: Latency & Error Trend */}
            <article className="analytics-card" aria-label="Grafik tren latensi per request">
              <div className="analytics-card__head">
                <div>
                  <span className="mono analytics-card__eyebrow">
                    TREN LATENSI · {latencySeries.length} REQUEST TERAKHIR
                  </span>
                  <h3 className="analytics-card__title">Waktu respons per panggilan</h3>
                </div>
                <div className="analytics-legend" aria-label="Legenda grafik latensi">
                  <span className="analytics-legend__item">
                    <span className="analytics-swatch analytics-swatch--line" aria-hidden="true" />
                    Latensi (ms)
                  </span>
                  <span className="analytics-legend__item">
                    <span className="analytics-swatch analytics-swatch--avg" aria-hidden="true" />
                    Rata-rata ({metrics.avgLatency.toLocaleString('id-ID')} ms)
                  </span>
                </div>
              </div>

              <div className="analytics-chart-box">
                <svg
                  key={`line-${chartAnimKey}`}
                  className="analytics-svg"
                  viewBox={`0 0 ${lineSvgW} ${lineSvgH}`}
                  role="img"
                  aria-label="Diagram garis tren latensi respons provider AI dalam milidetik"
                >
                  <defs>
                    <linearGradient id="adminLatencyFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#4338ca" stopOpacity="0.18" />
                      <stop offset="100%" stopColor="#4338ca" stopOpacity="0.01" />
                    </linearGradient>
                  </defs>

                  {[0, 0.5, 1].map((ratio) => {
                    const y = linePad.top + linePlotH - ratio * linePlotH;
                    const tickVal = Math.round(maxLatencyVal * ratio);
                    return (
                      <g key={ratio}>
                        <line
                          x1={linePad.left}
                          x2={lineSvgW - linePad.right}
                          y1={y}
                          y2={y}
                          stroke="#e5e5e5"
                          strokeDasharray={ratio === 0 ? undefined : '3 3'}
                        />
                        <text
                          x={linePad.left - 8}
                          y={y + 3.5}
                          textAnchor="end"
                          className="analytics-axis-text"
                        >
                          {tickVal >= 1000 ? `${(tickVal / 1000).toFixed(1)}s` : `${tickVal}`}
                        </text>
                      </g>
                    );
                  })}

                  {/* Average reference line */}
                  <line
                    className="analytics-avg-line"
                    x1={linePad.left}
                    x2={lineSvgW - linePad.right}
                    y1={avgLineY}
                    y2={avgLineY}
                    stroke="#737373"
                    strokeWidth="1.25"
                    strokeDasharray="4 4"
                  />

                  {areaPath ? (
                    <path
                      className="analytics-area-path"
                      d={areaPath}
                      fill="url(#adminLatencyFill)"
                    />
                  ) : null}

                  {lineCoords.length >= 2 ? (
                    <polyline
                      className="analytics-line-path"
                      pathLength={1}
                      fill="none"
                      stroke="#4338ca"
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={polylinePoints}
                    />
                  ) : null}

                  {lineCoords.map(({ item, x, y, val }, idx) => {
                    const isErr = Number(item.statusCode) >= 400;
                    const isFocused = activePoint?.id === item.id;
                    const showTick =
                      idx === 0 ||
                      idx === lineCoords.length - 1 ||
                      (lineCoords.length > 6 && idx === Math.floor(lineCoords.length / 2));

                    return (
                      <g
                        key={item.id}
                        className="analytics-point-group"
                        tabIndex={0}
                        role="button"
                        aria-label={`${formatShortClock(item.createdAt)} ${item.providerName} ${KIND_LABELS[item.kind] || item.kind} status ${item.statusCode}, latensi ${val} ms`}
                        onMouseEnter={() => setHoveredPointId(item.id)}
                        onFocus={() => setHoveredPointId(item.id)}
                        onClick={() => setHoveredPointId(item.id)}
                      >
                        <circle cx={x} cy={y} r={12} fill="transparent" />
                        <circle
                          className="analytics-point-dot"
                          style={{
                            transformOrigin: `${x.toFixed(1)}px ${y.toFixed(1)}px`,
                            animationDelay: `${Math.min(180 + idx * 22, 620)}ms`
                          }}
                          cx={x}
                          cy={y}
                          r={isFocused ? 5.5 : isErr ? 4.5 : 3.4}
                          fill={isErr ? '#b91c1c' : '#ffffff'}
                          stroke={isErr ? '#ffffff' : '#4338ca'}
                          strokeWidth={isErr ? 1.5 : 2}
                        />
                        {showTick ? (
                          <text
                            x={x}
                            y={lineSvgH - 10}
                            textAnchor={
                              idx === 0
                                ? 'start'
                                : idx === lineCoords.length - 1
                                  ? 'end'
                                  : 'middle'
                            }
                            className="analytics-axis-text"
                          >
                            {formatShortClock(item.createdAt)}
                          </text>
                        ) : null}
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="analytics-readout tabular-nums" aria-live="polite">
                {activePoint ? (
                  <>
                    <span className="analytics-readout__title">
                      {formatShortClock(activePoint.createdAt)} · {activePoint.providerName}
                    </span>
                    <span>
                      {KIND_LABELS[activePoint.kind] || activePoint.kind} · HTTP{' '}
                      <strong
                        className={
                          Number(activePoint.statusCode) >= 400
                            ? 'analytics-text-err'
                            : 'analytics-text-ok'
                        }
                      >
                        {activePoint.statusCode}
                      </strong>{' '}
                      · <strong>{(Number(activePoint.latencyMs) || 0).toLocaleString('id-ID')} ms</strong>
                    </span>
                  </>
                ) : (
                  <span>Pilih titik grafik untuk memeriksa latensi request tertentu.</span>
                )}
              </div>
            </article>
          </div>

          {/* Breakdown Row: Feature Kind Distribution & Provider Performance */}
          <div className="analytics-breakdown-grid">
            <article className="analytics-card" aria-label="Distribusi berdasarkan jenis fitur">
              <div className="analytics-card__head">
                <div>
                  <span className="mono analytics-card__eyebrow">DISTRIBUSI FITUR</span>
                  <h3 className="analytics-card__title">Pemakaian per jenis layanan</h3>
                </div>
                <span className="analytics-card__hint">Klik baris untuk memfilter</span>
              </div>

              <ul key={`kinds-${chartAnimKey}`} className="analytics-bars">
                {kindMetrics.map((item, idx) => {
                  const selected = kindFilter === item.kind;
                  return (
                    <li key={item.kind}>
                      <button
                        type="button"
                        className={`analytics-bar-row${selected ? ' is-selected' : ''}`}
                        onClick={() =>
                          onKindFilterChange(selected ? 'all' : item.kind)
                        }
                      >
                        <div className="analytics-bar-row__top">
                          <span className="analytics-bar-row__name">{item.label}</span>
                          <span className="analytics-bar-row__val tabular-nums">
                            {item.count} ({item.sharePct.toLocaleString('id-ID')}%) ·{' '}
                            {item.avgLatencyMs.toLocaleString('id-ID')} ms
                          </span>
                        </div>
                        <div className="analytics-track" aria-hidden="true">
                          <div
                            className="analytics-fill analytics-fill--enter"
                            style={{
                              width: `${Math.max(4, item.sharePct)}%`,
                              animationDelay: `${Math.min(idx * 55, 360)}ms`
                            }}
                          />
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </article>

            <article className="analytics-card" aria-label="Performa dan kapasitas provider">
              <div className="analytics-card__head">
                <div>
                  <span className="mono analytics-card__eyebrow">KINERJA PROVIDER</span>
                  <h3 className="analytics-card__title">Rasio sukses &amp; kuota harian</h3>
                </div>
                <span className="analytics-card__hint">Berdasarkan log &amp; limit aktif</span>
              </div>

              <ul key={`provs-${chartAnimKey}`} className="analytics-provider-list">
                {providerMetrics.map((prov, idx) => {
                  const quotaPct =
                    prov.usedToday !== null && prov.dailyLimit && prov.dailyLimit > 0
                      ? Math.min(100, Math.round((prov.usedToday / prov.dailyLimit) * 100))
                      : null;

                  return (
                    <li key={prov.id} className="analytics-provider-item">
                      <div className="analytics-provider-item__head">
                        <span className="analytics-provider-item__name">{prov.name}</span>
                        <span className={`analytics-status-text is-${prov.statusTone}`}>
                          {prov.statusLabel}
                        </span>
                      </div>

                      <div className="analytics-provider-item__stats tabular-nums">
                        <span>
                          <strong>{prov.totalLogs}</strong> req ·{' '}
                          <strong>{prov.successRate.toLocaleString('id-ID')}%</strong> sukses
                        </span>
                        <span>
                          Rata-rata <strong>{prov.avgLatencyMs.toLocaleString('id-ID')} ms</strong>
                        </span>
                      </div>

                      {quotaPct !== null && prov.dailyLimit !== null && prov.usedToday !== null ? (
                        <div className="analytics-quota-meter">
                          <div className="analytics-track" aria-hidden="true">
                            <div
                              className={`analytics-fill analytics-fill--enter${
                                quotaPct >= 90 ? ' analytics-fill--warn' : ''
                              }`}
                              style={{
                                width: `${Math.max(quotaPct > 0 ? 3 : 0, quotaPct)}%`,
                                animationDelay: `${Math.min(idx * 55, 360)}ms`
                              }}
                            />
                          </div>
                          <span className="analytics-quota-meter__caption tabular-nums">
                            Kuota hari ini: {prov.usedToday.toLocaleString('id-ID')} /{' '}
                            {prov.dailyLimit.toLocaleString('id-ID')} ({quotaPct}%)
                          </span>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </article>
          </div>
        </>
      )}
    </section>
  );
}
