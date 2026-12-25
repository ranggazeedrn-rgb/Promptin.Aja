import { Check, ExternalLink, RotateCcw, ShieldAlert, X } from 'lucide-react';
import { useState, type CSSProperties, type ReactNode } from 'react';

export type AgentGateDecision = 'pending' | 'approved' | 'rejected';

export interface AgentGateScopeOption {
  value: string;
  label: string;
  description: string;
}

export interface AgentGateProps {
  title: string;
  sourceLabel?: string;
  sourceUrl?: string;
  summary?: string;
  previewContent?: string;
  scopes?: ReadonlyArray<AgentGateScopeOption>;
  defaultScope?: string;
  approveLabel?: string;
  rejectLabel?: string;
  undoLabel?: string;
  approvedTitle?: string;
  rejectedTitle?: string;
  surfaceColor?: string;
  color?: string;
  duration?: number;
  radius?: number;
  reversible?: boolean;
  busy?: boolean;
  children?: ReactNode;
  onApprove: (scope: string) => void | Promise<void>;
  onReject: () => void | Promise<void>;
  onUndo?: () => void | Promise<void>;
  className?: string;
}

export function AgentGate({
  title,
  sourceLabel,
  sourceUrl,
  summary,
  previewContent,
  scopes = [],
  defaultScope,
  approveLabel = 'Izinkan',
  rejectLabel = 'Tolak',
  undoLabel = 'Undo',
  approvedTitle = 'Skill diizinkan',
  rejectedTitle = 'Skill ditolak',
  surfaceColor = '#ffffff',
  color = '#171717',
  duration = 320,
  radius = 22,
  reversible = true,
  busy = false,
  children,
  onApprove,
  onReject,
  onUndo,
  className = ''
}: AgentGateProps) {
  const [scope, setScope] = useState<string>(defaultScope || scopes[0]?.value || 'trial');
  const [decision, setDecision] = useState<AgentGateDecision>('pending');
  const [working, setWorking] = useState(false);

  const isBusy = busy || working;

  const handleApprove = async () => {
    if (isBusy) return;
    setWorking(true);
    try {
      await onApprove(scope);
      setDecision('approved');
    } finally {
      setWorking(false);
    }
  };

  const handleReject = async () => {
    if (isBusy) return;
    setWorking(true);
    try {
      await onReject();
      setDecision('rejected');
    } finally {
      setWorking(false);
    }
  };

  const handleUndo = async () => {
    if (isBusy || !reversible) return;
    setWorking(true);
    try {
      await onUndo?.();
      setDecision('pending');
    } finally {
      setWorking(false);
    }
  };

  const activeScopeMeta = scopes.find((s) => s.value === scope);

  return (
    <div
      className={`agent-gate is-${decision}${className ? ` ${className}` : ''}`}
      style={
        {
          backgroundColor: surfaceColor,
          color,
          borderRadius: `${radius}px`,
          '--ag-duration': `${duration}ms`
        } as CSSProperties
      }
    >
      <div className="agent-gate__head">
        <span className={`agent-gate__badge is-${decision}`} aria-hidden="true">
          {decision === 'approved' ? (
            <Check size={15} strokeWidth={2.5} />
          ) : decision === 'rejected' ? (
            <X size={15} strokeWidth={2.5} />
          ) : (
            <ShieldAlert size={15} strokeWidth={2.2} />
          )}
        </span>

        <div className="min-w-0 flex-1">
          <p className="mono agent-gate__eyebrow">
            {decision === 'approved'
              ? 'DIIZINKAN'
              : decision === 'rejected'
                ? 'DITOLAK'
                : 'TINJAU IZIN SKILL'}
          </p>
          <h4 className="agent-gate__title">
            {decision === 'approved'
              ? approvedTitle
              : decision === 'rejected'
                ? rejectedTitle
                : title}
          </h4>
        </div>
      </div>

      {sourceUrl || sourceLabel ? (
        <div className="agent-gate__source">
          <span className="mono agent-gate__source-label">{sourceLabel || 'SUMBER'}</span>
          {sourceUrl ? (
            <a
              href={sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="agent-gate__source-link"
            >
              <span className="truncate">{sourceUrl}</span>
              <ExternalLink size={12} className="shrink-0" aria-hidden="true" />
            </a>
          ) : null}
        </div>
      ) : null}

      {summary ? <p className="agent-gate__summary">{summary}</p> : null}

      {decision === 'pending' ? (
        <div className="agent-gate__body">
          {previewContent ? (
            <pre className="agent-gate__preview">{previewContent}</pre>
          ) : null}

          {children}

          {scopes.length > 0 ? (
            <div className="agent-gate__scopes" role="radiogroup" aria-label="Pilih cakupan aktivasi skill">
              {scopes.map((opt) => {
                const selected = scope === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`agent-gate__scope-btn${selected ? ' is-selected' : ''}`}
                    onClick={() => setScope(opt.value)}
                  >
                    <strong>{opt.label}</strong>
                    <span>{opt.description}</span>
                  </button>
                );
              })}
            </div>
          ) : null}

          <div className="agent-gate__actions">
            <button
              type="button"
              disabled={isBusy}
              className="agent-gate__btn agent-gate__btn--reject"
              onClick={() => {
                void handleReject();
              }}
            >
              <X size={14} aria-hidden="true" />
              <span>{rejectLabel}</span>
            </button>

            <button
              type="button"
              disabled={isBusy}
              className="agent-gate__btn agent-gate__btn--approve"
              onClick={() => {
                void handleApprove();
              }}
            >
              <Check size={14} aria-hidden="true" />
              <span>{approveLabel}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="agent-gate__result">
          <p className="agent-gate__result-text">
            {decision === 'approved'
              ? activeScopeMeta
                ? `Diterapkan sebagai: ${activeScopeMeta.label}.`
                : 'Perubahan izin sudah disimpan ke server.'
              : 'Skill tidak diaktifkan. Kamu dapat membatalkan keputusan atau menutup panel ini.'}
          </p>
          {reversible ? (
            <button
              type="button"
              disabled={isBusy}
              className="agent-gate__undo"
              onClick={() => {
                void handleUndo();
              }}
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>{undoLabel}</span>
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}
