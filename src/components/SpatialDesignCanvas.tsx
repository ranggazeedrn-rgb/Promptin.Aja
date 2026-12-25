import {
  ArrowLeft,
  ChevronDown,
  Copy,
  Download,
  Hand,
  Maximize2,
  Minus,
  MousePointerClick,
  Palette,
  Plus,
  Send,
  Sparkles
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent
} from 'react';
import { createPortal } from 'react-dom';
import { DESIGN_STYLE_PRESETS, type DesignPresetMeta } from '../lib/export-builders';
import { truncate } from '../lib/formatters';
import { LatticeLoader } from './ui/LatticeLoader';
import {
  ARTBOARD_SPECS,
  clampCanvasZoom,
  computeFitCamera,
  extractTokensFromCanvas,
  extractUxSummaryFromPrd,
  getDefaultArtboardPositions,
  MAX_CANVAS_ZOOM,
  MIN_CANVAS_ZOOM,
  type ArtboardId,
  type ArtboardPositions,
  type CameraState
} from '../lib/spatial-canvas';
import type { DesignStylePreset, PrdDocument, PrdSection } from '../types';

interface SpatialDesignCanvasProps {
  open: boolean;
  onClose: () => void;
  prd: PrdDocument;
  sections: PrdSection[];
  presetId: DesignStylePreset | null;
  onSelectPreset: (preset: DesignStylePreset | null) => void;
  direction: string;
  designMd: string;
  canvasHtml: string;
  canvasRevision: string;
  onChangeRevision: (value: string) => void;
  canvasLoading: boolean;
  canvasError: string | null;
  onGenerate: (event?: FormEvent) => void;
  onCopyDesignMd: () => void;
  onDownloadDesignMd: () => void;
  onCopyHtml: () => void;
  onDownloadHtml: () => void;
}

const LIVE_STAGES = [
  'Menyusun token desain…',
  'Merancang layar Desktop…',
  'Merancang layar Mobile…',
  'Menyelaraskan alur & catatan UX…'
] as const;

