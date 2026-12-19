import { Check, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

export type LatticeStatus = 'working' | 'done' | 'error';
export type LatticePattern3 = 'orbit' | 'ripple' | 'snake' | 'spiral' | 'dots' | 'arrow';
export type LatticePattern4 = 'sweep' | 'spin' | 'rain' | 'pulse' | 'orbit' | 'snake' | 'spiral';
export type LatticePattern = LatticePattern3 | LatticePattern4;

export interface LatticeLoaderProps {
  label?: string;
  doneLabel?: string;
  errorLabel?: string;
  status?: LatticeStatus;
  grid?: 3 | 4;
  pattern?: LatticePattern;
  autoCycle?: boolean;
  cyclePatterns?: readonly LatticePattern[];
  cycleIntervalMs?: number;
  shape?: 'square' | 'round';
  color?: string;
  doneColor?: string;
  errorColor?: string;
  cellSize?: number;
  gap?: number;
  fontSize?: number;
  step?: number;
  idleOpacity?: number;
  glow?: boolean;
  glowColor?: string;
  showTimer?: boolean;
  elapsed?: number;
  className?: string;
}

const PATTERNS_3X3: Record<LatticePattern3, number[][]> = {
  orbit: [[0], [1], [2], [5], [8], [7], [6], [3]],
  ripple: [[4], [1, 3, 5, 7], [0, 2, 6, 8], [1, 3, 5, 7]],
  snake: [[0], [1], [2], [5], [4], [3], [6], [7], [8]],
  spiral: [[0], [1], [2], [5], [8], [7], [6], [3], [4]],
  dots: [[0, 4, 8], [1, 5], [2, 6, 4], [3, 7]],
  arrow: [[3], [0, 4, 6], [1, 5, 7], [2, 8]]
};

const PATTERNS_4X4: Record<LatticePattern4, number[][]> = {
  sweep: [
    [0, 4, 8, 12],
    [1, 5, 9, 13],
    [2, 6, 10, 14],
    [3, 7, 11, 15]
  ],
  spin: [
    [0, 1, 5, 6],
    [2, 3, 6, 7],
    [10, 11, 14, 15],
    [8, 9, 12, 13]
  ],
  rain: [
    [0, 2],
    [4, 6, 1, 3],
    [8, 10, 5, 7],
    [12, 14, 9, 11],
    [13, 15]
  ],
  pulse: [
    [5, 6, 9, 10],
    [1, 2, 4, 7, 8, 11, 13, 14],
    [0, 3, 12, 15],
    [1, 2, 4, 7, 8, 11, 13, 14]
  ],
  orbit: [[0], [1], [2], [3], [7], [11], [15], [14], [13], [12], [8], [4]],
  snake: [
    [0, 1],
    [2, 3],
    [7, 6],
    [5, 4],
    [8, 9],
    [10, 11],
    [15, 14],
    [13, 12]
  ],
  spiral: [
    [0],
    [1],
    [2],
    [3],
    [7],
    [11],
    [15],
    [14],
    [13],
    [12],
    [8],
    [4],
    [5],
    [6],
    [10],
    [9]
  ]
};

const DEFAULT_CYCLE_3X3: readonly LatticePattern3[] = ['orbit', 'ripple', 'dots'];
const DEFAULT_CYCLE_4X4: readonly LatticePattern4[] = ['sweep', 'pulse', 'rain'];

function formatElapsed(ms: number): string {
  const safeMs = Math.max(0, ms);
  return `${(safeMs / 1000).toFixed(1)}s`;
}

export function LatticeLoader({
  label = 'Berpikir...',
  doneLabel = 'Selesai dalam',
  errorLabel = 'Gagal setelah',
  status = 'working',
  grid = 3,
  pattern = 'orbit',
  autoCycle = false,
  cyclePatterns,
  cycleIntervalMs = 3200,
  shape = 'round',
  color = '#4338ca',
  doneColor = '#22c55e',
  errorColor = '#ef4444',
  cellSize = 6,
  gap = 2,
  fontSize = 13,
  step = 90,
  idleOpacity = 0.15,
  glow = false,
  glowColor,
  showTimer = true,
  elapsed,
  className = ''
}: LatticeLoaderProps) {
  const [frameIdx, setFrameIdx] = useState(0);
  const [patternIdx, setPatternIdx] = useState(0);
  const [internalElapsed, setInternalElapsed] = useState(0);
  const startTimeRef = useRef<number>(Date.now());

  const rotationList = useMemo<readonly LatticePattern[]>(() => {
    if (cyclePatterns && cyclePatterns.length > 0) return cyclePatterns;
    if (autoCycle) {
      return grid === 4 ? DEFAULT_CYCLE_4X4 : DEFAULT_CYCLE_3X3;
    }
    return [pattern];
  }, [autoCycle, cyclePatterns, grid, pattern]);

  const activePattern = rotationList[patternIdx % rotationList.length] ?? pattern;

  const frames = useMemo(() => {
    if (grid === 4) {
      return PATTERNS_4X4[(activePattern as LatticePattern4) in PATTERNS_4X4 ? (activePattern as LatticePattern4) : 'pulse'];
    }
    return PATTERNS_3X3[(activePattern as LatticePattern3) in PATTERNS_3X3 ? (activePattern as LatticePattern3) : 'orbit'];
  }, [activePattern, grid]);

  useEffect(() => {
    if (status !== 'working') return;
    startTimeRef.current = Date.now();
    setInternalElapsed(0);
    setFrameIdx(0);
    setPatternIdx(0);
  }, [status]);

  useEffect(() => {
    if (status !== 'working' || rotationList.length <= 1) return;
    const timer = window.setInterval(() => {
      setPatternIdx((prev) => (prev + 1) % rotationList.length);
      setFrameIdx(0);
    }, Math.max(1500, cycleIntervalMs));
    return () => window.clearInterval(timer);
  }, [cycleIntervalMs, rotationList.length, status]);

  useEffect(() => {
    if (status !== 'working') return;
    const timer = window.setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % frames.length);
    }, Math.max(40, step));
    return () => window.clearInterval(timer);
  }, [frames.length, status, step]);

  useEffect(() => {
    if (status !== 'working' || !showTimer || elapsed !== undefined) return;
    const timer = window.setInterval(() => {
      setInternalElapsed(Date.now() - startTimeRef.current);
    }, 100);
    return () => window.clearInterval(timer);
  }, [elapsed, showTimer, status]);

  const totalCells = grid * grid;
  const sidePx = grid * cellSize + (grid - 1) * gap;
  const activeSet = useMemo(
    () => new Set(frames[frameIdx % frames.length] ?? []),
    [frameIdx, frames]
  );

  const resolvedElapsed = elapsed !== undefined ? elapsed : internalElapsed;
  const activeLabel =
    status === 'done' ? doneLabel : status === 'error' ? errorLabel : label;
  const resolvedGlowColor = glowColor || color;

  return (
    <span
      className={`lattice-loader${status !== 'working' ? ` is-${status}` : ''}${
        className ? ` ${className}` : ''
      }`}
      role="status"
      aria-live="polite"
      style={{ fontSize: `${fontSize}px` }}
    >
      <span
        className="lattice-loader__icon"
        aria-hidden="true"
        style={{ width: `${sidePx}px`, height: `${sidePx}px` }}
      >
        {status === 'working' ? (
          <span
            className="lattice-loader__grid"
            style={{
              gridTemplateColumns: `repeat(${grid}, ${cellSize}px)`,
              gridTemplateRows: `repeat(${grid}, ${cellSize}px)`,
              gap: `${gap}px`
            }}
          >
            {Array.from({ length: totalCells }).map((_, idx) => {
              const isLit = activeSet.has(idx);
              return (
                <span
                  key={idx}
                  className="lattice-loader__cell"
                  style={{
                    width: `${cellSize}px`,
                    height: `${cellSize}px`,
                    borderRadius: shape === 'round' ? '999px' : '2px',
                    backgroundColor: color,
                    opacity: isLit ? 1 : idleOpacity,
                    transform: isLit ? 'scale(1.08)' : 'scale(1)',
                    boxShadow:
                      glow && isLit ? `0 0 8px 0 ${resolvedGlowColor}88` : 'none'
                  }}
                />
              );
            })}
          </span>
        ) : status === 'done' ? (
          <span
            className="lattice-loader__badge"
            style={{ color: doneColor }}
          >
            <Check size={Math.max(14, sidePx - 2)} strokeWidth={2.5} />
          </span>
        ) : (
          <span
            className="lattice-loader__badge"
            style={{ color: errorColor }}
          >
            <X size={Math.max(14, sidePx - 2)} strokeWidth={2.5} />
          </span>
        )}
      </span>

      <span className="lattice-loader__label">{activeLabel}</span>

      {showTimer ? (
        <span className="lattice-loader__timer tabular-nums">
          {formatElapsed(resolvedElapsed)}
        </span>
      ) : null}
    </span>
  );
}
