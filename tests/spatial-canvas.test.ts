import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldSkipIframeUpdate, type CanvasPreviewIframeProps } from '../src/components/canvas/MemoizedCanvasFrame.tsx';
import { DESIGN_STYLE_PRESETS } from '../src/lib/export-builders.ts';
import {
  ARTBOARD_SPECS,
  clampCanvasZoom,
  clearPreparedSrcDocCache,
  computeCenteredEmptyCamera,
  computeFitCamera,
  computeFrameLabelMetrics,
  computeVisibleIframeKeys,
  extractTokensFromCanvas,
  extractUxSummaryFromPrd,
  getAdaptiveCullingConfig,
  getCachedPreparedSrcDoc,
  getCanvasRenderableFrames,
  getDefaultArtboardPositions,
  getPreparedSrcDocCacheSize,
  isFrameBoxInViewport,
  MAX_CANVAS_ZOOM,
  MIN_CANVAS_ZOOM,
  prepareFrameSrcDoc,
  stepCanvasZoom
} from '../src/lib/spatial-canvas.ts';
import type { PrdDocument, PrdSection } from '../src/types/index.ts';

test('clampCanvasZoom clamps values to [5%, 250%] and handles non-finite input', () => {
  assert.equal(MIN_CANVAS_ZOOM, 0.05);
  assert.equal(MAX_CANVAS_ZOOM, 2.5);
  assert.equal(clampCanvasZoom(0.01), MIN_CANVAS_ZOOM);
  assert.equal(clampCanvasZoom(0.05), 0.05);
  assert.equal(clampCanvasZoom(3.4), MAX_CANVAS_ZOOM);
  assert.equal(clampCanvasZoom(1.23456), 1.235);
  assert.equal(clampCanvasZoom(Number.NaN), 1);
  assert.equal(clampCanvasZoom(Number.POSITIVE_INFINITY), 1);
});

test('computeFitCamera fits all four artboards inside desktop and mobile viewports', () => {
  const positions = getDefaultArtboardPositions();
  assert.equal(ARTBOARD_SPECS.length, 4);

  const desktopCam = computeFitCamera(positions, 1440, 900);
  assert.ok(desktopCam.zoom >= MIN_CANVAS_ZOOM && desktopCam.zoom <= MAX_CANVAS_ZOOM);

  const mobileCam = computeFitCamera(positions, 390, 844);
  assert.ok(mobileCam.zoom >= MIN_CANVAS_ZOOM && mobileCam.zoom <= MAX_CANVAS_ZOOM);
  assert.ok(mobileCam.zoom <= desktopCam.zoom);
});

test('extractTokensFromCanvas parses CSS custom properties and falls back to DESIGN.md/preset', () => {
  const editorial = DESIGN_STYLE_PRESETS.find((item) => item.id === 'editorial') ?? DESIGN_STYLE_PRESETS[0];

  const html = `<!doctype html><html><head><style>
    :root {
      --bg: #faf8f5;
      --surface: #ffffff;
      --ink: #111827;
      --muted: #6b7280;
      --line: #e5e7eb;
      --accent: #0f766e;
    }
  </style></head><body></body></html>`;

  const parsed = extractTokensFromCanvas(html, editorial, '');
  assert.equal(parsed.bg, '#faf8f5');
  assert.equal(parsed.ink, '#111827');
  assert.equal(parsed.accent, '#0f766e');
  assert.equal(parsed.sourceLabel, 'TOKEN DESAIN AI + DESIGN.MD');

  const fallback = extractTokensFromCanvas('', editorial, 'Warna utama: #4338ca, latar #fcfbf9');
  assert.equal(fallback.bg, editorial.palette.bg);
  assert.equal(fallback.accent, '#4338ca');
  assert.ok(fallback.sourceLabel.startsWith('PRESET'));
});

