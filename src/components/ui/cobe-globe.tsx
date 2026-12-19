import createGlobe, { type Arc, type Globe as CobeGlobeInstance, type Marker } from 'cobe';
import { useEffect, useRef } from 'react';

export interface GlobeMarker {
  id: string;
  location: [number, number];
  label?: string;
  size?: number;
  color?: [number, number, number];
}

export interface GlobeArc {
  id: string;
  from: [number, number];
  to: [number, number];
  label?: string;
  color?: [number, number, number];
}

export interface GlobeProps {
  markers?: GlobeMarker[];
  arcs?: GlobeArc[];
  className?: string;
  ariaLabel?: string;
  markerColor?: [number, number, number];
  baseColor?: [number, number, number];
  arcColor?: [number, number, number];
  glowColor?: [number, number, number];
  dark?: number;
  mapBrightness?: number;
  markerSize?: number;
  markerElevation?: number;
  opacity?: number;
  initialPhi?: number;
  initialTheta?: number;
  speed?: number;
  diffuse?: number;
  mapSamples?: number;
  arcWidth?: number;
  arcHeight?: number;
  scale?: number;
  showLabels?: boolean;
  interactive?: boolean;
  showAura?: boolean;
}

const DEFAULT_MARKER_COLOR: [number, number, number] = [0.26, 0.22, 0.79]; // Indigo #4338ca
const DEFAULT_ARC_COLOR: [number, number, number] = [0.39, 0.4, 0.95]; // Periwinkle #6366f1
const DEFAULT_BASE_COLOR: [number, number, number] = [1, 1, 1];
const DEFAULT_GLOW_COLOR: [number, number, number] = [0.93, 0.92, 0.98]; // Soft lavender aura

const GLOBE_RADIUS = 0.8;
const EMPTY_MARKERS: GlobeMarker[] = [];
const EMPTY_ARCS: GlobeArc[] = [];

function latLngToVector([lat, lng]: [number, number]): [number, number, number] {
  const phi = (lat * Math.PI) / 180;
  const theta = (lng * Math.PI) / 180 - Math.PI;
  const cosPhi = Math.cos(phi);
  return [-cosPhi * Math.cos(theta), Math.sin(phi), cosPhi * Math.sin(theta)];
}

function projectPoint(
  vec: [number, number, number],
  phi: number,
  theta: number,
  scale: number,
  radiusScale = 1
): { x: number; y: number; visible: boolean } {
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const rx = cosPhi * vec[0] + sinPhi * vec[2];
  const ry = vec[1];
  const rz = cosPhi * vec[2] - sinPhi * vec[0];

  const cosTheta = Math.cos(theta);
  const sinTheta = Math.sin(theta);
  const r = GLOBE_RADIUS * radiusScale;

  const x = rx * r;
  const y = ry * r;
  const z = rz * r;

  const projectedY = cosTheta * y - sinTheta * z;
  const depth = sinTheta * y + cosTheta * z;
  const zoom = scale;

  return {
    x: (x * zoom + 1) / 2,
    y: (-projectedY * zoom + 1) / 2,
    visible: depth >= 0.08
  };
}

function clampTheta(value: number): number {
  return Math.max(-0.55, Math.min(0.75, value));
}

