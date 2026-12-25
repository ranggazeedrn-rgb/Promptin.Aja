import { memo, useEffect, useMemo, useRef } from 'react';
import { truncate } from '../../lib/formatters';
import { getCachedPreparedSrcDoc } from '../../lib/spatial-canvas';

export interface CanvasPreviewIframeProps {
  frameId: string;
  version: number;
  html: string;
  title: string;
  /** True only when frame is selected, user toggled Interaktif mode, AND canvas is not dragging/zooming */
  interactive: boolean;
  /** When true, frame is outside viewport (+ margin) or over live budget so heavy iframe render is deferred */
  culled: boolean;
  /** Pause CSS animations inside the iframe without reloading srcDoc */
  pauseAnimations: boolean;
  /** Simplify heavy backdrop-filter blur inside iframe (Lite Mode / interacting) */
  simplifyEffects: boolean;
  width: number;
  height: number;
}

/**
 * Pure React.memo comparator for CanvasPreviewIframe.
 * When both previous and next renders are culled, skip updates completely
 * unless the frame identity or placeholder dimensions changed.
 */
export function shouldSkipIframeUpdate(
  prev: CanvasPreviewIframeProps,
  next: CanvasPreviewIframeProps
): boolean {
  if (prev.culled && next.culled) {
    return (
      prev.frameId === next.frameId &&
      prev.width === next.width &&
      prev.height === next.height
    );
  }
  return (
    prev.frameId === next.frameId &&
    prev.version === next.version &&
    prev.html === next.html &&
    prev.title === next.title &&
    prev.interactive === next.interactive &&
    prev.culled === next.culled &&
    prev.pauseAnimations === next.pauseAnimations &&
    prev.simplifyEffects === next.simplifyEffects &&
    prev.width === next.width &&
    prev.height === next.height
  );
}

/**
 * Memoized iframe renderer for Live Design Canvas.
 * - Lazily resolves prepared srcDoc via bounded LRU cache only when mounted
 * - Never reloads srcDoc on pan/zoom/selection/toast changes
 * - Deduplicates postMessage IPC updates and frees srcDoc backing memory on cull/unmount
 */
export const CanvasPreviewIframe = memo(function CanvasPreviewIframe({
  html,
  title,
  interactive,
  culled,
  pauseAnimations,
  simplifyEffects
}: CanvasPreviewIframeProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const iframeLoadedRef = useRef(false);
  const perfStateRef = useRef({ paused: pauseAnimations, lite: simplifyEffects });
  const lastSentPerfRef = useRef<{ paused: boolean; lite: boolean } | null>(null);

  perfStateRef.current = { paused: pauseAnimations, lite: simplifyEffects };

  // Never compute or retain prepared srcDoc HTML while the frame is culled
  const preparedSrcDoc = useMemo(
    () => (culled ? '' : getCachedPreparedSrcDoc(html)),
    [culled, html]
  );

  // Reset loaded/sent tracking whenever a fresh srcDoc is assigned
  useEffect(() => {
    iframeLoadedRef.current = false;
    lastSentPerfRef.current = null;
  }, [culled, preparedSrcDoc]);

  const sendPerfState = (force = false) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    const next = perfStateRef.current;
    const prev = lastSentPerfRef.current;
    if (!force && prev && prev.paused === next.paused && prev.lite === next.lite) {
      return;
    }
    try {
      win.postMessage(
        {
          type: 'pa-perf-mode',
          paused: next.paused,
          lite: next.lite
        },
        '*'
      );
      lastSentPerfRef.current = { paused: next.paused, lite: next.lite };
    } catch {
      // Ignore sandbox cross-origin postMessage errors
    }
  };

  useEffect(() => {
    if (culled || !iframeLoadedRef.current) return;
    sendPerfState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [culled, pauseAnimations, simplifyEffects]);

  // Release sandboxed iframe document memory only when actually detached (culled/unmounted),
  // avoiding wiping srcdoc during React StrictMode dev effect replay.
  useEffect(() => {
    if (culled) return;
    const node = iframeRef.current;
    return () => {
      if (!node || node.isConnected) return;
      iframeLoadedRef.current = false;
      lastSentPerfRef.current = null;
      try {
        node.srcdoc = '';
        node.removeAttribute('srcdoc');
      } catch {
        // Ignore teardown errors on detached frames
      }
    };
  }, [culled]);

  if (culled) {
    return (
      <div className="spatial-iframe-placeholder" aria-hidden="true">
        <div className="spatial-iframe-placeholder__bar is-short" />
        <div className="spatial-iframe-placeholder__bar is-wide" />
        <div className="spatial-iframe-placeholder__block" />
        <span className="spatial-iframe-placeholder__label">Frame di luar layar</span>
      </div>
    );
  }

  return (
    <iframe
      ref={iframeRef}
      className={`spatial-iframe${interactive ? ' is-interactive' : ''}`}
      srcDoc={preparedSrcDoc}
      sandbox="allow-scripts"
      loading="lazy"
      title={title}
      onLoad={() => {
        iframeLoadedRef.current = true;
        sendPerfState(true);
      }}
    />
  );
}, shouldSkipIframeUpdate);

