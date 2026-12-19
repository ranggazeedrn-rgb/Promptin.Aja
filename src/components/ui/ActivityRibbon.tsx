import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent
} from 'react';

export interface ActivityRibbonPoint {
  label: string;
  value: number;
  detail?: string;
}

export interface ActivityRibbonProps {
  data: ReadonlyArray<ActivityRibbonPoint>;
  label?: string;
  unit?: string;
  index?: number;
  defaultIndex?: number;
  onIndexChange?: (index: number) => void;
  formatValue?: (value: number) => string;
  color?: string;
  width?: number;
  height?: number;
  strokeWidth?: number;
  rounded?: boolean;
  showGrid?: boolean;
  showDelta?: boolean;
  showRange?: boolean;
  emptyLabel?: string;
  emptyHint?: string;
  className?: string;
}

function defaultFormatValue(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return Math.round(value).toLocaleString('id-ID');
}

function buildSmoothPath(points: Array<{ x: number; y: number }>, rounded: boolean): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (!rounded) {
    return points
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`)
      .join(' ');
  }

  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

export function ActivityRibbon({
  data,
  label = 'Aktivitas',
  unit = '',
  index: controlledIndex,
  defaultIndex,
  onIndexChange,
  formatValue = defaultFormatValue,
  color = '#4338ca',
  width = 560,
  height = 128,
  strokeWidth = 2.25,
  rounded = true,
  showGrid = true,
  showDelta = true,
  showRange = true,
  emptyLabel = 'Belum ada data aktivitas',
  emptyHint = 'Grafik otomatis terisi setelah ada request AI atau uji koneksi provider.',
  className = ''
}: ActivityRibbonProps) {
  const safeHeight = Math.max(100, Math.min(200, height));
  const svgRef = useRef<SVGSVGElement | null>(null);
  const scrubbingRef = useRef(false);
  const gradientId = useMemo(
    () => `ribbon-grad-${Math.random().toString(36).slice(2, 9)}`,
    []
  );

  const maxIdx = Math.max(0, data.length - 1);
  const [internalIndex, setInternalIndex] = useState<number>(() => {
    if (defaultIndex !== undefined) return Math.max(0, Math.min(maxIdx, defaultIndex));
    return maxIdx;
  });

  useEffect(() => {
    if (controlledIndex !== undefined) return;
    setInternalIndex((prev) => Math.max(0, Math.min(Math.max(0, data.length - 1), prev === 0 && data.length > 0 ? data.length - 1 : prev)));
  }, [controlledIndex, data.length]);

  const activeIndex = useMemo(() => {
    if (data.length === 0) return 0;
    const raw = controlledIndex !== undefined ? controlledIndex : internalIndex;
    return Math.max(0, Math.min(data.length - 1, raw));
  }, [controlledIndex, data.length, internalIndex]);

  const setActiveIndex = useCallback(
    (next: number) => {
      if (data.length === 0) return;
      const clamped = Math.max(0, Math.min(data.length - 1, next));
      if (controlledIndex === undefined) {
        setInternalIndex(clamped);
      }
      onIndexChange?.(clamped);
    },
    [controlledIndex, data.length, onIndexChange]
  );

  const pad = useMemo(
    () => ({ top: 14, right: 14, bottom: 16, left: 14 }),
    []
  );

  const stats = useMemo(() => {
    if (data.length === 0) {
      return { min: 0, max: 0, points: [] as Array<{ x: number; y: number }>, linePath: '', areaPath: '' };
    }
    const values = data.map((d) => (Number.isFinite(d.value) ? d.value : 0));
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const span = Math.max(1e-6, maxVal - minVal);
    const plotW = Math.max(1, width - pad.left - pad.right);
    const plotH = Math.max(1, safeHeight - pad.top - pad.bottom);

    const points = data.map((item, idx) => {
      const ratioX = data.length === 1 ? 0.5 : idx / (data.length - 1);
      const val = Number.isFinite(item.value) ? item.value : 0;
      const ratioY = maxVal === minVal ? (val > 0 ? 0.55 : 0.12) : (val - minVal) / span;
      return {
        x: pad.left + ratioX * plotW,
        y: pad.top + plotH - ratioY * plotH
      };
    });

    const linePath = buildSmoothPath(points, rounded);
    const baselineY = safeHeight - pad.bottom;
    const areaPath =
      points.length > 1
        ? `${linePath} L ${points[points.length - 1].x.toFixed(2)} ${baselineY.toFixed(2)} L ${points[0].x.toFixed(2)} ${baselineY.toFixed(2)} Z`
        : '';

    return { min: minVal, max: maxVal, points, linePath, areaPath };
  }, [data, pad.bottom, pad.left, pad.right, pad.top, rounded, safeHeight, width]);

  const indexFromClientX = useCallback(
    (clientX: number) => {
      const svg = svgRef.current;
      if (!svg || data.length <= 1) return 0;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0) return 0;
      const rel = (clientX - rect.left) / rect.width;
      const svgX = rel * width;
      const plotW = Math.max(1, width - pad.left - pad.right);
      const ratio = Math.max(0, Math.min(1, (svgX - pad.left) / plotW));
      return Math.round(ratio * (data.length - 1));
    },
    [data.length, pad.left, pad.right, width]
  );

  const handlePointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (data.length === 0) return;
    scrubbingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    setActiveIndex(indexFromClientX(event.clientX));
  };

  const handlePointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (data.length === 0) return;
    if (!scrubbingRef.current && event.pointerType === 'touch') return;
    if (scrubbingRef.current || event.pointerType === 'mouse') {
      setActiveIndex(indexFromClientX(event.clientX));
    }
  };

  const handlePointerEnd = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!scrubbingRef.current) return;
    scrubbingRef.current = false;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore if pointer capture already released
    }
  };

  const handleKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    if (data.length === 0) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setActiveIndex(activeIndex - 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setActiveIndex(activeIndex + 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setActiveIndex(data.length - 1);
    }
  };

  const activePoint = data.length > 0 ? data[activeIndex] : null;
  const prevPoint = activeIndex > 0 && data.length > 0 ? data[activeIndex - 1] : null;
  const activeCoord = stats.points[activeIndex] ?? { x: width / 2, y: safeHeight / 2 };

  const deltaInfo = useMemo(() => {
    if (!showDelta || !activePoint || !prevPoint) return null;
    const prevVal = Number.isFinite(prevPoint.value) ? prevPoint.value : 0;
    const curVal = Number.isFinite(activePoint.value) ? activePoint.value : 0;
    if (prevVal === 0 && curVal === 0) return { text: '0%', tone: 'neutral' as const };
    if (prevVal === 0) return { text: 'Baru', tone: 'up' as const };
    const pct = Math.round(((curVal - prevVal) / Math.abs(prevVal)) * 100);
    if (pct === 0) return { text: '0%', tone: 'neutral' as const };
    return {
      text: `${pct > 0 ? '+' : ''}${pct}%`,
      tone: pct > 0 ? ('up' as const) : ('down' as const)
    };
  }, [activePoint, prevPoint, showDelta]);

  if (data.length === 0 || !activePoint) {
    return (
      <div className={`activity-ribbon activity-ribbon--empty${className ? ` ${className}` : ''}`}>
        <div className="activity-ribbon__empty-copy">
          <span className="mono activity-ribbon__eyebrow">{label}</span>
          <p className="activity-ribbon__empty-title">{emptyLabel}</p>
          <p className="activity-ribbon__empty-hint">{emptyHint}</p>
        </div>
      </div>
    );
  }

  const firstLabel = data[0]?.label ?? '';
  const lastLabel = data[data.length - 1]?.label ?? '';

  return (
    <div className={`activity-ribbon${className ? ` ${className}` : ''}`}>
      <div className="activity-ribbon__head">
        <div className="min-w-0">
          <span className="mono activity-ribbon__eyebrow">{label}</span>
          <div className="activity-ribbon__value-row">
            <strong className="activity-ribbon__value tabular-nums">
              {formatValue(activePoint.value)}
              {unit ? <span className="activity-ribbon__unit"> {unit}</span> : null}
            </strong>
            {deltaInfo ? (
              <span className={`activity-ribbon__delta is-${deltaInfo.tone} tabular-nums`}>
                {deltaInfo.text}
              </span>
            ) : null}
          </div>
        </div>
        <div className="activity-ribbon__stamp">
          <span className="mono activity-ribbon__stamp-label">{activePoint.label}</span>
          {activePoint.detail ? (
            <span className="activity-ribbon__stamp-detail">{activePoint.detail}</span>
          ) : null}
        </div>
      </div>

      <div className="activity-ribbon__canvas-wrap">
        <svg
          ref={svgRef}
          className="activity-ribbon__svg"
          viewBox={`0 0 ${width} ${safeHeight}`}
          preserveAspectRatio="none"
          role="slider"
          tabIndex={0}
          aria-label={`Grafik ${label}, gunakan geser atau panah kiri dan kanan`}
          aria-valuemin={0}
          aria-valuemax={Math.max(0, data.length - 1)}
          aria-valuenow={activeIndex}
          aria-valuetext={`${activePoint.label}: ${formatValue(activePoint.value)}${unit ? ` ${unit}` : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onKeyDown={handleKeyDown}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.22" />
              <stop offset="100%" stopColor={color} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {showGrid ? (
            <g className="activity-ribbon__grid" aria-hidden="true">
              {[0, 0.5, 1].map((ratio) => {
                const y = pad.top + (safeHeight - pad.top - pad.bottom) * ratio;
                return (
                  <line
                    key={ratio}
                    x1={pad.left}
                    x2={width - pad.right}
                    y1={y}
                    y2={y}
                    stroke="#eceae4"
                    strokeDasharray={ratio === 1 ? undefined : '3 4'}
                    strokeWidth="1"
                  />
                );
              })}
            </g>
          ) : null}

          {stats.areaPath ? (
            <path d={stats.areaPath} fill={`url(#${gradientId})`} aria-hidden="true" />
          ) : null}

          {stats.linePath ? (
            <path
              d={stats.linePath}
              fill="none"
              stroke={color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            />
          ) : null}

          {/* Active vertical scrub guide */}
          <line
            x1={activeCoord.x}
            x2={activeCoord.x}
            y1={pad.top}
            y2={safeHeight - pad.bottom}
            stroke={color}
            strokeOpacity="0.32"
            strokeDasharray="2 3"
            strokeWidth="1.25"
            aria-hidden="true"
          />

          {/* Active dot */}
          <circle
            cx={activeCoord.x}
            cy={activeCoord.y}
            r={6}
            fill={color}
            fillOpacity="0.18"
            aria-hidden="true"
          />
          <circle
            cx={activeCoord.x}
            cy={activeCoord.y}
            r={3.5}
            fill="#ffffff"
            stroke={color}
            strokeWidth={2.25}
            aria-hidden="true"
          />
        </svg>
      </div>

      {showRange ? (
        <div className="activity-ribbon__range mono tabular-nums">
          <span>{firstLabel}</span>
          <span className="activity-ribbon__range-mid">
            Rentang {formatValue(stats.min)}–{formatValue(stats.max)}
            {unit ? ` ${unit}` : ''}
          </span>
          <span>{lastLabel}</span>
        </div>
      ) : null}
    </div>
  );
}
