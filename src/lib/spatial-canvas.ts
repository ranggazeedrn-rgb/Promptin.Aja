import type { DesignPresetMeta } from './export-builders';
import type { PrdDocument, PrdSection } from '../types';

export type ArtboardId = 'tokens' | 'desktop' | 'mobile' | 'flow';

export interface ArtboardPosition {
  x: number;
  y: number;
}

export type ArtboardPositions = Record<ArtboardId, ArtboardPosition>;

export interface ArtboardSpec {
  id: ArtboardId;
  code: string;
  title: string;
  dimensions: string;
  width: number;
  height: number;
}

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

export interface ExtractedDesignTokens {
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  border: string;
  accent: string;
  accentHover: string;
  headingFont: string;
  bodyFont: string;
  monoFont: string;
  radius: string;
  sourceLabel: string;
}

export interface ExtractedUxSummary {
  personaTitle: string;
  personaDetail: string;
  flowSteps: string[];
  mustFeatures: string[];
  uxNotes: string[];
}

export const MIN_CANVAS_ZOOM = 0.25;
export const MAX_CANVAS_ZOOM = 2.0;

export const ARTBOARD_SPECS: ReadonlyArray<ArtboardSpec> = [
  {
    id: 'tokens',
    code: 'FRAME 01',
    title: 'Design Tokens & Komponen',
    dimensions: '420 × 760',
    width: 420,
    height: 760
  },
  {
    id: 'desktop',
    code: 'FRAME 02',
    title: 'Layar Utama Desktop',
    dimensions: '1280 × 800',
    width: 1280,
    height: 800
  },
  {
    id: 'mobile',
    code: 'FRAME 03',
    title: 'Layar Utama Mobile',
    dimensions: '390 × 844',
    width: 390,
    height: 844
  },
  {
    id: 'flow',
    code: 'FRAME 04',
    title: 'Alur & Catatan UX',
    dimensions: '420 × 760',
    width: 420,
    height: 760
  }
];

export function getDefaultArtboardPositions(): ArtboardPositions {
  return {
    tokens: { x: 0, y: 0 },
    desktop: { x: 490, y: 0 },
    mobile: { x: 1840, y: 0 },
    flow: { x: 2300, y: 0 }
  };
}

export function clampCanvasZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.min(MAX_CANVAS_ZOOM, Math.max(MIN_CANVAS_ZOOM, Math.round(zoom * 1000) / 1000));
}

export interface CanvasBoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ViewportInsets {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
}

export interface DesignTokenOverrides {
  accent?: string;
  fontPairId?: string;
  radius?: string;
}

export interface FontPairOption {
  id: string;
  label: string;
  heading: string;
  body: string;
  mono: string;
  sampleClass?: string;
}

export const DESIGN_ACCENT_SWATCHES: ReadonlyArray<{ label: string; hex: string }> = [
  { label: 'Indigo', hex: '#4F46E5' },
  { label: 'Deep Indigo', hex: '#4338CA' },
  { label: 'Obsidian', hex: '#171717' },
  { label: 'Emerald', hex: '#059669' },
  { label: 'Ocean', hex: '#0284C7' },
  { label: 'Amber', hex: '#D97706' },
  { label: 'Rose', hex: '#E11D48' }
];

export const DESIGN_FONT_PAIRS: ReadonlyArray<FontPairOption> = [
  {
    id: 'editorial',
    label: 'Newsreader + Instrument Sans',
    heading: 'Newsreader',
    body: 'Instrument Sans',
    mono: 'IBM Plex Mono'
  },
  {
    id: 'modern-saas',
    label: 'Plus Jakarta Sans + Inter',
    heading: 'Plus Jakarta Sans',
    body: 'Plus Jakarta Sans',
    mono: 'IBM Plex Mono'
  },
  {
    id: 'expressive',
    label: 'Fraunces + DM Sans',
    heading: 'Fraunces',
    body: 'DM Sans',
    mono: 'JetBrains Mono'
  },
  {
    id: 'clean-grotesk',
    label: 'Manrope + Public Sans',
    heading: 'Manrope',
    body: 'Public Sans',
    mono: 'IBM Plex Mono'
  }
];

