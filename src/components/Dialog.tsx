import { useEffect, useId, useRef, type ReactNode } from 'react';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  eyebrow: string;
  title: string;
  narrow?: boolean;
  wide?: boolean;
  children: ReactNode;
  footer?: ReactNode;
}

export function Dialog({
  open,
  onClose,
  eyebrow,
  title,
  narrow = false,
  wide = false,
  children,
  footer
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;

    if (open) {
      if (typeof dlg.showModal === 'function') {
        if (!dlg.open) {
          try {
            dlg.showModal();
          } catch {
            dlg.setAttribute('open', '');
          }
        }
      } else {
        dlg.setAttribute('open', '');
      }
    } else if (dlg.open) {
      dlg.close();
    } else {
      dlg.removeAttribute('open');
    }
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className={`dialog${narrow ? ' dialog--narrow' : ''}${wide ? ' dialog--wide' : ''}`}
      aria-modal="true"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          onClose();
        }
      }}
    >
      <div className="dialog__panel">
        <div className="dialog__head">
          <div>
            <p className="mono dialog__eyebrow">{eyebrow}</p>
            <h2 className="dialog__title" id={titleId}>
              {title}
            </h2>
          </div>
          <button className="dialog__close" type="button" onClick={onClose}>
            Tutup
          </button>
        </div>
        {children}
        {footer ? <div className="dialog__foot">{footer}</div> : null}
      </div>
    </dialog>
  );
}
