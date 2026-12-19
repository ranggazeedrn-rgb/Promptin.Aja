import type { ReactNode } from 'react';
import { LatticeLoader } from './ui/LatticeLoader';

interface ProcessingCardProps {
  statusLabel: string;
  rightMeta?: string;
  title: ReactNode;
  copy: string;
  secondaryCopy?: string;
}

export function ProcessingCard({
  statusLabel,
  rightMeta,
  title,
  copy,
  secondaryCopy
}: ProcessingCardProps) {
  return (
    <div className="q-stage">
      <div className="processing" role="status" aria-live="polite">
        <div className="processing__top">
          <span className="processing__status">
            <LatticeLoader
              grid={3}
              pattern="orbit"
              shape="round"
              color="#4338ca"
              cellSize={5}
              gap={2}
              fontSize={12}
              label={statusLabel}
              className="mono"
            />
          </span>
          {rightMeta ? <span className="mono">{rightMeta}</span> : null}
        </div>
        <h1 className="processing__title" tabIndex={-1}>
          {title}
        </h1>
        <p className="processing__copy">{copy}</p>
        {secondaryCopy ? <p className="processing__copy">{secondaryCopy}</p> : null}
      </div>
    </div>
  );
}
