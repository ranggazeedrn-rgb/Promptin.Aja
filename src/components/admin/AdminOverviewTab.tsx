import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Cpu,
  Download,
  FileText,
  Layers,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Users,
  Zap
} from 'lucide-react';
import { useMemo } from 'react';
import type {
  AdminOverviewDto,
  AdminProviderAlert,
  ProviderDto,
  QuotaOverviewDto,
  UsageLogDto
} from '../../types';
import { AdminAnalytics, type AdminTrendMode } from '../AdminAnalytics';
import { LatticeLoader } from '../ui/LatticeLoader';

interface AdminOverviewTabProps {
  overview: AdminOverviewDto | null;
  overviewLoading: boolean;
  overviewError: string | null;
  onRefreshOverview: () => void;
  providers: ProviderDto[];
  allLogs: UsageLogDto[];
  filteredLogs: UsageLogDto[];
  quotaOverview: QuotaOverviewDto | null;
  trendMode: AdminTrendMode;
  onTrendModeChange: (mode: AdminTrendMode) => void;
  providerFilter: string;
  onProviderFilterChange: (providerKey: string) => void;
  kindFilter: UsageLogDto['kind'] | 'all';
  onKindFilterChange: (kind: UsageLogDto['kind'] | 'all') => void;
  onResetFilters: () => void;
  onTestFirstProvider?: () => void;
  onNavigateTab: (tab: 'providers' | 'logs' | 'users' | 'mcp' | 'system') => void;
  dailyLimitInput: string;
  savedDailyLimit: number;
  quotaMsg: { text: string; isError: boolean } | null;
  quotaInvalid: boolean;
  savingQuota: boolean;
  onDailyLimitInputChange: (value: string) => void;
  onSaveDailyLimit: (event: React.FormEvent) => void;
}

