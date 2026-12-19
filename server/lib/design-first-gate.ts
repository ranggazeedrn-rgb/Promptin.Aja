export const DESIGN_FIRST_GATE_MARKER = 'DESIGN-FIRST GATE';
export const PUBLIC_APP_ORIGIN = 'https://promptinaja.my.id';

export interface DesignFirstGateOptions {
  title?: string;
  prdId?: string | null;
}

function resolveCanvasUrl(prdId?: string | null): string {
  const cleanId =
    typeof prdId === 'string' && prdId.trim() && prdId.trim() !== 'sample'
      ? prdId.trim()
      : ':prdId';
  return `${PUBLIC_APP_ORIGIN}/#/desain/${cleanId}`;
}

function resolveCanvasHash(prdId?: string | null): string {
  const cleanId =
    typeof prdId === 'string' && prdId.trim() && prdId.trim() !== 'sample'
      ? prdId.trim()
      : ':prdId';
  return `#/desain/${cleanId}`;
}

function hasDesignFirstGate(markdown: string): boolean {
  return /DESIGN-FIRST GATE/i.test(markdown.slice(0, 1200));
}

export function buildDesignFirstGateBlock(options: DesignFirstGateOptions = {}): string {
  const cleanTitle = options.title?.trim() || 'proyek ini';
  const cleanPrdId =
    typeof options.prdId === 'string' && options.prdId.trim() && options.prdId.trim() !== 'sample'
      ? options.prdId.trim()
      : null;
  const prdRef = cleanPrdId ? `\`${cleanPrdId}\`` : '`:prdId` (cek lewat `list_projects`)';
  const canvasHash = resolveCanvasHash(cleanPrdId);
  const canvasUrl = resolveCanvasUrl(cleanPrdId);

  return [
    '> **WAJIB DIIKUTI — DESIGN-FIRST GATE (2 TAHAP)**',
    `> Proyek: **${cleanTitle}** · \`prdId\`: ${prdRef} · Live Canvas: ${canvasUrl}`,
    '>',
    '> **TAHAP 1 — DESAIN DULU (WAJIB, TANPA TULIS FILE LOKAL)**',
    '> 1. Panggil tool MCP Promptin.Aja `get_project` (dan `list_frames` / `list_canvas_feedback` bila perlu) untuk membaca `PRD.md`, `DESIGN.md`, serta konteks terbaru proyek.',
    `> 2. Rancang layar utama (mis. Beranda, Fitur Utama, Form/Modal penting, tampilan Mobile \`390px\` dan/atau Desktop \`1280px\`) lalu kirim setiap layar sebagai frame HTML lengkap (maks. 150 KB/frame) ke Live Design Canvas (\`${canvasHash}\`) menggunakan tool MCP \`push_canvas_frame\`.`,
    '> 3. **DILARANG** membuat, menulis, atau mengubah file kode lokal (frontend, backend, database, config, `package.json`, dll.) sebelum pengguna meninjau dan menyetujui desain di Live Design Canvas.',
    `> 4. Setelah semua frame terkirim ke Live Design Canvas, **BERHENTI**: tampilkan ringkasan layar yang dibuat dan tautan \`${canvasUrl}\`, lalu akhiri dengan pertanyaan:`,
    '>    *"Apakah desain ini sudah sesuai untuk dilanjutkan ke pembuatan fullstack?"*',
    '>',
    '> **TAHAP 2 — BUILD FULLSTACK (SETELAH ACC PENGGUNA)**',
    '> - Hanya setelah pengguna menyetujui (atau selesai merevisi frame di Live Canvas), ambil frame & catatan revisi final lewat `get_project`, `list_frames`, dan `list_canvas_feedback`, lalu bangun file frontend, backend, database, dan konfigurasi lokal sesuai `PRD.md` & `DESIGN.md`.'
  ].join('\n');
}

export function buildAgentsDesignFirstGateSummary(prdId?: string | null): string {
  const cleanPrdId =
    typeof prdId === 'string' && prdId.trim() && prdId.trim() !== 'sample'
      ? prdId.trim()
      : null;
  const canvasHash = resolveCanvasHash(cleanPrdId);

  return [
    '## Design-First Gate (Wajib, 2 Tahap)',
    '',
    '1. **Tahap 1 — Desain Dulu (tanpa tulis file lokal):** Jika MCP Promptin.Aja terhubung, panggil `get_project` (dan `list_frames` bila perlu), kirim rancangan layar utama (Mobile `390px` dan/atau Desktop) ke Live Design Canvas (`' + canvasHash + '`) menggunakan `push_canvas_frame`. **DILARANG** membuat/mengubah file frontend, backend, config, atau `package.json` sebelum pengguna menyetujui desain. Setelah frame terkirim, **BERHENTI**, tampilkan ringkasan layar + tautan `' + canvasHash + '`, lalu tanya: *"Apakah desain ini sudah sesuai untuk dilanjutkan ke pembuatan fullstack?"*',
    '2. **Tahap 2 — Build Fullstack (setelah ACC):** Hanya setelah disetujui pengguna, baca frame & catatan revisi terbaru lewat `list_frames` dan `list_canvas_feedback`, lalu lanjutkan implementasi lokal sesuai `PRD.md` & `DESIGN.md`.'
  ].join('\n');
}

export function ensureDesignFirstGate(
  markdown: string,
  options: DesignFirstGateOptions = {}
): string {
  const trimmed = (markdown || '').trim();
  const block = buildDesignFirstGateBlock(options);
  if (!trimmed) {
    return `${block}\n`;
  }
  if (hasDesignFirstGate(trimmed)) {
    return trimmed;
  }
  return `${block}\n\n---\n\n${trimmed}`;
}

export function ensureAgentsDesignFirstGate(markdown: string, prdId?: string | null): string {
  const trimmed = (markdown || '').trim();
  const summary = buildAgentsDesignFirstGateSummary(prdId);
  if (!trimmed) {
    return `${summary}\n`;
  }
  if (hasDesignFirstGate(trimmed)) {
    return trimmed;
  }

  const firstHeadingEnd = trimmed.indexOf('\n');
  if (trimmed.startsWith('#') && firstHeadingEnd !== -1) {
    const heading = trimmed.slice(0, firstHeadingEnd).trim();
    const rest = trimmed.slice(firstHeadingEnd + 1).trim();
    return `${heading}\n\n${summary}\n\n${rest}`;
  }
  return `${summary}\n\n${trimmed}`;
}
