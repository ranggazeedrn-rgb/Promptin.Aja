import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode
} from 'react';

export interface PixelCardProps {
  variant?: 'default' | 'indigo' | 'highlight';
  colors?: string[];
  glowColor?: string;
  gap?: number;
  pixelSize?: number;
  speed?: number;
  shape?: 'square' | 'circle' | 'diamond';
  origin?: 'center' | 'pointer';
  revealDuration?: number;
  spotlight?: number;
  glow?: number;
  opacity?: number;
  fade?: number;
  trigger?: 'hover' | 'click' | 'always';
  clickPulse?: boolean;
  intro?: boolean;
  introDelay?: number;
  theme?: 'light' | 'dark';
  radius?: number;
  className?: string;
  children: ReactNode;
}

interface PixelCell {
  x: number;
  y: number;
  color: string;
  distRatio: number;
  phase: number;
  speedMul: number;
  sizeJitter: number;
}

interface PulseWave {
  x: number;
  y: number;
  startedAt: number;
  duration: number;
}

const DEFAULT_COLORS = ['#4338ca', '#4f46e5', '#6366f1', '#818cf8'];

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function PixelCard({
  variant = 'default',
  colors = DEFAULT_COLORS,
  glowColor = '#6366f1',
  gap = 6,
  pixelSize = 3,
  speed = 40,
  shape = 'square',
  origin = 'pointer',
  revealDuration = 650,
  spotlight = 0.65,
  glow = 0.45,
  opacity = 0.75,
  fade = 0.35,
  trigger = 'hover',
  clickPulse = true,
  intro = true,
  introDelay = 0,
  theme = 'light',
  radius = 24,
  className = '',
  children
}: PixelCardProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cellsRef = useRef<PixelCell[]>([]);
  const rafRef = useRef<number | null>(null);
  const sizeRef = useRef({ w: 0, h: 0, maxRadius: 1 });
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const pulsesRef = useRef<PulseWave[]>([]);
  const lastPointerPulseRef = useRef(0);

  const activeRef = useRef(trigger === 'always');
  const hoveredRef = useRef(trigger === 'always');
  const inViewRef = useRef(false);
  const introPlayedRef = useRef(false);
  const introActiveRef = useRef(false);
  const revealRef = useRef(trigger === 'always' ? 1 : 0.22);
  const lastFrameRef = useRef(0);

  const [isActive, setIsActive] = useState(trigger === 'always');
  const [pulseFlash, setPulseFlash] = useState(false);

  const colorsKey = useMemo(
    () => (colors.length > 0 ? colors : DEFAULT_COLORS).join('|'),
    [colors]
  );

  // Refs for latest visual props so the animation loop never tears down on hover/prop jitter
  const configRef = useRef({
    colors: colors.length > 0 ? colors : DEFAULT_COLORS,
    gap,
    pixelSize,
    speed,
    shape,
    origin,
    revealDuration,
    spotlight,
    opacity,
    fade,
    trigger,
    intro,
    introDelay,
    theme
  });

  useEffect(() => {
    configRef.current = {
      colors: colorsKey ? colorsKey.split('|') : DEFAULT_COLORS,
      gap,
      pixelSize,
      speed,
      shape,
      origin,
      revealDuration,
      spotlight,
      opacity,
      fade,
      trigger,
      intro,
      introDelay,
      theme
    };
  }, [
    colorsKey,
    fade,
    gap,
    intro,
    introDelay,
    opacity,
    origin,
    pixelSize,
    revealDuration,
    shape,
    speed,
    spotlight,
    theme,
    trigger
  ]);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = prefersReducedMotion();
    let introStartTimer: number | null = null;
    let introEndTimer: number | null = null;
    let pulseFlashTimer: number | null = null;
    let disposed = false;

    const rebuildGrid = () => {
      const rect = host.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width || host.clientWidth || 1));
      const h = Math.max(1, Math.round(rect.height || host.clientHeight || 1));
      const dpr = Math.min(2, window.devicePixelRatio || 1);

      sizeRef.current = { w, h, maxRadius: Math.hypot(w, h) || 1 };
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const cfg = configRef.current;
      const step = Math.max(5, Math.round(cfg.pixelSize + cfg.gap));
      const cx = w / 2;
      const cy = h / 2;
      const maxCenterDist = Math.hypot(cx, cy) || 1;
      const palette = cfg.colors.length > 0 ? cfg.colors : DEFAULT_COLORS;
      const cells: PixelCell[] = [];

      const offsetX = ((w % step) / 2) || step / 2;
      const offsetY = ((h % step) / 2) || step / 2;

      for (let y = offsetY; y < h; y += step) {
        for (let x = offsetX; x < w; x += step) {
          const distRatio = Math.hypot(x - cx, y - cy) / maxCenterDist;
          cells.push({
            x,
            y,
            color: palette[Math.floor(Math.random() * palette.length)],
            distRatio,
            phase: Math.random() * Math.PI * 2,
            speedMul: 0.75 + Math.random() * 1.15,
            sizeJitter: 0.86 + Math.random() * 0.28
          });
        }
      }
      cellsRef.current = cells;
    };

    const drawFrame = (now: number) => {
      const { w, h, maxRadius } = sizeRef.current;
      if (w <= 0 || h <= 0) return;

      const cfg = configRef.current;
      const dt = lastFrameRef.current ? Math.min(64, now - lastFrameRef.current) : 16;
      lastFrameRef.current = now;

      ctx.clearRect(0, 0, w, h);

      const isAlways = cfg.trigger === 'always';
      const engaged = isAlways || hoveredRef.current || activeRef.current || introActiveRef.current;
      const restingLevel = reducedMotion ? (isAlways ? 0.65 : 0.34) : isAlways ? 1 : 0.28;
      const targetReveal = engaged ? 1 : restingLevel;

      if (reducedMotion) {
        revealRef.current = engaged ? 0.82 : restingLevel;
      } else {
        const rate = dt / Math.max(140, cfg.revealDuration * (engaged ? 0.38 : 0.65));
        const alphaLerp = Math.min(1, rate * 2.4);
        revealRef.current += (targetReveal - revealRef.current) * alphaLerp;
      }

      // Prune finished click ripple waves
      const livePulses = pulsesRef.current.filter((wave) => now - wave.startedAt < wave.duration);
      pulsesRef.current = livePulses;

      const baseReveal = revealRef.current;
      const ptr = pointerRef.current;
      const originX = cfg.origin === 'pointer' && ptr ? ptr.x : w / 2;
      const originY = cfg.origin === 'pointer' && ptr ? ptr.y : h / 2;
      const originSpread = Math.hypot(w, h) * 0.72 || 1;
      const t = (now * Math.max(8, cfg.speed)) / 10000;
      const ringThickness = Math.max(46, Math.min(110, maxRadius * 0.22));
      const baseAlphaMultiplier = Math.max(0.15, Math.min(1, cfg.opacity));
      const centerFadeStrength = Math.max(0, Math.min(1, cfg.fade));

      for (const cell of cellsRef.current) {
        const distFromOrigin = Math.hypot(cell.x - originX, cell.y - originY) / originSpread;

        // Keep edges vivid while gently softening the very center so text stays crisp
        const centerSoften =
          1 - Math.exp(-Math.pow(cell.distRatio / 0.56, 2)) * centerFadeStrength * 0.72;

        // Shimmer wave per pixel
        const wave = reducedMotion
          ? 0.68 + 0.24 * Math.sin(cell.phase)
          : 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(t * cell.speedMul + cell.phase));

        // Pointer spotlight boost
        let spotBoost = 0;
        if (ptr && (hoveredRef.current || activeRef.current)) {
          const ptrDist = Math.hypot(cell.x - ptr.x, cell.y - ptr.y);
          const spotRadius = Math.max(120, originSpread * 0.58);
          if (ptrDist < spotRadius) {
            const norm = 1 - ptrDist / spotRadius;
            spotBoost = norm * norm * cfg.spotlight;
          }
        }

        // Expanding ripple pulse(s) on click / tap
        let rippleAlpha = 0;
        let rippleScale = 1;
        for (const pulse of livePulses) {
          const progress = (now - pulse.startedAt) / pulse.duration;
          if (progress < 0 || progress > 1) continue;
          const eased = 1 - Math.pow(1 - progress, 2.2);
          const currentRadius = eased * maxRadius * 1.1;
          const cellDist = Math.hypot(cell.x - pulse.x, cell.y - pulse.y);
          const band = 1 - Math.abs(cellDist - currentRadius) / ringThickness;
          if (band > 0) {
            const waveLife = Math.pow(1 - progress, 1.35);
            const contribution = band * band * waveLife;
            if (contribution > rippleAlpha) {
              rippleAlpha = contribution;
              rippleScale = 1 + contribution * 0.55;
            }
          }
        }

        // Spatial reveal gate from center / pointer
        const edgeAccent = Math.max(0, (cell.distRatio - 0.55) / 0.45) * 0.3;
        const gateRaw = baseReveal * 1.45 - distFromOrigin * 0.55 + edgeAccent;
        const gate = Math.max(0.18, Math.min(1, gateRaw));

        const baseLevel = wave * baseAlphaMultiplier * centerSoften * gate;
        const spotLevel = spotBoost * Math.max(0.55, baseAlphaMultiplier) * 0.78;
        const rippleLevel = rippleAlpha * 0.98;
        const alpha = Math.min(0.96, baseLevel + spotLevel + rippleLevel);

        if (alpha <= 0.03) continue;

        const size = cfg.pixelSize * cell.sizeJitter * (rippleScale + spotBoost * 0.18);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = cell.color;

        if (cfg.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(cell.x, cell.y, size / 2, 0, Math.PI * 2);
          ctx.fill();
        } else if (cfg.shape === 'diamond') {
          const half = size * 0.68;
          ctx.beginPath();
          ctx.moveTo(cell.x, cell.y - half);
          ctx.lineTo(cell.x + half, cell.y);
          ctx.lineTo(cell.x, cell.y + half);
          ctx.lineTo(cell.x - half, cell.y);
          ctx.closePath();
          ctx.fill();
        } else {
          const half = size / 2;
          ctx.fillRect(cell.x - half, cell.y - half, size, size);
        }
      }

      ctx.globalAlpha = 1;
    };

    const scheduleIntro = () => {
      const cfg = configRef.current;
      if (!cfg.intro || cfg.trigger === 'always' || introPlayedRef.current || reducedMotion) {
        return;
      }
      introPlayedRef.current = true;
      introStartTimer = window.setTimeout(() => {
        if (disposed) return;
        introActiveRef.current = true;
        setIsActive(true);
        // Send a gentle opening ripple from center so the card visibly greets the user
        const { w, h } = sizeRef.current;
        pulsesRef.current.push({
          x: w / 2,
          y: h / 2,
          startedAt: performance.now(),
          duration: 900
        });
        ensureLoop();

        introEndTimer = window.setTimeout(() => {
          if (disposed) return;
          introActiveRef.current = false;
          if (!hoveredRef.current && !activeRef.current) {
            setIsActive(false);
          }
        }, Math.max(700, cfg.revealDuration + 260));
      }, Math.max(0, cfg.introDelay));
    };

    const stopLoop = () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };

    const ensureLoop = () => {
      if (disposed) return;
      if (reducedMotion) {
        drawFrame(performance.now());
        return;
      }
      if (rafRef.current !== null) return;
      lastFrameRef.current = 0;
      const tick = (now: number) => {
        if (disposed) return;
        drawFrame(now);
        const shouldContinue =
          inViewRef.current ||
          hoveredRef.current ||
          activeRef.current ||
          introActiveRef.current ||
          pulsesRef.current.length > 0;
        if (shouldContinue) {
          rafRef.current = window.requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
        }
      };
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rebuildGrid();
    drawFrame(performance.now());

    // ResizeObserver prevents 0x0 or stretched canvases when fonts/layout settle
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            rebuildGrid();
            drawFrame(performance.now());
          })
        : null;
    ro?.observe(host);

    // IntersectionObserver triggers intro when card enters viewport & saves battery off-screen
    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => {
          const visible = entries.some((entry) => entry.isIntersecting);
          inViewRef.current = visible;
          if (visible) {
            rebuildGrid();
            scheduleIntro();
            ensureLoop();
          } else if (
            !hoveredRef.current &&
            !activeRef.current &&
            !introActiveRef.current &&
            pulsesRef.current.length === 0
          ) {
            stopLoop();
          }
        },
        { threshold: 0.12, rootMargin: '60px 0px' }
      );
      io.observe(host);
    } else {
      inViewRef.current = true;
      scheduleIntro();
      ensureLoop();
    }

    // Expose a minimal imperative hook via the host DOM element so pointer handlers can kick the loop
    const kickHost = host as HTMLDivElement & {
      __pixelCardKick?: () => void;
      __pixelCardFlash?: () => void;
    };
    kickHost.__pixelCardKick = () => {
      ensureLoop();
    };
    kickHost.__pixelCardFlash = () => {
      setPulseFlash(true);
      if (pulseFlashTimer !== null) window.clearTimeout(pulseFlashTimer);
      pulseFlashTimer = window.setTimeout(() => {
        if (!disposed) setPulseFlash(false);
      }, 420);
    };

    return () => {
      disposed = true;
      stopLoop();
      if (introStartTimer !== null) window.clearTimeout(introStartTimer);
      if (introEndTimer !== null) window.clearTimeout(introEndTimer);
      if (pulseFlashTimer !== null) window.clearTimeout(pulseFlashTimer);
      ro?.disconnect();
      io?.disconnect();
      delete kickHost.__pixelCardKick;
      delete kickHost.__pixelCardFlash;
    };
  }, [colorsKey, gap, pixelSize, shape]);

  const kickLoop = () => {
    const kickHost = hostRef.current as
      | (HTMLDivElement & { __pixelCardKick?: () => void; __pixelCardFlash?: () => void })
      | null;
    kickHost?.__pixelCardKick?.();
  };

  const flashGlow = () => {
    const kickHost = hostRef.current as
      | (HTMLDivElement & { __pixelCardFlash?: () => void })
      | null;
    kickHost?.__pixelCardFlash?.();
  };

  const syncGlowOrigin = (x: number, y: number) => {
    const host = hostRef.current;
    if (!host) return;
    host.style.setProperty('--pixel-glow-x', `${Math.round(x)}px`);
    host.style.setProperty('--pixel-glow-y', `${Math.round(y)}px`);
  };

  const getLocalCoords = (clientX: number, clientY: number) => {
    const rect = hostRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  const emitPulse = (x: number, y: number) => {
    if (!clickPulse) return;
    syncGlowOrigin(x, y);
    const now = performance.now();
    const list = pulsesRef.current;
    list.push({ x, y, startedAt: now, duration: 920 });
    if (list.length > 5) {
      list.splice(0, list.length - 5);
    }
    flashGlow();
    kickLoop();
  };

  const handlePointerEnter = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return;
    const coords = getLocalCoords(event.clientX, event.clientY);
    if (coords) {
      pointerRef.current = coords;
      syncGlowOrigin(coords.x, coords.y);
    }
    if (trigger === 'hover') {
      hoveredRef.current = true;
      activeRef.current = true;
      setIsActive(true);
      kickLoop();
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const coords = getLocalCoords(event.clientX, event.clientY);
    if (coords) {
      pointerRef.current = coords;
      syncGlowOrigin(coords.x, coords.y);
    }
    if (trigger === 'hover' && event.pointerType !== 'touch') {
      if (!hoveredRef.current) {
        hoveredRef.current = true;
        activeRef.current = true;
        setIsActive(true);
      }
      kickLoop();
    }
  };

  const handlePointerLeave = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return;
    if (trigger === 'hover') {
      hoveredRef.current = false;
      activeRef.current = false;
      pointerRef.current = null;
      if (!introActiveRef.current) {
        setIsActive(false);
      }
      kickLoop();
    }
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const coords = getLocalCoords(event.clientX, event.clientY);
    if (!coords) return;
    pointerRef.current = coords;
    lastPointerPulseRef.current = performance.now();
    emitPulse(coords.x, coords.y);
  };

  const handleClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const rect = hostRef.current?.getBoundingClientRect();
    const coords = rect
      ? event.detail === 0
        ? { x: rect.width / 2, y: rect.height / 2 }
        : { x: event.clientX - rect.left, y: event.clientY - rect.top }
      : null;

    if (coords) pointerRef.current = coords;

    if (trigger === 'click') {
      const next = !activeRef.current;
      activeRef.current = next;
      hoveredRef.current = next;
      setIsActive(next);
      kickLoop();
    }

    // Avoid doubling the ripple when onPointerDown already fired for this tap/click
    const now = performance.now();
    if (clickPulse && coords && now - lastPointerPulseRef.current > 350) {
      emitPulse(coords.x, coords.y);
    }
  };

  const glowIntensity = isActive || pulseFlash
    ? Math.min(0.65, glow * (pulseFlash ? 1.15 : 0.85))
    : Math.max(0.08, glow * 0.24);

  return (
    <div
      ref={hostRef}
      className={`pixel-card pixel-card--${variant} pixel-card--${theme}${
        isActive ? ' is-active' : ''
      }${pulseFlash ? ' is-pulsing' : ''}${className ? ` ${className}` : ''}`}
      style={
        {
          borderRadius: `${radius}px`,
          '--pixel-glow-color': glowColor,
          '--pixel-glow-opacity': String(glowIntensity)
        } as CSSProperties
      }
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
    >
      <canvas ref={canvasRef} className="pixel-card__canvas" aria-hidden="true" />
      <div className="pixel-card__glow" aria-hidden="true" />
      <div className="pixel-card__content">{children}</div>
    </div>
  );
}