test('extractUxSummaryFromPrd extracts persona, flow steps, must features, and revision note', () => {
  const prd: PrdDocument = {
    id: 'prd-1',
    title: 'Kasir Warung Pintar',
    projectType: 'web-crud',
    idea: 'Aplikasi kasir harian untuk warung kelontong dengan laporan stok cepat.',
    createdAt: Date.now(),
    updatedAt: Date.now()
  };

  const sections: PrdSection[] = [
    {
      id: 'persona',
      title: 'Persona Pengguna',
      content: '- Pemilik warung sembako harian\n- Butuh transaksi cepat di jam ramai'
    },
    {
      id: 'alur',
      title: 'Alur Utama',
      content: '1. Buka kasir harian\n2. Pindai atau pilih barang\n3. Cetak struk ringkas'
    },
    {
      id: 'fitur',
      title: 'Fitur Utama',
      content: '- **Must**: Catat transaksi tunai & QRIS\n- **Must**: Pantau stok menipis'
    },
    {
      id: 'nonfungsional',
      title: 'Kebutuhan Non-Fungsional',
      content: '- Respons tombol transaksi di bawah 200ms'
    }
  ];

  const summary = extractUxSummaryFromPrd(prd, sections, 'Utamakan kontras tinggi di kasir');
  assert.equal(summary.personaTitle, 'Pemilik warung sembako harian');
  assert.equal(summary.flowSteps.length, 3);
  assert.equal(summary.mustFeatures.length, 2);
  assert.ok(summary.uxNotes[0]?.includes('Utamakan kontras tinggi di kasir'));
  assert.ok(summary.uxNotes.some((n) => n.includes('200ms')));
});

test('isFrameBoxInViewport culls distant off-screen frames and keeps near/visible frames', () => {
  const camera = { x: 0, y: 0, zoom: 1 };
  const visible = { x: 100, y: 100, width: 390, height: 844 };
  const nearEdge = { x: 590, y: 0, width: 300, height: 400 };
  const farRight = { x: 2000, y: 0, width: 390, height: 844 };
  const farLeft = { x: -1200, y: 0, width: 390, height: 844 };

  assert.equal(isFrameBoxInViewport(visible, camera, 390, 844, 300), true);
  assert.equal(isFrameBoxInViewport(nearEdge, camera, 390, 844, 300), true);
  assert.equal(isFrameBoxInViewport(farRight, camera, 390, 844, 300), false);
  assert.equal(isFrameBoxInViewport(farLeft, camera, 390, 844, 300), false);
  // Zoomed out brings farRight inside viewport
  assert.equal(isFrameBoxInViewport(farRight, { x: 0, y: 0, zoom: 0.25 }, 390, 844, 300), true);
  // Degenerate viewport never culls
  assert.equal(isFrameBoxInViewport(farRight, camera, 0, 0, 0), true);
});

test('getAdaptiveCullingConfig tightens margins and live iframe cap on mobile and liteMode', () => {
  const mobileLite = getAdaptiveCullingConfig(390, true);
  const mobileNormal = getAdaptiveCullingConfig(390, false);
  const desktopLite = getAdaptiveCullingConfig(1440, true);
  const desktopNormal = getAdaptiveCullingConfig(1440, false);

  assert.ok(mobileLite.enterMarginPx < mobileLite.exitMarginPx);
  assert.ok(mobileLite.maxLiveIframes < mobileNormal.maxLiveIframes);
  assert.ok(mobileNormal.maxLiveIframes <= desktopLite.maxLiveIframes);
  assert.ok(desktopLite.maxLiveIframes < desktopNormal.maxLiveIframes);
});

