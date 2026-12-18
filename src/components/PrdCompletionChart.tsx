import { useMemo, useState } from 'react';
import {
  computePrdCompletion,
  type PrdSectionStatusItem
} from '../lib/prd-completion';
import type { PrdSection, PrdSectionId } from '../types';

interface PrdCompletionChartProps {
  sections: ReadonlyArray<PrdSection>;
  baselineSections?: ReadonlyArray<PrdSection>;
  onSelectSection?: (sectionId: PrdSectionId) => void;
}

const SVG_WIDTH = 1000;
const SVG_HEIGHT = 16;
const BAR_GAP = 8;
const BAR_Y = 3;
const BAR_HEIGHT = 10;

export function PrdCompletionChart({
  sections,
  baselineSections,
  onSelectSection
}: PrdCompletionChartProps) {
  const [hoveredItem, setHoveredItem] = useState<PrdSectionStatusItem | null>(null);

  const breakdown = useMemo(
    () => computePrdCompletion(sections, baselineSections),
    [sections, baselineSections]
  );

  if (breakdown.total === 0) return null;

  const totalGaps = Math.max(0, breakdown.total - 1) * BAR_GAP;
  const barWidth = Math.max(12, (SVG_WIDTH - totalGaps) / breakdown.total);

  return (
    <div
      className="prd-completion"
      aria-label={`Kelengkapan bagian PRD: ${breakdown.completedCount} dari ${breakdown.total} bagian terisi (${breakdown.completionPct}%)`}
    >
      <div className="prd-completion__head">
        <div className="prd-completion__title-row">
          <span className="mono prd-completion__label">KELENGKAPAN BAGIAN</span>
          <span className="prd-completion__pct tabular-nums">
            <strong>
              {breakdown.completedCount}/{breakdown.total}
            </strong>{' '}
            · {breakdown.completionPct}%
          </span>
          {hoveredItem ? (
            <span className="prd-completion__inspect" aria-live="polite">
              {hoveredItem.num}. {hoveredItem.title} —{' '}
              <strong>{hoveredItem.statusLabel}</strong>
            </span>
          ) : null}
        </div>

        <div className="prd-completion__legend" aria-label="Rincian status bagian PRD">
          <span className="prd-completion__legend-item">
            <span className="prd-completion__dot is-ready" aria-hidden="true" />
            <span>Tersusun</span>
            <strong className="tabular-nums">{breakdown.readyCount}</strong>
          </span>
          <span className="prd-completion__legend-item">
            <span className="prd-completion__dot is-edited" aria-hidden="true" />
            <span>Disunting</span>
            <strong className="tabular-nums">{breakdown.editedCount}</strong>
          </span>
          <span className="prd-completion__legend-item">
            <span className="prd-completion__dot is-empty" aria-hidden="true" />
            <span>Kosong</span>
            <strong className="tabular-nums">{breakdown.emptyCount}</strong>
          </span>
        </div>
      </div>

      <div
        className="prd-completion__chart-wrap"
        onMouseLeave={() => setHoveredItem(null)}
      >
        <svg
          className="prd-completion__svg"
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`Grafik status kelengkapan ${breakdown.total} bagian PRD: ${breakdown.readyCount} tersusun, ${breakdown.editedCount} disunting, ${breakdown.emptyCount} kosong`}
        >
          {breakdown.items.map((item, idx) => {
            const x = idx * (barWidth + BAR_GAP);
            const isHovered = hoveredItem?.id === item.id;
            return (
              <g
                key={item.id}
                className={`prd-completion__seg is-${item.status}${
                  isHovered ? ' is-hovered' : ''
                }${onSelectSection ? ' is-clickable' : ''}`}
                style={{ '--bar-delay': `${idx * 28}ms` } as React.CSSProperties}
                onMouseEnter={() => setHoveredItem(item)}
                onClick={() => onSelectSection?.(item.id)}
              >
                <title>
                  {`${item.num}. ${item.title} — ${item.statusLabel} (${item.wordCount} kata)`}
                </title>
                <rect
                  className="prd-completion__bar"
                  x={x}
                  y={BAR_Y}
                  width={barWidth}
                  height={BAR_HEIGHT}
                  rx={4}
                  ry={4}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