export interface FrameTokensBoardProps {
  sourceLabel: string;
  prdTitle: string;
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  border: string;
  accent: string;
  headingFont: string;
  bodyFont: string;
  monoFont: string;
  radius: string;
  primaryFeature: string;
}

/**
 * Memoized Design Tokens & Core UI board (Frame 01).
 * Isolates swatch grids and typography specimens from prompt typing,
 * camera pan/zoom, live clock ticks, and frame selection changes.
 */
export const FrameTokensBoard = memo(function FrameTokensBoard({
  sourceLabel,
  prdTitle,
  bg,
  surface,
  ink,
  muted,
  border,
  accent,
  headingFont,
  bodyFont,
  monoFont,
  radius,
  primaryFeature
}: FrameTokensBoardProps) {
  const swatches = useMemo(
    () => [
      { name: 'Latar', hex: bg },
      { name: 'Permukaan', hex: surface },
      { name: 'Teks Utama', hex: ink },
      { name: 'Sekunder', hex: muted },
      { name: 'Garis', hex: border },
      { name: 'Aksen', hex: accent }
    ],
    [bg, surface, ink, muted, border, accent]
  );

  return (
    <div className="spatial-frame__body spatial-tokens-board">
      <header className="spatial-board-head">
        <span className="mono spatial-board-eyebrow">{sourceLabel}</span>
        <h3 className="spatial-board-h">{prdTitle}</h3>
      </header>

      <section className="spatial-token-group">
        <span className="mono spatial-token-label">PALET WARNA</span>
        <div className="spatial-swatch-grid">
          {swatches.map((sw) => (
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
              <strong>{headingFont}</strong>
            </div>
            <div>
              <span>Body</span>
              <strong>{bodyFont}</strong>
            </div>
            <div>
              <span>Mono</span>
              <strong>{monoFont}</strong>
            </div>
            <div>
              <span>Radius</span>
              <strong>{radius}</strong>
            </div>
          </div>
        </div>
      </section>

      <section className="spatial-token-group">
        <span className="mono spatial-token-label">KOMPONEN UI INTI</span>
        <div
          className="spatial-comp-stage"
          style={{
            backgroundColor: bg,
            borderColor: border,
            color: ink
          }}
        >
          <div className="spatial-comp-row">
            <span
              className="spatial-comp-btn is-primary"
              style={{ backgroundColor: accent, color: '#ffffff' }}
            >
              Aksi Utama
            </span>
            <span
              className="spatial-comp-btn is-outline"
              style={{ borderColor: border, color: ink }}
            >
              Sekunder
            </span>
            <span
              className="spatial-comp-badge"
              style={{
                backgroundColor: `${accent}18`,
                color: accent
              }}
            >
              Aktif
            </span>
          </div>

          <div
            className="spatial-comp-input"
            style={{
              backgroundColor: surface,
              borderColor: border,
              color: muted
            }}
          >
            <span>Cari atau masukkan data…</span>
          </div>

          <div
            className="spatial-comp-card"
            style={{
              backgroundColor: surface,
              borderColor: border
            }}
          >
            <strong style={{ color: ink }}>{primaryFeature || 'Alur utama produk'}</strong>
            <span style={{ color: muted }}>Kartu ringkasan komponen siap pakai</span>
          </div>
        </div>
      </section>
    </div>
  );
});

export interface FrameUxFlowBoardProps {
  personaTitle: string;
  personaDetail: string;
  flowSteps: ReadonlyArray<string>;
  uxNotes: ReadonlyArray<string>;
}

/**
 * Memoized UX Flow & Notes board (Frame 04).
 * Prevents re-rendering flow steps and sticky notes during camera pan/zoom,
 * live clock ticks, menu state changes, and frame selection changes.
 */
export const FrameUxFlowBoard = memo(function FrameUxFlowBoard({
  personaTitle,
  personaDetail,
  flowSteps,
  uxNotes
}: FrameUxFlowBoardProps) {
  return (
    <div className="spatial-frame__body spatial-flow-board">
      <header className="spatial-board-head">
        <span className="mono spatial-board-eyebrow">RINGKASAN ALUR PENGGUNA</span>
        <h3 className="spatial-board-h">{personaTitle}</h3>
        {personaDetail ? (
          <p className="spatial-flow-sub">{truncate(personaDetail, 120)}</p>
        ) : null}
      </header>

      <ol className="spatial-flow-steps">
        {flowSteps.map((step, idx) => (
          <li key={step} className="spatial-flow-step">
            <span className="mono spatial-flow-step__num">0{idx + 1}</span>
            <p className="spatial-flow-step__text">{step}</p>
          </li>
        ))}
      </ol>

      <div className="spatial-sticky-notes">
        <span className="mono spatial-token-label">CATATAN UX &amp; PRINSIP</span>
        <div className="spatial-sticky-grid">
          {uxNotes.map((note, idx) => (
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
  );
});