function csvEscape(value: string | number): string {
  const s = String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadBlob(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function TrendComparisonSvg({
  data
}: {
  data: AdminOverviewDto['trend7d'];
}) {
  const maxVal = useMemo(() => {
    const peak = data.reduce(
      (m, pt) => Math.max(m, pt.aiRequests, pt.prds),
      0
    );
    return Math.max(4, peak);
  }, [data]);

  const width = 640;
  const height = 196;
  const padL = 32;
  const padR = 14;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const stepX = data.length > 1 ? plotW / (data.length - 1) : plotW;

  const toX = (i: number) => padL + (data.length > 1 ? i * stepX : plotW / 2);
  const toY = (v: number) => padT + plotH - (Math.max(0, v) / maxVal) * plotH;

  const aiPoints = data.map((d, i) => `${toX(i).toFixed(1)},${toY(d.aiRequests).toFixed(1)}`).join(' ');
  const prdPoints = data.map((d, i) => `${toX(i).toFixed(1)},${toY(d.prds).toFixed(1)}`).join(' ');
  const aiArea =
    data.length > 0
      ? `M ${toX(0).toFixed(1)},${(padT + plotH).toFixed(1)} L ${data
          .map((d, i) => `${toX(i).toFixed(1)},${toY(d.aiRequests).toFixed(1)}`)
          .join(' L ')} L ${toX(data.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)} Z`
      : '';

  const yTicks = [0, Math.round(maxVal / 2), maxVal];

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block"
        role="img"
        aria-label="Grafik tren 7 hari terakhir: perbandingan jumlah PRD baru dan request AI"
      >
        {yTicks.map((tick) => {
          const y = toY(tick);
          return (
            <g key={tick}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="rgba(0,0,0,0.07)"
                strokeDasharray={tick === 0 ? undefined : '3 4'}
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-[#737373]"
                style={{ fontFamily: 'IBM Plex Mono, monospace', fontSize: 10 }}
              >
                {tick}
              </text>
            </g>
          );
        })}

        {aiArea ? (
          <path d={aiArea} fill="rgba(67,56,202,0.08)" />
        ) : null}

        {data.length > 1 ? (
          <>
            <polyline
              fill="none"
              stroke="#4338ca"
              strokeWidth="2.2"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={aiPoints}
            />
            <polyline
              fill="none"
              stroke="#16a34a"
              strokeWidth="2.2"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={prdPoints}
            />
          </>
        ) : null}

        {data.map((d, i) => {
          const cx = toX(i);
          return (
            <g key={d.dateKey}>
              <circle cx={cx} cy={toY(d.aiRequests)} r="3.2" fill="#4338ca" />
              <circle cx={cx} cy={toY(d.prds)} r="3.2" fill="#16a34a" />
              <text
                x={cx}
                y={height - 10}
                textAnchor="middle"
                className="fill-[#525252]"
                style={{ fontFamily: 'IBM Plex Mono, monospace', fontSize: 10 }}
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#525252]">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#4338ca]" />
            Request AI
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#16a34a]" />
            PRD Baru
          </span>
        </div>
        <span className="font-mono text-[11px] text-[#737373]">7 hari terakhir (WIB)</span>
      </div>
    </div>
  );
}

export function AdminOverviewTab({
  overview,
  overviewLoading,
  overviewError,
  onRefreshOverview,
  providers,
  allLogs,
  filteredLogs,
  quotaOverview,
  trendMode,
  onTrendModeChange,
  providerFilter,
  onProviderFilterChange,
  kindFilter,
  onKindFilterChange,
  onResetFilters,
  onTestFirstProvider,
  onNavigateTab,
  dailyLimitInput,
  savedDailyLimit,
  quotaMsg,
  quotaInvalid,
  savingQuota,
  onDailyLimitInputChange,
  onSaveDailyLimit
}: AdminOverviewTabProps) {
  const ai = overview?.ai;
  const prod = overview?.product;
  const limitGlobal = overview?.globalDailyAiLimit || 1;
  const reqToday = ai?.requestsToday ?? 0;
  const globalPct = Math.min(100, Math.round((reqToday / Math.max(1, limitGlobal)) * 100));

  const alerts: AdminProviderAlert[] = overview?.providerAlerts ?? [];
  const totalModes =
    (overview?.popular.workspaceModes.simple ?? 0) +
    (overview?.popular.workspaceModes.developer ?? 0);
  const simplePct =
    totalModes > 0
      ? Math.round(((overview?.popular.workspaceModes.simple ?? 0) / totalModes) * 100)
      : 0;
  const devPct = totalModes > 0 ? 100 - simplePct : 0;

  const hasAnyTrendData =
    overview?.trend7d.some((pt) => pt.aiRequests > 0 || pt.prds > 0) ?? false;

  const handleExportCsv = () => {
    if (!overview) return;
    const rows = [
      ['Tanggal (WIB)', 'Label', 'PRD Baru', 'Request AI', 'Error AI'],
      ...overview.trend7d.map((d) => [d.dateKey, d.label, d.prds, d.aiRequests, d.errors])
    ];
    const csv = rows.map((r) => r.map(csvEscape).join(',')).join('\n');
    downloadBlob(`promptin-ringkasan-7hari-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8');
  };

  const handleExportJson = () => {
    if (!overview) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      ai: overview.ai,
      globalDailyAiLimit: overview.globalDailyAiLimit,
      product: overview.product,
      trend7d: overview.trend7d,
      popular: overview.popular
    };
    downloadBlob(
      `promptin-ringkasan-7hari-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
  };

  return (
    <div className="space-y-5">
      {/* Header action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#171717] font-sans">
            Kesehatan AI &amp; Tren Produk
          </h2>
          <p className="text-xs text-[#525252] mt-0.5">
            Data agregat real-time dari Firestore &amp; log gateway tanpa angka simulasi.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!overview}
            className="min-h-[44px] px-3.5 rounded-xl border border-black/10 bg-white text-xs font-medium text-[#171717] hover:bg-[#f5f4f0] disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download size={14} />
            CSV 7 Hari
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            disabled={!overview}
            className="min-h-[44px] px-3.5 rounded-xl border border-black/10 bg-white text-xs font-medium text-[#171717] hover:bg-[#f5f4f0] disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download size={14} />
            JSON
          </button>
          <button
            type="button"
            onClick={onRefreshOverview}
            disabled={overviewLoading}
            className="min-h-[44px] px-3.5 rounded-xl border border-black/10 bg-white text-xs font-medium text-[#171717] hover:bg-[#f5f4f0] disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RefreshCw size={14} className={overviewLoading ? 'animate-spin' : ''} />
            Segarkan
          </button>
        </div>
      </div>

      {overviewLoading && !overview ? (
        <div className="rounded-2xl border border-black/10 bg-white p-6 flex items-center justify-center">
          <LatticeLoader label="Memuat metrik kesehatan AI & produk…" grid={3} pattern="orbit" />
        </div>
      ) : null}

      {overviewError ? (
        <div
          role="alert"
          className="rounded-2xl border border-[#fecaca] bg-[#fef2f2] p-4 flex items-start gap-3 text-sm text-[#991b1b]"
        >
          <AlertTriangle size={18} className="shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="font-semibold">Gagal memuat ringkasan server</p>
            <p className="text-xs mt-0.5 opacity-90">{overviewError}</p>
          </div>
        </div>
      ) : null}

      {/* Auto Contextual Provider Alerts */}
      {alerts.length > 0 ? (
        <div className="space-y-2.5" role="alert" aria-live="polite">
          {alerts.map((alert) => (
            <div
              key={`${alert.providerId}-${alert.statusCode}`}
              className="rounded-2xl border border-[#fde68a] bg-[#fffbeb] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3 min-w-0">
                <ShieldAlert size={18} className="text-[#b45309] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-[#92400e]">
                      Peringatan Provider Otomatis
                    </span>
                    <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#fef3c7] border border-[#f59e0b]/30 text-[#92400e]">
                      HTTP {alert.statusCode} · {alert.consecutiveErrors}×
                    </span>
                  </div>
                  <p className="text-xs text-[#78350f] mt-1 leading-relaxed">
                    {alert.message}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('providers')}
                className="min-h-[44px] px-3.5 rounded-xl bg-white border border-[#f59e0b]/40 text-xs font-semibold text-[#92400e] hover:bg-[#fef3c7] inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              >
                Periksa Provider
                <ArrowRight size={13} />
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {/* AI Health KPI Grid: 2x2 on mobile, 4 cols on desktop */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {/* KPI 1: Total Request AI vs Global Daily Limit */}
        <div className="rounded-2xl border border-black/10 bg-white p-4 flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs text-[#525252]">
            <span className="font-medium truncate">Request AI Hari Ini</span>
            <Zap size={14} className="text-[#4338ca] shrink-0" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-1.5 flex-wrap">
            <span className="font-mono text-2xl font-semibold text-[#171717] tabular-nums">
              {reqToday}
            </span>
            <span className="font-mono text-xs text-[#737373] tabular-nums">
              / {limitGlobal}
            </span>
          </div>
          <div className="mt-2.5">
            <div className="h-1.5 w-full rounded-full bg-black/[0.06] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  globalPct >= 85 ? 'bg-[#dc2626]' : globalPct >= 65 ? 'bg-[#d97706]' : 'bg-[#4338ca]'
                }`}
                style={{ width: `${globalPct}%` }}
              />
            </div>
            <p className="mt-1.5 font-mono text-[11px] text-[#737373] tabular-nums">
              24j: {ai?.requests24h ?? 0} · {globalPct}% kuota
            </p>
          </div>
        </div>

        {/* KPI 2: Success Rate */}
        <div className="rounded-2xl border border-black/10 bg-white p-4 flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs text-[#525252]">
            <span className="font-medium truncate">Keberhasilan</span>
            <CheckCircle2 size={14} className="text-[#16a34a] shrink-0" />
          </div>
          <div className="mt-2.5">
            <span className="font-mono text-2xl font-semibold text-[#171717] tabular-nums">
              {ai && ai.totalLogs > 0 ? `${ai.successRate}%` : '—'}
            </span>
          </div>
          <p className="mt-2 font-mono text-[11px] text-[#525252] tabular-nums">
            <span className="text-[#15803d]">{ai?.successCount ?? 0} ok</span>
            {' · '}
            <span className={ai && ai.errorCount > 0 ? 'text-[#b91c1c]' : 'text-[#737373]'}>
              {ai?.errorCount ?? 0} gagal
            </span>
          </p>
        </div>

        {/* KPI 3: Avg Latency & 5xx/Timeout */}
        <div className="rounded-2xl border border-black/10 bg-white p-4 flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs text-[#525252]">
            <span className="font-medium truncate">Latensi Rata-rata</span>
            <BarChart3 size={14} className="text-[#4338ca] shrink-0" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-1">
            <span className="font-mono text-2xl font-semibold text-[#171717] tabular-nums">
              {ai && ai.totalLogs > 0 ? ai.avgLatencyMs : '—'}
            </span>
            {ai && ai.totalLogs > 0 ? (
              <span className="font-mono text-xs text-[#737373]">ms</span>
            ) : null}
          </div>
          <p className="mt-2 font-mono text-[11px] text-[#525252] tabular-nums">
            Timeout/5xx:{' '}
            <span className={ai && ai.timeoutOr5xxCount > 0 ? 'text-[#b91c1c] font-semibold' : ''}>
              {ai?.timeoutOr5xxCount ?? 0}
            </span>
          </p>
        </div>

        {/* KPI 4: Provider Health */}
        <button
          type="button"
          onClick={() => onNavigateTab('providers')}
          className="text-left rounded-2xl border border-black/10 bg-white p-4 flex flex-col justify-between min-w-0 hover:border-[#4338ca]/40 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-[#525252]">
            <span className="font-medium truncate">Provider Aktif</span>
            <Cpu size={14} className="text-[#4338ca] shrink-0" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-1.5 flex-wrap">
            <span className="font-mono text-2xl font-semibold text-[#171717] tabular-nums">
              {ai ? `${ai.healthyProviders}/${ai.activeProviders}` : '—'}
            </span>
            <span className="text-xs text-[#15803d] font-medium">sehat</span>
          </div>
          <p className="mt-2 font-mono text-[11px] text-[#737373] tabular-nums">
            Total terdaftar: {ai?.totalProviders ?? providers.length}
          </p>
        </button>
      </div>

      {/* Product KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onNavigateTab('users')}
          className="text-left rounded-2xl border border-black/10 bg-[#fcfbf9] p-4 hover:border-black/20 transition-colors cursor-pointer min-w-0"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-[#525252]">
            <span className="truncate">User Terdaftar</span>
            <Users size={14} className="text-[#525252] shrink-0" />
          </div>
          <p className="mt-2 font-mono text-xl font-semibold text-[#171717] tabular-nums">
            {prod ? prod.totalUsers : '—'}
          </p>
          <p className="mt-1 font-mono text-[11px] text-[#737373] tabular-nums">
            +{prod?.newUsersToday ?? 0} hr ini · +{prod?.newUsers7d ?? 0} 7h
          </p>
          <p className="mt-0.5 text-[11px] text-[#525252]">
            Free <span className="font-mono">{prod?.freeUsers ?? 0}</span> · Pro{' '}
            <span className="font-mono text-[#4338ca] font-semibold">{prod?.proUsers ?? 0}</span>
          </p>
        </button>

        <div className="rounded-2xl border border-black/10 bg-[#fcfbf9] p-4 min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs text-[#525252]">
            <span className="truncate">Total PRD</span>
            <FileText size={14} className="text-[#525252] shrink-0" />
          </div>
          <p className="mt-2 font-mono text-xl font-semibold text-[#171717] tabular-nums">
            {prod ? prod.totalPrds : '—'}
          </p>
          <p className="mt-1 font-mono text-[11px] text-[#737373] tabular-nums">
            +{prod?.prdsToday ?? 0} hr ini · +{prod?.prds7d ?? 0} 7h
          </p>
          {overview && !overview.dataAvailability.prdsLoaded ? (
            <p className="mt-0.5 text-[11px] text-[#b45309]">Firestore belum terhubung</p>
          ) : null}
        </div>

        <div className="rounded-2xl border border-black/10 bg-[#fcfbf9] p-4 min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs text-[#525252]">
            <span className="truncate">Canvas &amp; Chat Pomi</span>
            <MessageSquare size={14} className="text-[#525252] shrink-0" />
          </div>
          <p className="mt-2 font-mono text-xl font-semibold text-[#171717] tabular-nums">
            {prod ? prod.totalCanvasFrames : '—'}{' '}
            <span className="text-xs font-sans font-normal text-[#737373]">frame</span>
          </p>
          <p className="mt-1 font-mono text-[11px] text-[#737373] tabular-nums">
            Chat Pomi: {prod?.totalChatSessions ?? 0} sesi
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('mcp')}
          className="text-left rounded-2xl border border-black/10 bg-[#fcfbf9] p-4 hover:border-black/20 transition-colors cursor-pointer min-w-0"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-[#525252]">
            <span className="truncate">MCP &amp; Antrean Revisi</span>
            <Layers size={14} className="text-[#4338ca] shrink-0" />
          </div>
          <p className="mt-2 font-mono text-xl font-semibold text-[#171717] tabular-nums">
            {prod ? prod.activeGlobalMcpTokens : '—'}{' '}
            <span className="text-xs font-sans font-normal text-[#737373]">token</span>
          </p>
          <p className="mt-1 font-mono text-[11px] text-[#525252] tabular-nums">
            Feedback pending:{' '}
            <span className={prod && prod.pendingCanvasFeedback > 0 ? 'text-[#b45309] font-semibold' : ''}>
              {prod?.pendingCanvasFeedback ?? 0}
            </span>
          </p>
        </button>
      </div>

      {/* 7-day trend chart + Popular insights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-7 rounded-2xl border border-black/10 bg-white p-4 sm:p-5 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-semibold text-[#171717]">
                Tren 7 Hari: PRD vs Request AI
              </h3>
              <p className="text-xs text-[#737373]">
                Ringkasan harian dari Firestore &amp; log penggunaan gateway.
              </p>
            </div>
          </div>

          {overview && hasAnyTrendData ? (
            <TrendComparisonSvg data={overview.trend7d} />
          ) : (
            <div className="rounded-xl border border-dashed border-black/15 bg-[#fcfbf9] p-6 text-center text-xs text-[#525252]">
              Belum ada aktivitas PRD atau request AI dalam 7 hari terakhir.
            </div>
          )}
        </section>

        {/* Paling Populer insights */}
        <section className="lg:col-span-5 rounded-2xl border border-black/10 bg-white p-4 sm:p-5 space-y-4 min-w-0">
          <div className="flex items-center gap-2">
            <Sparkles size={15} className="text-[#4338ca]" />
            <h3 className="text-sm font-semibold text-[#171717]">Paling Populer</h3>
          </div>

          {/* Simple vs Developer mode */}
          <div>
            <div className="flex items-center justify-between text-xs text-[#525252] mb-1.5">
              <span>Mode Workspace</span>
              <span className="font-mono text-[11px] tabular-nums">
                {totalModes > 0
                  ? `Simple ${simplePct}% · Dev ${devPct}%`
                  : 'Belum ada data'}
              </span>
            </div>
            {totalModes > 0 ? (
              <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-black/[0.06]">
                <div
                  className="h-full bg-[#171717]"
                  style={{ width: `${simplePct}%` }}
                  title={`Simple: ${overview?.popular.workspaceModes.simple ?? 0}`}
                />
                <div
                  className="h-full bg-[#4338ca]"
                  style={{ width: `${devPct}%` }}
                  title={`Developer: ${overview?.popular.workspaceModes.developer ?? 0}`}
                />
              </div>
            ) : (
              <p className="text-[11px] text-[#737373]">
                Preferensi Simple/Developer belum tersimpan di Firestore.
              </p>
            )}
          </div>

          {/* Top 5 Tech Stacks */}
          <div>
            <p className="text-xs font-medium text-[#525252] mb-2">Top 5 Tech Stack</p>
            {overview && overview.popular.topTechStacks.length > 0 ? (
              <div className="space-y-1.5">
                {overview.popular.topTechStacks.map((item) => {
                  const max = overview.popular.topTechStacks[0]?.count || 1;
                  const pct = Math.max(8, Math.round((item.count / max) * 100));
                  return (
                    <div key={item.label} className="text-xs">
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <span className="text-[#171717] truncate">{item.label}</span>
                        <span className="font-mono text-[11px] text-[#525252] tabular-nums shrink-0">
                          {item.count}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-black/[0.05] overflow-hidden">
                        <div className="h-full rounded-full bg-[#4338ca]/75" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] text-[#737373]">
                Belum ada PRD dengan pilihan tech stack tercatat.
              </p>
            )}
          </div>

          {/* Slot distribution */}
          <div>
            <p className="text-xs font-medium text-[#525252] mb-2">Distribusi Slot AI</p>
            {overview && overview.popular.slotDistribution.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {overview.popular.slotDistribution.map((s) => (
                  <span
                    key={s.slotId}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-black/10 bg-[#fcfbf9] text-xs"
                  >
                    <span className="font-medium text-[#171717]">{s.label}</span>
                    <span className="font-mono text-[11px] text-[#4338ca] font-semibold tabular-nums">
                      {s.count}
                    </span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-[#737373]">
                Belum ada panggilan slot AI di log saat ini.
              </p>
            )}
          </div>
        </section>
      </div>

      {/* Daily quota card */}
      <section className="rounded-2xl border border-black/10 bg-white p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-[#171717]">
              Kuota Generate PRD Harian per User
            </h3>
            <p className="text-xs text-[#525252] mt-0.5">
              Batas dasar saat ini:{' '}
              <span className="font-mono font-semibold text-[#171717]">{savedDailyLimit}</span>/hari
              {quotaOverview ? (
                <>
                  {' '}· Aktif hari ini:{' '}
                  <span className="font-mono">{quotaOverview.activeUsersToday}</span> user (
                  <span className="font-mono">{quotaOverview.totalGeneratesToday}</span> generate)
                </>
              ) : null}
            </p>
          </div>
          <form onSubmit={onSaveDailyLimit} className="flex items-center gap-2">
            <label htmlFor="admin-daily-limit-input" className="sr-only">
              Batas generate harian
            </label>
            <input
              id="admin-daily-limit-input"
              type="number"
              min={1}
              max={20}
              value={dailyLimitInput}
              onChange={(e) => onDailyLimitInputChange(e.target.value)}
              className={`min-h-[44px] w-20 rounded-xl border px-3 text-sm font-mono text-center bg-[#fcfbf9] focus:outline-none focus:ring-2 focus:ring-[#4338ca]/30 ${
                quotaInvalid ? 'border-[#dc2626]' : 'border-black/15'
              }`}
            />
            <button
              type="submit"
              disabled={savingQuota}
              className="min-h-[44px] px-4 rounded-xl bg-[#171717] text-white text-xs font-semibold hover:bg-[#4338ca] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {savingQuota ? 'Menyimpan…' : 'Simpan'}
            </button>
          </form>
        </div>
        {quotaMsg ? (
          <p
            className={`mt-2 text-xs ${
              quotaMsg.isError ? 'text-[#b91c1c]' : 'text-[#15803d]'
            }`}
          >
            {quotaMsg.text}
          </p>
        ) : null}
      </section>

      {/* Existing detailed AdminAnalytics */}
      <AdminAnalytics
        logs={filteredLogs}
        allLogs={allLogs}
        providers={providers}
        trendMode={trendMode}
        onTrendModeChange={onTrendModeChange}
        providerFilter={providerFilter}
        onProviderFilterChange={onProviderFilterChange}
        kindFilter={kindFilter}
        onKindFilterChange={onKindFilterChange}
        onResetFilters={onResetFilters}
        onTestFirstProvider={onTestFirstProvider}
      />
    </div>
  );
}
