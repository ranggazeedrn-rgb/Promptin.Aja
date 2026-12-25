import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent
} from 'react';

export interface RubberSegmentOption<T extends string = string> {
  value: T;
  label: string;
}

export interface RubberSegmentProps<T extends string = string> {
  options: ReadonlyArray<RubberSegmentOption<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  trackColor?: string;
  thumbColor?: string;
  activeTextColor?: string;
  textColor?: string;
  size?: 'sm' | 'md';
  radius?: number;
  inset?: number;
  draggable?: boolean;
  className?: string;
}

export function RubberSegment<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel,
  trackColor = '#f3f2ef',
  thumbColor = '#171717',
  activeTextColor = '#ffffff',
  textColor = '#525252',
  size = 'md',
  radius = 13,
  inset = 4,
  draggable = true,
  className = ''
}: RubberSegmentProps<T>) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const dragRef = useRef<{ active: boolean; startX: number; moved: boolean }>({
    active: false,
    startX: 0,
    moved: false
  });
  const [dragging, setDragging] = useState(false);
  const [thumbRect, setThumbRect] = useState<{ left: number; width: number }>({
    left: inset,
    width: 0
  });

  const activeIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value)
  );

  const measure = useCallback(() => {
    const track = trackRef.current;
    const btn = btnRefs.current[activeIndex];
    if (!track || !btn) return;
    setThumbRect({
      left: btn.offsetLeft,
      width: btn.offsetWidth
    });
  }, [activeIndex]);

  useLayoutEffect(() => {
    measure();
  }, [measure, options.length]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(track);
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [measure]);

  const selectIndexByClientX = useCallback(
    (clientX: number) => {
      for (let i = 0; i < btnRefs.current.length; i++) {
        const el = btnRefs.current[i];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (clientX >= rect.left && clientX <= rect.right) {
          const opt = options[i];
          if (opt && opt.value !== value) {
            onChange(opt.value);
          }
          break;
        }
      }
    },
    [onChange, options, value]
  );

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggable) return;
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    dragRef.current = { active: true, startX: event.clientX, moved: false };
    setDragging(false);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggable || !dragRef.current.active) return;
    if (Math.abs(event.clientX - dragRef.current.startX) > 8) {
      dragRef.current.moved = true;
      if (!dragging) setDragging(true);
      selectIndexByClientX(event.clientX);
    }
  };

  const handlePointerEnd = () => {
    dragRef.current.active = false;
    setDragging(false);
  };

  const thumbRadius = Math.max(6, radius - Math.max(2, inset - 1));

  return (
    <div
      ref={trackRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`rubber-segment rubber-segment--${size}${dragging ? ' is-dragging' : ''}${
        className ? ` ${className}` : ''
      }`}
      style={
        {
          backgroundColor: trackColor,
          borderRadius: `${radius}px`,
          padding: `${inset}px`,
          '--rs-thumb-color': thumbColor,
          '--rs-active-text': activeTextColor,
          '--rs-text': textColor
        } as CSSProperties
      }
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
    >
      {thumbRect.width > 0 ? (
        <span
          className="rubber-segment__thumb"
          aria-hidden="true"
          style={{
            width: `${thumbRect.width}px`,
            height: `calc(100% - ${inset * 2}px)`,
            top: `${inset}px`,
            transform: `translate3d(${thumbRect.left}px, 0, 0)`,
            borderRadius: `${thumbRadius}px`
          }}
        />
      ) : null}

      {options.map((opt, idx) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              btnRefs.current[idx] = el;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            className={`rubber-segment__btn${selected ? ' is-active' : ''}`}
            onClick={() => onChange(opt.value)}
          >
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