test('computeVisibleIframeKeys enforces mobile cap, overlap ranking, hysteresis, and protection', () => {
  const camera = { x: 0, y: 0, zoom: 1 };

  // 1) Hard mobile lite cap (maxLiveIframes = 2) keeps top overlap + protected selected frame
  const capped = computeVisibleIframeKeys(
    [
      { key: 'full', box: { x: 0, y: 0, width: 390, height: 844 } },
      { key: 'partial', box: { x: 250, y: 0, width: 300, height: 400 } },
      { key: 'sliver', box: { x: 370, y: 0, width: 300, height: 400 } },
      { key: 'far-selected', box: { x: 3000, y: 0, width: 390, height: 844 }, selected: true }
    ],
    camera,
    390,
    844,
    { liteMode: true }
  );
  assert.equal(capped.has('far-selected'), true);
  assert.equal(capped.has('full'), true);
  assert.equal(capped.has('partial'), false);
  assert.equal(capped.has('sliver'), false);
  assert.equal(capped.size, 2);

  // 2) Hysteresis keeps previously mounted edge frame within exitMarginPx but drops unmounted one
  const edgeBox = { x: 520, y: 0, width: 300, height: 400 }; // distance from 390px edge is 130px (between 80 enter & 180 exit)
  const unmountedEdge = computeVisibleIframeKeys(
    [{ key: 'edge', box: edgeBox, wasMounted: false }],
    camera,
    390,
    844,
    { liteMode: true }
  );
  const mountedEdge = computeVisibleIframeKeys(
    [{ key: 'edge', box: edgeBox, wasMounted: true }],
    camera,
    390,
    844,
    { liteMode: true }
  );
  assert.equal(unmountedEdge.has('edge'), false);
  assert.equal(mountedEdge.has('edge'), true);

  // 3) Zoomed way out culls tiny unselected frames to protect mobile RAM
  const tiny = computeVisibleIframeKeys(
    [
      { key: 'tiny', box: { x: 0, y: 0, width: 200, height: 200 } },
      { key: 'tiny-interactive', box: { x: 300, y: 0, width: 200, height: 200 }, interactive: true }
    ],
    { x: 0, y: 0, zoom: 0.25 },
    390,
    844,
    { liteMode: true }
  );
  assert.equal(tiny.has('tiny'), false);
  assert.equal(tiny.has('tiny-interactive'), true);
});

test('prepareFrameSrcDoc injects guard once before </head> or </body> and is idempotent', () => {
  assert.equal(prepareFrameSrcDoc(''), '');

  const withHead = '<!doctype html><html><head><title>App</title></head><body><h1>Hi</h1></body></html>';
  const prepared = prepareFrameSrcDoc(withHead);
  assert.ok(prepared.includes('data-pa-perf-guard="1"'));
  assert.ok(prepared.indexOf('data-pa-perf-guard="1"') < prepared.indexOf('</head>'));
  assert.ok(prepared.includes('<h1>Hi</h1>'));
  assert.equal(prepareFrameSrcDoc(prepared), prepared);

  const fragment = '<div class="glass">Hello</div>';
  const preparedFrag = prepareFrameSrcDoc(fragment);
  assert.ok(preparedFrag.startsWith(fragment));
  assert.ok(preparedFrag.includes('pa-perf-mode'));
});

test('getCachedPreparedSrcDoc shares allocations and evicts LRU entries under cap', () => {
  clearPreparedSrcDocCache();
  assert.equal(getPreparedSrcDocCacheSize(), 0);
  assert.equal(getCachedPreparedSrcDoc(''), '');

  const a = '<html><head></head><body>A</body></html>';
  const b = '<html><head></head><body>B</body></html>';
  const c = '<html><head></head><body>C</body></html>';

  const firstA = getCachedPreparedSrcDoc(a, 2);
  const secondA = getCachedPreparedSrcDoc(a, 2);
  assert.equal(firstA, secondA);
  assert.equal(getPreparedSrcDocCacheSize(), 1);

  getCachedPreparedSrcDoc(b, 2);
  assert.equal(getPreparedSrcDocCacheSize(), 2);
  // Touch A so B becomes least-recently-used
  getCachedPreparedSrcDoc(a, 2);
  getCachedPreparedSrcDoc(c, 2);
  assert.equal(getPreparedSrcDocCacheSize(), 2);

  clearPreparedSrcDocCache();
  assert.equal(getPreparedSrcDocCacheSize(), 0);
});

