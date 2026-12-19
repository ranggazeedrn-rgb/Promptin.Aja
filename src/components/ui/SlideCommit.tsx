import { Check, ChevronRight } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent
} from 'react';

export interface SlideCommitProps {
  label: string;
  committedLabel?: string;
  onCommit: () => void | Promise<void>;
  disabled?: boolean;
  variant?: 'default' | 'danger';
  className?: string;
}

const COMMIT_THRESHOLD = 0.86;
const HANDLE_SIZE = 40;
const TRACK_PADDING = 4;

export function SlideCommit({
  label,
  committedLabel = 'Terkonfirmasi',
  onCommit,
  disabled = false,
  variant = 'default',
  className = ''
}: SlideCommitProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const startXRef = useRef(0);
  const maxOffsetRef = useRef(0);
  const offsetRef = useRef(0);

  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [committed, setCommitted] = useState(false);
  const [committing, setCommitting] = useState(false);

  const getMaxOffset = useCallback(() => {
    const width = trackRef.current?.clientWidth ?? 260;
    return Math.max(1, width - HANDLE_SIZE - TRACK_PADDING * 2);
  }, []);

  const triggerCommit = useCallback(async () => {
    if (disabled || committed || committing) return;
    const maxOffset = getMaxOffset();
    offsetRef.current = maxOffset;
    setOffset(maxOffset);
    setCommitting(true);
    try {
      await onCommit();
      setCommitted(true);
    } catch {
      offsetRef.current = 0;
      setOffset(0);
      setCommitted(false);
    } finally {
      setCommitting(false);
    }
  }, [committed, committing, disabled, getMaxOffset, onCommit]);

  useEffect(() => {
    if (!disabled) return;
    draggingRef.current = false;
    setDragging(false);
  }, [disabled]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (disabled || committed || committing) return;
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    draggingRef.current = true;
    setDragging(true);
    startXRef.current = event.clientX - offsetRef.current;
    maxOffsetRef.current = getMaxOffset();
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!draggingRef.current) return;
    const next = Math.max(0, Math.min(maxOffsetRef.current, event.clientX - startXRef.current));
    offsetRef.current = next;
    setOffset(next);
  };

  const finishDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setDragging(false);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore if capture was already released
    }
    const progress = offsetRef.current / Math.max(1, maxOffsetRef.current);
    if (progress >= COMMIT_THRESHOLD) {
      void triggerCommit();
    } else {
      offsetRef.current = 0;
      setOffset(0);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || committed || committing) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      void triggerCommit();
    }
  };

  const maxForStyle = trackRef.current ? getMaxOffset() : 200;
  const progress = Math.max(0, Math.min(1, offset / Math.max(1, maxForStyle)));
  const displayLabel = committed ? committedLabel : label;

  return (
    <div
      ref={trackRef}
      className={`slide-commit${variant === 'danger' ? ' is-danger' : ''}${
        committed ? ' is-committed' : ''
      }${disabled ? ' is-disabled' : ''}${className ? ` ${className}` : ''}`}
      data-progress={progress.toFixed(2)}
    >
      <div
        className={`slide-commit__fill${dragging ? ' is-dragging' : ''}`}
        style={{ width: `${Math.min(100, progress * 100 + (committed ? 100 : 12))}%` }}
        aria-hidden="true"
      />
      <span
        className="slide-commit__label"
        style={{ opacity: committed ? 1 : Math.max(0.25, 1 - progress * 1.1) }}
        aria-hidden="true"
      >
        {displayLabel}
      </span>
      <button
        type="button"
        role="slider"
        aria-label={displayLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
        disabled={disabled || committing || committed}
        className={`slide-commit__handle${dragging ? ' is-dragging' : ''}`}
        style={{ transform: `translate3d(${offset}px, 0, 0)` }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onKeyDown={handleKeyDown}
      >
        {committed ? (
          <Check size={18} strokeWidth={2.5} aria-hidden="true" />
        ) : (
          <ChevronRight size={18} strokeWidth={2.3} aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
