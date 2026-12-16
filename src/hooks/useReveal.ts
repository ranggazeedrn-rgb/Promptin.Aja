import { useEffect, type DependencyList, type RefObject } from 'react';

export function useReveal(
  containerRef: RefObject<HTMLElement | null>,
  deps: DependencyList = [],
  options: { instant?: boolean } = {}
): void {
  const instant = Boolean(options.instant);

  useEffect(() => {
    const scope = containerRef.current;
    if (!scope) return;

    const items = Array.from(scope.querySelectorAll<HTMLElement>('[data-reveal], .line-draw'));
    if (!items.length) return;

    if (instant) {
      document.documentElement.classList.add('reveal-instant');
      for (const el of items) el.classList.add('is-visible');
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          document.documentElement.classList.remove('reveal-instant');
        });
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        window.cancelAnimationFrame(raf2);
      };
    }

    const reduce =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !('IntersectionObserver' in window)) {
      for (const el of items) el.classList.add('is-visible');
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.02, rootMargin: '0px 0px -2% 0px' }
    );

    for (const el of items) {
      if (!el.classList.contains('is-visible')) {
        observer.observe(el);
      }
    }

    const fallbackTimer = window.setTimeout(() => {
      const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
      for (const el of items) {
        if (!el.classList.contains('is-visible')) {
          const rect = el.getBoundingClientRect();
          if (rect.top < viewportHeight * 1.15 && rect.bottom > -viewportHeight * 0.1) {
            el.classList.add('is-visible');
            observer.unobserve(el);
          }
        }
      }
    }, 700);

    return () => {
      observer.disconnect();
      window.clearTimeout(fallbackTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
