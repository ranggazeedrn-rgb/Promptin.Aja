import { useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles } from 'lucide-react';
import { Dialog } from './Dialog';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { fetchHealth } from '../services/api';

interface AuthDialogProps {
  open: boolean;
  onClose: () => void;
}

export function AuthDialog({ open, onClose }: AuthDialogProps) {
  const { user, signInGoogle, signInGitHub, signInEmail, resetPassword, resendVerification } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const handleGoogle = async () => {
    setError(null);
    setInfoMessage(null);
    setLoading(true);
    try {
      const signed = await signInGoogle();
      if (!signed) {
        setInfoMessage('Mengalihkan ke halaman masuk Google…');
        return;
      }
      showToast('Berhasil masuk dengan Google! +2 kuota aktif.');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk dengan Google.');
    } finally {
      setLoading(false);
    }
  };

  const handleGitHub = async () => {
    setError(null);
    setInfoMessage(null);
    setLoading(true);
    try {
      const signed = await signInGitHub();
      if (!signed) {
        setInfoMessage('Mengalihkan ke halaman masuk GitHub…');
        return;
      }
      showToast('Berhasil masuk dengan GitHub! +2 kuota aktif.');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk dengan GitHub.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitEmail = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Email wajib diisi.');
      return;
    }

    if (mode === 'forgot') {
      setLoading(true);
      try {
        await resetPassword(cleanEmail);
        setInfoMessage('Jika email terdaftar dengan metode Email/Password, link reset telah dikirim. Cek kotak masuk, Spam, atau Promosi.');
        showToast('Email reset password terkirim.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal mengirim email reset.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!password || password.length < 6) {
      setError('Password minimal 6 karakter.');
      return;
    }

    if (mode === 'signup') {
      setLoading(true);
      try {
        const health = await fetchHealth();
        if (health.systemFlags?.enableSignup !== true) {
          setError(
            health.systemFlags?.enableSignup === false
              ? 'Pendaftaran akun baru sedang dinonaktifkan oleh admin.'
              : 'Status pendaftaran akun tidak dapat diverifikasi saat ini. Coba lagi sebentar.'
          );
          setLoading(false);
          return;
        }
      } catch {
        setError('Tidak dapat memverifikasi status pendaftaran akun saat ini. Coba lagi sebentar.');
        setLoading(false);
        return;
      }
    }

    setLoading(true);
    try {
      await signInEmail(cleanEmail, password, mode === 'signup');
      showToast(
        mode === 'signup'
          ? 'Akun berhasil dibuat! Cek email untuk verifikasi. +2 kuota aktif.'
          : 'Berhasil masuk! +2 kuota aktif.'
      );
      onClose();
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Autentikasi email gagal.';
      setError(errMsg);
      if (errMsg.includes('already-in-use') || errMsg.includes('sudah terdaftar')) {
        setMode('signin');
      }
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return createPortal(
    <Dialog
      open={open}
      onClose={onClose}
      narrow
      eyebrow="AKUN & BONUS KUOTA"
      title={mode === 'forgot' ? 'Reset password' : 'Dapatkan +2 PRD gratis.'}
    >
      <div className="dialog__body dialog-form auth-modal-content" style={{ height: 'auto' }}>
        <p className="auth-dialog__intro" style={{ color: 'var(--muted-strong)', fontSize: '0.95rem', lineHeight: '1.6', marginBottom: '1.25rem' }}>
          Masuk atau buat akun permanen untuk membuka bonus <strong>+2 generate PRD ekstra</strong> setiap hari, serta menyimpan riwayat selamanya.
        </p>

        {user && !user.isAnonymous && user.provider === 'password' && !user.emailVerified ? (
          <div style={{ marginBottom: '1.25rem', padding: '0.85rem 1rem', borderRadius: '0.75rem', background: 'rgba(251, 191, 36, 0.12)', border: '1px solid rgba(251, 191, 36, 0.3)', color: 'var(--ink)' }}>
            <p style={{ fontSize: '0.85rem', marginBottom: '0.5rem', lineHeight: '1.5' }}>
              Email Anda belum diverifikasi. Cek kotak masuk atau klik tombol di bawah untuk kirim ulang link verifikasi.
            </p>
            <button
              type="button"
              className="btn btn--outline"
              style={{ fontSize: '0.8rem', padding: '0.35rem 0.75rem' }}
              disabled={resending || loading}
              onClick={async () => {
                setResending(true);
                setError(null);
                setInfoMessage(null);
                try {
                  await resendVerification();
                  setInfoMessage('Link verifikasi berhasil dikirim ulang. Periksa inbox, Spam, atau Promosi.');
                  showToast('Email verifikasi terkirim.');
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Gagal mengirim ulang verifikasi.');
                } finally {
                  setResending(false);
                }
              }}
            >
              {resending ? 'Mengirim…' : 'Kirim Ulang Verifikasi'}
            </button>
          </div>
        ) : null}

        {error ? (
          <div className="field__error" role="alert" style={{ marginBottom: '1.25rem' }}>
            <span>{error}</span>
          </div>
        ) : null}

        {infoMessage ? (
          <div
            className="field__hint"
            role="status"
            style={{
              marginBottom: '1.25rem',
              padding: '0.75rem 0.9rem',
              borderRadius: '0.75rem',
              background: 'var(--success-bg)',
              color: 'var(--success)'
            }}
          >
            <span>{infoMessage}</span>
          </div>
        ) : null}

        {mode !== 'forgot' ? (
          <div className="auth-social-btns" style={{ display: 'grid', gap: '0.75rem', marginBottom: '1.25rem' }}>
            <button
              type="button"
              className="btn btn--outline btn--block"
              disabled={loading || resending}
              onClick={() => void handleGoogle()}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.8 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.9C6.2 7.1 8.9 5 12 5z"
                />
                <path
                  fill="#4285F4"
                  d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.8z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.3 14.7c-.2-.7-.4-1.5-.4-2.7s.2-2 .4-2.7L1.6 6.4C.6 8.4 0 10.6 0 13s.6 4.6 1.6 6.6l3.7-2.9z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.8-2.5 1.3-4.3 1.3-3.1 0-5.8-2.1-6.7-5.3L1.6 16C3.5 19.8 7.4 23 12 23z"
                />
              </svg>
              <span>Masuk dengan Google</span>
            </button>

            <button
              type="button"
              className="btn btn--dark btn--block"
              disabled={loading || resending}
              onClick={() => void handleGitHub()}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
              </svg>
              <span>Masuk dengan GitHub</span>
            </button>
          </div>
        ) : null}

        {mode !== 'forgot' ? (
          <div className="auth-divider" style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBlock: '1.25rem', color: 'var(--muted)', fontSize: '0.75rem' }}>
            <div style={{ flex: 1, height: '1px', background: 'var(--line)' }} />
            <span className="mono">ATAU EMAIL</span>
            <div style={{ flex: 1, height: '1px', background: 'var(--line)' }} />
          </div>
        ) : null}

        <form onSubmit={handleSubmitEmail} style={{ display: 'grid', gap: '1rem' }} noValidate>
          <div className="field">
            <label className="field__label" htmlFor="auth-email-input">
              Email
            </label>
            <input
              id="auth-email-input"
              name="email"
              type="email"
              className="input"
              required
              disabled={loading || resending}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="nama@email.com"
            />
          </div>

          {mode !== 'forgot' ? (
            <div className="field">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="field__label" htmlFor="auth-pass-input">
                  Password
                </label>
                {mode === 'signin' ? (
                  <button
                    type="button"
                    className="inline-link"
                    style={{ fontSize: '0.75rem', background: 'none', border: 0 }}
                    onClick={() => {
                      setMode('forgot');
                      setError(null);
                      setInfoMessage(null);
                    }}
                  >
                    Lupa password?
                  </button>
                ) : null}
              </div>
              <input
                id="auth-pass-input"
                name="password"
                type="password"
                className="input"
                required
                disabled={loading || resending}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                placeholder="Minimal 6 karakter"
              />
            </div>
          ) : null}

          <button
            type="submit"
            className="btn btn--primary btn--block"
            disabled={loading || resending || !email.trim() || (mode !== 'forgot' && password.length < 6)}
          >
            <Sparkles size={16} aria-hidden="true" />
            <span>
              {loading
                ? 'Memproses…'
                : mode === 'forgot'
                ? 'Kirim Link Reset'
                : mode === 'signup'
                ? 'Daftar & Klaim +2 Kuota'
                : 'Masuk & Klaim +2 Kuota'}
            </span>
          </button>
        </form>

        <div style={{ display: 'flex', justifyContent: 'center', marginTop: '1.25rem', gap: '1rem', fontSize: '0.85rem' }}>
          {mode === 'forgot' ? (
            <button
              type="button"
              className="inline-link"
              onClick={() => {
                setMode('signin');
                setError(null);
                setInfoMessage(null);
              }}
            >
              ← Kembali ke Masuk
            </button>
          ) : mode === 'signin' ? (
            <p className="muted">
              Belum punya akun?{' '}
              <button
                type="button"
                className="inline-link"
                onClick={() => {
                  setMode('signup');
                  setError(null);
                  setInfoMessage(null);
                }}
              >
                Daftar sekarang
              </button>
            </p>
          ) : (
            <p className="muted">
              Sudah punya akun?{' '}
              <button
                type="button"
                className="inline-link"
                onClick={() => {
                  setMode('signin');
                  setError(null);
                  setInfoMessage(null);
                }}
              >
                Masuk
              </button>
            </p>
          )}
        </div>
      </div>
    </Dialog>,
    document.body
  );
}
