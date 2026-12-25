import { Check, Copy, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatAttachmentDetailMeta } from '../../lib/pasted-text';
import { copyText } from '../../lib/clipboard';
import type { PastedTextAttachment } from '../../types';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(', ');

function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true'
  );
}

interface PastedTextPreviewModalProps {
  attachment: PastedTextAttachment | null;
  onClose: () => void;
  onCopyToast?: (message: string) => void;
}

export function PastedTextPreviewModal({
  attachment,
  onClose,
  onCopyToast
}: PastedTextPreviewModalProps) {
  const [copied, setCopied] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const isOpen = Boolean(attachment);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    setCopied(false);
  }, [attachment?.id]);

  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeBtnRef.current?.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key === 'Tab') {
        const focusables = getFocusableElements(dialogRef.current);
        if (focusables.length === 0) {
          event.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (event.shiftKey) {
          if (
            !(active instanceof HTMLElement) ||
            !dialogRef.current?.contains(active) ||
            active === first
          ) {
            event.preventDefault();
            last?.focus();
          }
        } else if (
          !(active instanceof HTMLElement) ||
          !dialogRef.current?.contains(active) ||
          active === last
        ) {
          event.preventDefault();
          first?.focus();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected) {
        prev.focus({ preventScroll: true });
      }
    };
  }, [isOpen]);

  if (!attachment || typeof document === 'undefined') return null;

  const handleCopy = () => {
    copyText(attachment.content)
      .then(() => {
        setCopied(true);
        onCopyToast?.('Teks lampiran disalin ke papan klip.');
        window.setTimeout(() => setCopied(false), 1800);
      })
      .catch(() => {
        onCopyToast?.('Gagal menyalin otomatis. Pilih teks lalu salin manual.');
      });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pasted-preview-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="w-full sm:max-w-2xl max-h-[86dvh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-[#ffffff] border border-neutral-200/90 shadow-2xl overflow-hidden text-[#171717]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 py-3.5 sm:px-5 sm:py-4 border-b border-neutral-200/80 bg-[#fcfbf9]">
          <div className="min-w-0 flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-indigo-50 border border-[#4338ca]/25 text-[#4338ca] font-mono text-[11px] font-semibold tracking-wider shrink-0">
              TXT
            </span>
            <div className="min-w-0">
              <h2
                id="pasted-preview-title"
                className="text-sm sm:text-base font-semibold text-[#171717] truncate"
              >
                {attachment.title}
              </h2>
              <p className="font-mono text-[11px] text-[#666666] truncate">
                {formatAttachmentDetailMeta(attachment)}
              </p>
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-neutral-200 bg-white text-[#525252] hover:text-[#171717] hover:border-neutral-300 transition shrink-0"
            aria-label="Tutup pratinjau teks"
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {/* Full Text Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 sm:px-5 sm:py-4 bg-[#fcfbf9]">
          <pre className="m-0 font-mono text-xs sm:text-[13px] leading-relaxed text-[#262626] whitespace-pre-wrap break-words bg-white border border-neutral-200/80 rounded-xl p-3.5 sm:p-4 select-text">
            {attachment.content}
          </pre>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2 px-4 py-3 sm:px-5 border-t border-neutral-200/80 bg-white pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:pb-3">
          <button
            type="button"
            className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-xl border text-xs font-semibold transition ${
              copied
                ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                : 'border-neutral-200 bg-[#f5f4f0] text-[#171717] hover:border-[#4338ca]/40 hover:bg-indigo-50 hover:text-[#4338ca]'
            }`}
            onClick={handleCopy}
          >
            {copied ? (
              <>
                <Check size={14} aria-hidden="true" />
                <span>Tersalin</span>
              </>
            ) : (
              <>
                <Copy size={14} aria-hidden="true" />
                <span>Salin</span>
              </>
            )}
          </button>
          <button
            type="button"
            className="inline-flex items-center justify-center min-h-[40px] px-4 rounded-xl bg-[#171717] text-white text-xs font-semibold hover:bg-[#333333] transition"
            onClick={onClose}
          >
            Tutup
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
