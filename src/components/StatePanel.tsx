import type { ReactNode } from 'react';

interface StatePanelProps {
  eyebrow: string;
  title: ReactNode;
  copy: ReactNode;
  actions?: ReactNode;
  errorText?: string | null;
}

export function StatePanel({ eyebrow, title, copy, actions, errorText }: StatePanelProps) {
  return (
    <div className="state-panel state-panel--center">
      <span className="mono state-panel__eyebrow">{eyebrow}</span>
      <h1 className="state-panel__title">{title}</h1>
      <p className="state-panel__copy">{copy}</p>
      {errorText ? (
        <p className="form-error" role="alert">
          {errorText}
        </p>
      ) : null}
      {actions ? <div className="state-panel__actions">{actions}</div> : null}
    </div>
  );
}
