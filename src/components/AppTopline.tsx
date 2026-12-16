import { usePrdStore } from '../hooks/usePrdStore';

interface AppToplineProps {
  label: string;
  step?: 1 | 2 | 3;
  meta?: string;
}

export function AppTopline({ label, step, meta }: AppToplineProps) {
  const { quota } = usePrdStore();

  const resolvedMeta = step
    ? `Tahap ${step} dari 3${meta ? ` · ${meta}` : ''}`
    : meta || '';

  return (
    <div className="app-topline">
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
      <div className="app-topline__quota">
        <span className="mono">KUOTA HARI INI</span>
        <span>
          {quota.remaining} dari {quota.limit} tersisa · <em>Reset pukul 00.00</em>
        </span>
      </div>
    </div>
  );
}