export function SpatialDesignCanvas({
  open,
  onClose,
  prd,
  sections,
  presetId,
  onSelectPreset,
  direction,
  designMd,
  canvasHtml,
  canvasRevision,
  onChangeRevision,
  canvasLoading,
  canvasError,
  onGenerate,
  onCopyDesignMd,
  onDownloadDesignMd,
  onCopyHtml,
  onDownloadHtml
}: SpatialDesignCanvasProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [positions, setPositions] = useState<ArtboardPositions>(getDefaultArtboardPositions);
  const [camera, setCamera] = useState<CameraState>({ x: 40, y: 90, zoom: 0.5 });
  const [topArtboardId, setTopArtboardId] = useState<ArtboardId>('desktop');

  const [isPanning, setIsPanning] = useState(false);
  const [draggingId, setDraggingId] = useState<ArtboardId | null>(null);
  const [interactiveFrames, setInteractiveFrames] = useState<Record<'desktop' | 'mobile', boolean>>({
    desktop: false,
    mobile: false
  });

  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [styleMenuOpen, setStyleMenuOpen] = useState(false);
  const [exportPos, setExportPos] = useState<{ top: number; right: number }>({ top: 64, right: 16 });
  const [stylePos, setStylePos] = useState<{ bottom: number; left: number }>({ bottom: 84, left: 16 });
  const exportBtnRef = useRef<HTMLButtonElement | null>(null);
  const styleBtnRef = useRef<HTMLButtonElement | null>(null);

  // Staged live reveal progress (1..4 frames revealed sequentially during/after generation)
  const [stageIdx, setStageIdx] = useState(0);
  const [revealedCount, setRevealedCount] = useState(4);
  const prevLoadingRef = useRef(false);
  const [canvasPulse, setCanvasPulse] = useState<'updating' | 'updating-alt' | null>(null);
  const prevCanvasHtmlSigRef = useRef<string>('');
  const canvasPulseTimerRef = useRef<number | null>(null);

  const panStartRef = useRef<{ pointerId: number; clientX: number; clientY: number; camX: number; camY: number } | null>(null);
  const dragStartRef = useRef<{
    id: ArtboardId;
    pointerId: number;
    clientX: number;
    clientY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const pinchRef = useRef<{
    dist: number;
    midX: number;
    midY: number;
    camX: number;
    camY: number;
    zoom: number;
  } | null>(null);
  const activeTouchIdsRef = useRef<Set<number>>(new Set());
  const cameraRef = useRef(camera);
  cameraRef.current = camera;

  const selectedPresetMeta: DesignPresetMeta | null = useMemo(
    () => (presetId ? DESIGN_STYLE_PRESETS.find((item) => item.id === presetId) ?? null : null),
    [presetId]
  );

  const activePresetMeta: DesignPresetMeta = useMemo(
    () => selectedPresetMeta ?? DESIGN_STYLE_PRESETS[2],
    [selectedPresetMeta]
  );

  const tokens = useMemo(
    () => extractTokensFromCanvas(canvasHtml, activePresetMeta, designMd),
    [canvasHtml, activePresetMeta, designMd]
  );

  const uxSummary = useMemo(
    () => extractUxSummaryFromPrd(prd, sections, canvasRevision || direction),
    [prd, sections, canvasRevision, direction]
  );

  const positionsRef = useRef(positions);
  positionsRef.current = positions;

  const fitCanvas = useCallback((customPositions?: ArtboardPositions) => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const h = typeof window !== 'undefined' ? window.innerHeight : 800;
    setCamera(computeFitCamera(customPositions ?? positionsRef.current, w, h));
  }, []);

  // Pulse desktop & mobile frames when generated canvas HTML is added or updated
  useEffect(() => {
    const nextSig = canvasHtml
      ? `${canvasHtml.length}:${canvasHtml.slice(0, 64)}:${canvasHtml.slice(-64)}`
      : '';
    const prevSig = prevCanvasHtmlSigRef.current;
    prevCanvasHtmlSigRef.current = nextSig;
    if (!nextSig || nextSig === prevSig) return;

    setCanvasPulse((curr) => (curr === 'updating' ? 'updating-alt' : 'updating'));
    if (canvasPulseTimerRef.current !== null) {
      window.clearTimeout(canvasPulseTimerRef.current);
    }
    canvasPulseTimerRef.current = window.setTimeout(() => {
      setCanvasPulse(null);
      canvasPulseTimerRef.current = null;
    }, 560);
  }, [canvasHtml]);

  useEffect(() => {
    return () => {
      if (canvasPulseTimerRef.current !== null) {
        window.clearTimeout(canvasPulseTimerRef.current);
      }
    };
  }, []);

  // Fit artboards cleanly whenever canvas opens or PRD switches
  useEffect(() => {
    if (!open) return;
    const defaults = getDefaultArtboardPositions();
    setPositions(defaults);
    setExportMenuOpen(false);
    setStyleMenuOpen(false);
    fitCanvas(defaults);
  }, [open, prd.id, fitCanvas]);

  // Lock body scroll and listen for Escape
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (exportMenuOpen || styleMenuOpen) {
          setExportMenuOpen(false);
          setStyleMenuOpen(false);
          return;
        }
        onClose();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, onClose, exportMenuOpen, styleMenuOpen]);

  useEffect(() => {
    if (!exportMenuOpen && !styleMenuOpen) return;
    const syncMenuPositions = () => {
      if (exportMenuOpen && exportBtnRef.current) {
        const rect = exportBtnRef.current.getBoundingClientRect();
        setExportPos({
          top: rect.bottom + 8,
          right: Math.max(12, window.innerWidth - rect.right)
        });
      }
      if (styleMenuOpen && styleBtnRef.current) {
        const rect = styleBtnRef.current.getBoundingClientRect();
        setStylePos({
          bottom: window.innerHeight - rect.top + 10,
          left: Math.max(12, Math.min(rect.left, window.innerWidth - 248))
        });
      }
    };
    syncMenuPositions();
    window.addEventListener('resize', syncMenuPositions);
    return () => window.removeEventListener('resize', syncMenuPositions);
  }, [exportMenuOpen, styleMenuOpen]);

  // Staged live progress & frame-by-frame reveal when generating
  useEffect(() => {
    if (canvasLoading && !prevLoadingRef.current) {
      setStageIdx(0);
      setRevealedCount(1);
    }

    let stepTimer: number | undefined;
    let revealTimer: number | undefined;

    if (canvasLoading) {
      stepTimer = window.setInterval(() => {
        setStageIdx((prev) => (prev + 1) % LIVE_STAGES.length);
      }, 1700);
      revealTimer = window.setInterval(() => {
        setRevealedCount((prev) => (prev < 4 ? prev + 1 : 4));
      }, 850);
    } else if (prevLoadingRef.current && !canvasLoading) {
      // Finish revealing all 4 frames gracefully
      setRevealedCount(1);
      const t1 = window.setTimeout(() => setRevealedCount(2), 110);
      const t2 = window.setTimeout(() => setRevealedCount(3), 220);
      const t3 = window.setTimeout(() => setRevealedCount(4), 340);
      prevLoadingRef.current = canvasLoading;
      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
        window.clearTimeout(t3);
      };
    }

    prevLoadingRef.current = canvasLoading;
    return () => {
      if (stepTimer) window.clearInterval(stepTimer);
      if (revealTimer) window.clearInterval(revealTimer);
    };
  }, [canvasLoading]);

  // Mouse wheel zoom + native 2-finger pinch-to-zoom (non-passive so browser zoom/scroll never hijacks)
  useEffect(() => {
    if (!open) return;
    const el = viewportRef.current;
    if (!el) return;

    const handleWheel = (event: WheelEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && target.closest('.spatial-toolbar, .spatial-popover')) {
        return;
      }
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const anchorX = event.clientX - rect.left;
      const anchorY = event.clientY - rect.top;

      setCamera((prev) => {
        const delta = -event.deltaY;
        const factor = Math.exp(delta * 0.0016);
        const nextZoom = clampCanvasZoom(prev.zoom * factor);
        const scale = nextZoom / prev.zoom;
        return {
          x: anchorX - (anchorX - prev.x) * scale,
          y: anchorY - (anchorY - prev.y) * scale,
          zoom: nextZoom
        };
      });
    };

    const startPinch = (t0: Touch, t1: Touch) => {
      const rect = el.getBoundingClientRect();
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY) || 1;
      const midX = (t0.clientX + t1.clientX) / 2 - rect.left;
      const midY = (t0.clientY + t1.clientY) / 2 - rect.top;

      panStartRef.current = null;
      dragStartRef.current = null;
      setIsPanning(false);
      setDraggingId(null);

      pinchRef.current = {
        dist,
        midX,
        midY,
        camX: cameraRef.current.x,
        camY: cameraRef.current.y,
        zoom: cameraRef.current.zoom
      };
    };

    const handleTouchStart = (event: TouchEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && target.closest('.spatial-toolbar, .spatial-popover')) {
        return;
      }
      if (event.touches.length === 2) {
        event.preventDefault();
        startPinch(event.touches[0], event.touches[1]);
      }
    };

    const handleTouchMove = (event: TouchEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && target.closest('.spatial-toolbar, .spatial-popover')) {
        return;
      }
      if (event.touches.length === 2) {
        event.preventDefault();
        const t0 = event.touches[0];
        const t1 = event.touches[1];
        if (!pinchRef.current) {
          startPinch(t0, t1);
          return;
        }
        const rect = el.getBoundingClientRect();
        const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY) || 1;
        const midX = (t0.clientX + t1.clientX) / 2 - rect.left;
        const midY = (t0.clientY + t1.clientY) / 2 - rect.top;

        const base = pinchRef.current;
        const nextZoom = clampCanvasZoom(base.zoom * (dist / base.dist));
        const scale = nextZoom / base.zoom;

        setCamera({
          x: midX - (base.midX - base.camX) * scale,
          y: midY - (base.midY - base.camY) * scale,
          zoom: nextZoom
        });
      } else if (event.touches.length === 1 && (panStartRef.current || dragStartRef.current)) {
        event.preventDefault();
      }
    };

    const handleTouchEnd = (event: TouchEvent) => {
      if (event.touches.length === 0) {
        activeTouchIdsRef.current.clear();
      }
      if (event.touches.length < 2 && pinchRef.current) {
        pinchRef.current = null;
        panStartRef.current = null;
        setIsPanning(false);
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    el.addEventListener('touchstart', handleTouchStart, { passive: false });
    el.addEventListener('touchmove', handleTouchMove, { passive: false });
    el.addEventListener('touchend', handleTouchEnd, { passive: false });
    el.addEventListener('touchcancel', handleTouchEnd, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('touchend', handleTouchEnd);
      el.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [open]);

  const zoomAtCenter = (targetZoom: number) => {
    const el = viewportRef.current;
    const rect = el?.getBoundingClientRect();
    const cx = rect ? rect.width / 2 : 640;
    const cy = rect ? rect.height / 2 : 400;

    setCamera((prev) => {
      const nextZoom = clampCanvasZoom(targetZoom);
      const scale = nextZoom / prev.zoom;
      return {
        x: cx - (cx - prev.x) * scale,
        y: cy - (cy - prev.y) * scale,
        zoom: nextZoom
      };
    });
  };

  // Canvas background pan handlers
  const handleViewportPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') {
      activeTouchIdsRef.current.add(event.pointerId);
      if (activeTouchIdsRef.current.size >= 2) {
        panStartRef.current = null;
        dragStartRef.current = null;
        setIsPanning(false);
        setDraggingId(null);
        return;
      }
    }
    if (pinchRef.current) return;
    const target = event.target as HTMLElement | null;
    if (
      target &&
      target.closest('.spatial-toolbar, .spatial-popover, .spatial-frame__head, button, input, a')
    ) {
      return;
    }

    setExportMenuOpen(false);
    setStyleMenuOpen(false);

    if (event.pointerType === 'mouse' && event.button !== 0 && event.button !== 1) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    panStartRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      camX: cameraRef.current.x,
      camY: cameraRef.current.y
    };
    setIsPanning(true);
  };

  const handleViewportPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (pinchRef.current || (event.pointerType === 'touch' && activeTouchIdsRef.current.size >= 2)) {
      return;
    }

    if (dragStartRef.current && dragStartRef.current.pointerId === event.pointerId) {
      const drag = dragStartRef.current;
      const dx = (event.clientX - drag.clientX) / cameraRef.current.zoom;
      const dy = (event.clientY - drag.clientY) / cameraRef.current.zoom;
      setPositions((prev) => ({
        ...prev,
        [drag.id]: {
          x: Math.round(drag.origX + dx),
          y: Math.round(drag.origY + dy)
        }
      }));
      return;
    }

    if (panStartRef.current && panStartRef.current.pointerId === event.pointerId) {
      const pan = panStartRef.current;
      const dx = event.clientX - pan.clientX;
      const dy = event.clientY - pan.clientY;
      setCamera((prev) => ({
        ...prev,
        x: pan.camX + dx,
        y: pan.camY + dy
      }));
    }
  };

  const handleViewportPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') {
      activeTouchIdsRef.current.delete(event.pointerId);
    }
    if (dragStartRef.current && dragStartRef.current.pointerId === event.pointerId) {
      dragStartRef.current = null;
      setDraggingId(null);
    }
    if (panStartRef.current && panStartRef.current.pointerId === event.pointerId) {
      panStartRef.current = null;
      setIsPanning(false);
    }
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore capture errors
    }
  };

  // Drag individual artboard via its Figma-style header
  const handleArtboardHeaderPointerDown = (
    id: ArtboardId,
    event: ReactPointerEvent<HTMLDivElement>
  ) => {
    const target = event.target as HTMLElement | null;
    if (target && target.closest('button')) return;
    if (event.pointerType === 'touch') {
      activeTouchIdsRef.current.add(event.pointerId);
      if (activeTouchIdsRef.current.size >= 2) return;
    }
    if (pinchRef.current) return;

    event.stopPropagation();
    setTopArtboardId(id);
    setExportMenuOpen(false);
    setStyleMenuOpen(false);

    const pos = positions[id];
    dragStartRef.current = {
      id,
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      origX: pos.x,
      origY: pos.y
    };
    setDraggingId(id);
    viewportRef.current?.setPointerCapture(event.pointerId);
  };

  if (!open || typeof document === 'undefined') return null;

  const zoomPct = Math.round(camera.zoom * 100);
  const gridSpacing = 24 * camera.zoom;
  const isInteracting = isPanning || draggingId !== null;

  const frameVisibility = (idx: number) => idx < revealedCount;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] overscroll-none spatial-canvas-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Infinite Spatial Design Canvas untuk ${prd.title}`}
    >
      {/* Infinite Viewport with Dynamic Dot Grid */}
      <div
        ref={viewportRef}
        className={`touch-none select-none overscroll-none spatial-viewport${isPanning ? ' is-panning' : ''}${
          isInteracting ? ' is-interacting' : ''
        }`}
        style={{
          backgroundPosition: `${camera.x}px ${camera.y}px`,
          backgroundSize: `${gridSpacing}px ${gridSpacing}px`
        }}
        onPointerDown={handleViewportPointerDown}
        onPointerMove={handleViewportPointerMove}
        onPointerUp={handleViewportPointerUp}
        onPointerCancel={handleViewportPointerUp}
      >
        {/* World Transform Layer */}
        <div
          className="spatial-stage"
          style={{
            transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.zoom})`,
            transformOrigin: '0 0'
          }}
        >
          {/* FRAME 01: Design Tokens & Components */}
          <article
            className={`spatial-frame${topArtboardId === 'tokens' ? ' is-top' : ''}${
              frameVisibility(0) ? ' is-revealed' : ' is-pending'
            }`}
            style={{
              width: ARTBOARD_SPECS[0].width,
              transform: `translate3d(${positions.tokens.x}px, ${positions.tokens.y}px, 0)`
            }}
          >
            <div
              className="spatial-frame__head"
              onPointerDown={(e) => handleArtboardHeaderPointerDown('tokens', e)}
            >
              <span className="mono spatial-frame__code">{ARTBOARD_SPECS[0].code}</span>
              <span className="spatial-frame__title">{ARTBOARD_SPECS[0].title}</span>
              <span className="mono spatial-frame__dim">{ARTBOARD_SPECS[0].dimensions}</span>
            </div>

            <div className="spatial-frame__body spatial-tokens-board">
              <header className="spatial-board-head">
                <span className="mono spatial-board-eyebrow">{tokens.sourceLabel}</span>
                <h3 className="spatial-board-h">{prd.title}</h3>
              </header>

              <section className="spatial-token-group">
                <span className="mono spatial-token-label">PALET WARNA</span>
                <div className="spatial-swatch-grid">
                  {[
                    { name: 'Latar', hex: tokens.bg },
                    { name: 'Permukaan', hex: tokens.surface },
                    { name: 'Teks Utama', hex: tokens.ink },
                    { name: 'Sekunder', hex: tokens.muted },
                    { name: 'Garis', hex: tokens.border },
                    { name: 'Aksen', hex: tokens.accent }
                  ].map((sw) => (
                    <div key={sw.name} className="spatial-swatch">
                      <span
                        className="spatial-swatch__color"
                        style={{ backgroundColor: sw.hex }}
                        aria-hidden="true"
                      />
                      <div className="spatial-swatch__meta">
                        <strong>{sw.name}</strong>
                        <code className="mono">{sw.hex.toUpperCase()}</code>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="spatial-token-group">
                <span className="mono spatial-token-label">TIPOGRAFI &amp; RADIUS</span>
                <div className="spatial-type-card">
                  <p className="spatial-type-specimen">
                    Headline produk berkarakter <em>editorial</em> yang jernih.
                  </p>
                  <div className="spatial-type-meta">
                    <div>
                      <span>Heading</span>
                      <strong>{tokens.headingFont}</strong>
                    </div>
                    <div>
                      <span>Body</span>
                      <strong>{tokens.bodyFont}</strong>
                    </div>
                    <div>
                      <span>Label</span>
                      <strong>{tokens.monoFont}</strong>
                    </div>
                    <div>
                      <span>Radius</span>
                      <strong>{tokens.radius}</strong>
                    </div>
                  </div>
                </div>
              </section>

              <section className="spatial-token-group">
                <span className="mono spatial-token-label">KOMPONEN UI INTI</span>
                <div
                  className="spatial-comp-stage"
                  style={{
                    backgroundColor: tokens.bg,
                    borderColor: tokens.border,
                    color: tokens.ink
                  }}
                >
                  <div className="spatial-comp-row">
                    <span
                      className="spatial-comp-btn is-primary"
                      style={{ backgroundColor: tokens.accent, color: '#ffffff' }}
                    >
                      Aksi Utama
                    </span>
                    <span
                      className="spatial-comp-btn is-outline"
                      style={{ borderColor: tokens.border, color: tokens.ink }}
                    >
                      Sekunder
                    </span>
                    <span
                      className="spatial-comp-badge"
                      style={{
                        backgroundColor: `${tokens.accent}18`,
                        color: tokens.accent
                      }}
                    >
                      Aktif
                    </span>
                  </div>

                  <div
                    className="spatial-comp-input"
                    style={{
                      backgroundColor: tokens.surface,
                      borderColor: tokens.border,
                      color: tokens.muted
                    }}
                  >
                    <span>Cari atau masukkan data…</span>
                  </div>

                  <div
                    className="spatial-comp-card"
                    style={{
                      backgroundColor: tokens.surface,
                      borderColor: tokens.border
                    }}
                  >
                    <strong style={{ color: tokens.ink }}>
                      {uxSummary.mustFeatures[0] || 'Alur utama produk'}
                    </strong>
                    <span style={{ color: tokens.muted }}>
                      Kartu ringkasan komponen siap pakai
                    </span>
                  </div>
                </div>
              </section>
            </div>
          </article>

          {/* FRAME 02: Desktop Main Screen (1280x800) */}
          <article
            className={`spatial-frame${topArtboardId === 'desktop' ? ' is-top' : ''}${
              frameVisibility(1) ? ' is-revealed' : ' is-pending'
            }${canvasPulse ? ` is-${canvasPulse}` : ''}`}
            style={{
              width: ARTBOARD_SPECS[1].width,
              transform: `translate3d(${positions.desktop.x}px, ${positions.desktop.y}px, 0)`
            }}
          >
            <div
              className="spatial-frame__head"
              onPointerDown={(e) => handleArtboardHeaderPointerDown('desktop', e)}
            >
              <span className="mono spatial-frame__code">{ARTBOARD_SPECS[1].code}</span>
              <span className="spatial-frame__title">{ARTBOARD_SPECS[1].title}</span>
              <span className="mono spatial-frame__dim">{ARTBOARD_SPECS[1].dimensions}</span>
              {canvasHtml ? (
                <button
                  type="button"
                  className={`spatial-frame__interact${
                    interactiveFrames.desktop ? ' is-active' : ''
                  }`}
                  onClick={() =>
                    setInteractiveFrames((prev) => ({ ...prev, desktop: !prev.desktop }))
                  }
                  title="Aktifkan klik langsung di dalam preview Desktop"
                >
                  {interactiveFrames.desktop ? (
                    <>
                      <MousePointerClick size={12} aria-hidden="true" />
                      <span>Interaktif</span>
                    </>
                  ) : (
                    <>
                      <Hand size={12} aria-hidden="true" />
                      <span>Mode Pan</span>
                    </>
                  )}
                </button>
              ) : null}
            </div>

            <div
              className="spatial-frame__body spatial-frame__device"
              style={{ width: ARTBOARD_SPECS[1].width, height: ARTBOARD_SPECS[1].height }}
            >
              {canvasHtml ? (
                <iframe
                  className={`spatial-iframe${
                    interactiveFrames.desktop && !isInteracting ? ' is-interactive' : ''
                  }`}
                  srcDoc={canvasHtml}
                  sandbox="allow-scripts"
                  title="Frame Desktop 1280x800"
                />
              ) : (
                <div
                  className="spatial-wireframe"
                  style={{ backgroundColor: tokens.bg, color: tokens.ink }}
                >
                  <div
                    className="spatial-wireframe__nav"
                    style={{ borderColor: tokens.border, backgroundColor: tokens.surface }}
                  >
                    <strong style={{ color: tokens.ink }}>{prd.title}</strong>
                    <div className="spatial-wireframe__nav-links" style={{ color: tokens.muted }}>
                      <span>Ringkasan</span>
                      <span>Alur Utama</span>
                      <span>Pengaturan</span>
                    </div>
                  </div>
                  <div className="spatial-wireframe__center">
                    <span className="mono spatial-wireframe__eyebrow" style={{ color: tokens.accent }}>
                      FRAME DESKTOP SIAP DIRANCANG
                    </span>
                    <h4 className="spatial-wireframe__title">{prd.title}</h4>
                    <p className="spatial-wireframe__desc" style={{ color: tokens.muted }}>
                      Klik tombol di bawah untuk merender UI desktop &amp; mobile nyata dari{' '}
                      <strong>DESIGN.md</strong> dan PRD tanpa menghabiskan kuota sebelum siap.
                    </p>
                    <button
                      type="button"
                      className="btn btn--primary"
                      disabled={canvasLoading}
                      onClick={() => onGenerate()}
                    >
                      <Sparkles size={15} aria-hidden="true" />
                      <span>{canvasLoading ? 'Merancang Desain…' : 'Generate Desain AI'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </article>

          {/* FRAME 03: Mobile Main Screen (390x844) */}
          <article
            className={`spatial-frame${topArtboardId === 'mobile' ? ' is-top' : ''}${
              frameVisibility(2) ? ' is-revealed' : ' is-pending'
            }${canvasPulse ? ` is-${canvasPulse}` : ''}`}
            style={{
              width: ARTBOARD_SPECS[2].width,
              transform: `translate3d(${positions.mobile.x}px, ${positions.mobile.y}px, 0)`
            }}
          >
            <div
              className="spatial-frame__head"
              onPointerDown={(e) => handleArtboardHeaderPointerDown('mobile', e)}
            >
              <span className="mono spatial-frame__code">{ARTBOARD_SPECS[2].code}</span>
              <span className="spatial-frame__title">{ARTBOARD_SPECS[2].title}</span>
              <span className="mono spatial-frame__dim">{ARTBOARD_SPECS[2].dimensions}</span>
              {canvasHtml ? (
                <button
                  type="button"
                  className={`spatial-frame__interact${
                    interactiveFrames.mobile ? ' is-active' : ''
                  }`}
                  onClick={() =>
                    setInteractiveFrames((prev) => ({ ...prev, mobile: !prev.mobile }))
                  }
                  title="Aktifkan klik langsung di dalam preview Mobile"
                >
                  {interactiveFrames.mobile ? (
                    <>
                      <MousePointerClick size={12} aria-hidden="true" />
                      <span>Interaktif</span>
                    </>
                  ) : (
                    <>
                      <Hand size={12} aria-hidden="true" />
                      <span>Mode Pan</span>
                    </>
                  )}
                </button>
              ) : null}
            </div>

            <div
              className="spatial-frame__body spatial-frame__device spatial-frame__device--mobile"
              style={{ width: ARTBOARD_SPECS[2].width, height: ARTBOARD_SPECS[2].height }}
            >
              {canvasHtml ? (
                <iframe
                  className={`spatial-iframe${
                    interactiveFrames.mobile && !isInteracting ? ' is-interactive' : ''
                  }`}
                  srcDoc={canvasHtml}
                  sandbox="allow-scripts"
                  title="Frame Mobile 390x844"
                />
              ) : (
                <div
                  className="spatial-wireframe spatial-wireframe--mobile"
                  style={{ backgroundColor: tokens.bg, color: tokens.ink }}
                >
                  <div
                    className="spatial-wireframe__nav"
                    style={{ borderColor: tokens.border, backgroundColor: tokens.surface }}
                  >
                    <strong>{truncate(prd.title, 22)}</strong>
                    <span className="mono" style={{ fontSize: '0.58rem', color: tokens.accent }}>
                      MOBILE
                    </span>
                  </div>
                  <div className="spatial-wireframe__mobile-stack">
                    {uxSummary.mustFeatures.slice(0, 3).map((feat, idx) => (
                      <div
                        key={feat}
                        className="spatial-wireframe__mobile-card"
                        style={{
                          backgroundColor: tokens.surface,
                          borderColor: tokens.border
                        }}
                      >
                        <span className="mono" style={{ color: tokens.accent, fontSize: '0.55rem' }}>
                          MODUL 0{idx + 1}
                        </span>
                        <p style={{ color: tokens.ink }}>{truncate(feat, 72)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </article>

          {/* FRAME 04: UX Flow & Notes */}
          <article
            className={`spatial-frame${topArtboardId === 'flow' ? ' is-top' : ''}${
              frameVisibility(3) ? ' is-revealed' : ' is-pending'
            }`}
            style={{
              width: ARTBOARD_SPECS[3].width,
              transform: `translate3d(${positions.flow.x}px, ${positions.flow.y}px, 0)`
            }}
          >
            <div
              className="spatial-frame__head"
              onPointerDown={(e) => handleArtboardHeaderPointerDown('flow', e)}
            >
              <span className="mono spatial-frame__code">{ARTBOARD_SPECS[3].code}</span>
              <span className="spatial-frame__title">{ARTBOARD_SPECS[3].title}</span>
              <span className="mono spatial-frame__dim">{ARTBOARD_SPECS[3].dimensions}</span>
            </div>

            <div className="spatial-frame__body spatial-flow-board">
              <header className="spatial-board-head">
                <span className="mono spatial-board-eyebrow">RINGKASAN ALUR PENGGUNA</span>
                <h3 className="spatial-board-h">{uxSummary.personaTitle}</h3>
                {uxSummary.personaDetail ? (
                  <p className="spatial-flow-sub">{truncate(uxSummary.personaDetail, 120)}</p>
                ) : null}
              </header>

              <ol className="spatial-flow-steps">
                {uxSummary.flowSteps.map((step, index) => (
                  <li key={step} className="spatial-flow-step">
                    <span className="mono spatial-flow-step__num">0{index + 1}</span>
                    <p className="spatial-flow-step__text">{step}</p>
                  </li>
                ))}
              </ol>

              <div className="spatial-sticky-notes">
                <span className="mono spatial-token-label">CATATAN UX &amp; STICKY</span>
                <div className="spatial-sticky-grid">
                  {uxSummary.uxNotes.map((note, idx) => (
                    <div
                      key={note}
                      className={`spatial-sticky${idx % 2 === 0 ? ' is-indigo' : ' is-cream'}`}
                    >
                      <span className="mono spatial-sticky__tag">CATATAN 0{idx + 1}</span>
                      <p>{note}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </article>
        </div>
      </div>

      {/* Top-Left Floating Bar */}
      <div className="spatial-toolbar spatial-toolbar--tl">
        <button
          type="button"
          className="spatial-float-btn"
          onClick={onClose}
          aria-label="Kembali ke dialog dokumen"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          <span>Kembali</span>
        </button>

        <div className="spatial-title-pill">
          <span className="mono spatial-title-pill__eyebrow">DESIGN.MD · LIVE CANVAS</span>
          <span className="spatial-title-pill__name">{truncate(prd.title, 28)}</span>
        </div>
      </div>

      {/* Top-Right Floating Actions & Compact Export Menu */}
      <div className="spatial-toolbar spatial-toolbar--tr">
        <button
          type="button"
          className="btn btn--primary btn--xs spatial-gen-trigger"
          disabled={canvasLoading}
          onClick={() => onGenerate()}
        >
          <Sparkles size={13} aria-hidden="true" />
          <span>
            {canvasLoading ? 'Merancang…' : canvasHtml ? 'Perbarui Desain' : 'Generate Desain'}
          </span>
        </button>

        <div className="spatial-menu-anchor">
          <button
            ref={exportBtnRef}
            type="button"
            className="spatial-float-btn"
            aria-expanded={exportMenuOpen}
            aria-haspopup="menu"
            onClick={() => {
              setExportMenuOpen((prev) => !prev);
              setStyleMenuOpen(false);
            }}
          >
            <span>Ekspor</span>
            <ChevronDown size={14} aria-hidden="true" />
          </button>

          {exportMenuOpen
            ? createPortal(
                <>
                  <div
                    className="spatial-popover__backdrop"
                    aria-hidden="true"
                    onClick={() => setExportMenuOpen(false)}
                  />
                  <div
                    className="spatial-popover"
                    style={{ top: `${exportPos.top}px`, right: `${exportPos.right}px` }}
                    role="menu"
                  >
                    <button
                      type="button"
                      className="spatial-popover__item"
                      role="menuitem"
                      onClick={() => {
                        onCopyDesignMd();
                        setExportMenuOpen(false);
                      }}
                    >
                      <Copy size={14} aria-hidden="true" />
                      <span>Salin DESIGN.md</span>
                    </button>
                    <button
                      type="button"
                      className="spatial-popover__item"
                      role="menuitem"
                      onClick={() => {
                        onDownloadDesignMd();
                        setExportMenuOpen(false);
                      }}
                    >
                      <Download size={14} aria-hidden="true" />
                      <span>Unduh DESIGN.md</span>
                    </button>
                    <div className="spatial-popover__rule" aria-hidden="true" />
                    <button
                      type="button"
                      className="spatial-popover__item"
                      role="menuitem"
                      disabled={!canvasHtml}
                      onClick={() => {
                        onCopyHtml();
                        setExportMenuOpen(false);
                      }}
                    >
                      <Copy size={14} aria-hidden="true" />
                      <span>Salin HTML Canvas</span>
                    </button>
                    <button
                      type="button"
                      className="spatial-popover__item"
                      role="menuitem"
                      disabled={!canvasHtml}
                      onClick={() => {
                        onDownloadHtml();
                        setExportMenuOpen(false);
                      }}
                    >
                      <Download size={14} aria-hidden="true" />
                      <span>Unduh HTML Canvas</span>
                    </button>
                  </div>
                </>,
                document.body
              )
            : null}
        </div>
      </div>

      {/* Live Staged AI Progress Indicator / Error Pill */}
      {canvasLoading ? (
        <div className="spatial-status-pill" role="status" aria-live="polite">
          <LatticeLoader
            grid={4}
            pattern="sweep"
            autoCycle
            cyclePatterns={['sweep', 'pulse']}
            shape="round"
            color="#4338ca"
            cellSize={4}
            gap={2}
            fontSize={12}
            label={LIVE_STAGES[stageIdx]}
          />
        </div>
      ) : canvasError ? (
        <div className="spatial-status-pill is-error" role="alert">
          <span>{canvasError}</span>
        </div>
      ) : null}

      {/* Mobile Compact Floating Zoom & Fit Pill */}
      <div
        className="spatial-toolbar spatial-zoom-mobile"
        role="group"
        aria-label="Kontrol zoom canvas"
      >
        <button
          type="button"
          className="spatial-zoom-btn"
          aria-label="Perkecil canvas"
          disabled={camera.zoom <= MIN_CANVAS_ZOOM}
          onClick={() => zoomAtCenter(camera.zoom - 0.15)}
        >
          <Minus size={13} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="spatial-zoom-readout mono"
          title="Reset zoom ke 100%"
          onClick={() => zoomAtCenter(1)}
        >
          {zoomPct}%
        </button>
        <button
          type="button"
          className="spatial-zoom-btn"
          aria-label="Perbesar canvas"
          disabled={camera.zoom >= MAX_CANVAS_ZOOM}
          onClick={() => zoomAtCenter(camera.zoom + 0.15)}
        >
          <Plus size={13} aria-hidden="true" />
        </button>
        <span className="spatial-zoom-mobile__sep" aria-hidden="true" />
        <button
          type="button"
          className="spatial-fit-btn"
          onClick={() => fitCanvas()}
          title="Pusatkan & sesuaikan semua artboard ke layar"
        >
          <Maximize2 size={12} aria-hidden="true" />
          <span>Fit</span>
        </button>
      </div>

      {/* Bottom-Center Floating Revision + Desktop Zoom/Fit Pill Bar */}
      <div className="spatial-toolbar spatial-toolbar--bc">
        <form
          className="spatial-dock-pill"
          onSubmit={(e) => {
            e.preventDefault();
            onGenerate(e);
          }}
          noValidate
        >
          {/* Compact Style Preset Switcher */}
          <div className="spatial-menu-anchor">
            <button
              ref={styleBtnRef}
              type="button"
              className="spatial-dock-style-btn"
              title="Ubah preset gaya visual"
              disabled={canvasLoading}
              onClick={() => {
                setStyleMenuOpen((prev) => !prev);
                setExportMenuOpen(false);
              }}
            >
              <Palette size={14} aria-hidden="true" />
              <span className="spatial-dock-style-label">
                {selectedPresetMeta ? selectedPresetMeta.label : 'Gaya Bebas'}
              </span>
            </button>

            {styleMenuOpen
              ? createPortal(
                  <>
                    <div
                      className="spatial-popover__backdrop"
                      aria-hidden="true"
                      onClick={() => setStyleMenuOpen(false)}
                    />
                    <div
                      className="spatial-popover"
                      style={{ bottom: `${stylePos.bottom}px`, left: `${stylePos.left}px` }}
                      role="listbox"
                      aria-label="Pilih gaya visual"
                    >
                      {DESIGN_STYLE_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          role="option"
                          aria-selected={preset.id === presetId}
                          className={`spatial-popover__item${preset.id === presetId ? ' is-active' : ''}`}
                          onClick={() => {
                            onSelectPreset(preset.id === presetId ? null : preset.id);
                            setStyleMenuOpen(false);
                          }}
                        >
                          <span
                            className="spatial-preset-dot"
                            style={{ backgroundColor: preset.palette.accent }}
                            aria-hidden="true"
                          />
                          <span>{preset.label}</span>
                        </button>
                      ))}
                    </div>
                  </>,
                  document.body
                )
              : null}
          </div>

          <input
            type="text"
            className="spatial-revision-input"
            maxLength={400}
            disabled={canvasLoading}
            value={canvasRevision}
            onChange={(e) => onChangeRevision(e.target.value)}
            placeholder="Minta revisi desain…"
            aria-label="Instruksi revisi desain"
          />

          <button
            type="submit"
            className="spatial-send-btn"
            disabled={canvasLoading}
            aria-label="Kirim revisi desain"
            title={canvasHtml ? 'Perbarui desain canvas' : 'Generate desain canvas'}
          >
            <Send size={14} aria-hidden="true" />
          </button>

          <span className="spatial-dock-sep" aria-hidden="true" />

          <div className="spatial-zoom-group" role="group" aria-label="Kontrol zoom canvas">
            <button
              type="button"
              className="spatial-zoom-btn"
              aria-label="Perkecil canvas"
              disabled={camera.zoom <= MIN_CANVAS_ZOOM}
              onClick={() => zoomAtCenter(camera.zoom - 0.15)}
            >
              <Minus size={13} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="spatial-zoom-readout mono"
              title="Reset zoom ke 100%"
              onClick={() => zoomAtCenter(1)}
            >
              {zoomPct}%
            </button>
            <button
              type="button"
              className="spatial-zoom-btn"
              aria-label="Perbesar canvas"
              disabled={camera.zoom >= MAX_CANVAS_ZOOM}
              onClick={() => zoomAtCenter(camera.zoom + 0.15)}
            >
              <Plus size={13} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="spatial-fit-btn"
              onClick={() => fitCanvas()}
              title="Pusatkan & sesuaikan semua artboard ke layar"
            >
              <Maximize2 size={12} aria-hidden="true" />
              <span>Fit</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