export function Globe({
  markers = EMPTY_MARKERS,
  arcs = EMPTY_ARCS,
  className = '',
  ariaLabel = 'Ilustrasi globe konektivitas Promptin.Aja',
  markerColor = DEFAULT_MARKER_COLOR,
  baseColor = DEFAULT_BASE_COLOR,
  arcColor = DEFAULT_ARC_COLOR,
  glowColor = DEFAULT_GLOW_COLOR,
  dark = 0,
  mapBrightness = 9,
  markerSize = 0.055,
  markerElevation = 0.025,
  opacity = 0.85,
  initialPhi = 2.52,
  initialTheta = 0.16,
  speed = 0.0024,
  diffuse = 1.15,
  mapSamples = 16000,
  arcWidth = 0.55,
  arcHeight = 0.24,
  scale = 1,
  showLabels = true,
  interactive = true,
  showAura = true
}: GlobeProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const markerLabelRefs = useRef<Map<string, HTMLSpanElement>>(new Map());
  const arcLabelRefs = useRef<Map<string, HTMLSpanElement>>(new Map());

  const phiRef = useRef(initialPhi);
  const thetaRef = useRef(initialTheta);
  const velPhiRef = useRef(0);
  const velThetaRef = useRef(0);
  const draggingRef = useRef(false);
  const touchDecidedRef = useRef<'none' | 'spin' | 'scroll'>('none');
  const activePointerIdRef = useRef<number | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pointerLastRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const markersRef = useRef(markers);
  const arcsRef = useRef(arcs);

  markersRef.current = markers;
  arcsRef.current = arcs;

  // Guard against older browsers lacking CSS Anchor Positioning by always using
  // our container-relative projected coordinates rather than bare position-anchor rules.
  const canUseOverlayLabels =
    showLabels &&
    (markers.some((m) => Boolean(m.label)) || arcs.some((a) => Boolean(a.label)));

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const getSize = () => {
      const rect = container.getBoundingClientRect();
      const side = Math.max(180, Math.round(rect.width || 320));
      return { width: side, height: side };
    };

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const initialSize = getSize();

    const cobeMarkers: Marker[] = markers.map((m) => ({
      id: m.id,
      location: m.location,
      size: m.size ?? markerSize,
      ...(m.color ? { color: m.color } : {})
    }));

    const cobeArcs: Arc[] = arcs.map((a) => ({
      id: a.id,
      from: a.from,
      to: a.to,
      ...(a.color ? { color: a.color } : {})
    }));

    let globe: CobeGlobeInstance | null = null;
    try {
      globe = createGlobe(canvas, {
        devicePixelRatio: dpr,
        width: initialSize.width,
        height: initialSize.height,
        phi: phiRef.current,
        theta: thetaRef.current,
        dark,
        diffuse,
        scale,
        mapSamples,
        mapBrightness,
        baseColor,
        markerColor,
        glowColor,
        arcColor,
        arcWidth,
        arcHeight,
        markerElevation,
        opacity,
        markers: cobeMarkers,
        arcs: cobeArcs
      });
    } catch {
      // Gracefully skip WebGL rendering in unsupported environments
      return;
    }

    const updateLabelPositions = () => {
      const phi = phiRef.current;
      const theta = thetaRef.current;

      for (const marker of markersRef.current) {
        if (!marker.label) continue;
        const el = markerLabelRefs.current.get(marker.id);
        if (!el) continue;
        const vec = latLngToVector(marker.location);
        const pt = projectPoint(vec, phi, theta, scale, 1 + markerElevation * 0.8);
        el.style.left = `${(pt.x * 100).toFixed(2)}%`;
        el.style.top = `${(pt.y * 100).toFixed(2)}%`;
        el.style.opacity = pt.visible ? '1' : '0';
        el.style.transform = pt.visible
          ? 'translate(-50%, -132%) scale(1)'
          : 'translate(-50%, -120%) scale(0.92)';
      }

      for (const arc of arcsRef.current) {
        if (!arc.label) continue;
        const el = arcLabelRefs.current.get(arc.id);
        if (!el) continue;
        const fromVec = latLngToVector(arc.from);
        const toVec = latLngToVector(arc.to);
        const mid: [number, number, number] = [
          fromVec[0] + toVec[0],
          fromVec[1] + toVec[1],
          fromVec[2] + toVec[2]
        ];
        const mag = Math.hypot(mid[0], mid[1], mid[2]);
        if (mag < 0.001) continue;
        const arcLift = 1 + arcHeight * 0.65;
        const normMid: [number, number, number] = [mid[0] / mag, mid[1] / mag, mid[2] / mag];
        const pt = projectPoint(normMid, phi, theta, scale, arcLift);
        el.style.left = `${(pt.x * 100).toFixed(2)}%`;
        el.style.top = `${(pt.y * 100).toFixed(2)}%`;
        el.style.opacity = pt.visible ? '0.92' : '0';
        el.style.transform = pt.visible
          ? 'translate(-50%, -50%) scale(1)'
          : 'translate(-50%, -50%) scale(0.92)';
      }
    };

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || !globe) return;
      const side = Math.max(180, Math.round(entry.contentRect.width));
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      globe.update({
        width: side,
        height: side,
        devicePixelRatio: nextDpr
      });
    });
    resizeObserver.observe(container);

    let rafId = 0;
    const tick = () => {
      if (!draggingRef.current) {
        phiRef.current += speed + velPhiRef.current;
        thetaRef.current = clampTheta(thetaRef.current + velThetaRef.current);
        velPhiRef.current *= 0.94;
        velThetaRef.current *= 0.92;
        if (Math.abs(velPhiRef.current) < 0.00005) velPhiRef.current = 0;
        if (Math.abs(velThetaRef.current) < 0.00005) velThetaRef.current = 0;
      }

      globe?.update({
        phi: phiRef.current,
        theta: thetaRef.current
      });
      if (showLabels) {
        updateLabelPositions();
      }
      rafId = window.requestAnimationFrame(tick);
    };
    if (showLabels) {
      updateLabelPositions();
    }
    rafId = window.requestAnimationFrame(tick);

    const onPointerDown = (event: PointerEvent) => {
      activePointerIdRef.current = event.pointerId;
      pointerStartRef.current = { x: event.clientX, y: event.clientY };
      pointerLastRef.current = { x: event.clientX, y: event.clientY };
      velPhiRef.current = 0;
      velThetaRef.current = 0;

      if (event.pointerType === 'mouse') {
        draggingRef.current = true;
        touchDecidedRef.current = 'spin';
        container.classList.add('is-dragging');
        try {
          canvas.setPointerCapture(event.pointerId);
        } catch {
          // Ignore unsupported capture errors
        }
      } else {
        draggingRef.current = false;
        touchDecidedRef.current = 'none';
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      if (activePointerIdRef.current !== event.pointerId) return;

      if (event.pointerType !== 'mouse' && touchDecidedRef.current === 'none') {
        const totalDx = Math.abs(event.clientX - pointerStartRef.current.x);
        const totalDy = Math.abs(event.clientY - pointerStartRef.current.y);
        if (totalDx < 6 && totalDy < 6) return;
        if (totalDy > totalDx) {
          // Let browser handle vertical page scroll smoothly
          touchDecidedRef.current = 'scroll';
          activePointerIdRef.current = null;
          return;
        }
        touchDecidedRef.current = 'spin';
        draggingRef.current = true;
        container.classList.add('is-dragging');
      }

      if (!draggingRef.current) return;

      const dx = event.clientX - pointerLastRef.current.x;
      const dy = event.clientY - pointerLastRef.current.y;
      pointerLastRef.current = { x: event.clientX, y: event.clientY };

      const nextPhi = dx * 0.0075;
      const nextTheta = dy * 0.0045;
      phiRef.current += nextPhi;
      thetaRef.current = clampTheta(thetaRef.current + nextTheta);
      velPhiRef.current = nextPhi * 0.65;
      velThetaRef.current = nextTheta * 0.55;
    };

    const endDrag = (event: PointerEvent) => {
      if (activePointerIdRef.current !== event.pointerId) return;
      draggingRef.current = false;
      touchDecidedRef.current = 'none';
      activePointerIdRef.current = null;
      container.classList.remove('is-dragging');
      try {
        if (canvas.hasPointerCapture(event.pointerId)) {
          canvas.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore capture release errors
      }
    };

    if (interactive) {
      canvas.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('pointerup', endDrag);
      window.addEventListener('pointercancel', endDrag);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      if (interactive) {
        canvas.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', endDrag);
        window.removeEventListener('pointercancel', endDrag);
      }
      container.classList.remove('is-dragging');
      globe?.destroy();
    };
  }, [
    arcColor,
    arcHeight,
    arcWidth,
    arcs,
    baseColor,
    dark,
    diffuse,
    glowColor,
    interactive,
    mapBrightness,
    mapSamples,
    markerColor,
    markerElevation,
    markerSize,
    markers,
    opacity,
    scale,
    showLabels,
    speed
  ]);

  return (
    <div
      ref={containerRef}
      className={`cobe-globe${interactive ? '' : ' cobe-globe--ambient'}${className ? ` ${className}` : ''}`}
      role="img"
      aria-label={ariaLabel}
    >
      {showAura ? <div className="cobe-globe__aura" aria-hidden="true" /> : null}
      <canvas ref={canvasRef} className="cobe-globe__canvas" />

      {canUseOverlayLabels ? (
        <div className="cobe-globe__labels" aria-hidden="true">
          {markers
            .filter((marker) => Boolean(marker.label))
            .map((marker) => (
              <span
                key={`marker-${marker.id}`}
                ref={(node) => {
                  if (node) {
                    markerLabelRefs.current.set(marker.id, node);
                  } else {
                    markerLabelRefs.current.delete(marker.id);
                  }
                }}
                className="cobe-globe__label cobe-globe__label--marker"
              >
                <span className="cobe-globe__label-dot" />
                {marker.label}
              </span>
            ))}

          {arcs
            .filter((arc) => Boolean(arc.label))
            .map((arc) => (
              <span
                key={`arc-${arc.id}`}
                ref={(node) => {
                  if (node) {
                    arcLabelRefs.current.set(arc.id, node);
                  } else {
                    arcLabelRefs.current.delete(arc.id);
                  }
                }}
                className="cobe-globe__label cobe-globe__label--arc"
              >
                {arc.label}
              </span>
            ))}
        </div>
      ) : null}
    </div>
  );
}
