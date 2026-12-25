import { useState } from 'react';
import { usePrdStore } from '../hooks/usePrdStore';
import { useAuth } from '../hooks/useAuth';
import { AuthDialog } from './AuthDialog';
import { useToast } from '../hooks/useToast';

interface AppToplineProps {
  label: string;
  step?: 1 | 2 | 3;
  meta?: string;
}

export function AppTopline({ label, step, meta }: AppToplineProps) {
  const { quota } = usePrdStore();
  const { user, signOut } = useAuth();
  const { showToast } = useToast();
  const [authOpen, setAuthOpen] = useState(false);

  const resolvedMeta = step
    ? `Tahap ${step} dari 3${meta ? ` · ${meta}` : ''}`
    : meta || '';

  const isAnon = !user || user.isAnonymous;

  return (
    <>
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
        <div
          className="app-topline__quota"
          style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}
        >
          {isAnon ? (
            <button
              type="button"
              className="btn btn--soft btn--xs"
              onClick={() => setAuthOpen(true)}
              style={{ fontSize: '0.625rem', padding: '0.3rem 0.75rem', minHeight: '32px' }}
            >
              +2 Kuota Gratis
            </button>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.75rem' }}>
              <span
                className="muted"
                style={{
                  maxWidth: '14rem',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap'
                }}
              >
                {user?.email || 'Akun Aktif'}
              </span>
              <button
                type="button"
                className="btn btn--outline btn--xs"
                onClick={async () => {
                  await signOut();
                  showToast('Keluar sesi berhasil.');
                }}
                style={{ fontSize: '0.625rem', padding: '0.3rem 0.6rem', minHeight: '32px' }}
              >
                Keluar
              </button>
            </div>
          )}
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <span className="mono">KUOTA</span>
            <span className="tabular-nums">
              {quota.remaining}/{quota.limit} · <em>Reset 00.00</em>
            </span>
          </div>
        </div>
      </div>
      <AuthDialog open={authOpen} onClose={() => setAuthOpen(false)} />
    </>
  );
}
