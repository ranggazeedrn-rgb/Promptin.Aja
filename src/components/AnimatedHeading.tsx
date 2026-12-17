import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

export interface AnimatedHeadingProps {
  text: string;
  id?: string;
  tabIndex?: number;
  className?: string;
  variant?: 'serif' | 'sans';
  size?: 'hero' | 'section' | 'compact';
  staggerMs?: number;
  initialDelayMs?: number;
  durationMs?: number;
  triggerOnView?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<AnimatedHeadingProps['size']>, string> = {
  hero: 'text-3xl sm:text-4xl md:text-[2.65rem] lg:text-[3.1rem]',
  section: 'text-2xl sm:text-3xl md:text-[2.05rem] lg:text-[2.35rem]',
  compact: 'text-xl sm:text-2xl lg:text-[1.65rem]'
};

interface WordToken {
  word: string;
  chars: Array<{ char: string; index: number }>;
}

function buildWordTokens(text: string): WordToken[] {
  const words = text.split(/\s+/).filter(Boolean);
  let runningIndex = 0;
  return words.map((word) => {
    const chars = Array.from(word).map((char) => {
      const token = { char, index: runningIndex };
      runningIndex += 1;
      return token;
    });
    return { word, chars };
  });
}

export function AnimatedHeading({
  text,
  id,
  tabIndex,
  className = '',
  variant = 'serif',
  size = 'section',
  staggerMs = 20,
  initialDelayMs = 30,
  durationMs = 640,
  triggerOnView = true
}: AnimatedHeadingProps) {
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const [revealed, setRevealed] = useState(!triggerOnView);

  const tokens = useMemo(() => buildWordTokens(text), [text]);

  useEffect(() => {
    if (!triggerOnView) {
      setRevealed(true);
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || typeof IntersectionObserver === 'undefined') {
      setRevealed(true);
      return;
    }

    const el = headingRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96 && rect.bottom > 0) {
      setRevealed(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setRevealed(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -4% 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [text, triggerOnView]);

  const fontClasses =
    variant === 'serif'
      ? 'font-[var(--font-serif)] font-normal'
      : 'font-[var(--font-sans)] font-semibold';

  const baseClasses = [
    fontClasses,
    SIZE_CLASSES[size],
    'leading-[1.08] tracking-[-0.025em] [text-wrap:balance]',
    'text-[#171717] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
    'hover:text-[#4338ca] focus-visible:text-[#4338ca]',
    className
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <h3
      ref={headingRef}
      id={id}
      tabIndex={tabIndex}
      aria-label={text}
      className={baseClasses}
    >
      {tokens.map((wordToken, wordIdx) => (
        <span key={`${wordToken.word}-${wordIdx}`} aria-hidden="true">
          <span className="inline-block whitespace-nowrap">
            {wordToken.chars.map((item) => (
              <span
                key={`${item.index}-${item.char}`}
                className={`animated-letter inline-block will-change-[transform,opacity,filter]${
                  revealed ? ' is-revealed' : ''
                }`}
                style={
                  {
                    '--letter-delay': `${initialDelayMs + item.index * staggerMs}ms`,
                    '--letter-duration': `${durationMs}ms`
                  } as CSSProperties
                }
              >
                {item.char}
              </span>
            ))}
          </span>
          {wordIdx < tokens.length - 1 ? ' ' : null}
        </span>
      ))}
    </h3>
  );
}
