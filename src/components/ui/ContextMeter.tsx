import { ChevronDown } from 'lucide-react';
import { useMemo, useState } from 'react';

export interface ContextMeterItem {
  id: string;
  label: string;
  tokens: number;
  color: string;
  meta?: string;
}

export interface ContextMeterProps {
  title: string;
  subtitle?: string;
  items: ReadonlyArray<ContextMeterItem>;
  totalBudget?: number;
  segments?: number;
  radius?: number;
  surfaceColor?: string;
  color?: string;
  unitLabel?: string;
  defaultOpen?: boolean;
  emptyLabel?: string;
  emptyHint?: string;
  className?: string;
}

function formatCompactTokens(val: number): string {
  const safe = Math.max(0, Math.round(val));
  if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(1)}M`;
  if (safe >= 10_000) return `${(safe / 1_000).toFixed(1)}k`;
  return safe.toLocaleString('id-ID');
}

export function ContextMeter({
  title,
  subtitle = 'Klik untuk rincian',
  items,
  totalBudget,
  segments = 48,
  radius = 22,
  surfaceColor = '#fcfbf9',
  color = '#171717',
  unitLabel = 'tok',
  defaultOpen = false,
  emptyLabel = 'Belum ada statistik token',
  emptyHint = 'Komposisi otomatis muncul setelah log server mencatat pemakaian token.',
  className = ''
}: ContextMeterProps) {
  const [open, setOpen] = useState(defaultOpen);

  const validItems = useMemo(
    () => items.filter((item) => Number(item.tokens) > 0).sort((a, b) => b.tokens - a.tokens),
    [items]
  );

  const totalTokens = useMemo(
    () => validItems.reduce((sum, item) => sum + Math.max(0, Number(item.tokens) || 0), 0),
    [validItems]
  );

  const effectiveDenominator =
    totalBudget && totalBudget > 0 ? Math.max(totalBudget, totalTokens) : Math.max(1, totalTokens);

  const segColors = useMemo(() => {
    const out: string[] = [];
    if (totalTokens <= 0) return Array.from({ length: segments }, () => '#e7e5e0');

    const filledTotal = totalBudget
      ? Math.max(1, Math.min(segments, Math.round((totalTokens / effectiveDenominator) * segments)))
      : segments;

    let assigned = 0;
    validItems.forEach((item, idx) => {
      const isLast = idx === validItems.length - 1;
      const share = isLast
        ? Math.max(0, filledTotal - assigned)
        : Math.max(1, Math.round((item.tokens / totalTokens) * filledTotal));
      for (let i = 0; i < share && out.length < filledTotal; i++) {
        out.push(item.color);
        assigned += 1;
      }
    });

    while (out.length < segments) {
      out.push('#e7e5e0');
    }
    return out;
  }, [effectiveDenominator, segments, totalBudget, totalTokens, validItems]);

  if (totalTokens <= 0 || validItems.length === 0) {
    return (
      <div
        className={`context-meter context-meter--empty${className ? ` ${className}` : ''}`}
        style={{ backgroundColor: surfaceColor, borderRadius: `${radius}px` }}
      >
        <div className="context-meter__empty-body">
          <span className="mono context-meter__eyebrow">{title}</span>
          <p className="context-meter__empty-title">{emptyLabel}</p>
          <p className="context-meter__empty-hint">{emptyHint}</p>
        </div>
      </div>
    );
  }

  const size = 64;
  const cx = size / 2;
  const cy = size / 2;
  const rInner = 21;
  const rOuter = 29;

  return (
    <div
      className={`context-meter${open ? ' is-open' : ''}${className ? ` ${className}` : ''}`}
      style={{ backgroundColor: surfaceColor, borderRadius: `${radius}px`, color }}
    >
      <button
        type="button"
        className="context-meter__trigger"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="context-meter__dial" aria-hidden="true">
          <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size}>
            {segColors.map((segColor, i) => {
              const angle = ((i / segments) * 360 - 90) * (Math.PI / 180);
              const x1 = cx + Math.cos(angle) * rInner;
              const y1 = cy + Math.sin(angle) * rInner;
              const x2 = cx + Math.cos(angle) * rOuter;
              const y2 = cy + Math.sin(angle) * rOuter;
              return (
                <line
                  key={i}
                  x1={x1.toFixed(2)}
                  y1={y1.toFixed(2)}
                  x2={x2.toFixed(2)}
                  y2={y2.toFixed(2)}
                  stroke={segColor}
                  strokeWidth={segments >= 40 ? 1.8 : 2.3}
                  strokeLinecap="round"
                />
              );
            })}
          </svg>
          <span className="context-meter__dial-center mono tabular-nums">
            {formatCompactTokens(totalTokens)}
          </span>
        </span>

        <span className="context-meter__copy">
          <strong className="context-meter__title">{title}</strong>
          <span className="context-meter__meta mono tabular-nums">
            {totalTokens.toLocaleString('id-ID')} {unitLabel} · {validItems.length} kategori
          </span>
          <span className="context-meter__sub">{subtitle}</span>
        </span>

        <ChevronDown
          size={16}
          className={`context-meter__chevron${open ? ' is-open' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div className="context-meter__breakdown tab-panel-enter">
          <ul className="context-meter__list">
            {validItems.map((item) => {
              const pct = Math.max(0.1, Math.round((item.tokens / totalTokens) * 1000) / 10);
              return (
                <li key={item.id} className="context-meter__item">
                  <div className="context-meter__item-row">
                    <span className="context-meter__item-name">
                      <span
                        className="context-meter__dot"
                        style={{ backgroundColor: item.color }}
                        aria-hidden="true"
                      />
                      <span>{item.label}</span>
                      {item.meta ? (
                        <small className="mono context-meter__item-meta">{item.meta}</small>
                      ) : null}
                    </span>
                    <span className="mono tabular-nums context-meter__item-val">
                      {item.tokens.toLocaleString('id-ID')} {unitLabel} ({pct}%)
                    </span>
                  </div>
                  <div className="context-meter__bar" aria-hidden="true">
                    <span
                      className="context-meter__bar-fill"
                      style={{
                        width: `${Math.min(100, Math.max(2, pct))}%`,
                        backgroundColor: item.color
                      }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