test('shouldSkipIframeUpdate short-circuits culled updates on non-layout prop changes', () => {
  const base: CanvasPreviewIframeProps = {
    frameId: 'f1',
    version: 1,
    html: '<p>v1</p>',
    title: 'Frame 1',
    interactive: false,
    culled: true,
    pauseAnimations: true,
    simplifyEffects: true,
    width: 390,
    height: 844
  };

  // While both remain culled, churn in html/version/pause/lite/interactive skips re-render
  assert.equal(
    shouldSkipIframeUpdate(base, {
      ...base,
      version: 2,
      html: '<p>v2</p>',
      pauseAnimations: false,
      simplifyEffects: false,
      interactive: true
    }),
    true
  );

  // Placeholder dimension or frameId change still updates
  assert.equal(shouldSkipIframeUpdate(base, { ...base, width: 420 }), false);
  assert.equal(shouldSkipIframeUpdate(base, { ...base, frameId: 'f2' }), false);

  // Transitioning from culled -> visible always re-renders
  assert.equal(shouldSkipIframeUpdate(base, { ...base, culled: false }), false);

  // Mounted frames compare full props
  const mounted = { ...base, culled: false };
  assert.equal(shouldSkipIframeUpdate(mounted, { ...mounted }), true);
  assert.equal(shouldSkipIframeUpdate(mounted, { ...mounted, simplifyEffects: false }), false);
});

test('getCanvasRenderableFrames returns empty array for new PRD with no frames', () => {
  const empty = getCanvasRenderableFrames({
    hasGeneratedCanvas: false,
    harnessFrameIds: [],
    duplicatedFrameIds: []
  });
  assert.deepEqual(empty, []);

  const mcpOnly = getCanvasRenderableFrames({
    hasGeneratedCanvas: false,
    harnessFrameIds: ['hero-mcp', 'checkout-mcp'],
    duplicatedFrameIds: []
  });
  assert.deepEqual(mcpOnly, [
    { key: 'harness:hero-mcp', source: 'harness' },
    { key: 'harness:checkout-mcp', source: 'harness' }
  ]);

  const withGenerated = getCanvasRenderableFrames({
    hasGeneratedCanvas: true,
    harnessFrameIds: ['hero-mcp'],
    duplicatedFrameIds: ['dup-1']
  });
  assert.equal(withGenerated.length, 6);
  assert.deepEqual(
    withGenerated.filter((f) => f.source === 'core').map((f) => f.key),
    ['tokens', 'desktop', 'mobile', 'flow']
  );
  assert.equal(withGenerated[4]?.key, 'harness:hero-mcp');
  assert.equal(withGenerated[5]?.key, 'dup:dup-1');
});

test('stepCanvasZoom uses 5% steps at/below 25% and 10% steps above 25%', () => {
  assert.equal(stepCanvasZoom(0.25, 'out'), 0.2);
  assert.equal(stepCanvasZoom(0.2, 'out'), 0.15);
  assert.equal(stepCanvasZoom(0.1, 'out'), 0.05);
  assert.equal(stepCanvasZoom(0.05, 'out'), 0.05);
  assert.equal(stepCanvasZoom(0.3, 'out'), 0.25);

  assert.equal(stepCanvasZoom(0.05, 'in'), 0.1);
  assert.equal(stepCanvasZoom(0.2, 'in'), 0.25);
  assert.equal(stepCanvasZoom(0.25, 'in'), 0.35);
  assert.equal(stepCanvasZoom(2.45, 'in'), 2.5);
  assert.equal(stepCanvasZoom(2.5, 'in'), 2.5);
});