export const DESIGN_RADIUS_OPTIONS: ReadonlyArray<{ id: string; label: string; value: string; px: number }> = [
  { id: 'sharp', label: 'Tajam', value: '4px', px: 4 },
  { id: 'soft', label: 'Halus', value: '10px', px: 10 },
  { id: 'modern', label: 'Modern', value: '16px', px: 16 },
  { id: 'pill', label: 'Bulat', value: '24px', px: 24 }
];

export function applyTokenOverridesToDesignMd(
  markdown: string,
  overrides: DesignTokenOverrides
): string {
  let next = markdown || '';
  const fontPair = overrides.fontPairId
    ? DESIGN_FONT_PAIRS.find((pair) => pair.id === overrides.fontPairId)
    : undefined;

  const lines: string[] = [];
  if (overrides.accent) lines.push(`- **Accent Primary**: \`${overrides.accent.toUpperCase()}\``);
  if (fontPair) {
    lines.push(`- **Heading Font**: \`${fontPair.heading}\``);
    lines.push(`- **Body Font**: \`${fontPair.body}\``);
    lines.push(`- **Mono Font**: \`${fontPair.mono}\``);
  }
  if (overrides.radius) lines.push(`- **Corner Radius**: \`${overrides.radius}\``);
  if (lines.length === 0) return next;

  const blockStart = '<!-- design-tokens-override:start -->';
  const blockEnd = '<!-- design-tokens-override:end -->';
  const block = `${blockStart}\n## Token Desain Aktif\n${lines.join('\n')}\n${blockEnd}`;

  const existingRe = /<!-- design-tokens-override:start -->[\s\S]*?<!-- design-tokens-override:end -->/;
  if (existingRe.test(next)) {
    next = next.replace(existingRe, block);
  } else {
    next = `${next.trimEnd()}\n\n${block}\n`;
  }
  return next;
}

export function computeFitCamera(
  positions: ArtboardPositions,
  viewportWidth: number,
  viewportHeight: number,
  extraBoxes: CanvasBoundingBox[] = [],
  insets?: ViewportInsets
): CameraState {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const spec of ARTBOARD_SPECS) {
    const pos = positions[spec.id];
    minX = Math.min(minX, pos.x);
    minY = Math.min(minY, pos.y - 34); // include Figma label height above frame
    maxX = Math.max(maxX, pos.x + spec.width);
    maxY = Math.max(maxY, pos.y + spec.height);
  }

  for (const box of extraBoxes) {
    minX = Math.min(minX, box.x);
    minY = Math.min(minY, box.y - 34);
    maxX = Math.max(maxX, box.x + box.width);
    maxY = Math.max(maxY, box.y + box.height);
  }

  const worldW = Math.max(1, maxX - minX);
  const worldH = Math.max(1, maxY - minY);

  const padX = viewportWidth < 640 ? 20 : 52;
  const padLeft = insets?.left ?? padX;
  const padRight = insets?.right ?? padX;
  const padTop = insets?.top ?? (viewportWidth < 640 ? 28 : 44);
  const padBottom = insets?.bottom ?? (viewportWidth < 640 ? 128 : 104);

  const availW = Math.max(160, viewportWidth - padLeft - padRight);
  const availH = Math.max(160, viewportHeight - padTop - padBottom);

  const fitZoom = clampCanvasZoom(Math.min(availW / worldW, availH / worldH, 1));
  const x = Math.round(padLeft + (availW - worldW * fitZoom) / 2 - minX * fitZoom);
  const y = Math.round(padTop + (availH - worldH * fitZoom) / 2 - minY * fitZoom);

  return { x, y, zoom: fitZoom };
}

