import type { ReactNode } from 'react';

interface AppToplineProps {
  label: string;
  step?: 1 | 2 | 3;
  meta?: string;
  right?: ReactNode;
}

export function AppTopline({ label, step, meta, right }: AppToplineProps) {
  const resolvedMeta = step
    ? `Tahap ${step} dari 3${meta ? ` · ${meta}` : ''}`
    : meta || '';

  return (
    <div className={`app-topline${right ? ' app-topline--with-right' : ''}`}>
      <div className="app-topline__left">
        <span className="mono">{label}</span>
        {step ? (
          <span className="steps" aria-hidden="true">
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                className={n < step ? 'is-done' : n === step ? 'is-current' : ''}
              />
            ))}
          </span>
        ) : null}
        {resolvedMeta ? <span className="app-topline__meta">{resolvedMeta}</span> : null}
      </div>
      {right ? <div className="app-topline__right">{right}</div> : null}
    </div>
  );
}