test('computeFitCamera scales down to 5% for wide multi-frame layouts and ignores empty base artboards', () => {
  const positions = getDefaultArtboardPositions();

  // Empty canvas with includeBaseArtboards = false returns default identity camera
  assert.deepEqual(computeFitCamera(positions, 390, 844, [], undefined, false), {
    x: 0,
    y: 0,
    zoom: 1
  });

  // 8 wide desktop frames lined up horizontally fit whole on a 390x844 mobile viewport (zoom < 0.1)
  const wideBoxes = Array.from({ length: 8 }, (_, idx) => ({
    x: idx * 850,
    y: 0,
    width: 800,
    height: 900
  }));
  const fitAllMobile = computeFitCamera(positions, 390, 844, wideBoxes, undefined, false);
  assert.ok(fitAllMobile.zoom >= MIN_CANVAS_ZOOM && fitAllMobile.zoom < 0.1);

  // Single MCP-only frame fits tightly instead of shrinking to accommodate empty base artboards
  const singleBox = [{ x: 1200, y: 200, width: 390, height: 844 }];
  const fitWithBase = computeFitCamera(positions, 390, 844, singleBox, undefined, true);
  const fitMcpOnly = computeFitCamera(positions, 390, 844, singleBox, undefined, false);
  assert.ok(fitMcpOnly.zoom > fitWithBase.zoom * 2);
});

test('computeFrameLabelMetrics keeps labels readable and non-overlapping at very far zoom-out', () => {
  const farDesktop = computeFrameLabelMetrics(0.05, 1280, false);
  assert.equal(farDesktop.invScale, 12);
  assert.equal(farDesktop.showCompactLabel, false);
  assert.equal(farDesktop.showCode, false);
  assert.equal(farDesktop.showDimensions, false);
  assert.equal(farDesktop.showLiveBadge, false);
  const renderedDesktopFar = farDesktop.chromeUnscaledWidth * farDesktop.invScale * 0.05;
  assert.ok(renderedDesktopFar <= farDesktop.visualWidth);
  assert.equal(farDesktop.selectionRingPx, 40);

  const farNarrow = computeFrameLabelMetrics(0.05, 390, false);
  assert.equal(farNarrow.showCompactLabel, true);
  const renderedNarrowFar = farNarrow.chromeUnscaledWidth * farNarrow.invScale * 0.05;
  assert.ok(renderedNarrowFar <= farNarrow.visualWidth);

  const farSelected = computeFrameLabelMetrics(0.15, 390, true);
  assert.ok(farSelected.invScale <= 12 && farSelected.invScale > 6);
  assert.equal(farSelected.showCompactLabel, false);
  assert.equal(farSelected.showCode, true);
  assert.equal(farSelected.showDimensions, true);

  const normalDesktop = computeFrameLabelMetrics(0.5, 1280, false);
  assert.equal(normalDesktop.invScale, 2);
  assert.equal(normalDesktop.showCompactLabel, false);
  assert.equal(normalDesktop.showCode, true);
  assert.equal(normalDesktop.showDimensions, true);
  assert.equal(normalDesktop.showLiveBadge, true);
  assert.equal(normalDesktop.selectionRingPx, 4);
});

test('computeCenteredEmptyCamera centers world origin in usable viewport at 100% zoom', () => {
  const mobile = computeCenteredEmptyCamera(390, 740, { top: 28, bottom: 160 });
  assert.deepEqual(mobile, { x: 195, y: 304, zoom: 1 });

  const desktop = computeCenteredEmptyCamera(1440, 800, { top: 42, bottom: 110 });
  assert.deepEqual(desktop, { x: 720, y: 366, zoom: 1 });

  // Falls back safely for degenerate dimensions
  const fallback = computeCenteredEmptyCamera(0, Number.NaN);
  assert.equal(fallback.zoom, 1);
  assert.ok(fallback.x > 0 && fallback.y > 0);
});