export function computeFocusFrameCamera(
  box: CanvasBoundingBox,
  viewportWidth: number,
  viewportHeight: number,
  insets?: ViewportInsets
): CameraState {
  const padX = viewportWidth < 640 ? 20 : 60;
  const padLeft = insets?.left ?? padX;
  const padRight = insets?.right ?? padX;
  const padTop = (insets?.top ?? (viewportWidth < 640 ? 20 : 40)) + 44; // room for inverse-scaled frame label & action bar
  const padBottom = insets?.bottom ?? (viewportWidth < 640 ? 124 : 96);

  const availW = Math.max(160, viewportWidth - padLeft - padRight);
  const availH = Math.max(160, viewportHeight - padTop - padBottom);

  const targetZoom = clampCanvasZoom(Math.min(availW / box.width, availH / box.height, 1.15));
  const x = Math.round(padLeft + (availW - box.width * targetZoom) / 2 - box.x * targetZoom);
  const y = Math.round(padTop + (availH - box.height * targetZoom) / 2 - box.y * targetZoom);

  return { x, y, zoom: targetZoom };
}

function matchCssVar(cssText: string, names: string[]): string | null {
  for (const name of names) {
    const re = new RegExp(`--${name}\\s*:\\s*([^;\\n}]+)`, 'i');
    const match = cssText.match(re);
    if (match && match[1]) {
      const val = match[1].trim();
      if (/^#[0-9a-f]{3,8}$/i.test(val) || /^(rgb|hsl)a?\(/i.test(val)) {
        return val;
      }
    }
  }
  return null;
}

