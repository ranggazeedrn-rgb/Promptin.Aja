import { Check, XCircle } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode
} from 'react';

export type ToastVariant = 'success' | 'error';

interface ToastContextValue {
  showToast: (message: string, variant?: ToastVariant) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

function inferToastVariant(message: string): ToastVariant {
  if (/^(gagal|tidak |error|uji koneksi gagal|timeout)/i.test(message.trim())) {
    return 'error';
  }
  if (/\b(gagal|timeout)\b/i.test(message)) {
    return 'error';
  }
  return 'success';
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState('');
  const [variant, setVariant] = useState<ToastVariant>('success');
  const [visible, setVisible] = useState(false);
  const timerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, explicitVariant?: ToastVariant) => {
    setMessage(text);
    setVariant(explicitVariant ?? inferToastVariant(text));
    setVisible(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setVisible(false);
    }, 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        className={`toast${variant === 'error' ? ' toast--error' : ' toast--success'}${
          visible ? ' is-visible' : ''
        }`}
        id="toast"
        role={variant === 'error' ? 'alert' : 'status'}
        aria-live="polite"
        aria-atomic="true"
      >
        {variant === 'error' ? (
          <XCircle
            size={15}
            strokeWidth={2.2}
            className="toast__icon toast__icon--error"
            aria-hidden="true"
          />
        ) : (
          <Check
            size={14}
            strokeWidth={2.4}
            className="toast__icon toast__icon--success"
            aria-hidden="true"
          />
        )}
        <span>{message}</span>
      </div>
    </ToastContext.Provider>
  );
}

export function useOptionalToast(): ToastContextValue | null {
  return useContext(ToastContext);
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
