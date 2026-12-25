import assert from 'node:assert/strict';
import test from 'node:test';
import { DESIGN_STYLE_PRESETS } from '../src/lib/export-builders.ts';
import {
  ARTBOARD_SPECS,
  clampCanvasZoom,
  computeFitCamera,
  extractTokensFromCanvas,
  extractUxSummaryFromPrd,
  getDefaultArtboardPositions,
  MAX_CANVAS_ZOOM,
  MIN_CANVAS_ZOOM
} from '../src/lib/spatial-canvas.ts';
import type { PrdDocument, PrdSection } from '../src/types/index.ts';

test('clampCanvasZoom clamps values to [25%, 200%] and handles non-finite input', () => {
  assert.equal(clampCanvasZoom(0.05), MIN_CANVAS_ZOOM);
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