export function extractTokensFromCanvas(
  html: string,
  presetMeta: DesignPresetMeta,
  designMd = ''
): ExtractedDesignTokens {
  const fromAi = Boolean(html.trim());
  const styleBlock = html.match(/<style[^>]*>([\s\S]*?)<\/style>/i)?.[1] || '';

  const hexMatchesFromDesign = designMd.match(/#[0-9a-fA-F]{6}\b/g) || [];
  const bg =
    matchCssVar(styleBlock, ['bg', 'background', 'cream', 'canvas']) ||
    presetMeta.palette.bg;
  const surface =
    matchCssVar(styleBlock, ['surface', 'card', 'paper', 'panel']) ||
    presetMeta.palette.surface;
  const ink =
    matchCssVar(styleBlock, ['ink', 'text', 'fg', 'foreground', 'charcoal']) ||
    presetMeta.palette.ink;
  const muted =
    matchCssVar(styleBlock, ['muted', 'text-muted', 'secondary']) ||
    presetMeta.palette.muted;
  const border =
    matchCssVar(styleBlock, ['line', 'border', 'stroke', 'divider']) ||
    presetMeta.palette.border;
  const accent =
    matchCssVar(styleBlock, ['accent', 'primary', 'brand', 'indigo']) ||
    hexMatchesFromDesign.find(
      (hex) =>
        hex.toUpperCase() !== bg.toUpperCase() &&
        hex.toUpperCase() !== ink.toUpperCase() &&
        hex.toUpperCase() !== surface.toUpperCase()
    ) ||
    presetMeta.palette.accent;
  const accentHover =
    matchCssVar(styleBlock, ['accent-hover', 'primary-hover', 'accent-dark']) ||
    presetMeta.palette.accentHover;

  return {
    bg,
    surface,
    ink,
    muted,
    border,
    accent,
    accentHover,
    headingFont: presetMeta.typography.heading,
    bodyFont: presetMeta.typography.body,
    monoFont: presetMeta.typography.mono,
    radius: presetMeta.radius,
    sourceLabel: fromAi ? 'TOKEN DESAIN AI + DESIGN.MD' : `PRESET · ${presetMeta.label.toUpperCase()}`
  };
}

function cleanBulletLines(content: string, limit: number): string[] {
  return content
    .split('\n')
    .map((line) =>
      line
        .replace(/^[-*•]\s+/, '')
        .replace(/^\d+[.)]\s+/, '')
        .replace(/^#+\s+/, '')
        .replace(/\*\*/g, '')
        .trim()
    )
    .filter((line) => line.length >= 6)
    .slice(0, limit);
}

export function extractUxSummaryFromPrd(
  prd: PrdDocument,
  sections: PrdSection[],
  revisionPrompt = ''
): ExtractedUxSummary {
  const byId = new Map(sections.map((s) => [s.id, s]));

  const alurContent = byId.get('alur')?.content || '';
  const fiturContent = byId.get('fitur')?.content || '';
  const personaContent = byId.get('persona')?.content || '';
  const nonFungsionalContent = byId.get('nonfungsional')?.content || '';

  const flowSteps = cleanBulletLines(alurContent, 5);
  const mustFeatures = cleanBulletLines(fiturContent, 4);
  const personaLines = cleanBulletLines(personaContent, 2);
  const nfrLines = cleanBulletLines(nonFungsionalContent, 2);

  const uxNotes: string[] = [];
  if (revisionPrompt.trim()) {
    uxNotes.push(`Revisi aktif: ${revisionPrompt.trim()}`);
  }
  for (const note of nfrLines) {
    uxNotes.push(note);
  }
  if (uxNotes.length < 3) {
    uxNotes.push('Sediakan state loading, kosong, dan error yang jelas tanpa teks mentah.');
    uxNotes.push('Pastikan target sentuh mobile >= 44px dan bebas overflow horizontal.');
  }

  return {
    personaTitle: personaLines[0] || `Pengguna utama ${prd.title}`,
    personaDetail: personaLines[1] || prd.idea.slice(0, 140),
    flowSteps:
      flowSteps.length > 0
        ? flowSteps
        : [
            `Buka layar utama ${prd.title} dan pahami aksi inti.`,
            'Isi atau pilih data utama dalam satu alur ringkas.',
            'Tinjau hasil seketika lalu simpan atau ekspor.'
          ],
    mustFeatures:
      mustFeatures.length > 0
        ? mustFeatures
        : ['Alur inti produk MVP', 'Validasi input yang ramah pengguna', 'Ringkasan status real-time'],
    uxNotes: uxNotes.slice(0, 4)
  };
}

export interface HarnessLayoutInput {
  frameId: string;
  width: number;
  height: number;
}

export function computeHarnessFramePositions(
  frames: ReadonlyArray<HarnessLayoutInput>,
  existingPositions: Record<string, ArtboardPosition>,
  manualIds?: ReadonlySet<string>
): Record<string, ArtboardPosition> {
  const next: Record<string, ArtboardPosition> = {};
  const placedBoxes: CanvasBoundingBox[] = [];
  const gap = 70;
  const rowY = 920;

  // Keep manually dragged or already-positioned frames first
  for (const frame of frames) {
    const existing = existingPositions[frame.frameId];
    if (existing && (manualIds?.has(frame.frameId) || existingPositions[frame.frameId])) {
      next[frame.frameId] = existing;
      placedBoxes.push({
        x: existing.x,
        y: existing.y,
        width: frame.width,
        height: frame.height
      });
    }
  }

  // Place new frames side-by-side without overlapping any existing/manual frame
  for (const frame of frames) {
    if (next[frame.frameId]) continue;
    let candidateX = 0;
    const candidateY = rowY;
    let collision = true;
    while (collision) {
      collision = false;
      for (const box of placedBoxes) {
        const xOverlap =
          candidateX < box.x + box.width + gap && candidateX + frame.width + gap > box.x;
        const yOverlap =
          candidateY < box.y + box.height + gap && candidateY + frame.height + gap > box.y;
        if (xOverlap && yOverlap) {
          candidateX = box.x + box.width + gap;
          collision = true;
          break;
        }
      }
    }
    const pos = { x: candidateX, y: candidateY };
    next[frame.frameId] = pos;
    placedBoxes.push({
      x: pos.x,
      y: pos.y,
      width: frame.width,
      height: frame.height
    });
  }

  return next;
}

export function formatFrameLiveStatus(updatedAt: string, nowMs = Date.now()): string {
  const ts = new Date(updatedAt).getTime();
  if (!Number.isFinite(ts)) return 'Live';
  const diffMs = Math.max(0, nowMs - ts);
  if (diffMs <= 90_000) {
    return 'Live · Diperbarui baru saja';
  }
  if (diffMs < 3_600_000) {
    const mins = Math.max(1, Math.round(diffMs / 60_000));
    return `Live · ${mins}m lalu`;
  }
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `Live · ${hh}:${mm}`;
}
