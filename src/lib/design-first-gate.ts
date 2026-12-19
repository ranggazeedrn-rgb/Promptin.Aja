export const DESIGN_FIRST_GATE_MARKER = 'DESIGN-FIRST GATE';
export const PUBLIC_APP_ORIGIN = 'https://promptinaja.my.id';

export interface DesignFirstGateOptions {
  title?: string;
  prdId?: string | null;
  hasRealPrd?: boolean;
}

function resolveCanvasUrl(prdId?: string | null): string {
  const cleanId = typeof prdId === 'string' && prdId.trim() && prdId.trim() !== 'sample'
    ? prdId.trim()
    : ':prdId';
  return `${PUBLIC_APP_ORIGIN}/#/desain/${cleanId}`;
}

function resolveCanvasHash(prdId?: string | null): string {
  const cleanId = typeof prdId === 'string' && prdId.trim() && prdId.trim() !== 'sample'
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
    `> 4. Setelah semua frame terkirim ke Live Design Canvas, **BERHENTI**: tampilkan ringkasan layar yang dibuat beserta tautan \`${canvasUrl}\`, lalu akhiri dengan pertanyaan:`,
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

export function buildDesignPromptForAgent(options: DesignFirstGateOptions = {}): string {
  const cleanTitle = options.title?.trim() || 'Proyek Promptin.Aja';
  const hasConcreteId =
    Boolean(options.hasRealPrd !== false) &&
    typeof options.prdId === 'string' &&
    options.prdId.trim().length > 0 &&
    options.prdId.trim() !== 'sample';
  const prdId = hasConcreteId ? options.prdId!.trim() : null;
  const canvasUrl = resolveCanvasUrl(prdId);
  const canvasHash = resolveCanvasHash(prdId);

  const projectLine = prdId
    ? `Kerjakan **TAHAP 1 — DESAIN DULU** untuk proyek **"${cleanTitle}"** (\`prdId\`: \`${prdId}\`) menggunakan MCP Promptin.Aja.`
    : `Kerjakan **TAHAP 1 — DESAIN DULU** untuk proyek **"${cleanTitle}"** menggunakan MCP Promptin.Aja (panggil \`list_projects\` lebih dulu untuk menemukan \`prdId\` proyek ini).`;

  const readLine = prdId
    ? `1. Panggil \`get_project\` dengan \`prdId: "${prdId}"\` (serta \`list_frames\` dan \`list_canvas_feedback\` bila ada revisi sebelumnya) untuk membaca \`PRD.md\` dan \`DESIGN.md\`.`
    : `1. Panggil \`list_projects\` lalu \`get_project\` (serta \`list_frames\` dan \`list_canvas_feedback\` bila perlu) untuk membaca \`PRD.md\` dan \`DESIGN.md\`.`;

  return [
    projectLine,
    '',
    '### TAHAP 1 — DESAIN DULU (WAJIB, TANPA TULIS FILE LOKAL)',
    readLine,
    `2. Buat rancangan UI/UX layar utama sesuai \`PRD.md\` & \`DESIGN.md\` (minimal Beranda, Fitur Utama, Form/Modal penting — ukuran Mobile \`390px\` dan/atau Desktop \`1280px\`), lalu kirim setiap layar sebagai HTML lengkap (maks. 150 KB/frame) ke Live Design Canvas (\`${canvasHash}\`) memakai tool MCP \`push_canvas_frame\`.`,
    '3. **DILARANG** membuat, menulis, atau mengubah file kode lokal apa pun (frontend, backend, database, config, `package.json`, dll.) pada tahap ini.',
    `4. Setelah semua frame terkirim, **BERHENTI**: tampilkan ringkasan layar yang dibuat dan tautan \`${canvasUrl}\`, lalu tanyakan:`,
    '   *"Apakah desain ini sudah sesuai untuk dilanjutkan ke pembuatan fullstack?"*',
    '',
    '### TAHAP 2 — TUNGGU ACC PENGGUNA',
    'Jangan mulai coding fullstack lokal sebelum saya menyetujui desain di Live Design Canvas.'
  ].join('\n');
}

export function buildFullstackPromptAfterAcc(options: DesignFirstGateOptions = {}): string {
  const cleanTitle = options.title?.trim() || 'Proyek Promptin.Aja';
  const hasConcreteId =
    Boolean(options.hasRealPrd !== false) &&
    typeof options.prdId === 'string' &&
    options.prdId.trim().length > 0 &&
    options.prdId.trim() !== 'sample';
  const prdId = hasConcreteId ? options.prdId!.trim() : null;

  const projectLine = prdId
    ? `Desain proyek **"${cleanTitle}"** (\`prdId\`: \`${prdId}\`) di Live Design Canvas sudah saya setujui (**ACC**). Lanjutkan ke **TAHAP 2 — BUILD FULLSTACK** di folder proyek lokal.`
    : `Desain proyek **"${cleanTitle}"** di Live Design Canvas sudah saya setujui (**ACC**). Lanjutkan ke **TAHAP 2 — BUILD FULLSTACK** di folder proyek lokal.`;

  const fetchLine = prdId
    ? `1. Panggil \`get_project\`, \`list_frames\`, dan \`list_canvas_feedback\` untuk \`prdId: "${prdId}"\` agar mengambil isi \`PRD.md\`, \`DESIGN.md\`, frame final, serta catatan revisi terbaru.`
    : `1. Panggil \`list_projects\`, lalu \`get_project\`, \`list_frames\`, dan \`list_canvas_feedback\` untuk mengambil isi \`PRD.md\`, \`DESIGN.md\`, frame final, serta catatan revisi terbaru.`;

  return [
    projectLine,
    '',
    fetchLine,
    '2. Terapkan struktur, warna, tipografi, dan alur layar dari frame final yang sudah disetujui.',
    '3. Bangun file frontend, backend, database, dan konfigurasi lokal sesuai `PRD.md` & `DESIGN.md` tanpa menambah fitur di luar ruang lingkup (Out of scope).',
    '4. Jika ada catatan revisi terbuka yang sudah kamu terapkan, konfirmasi dulu sebelum memanggil `resolve_canvas_feedback`.',
    '5. Setelah selesai, laporkan ringkasan file yang dibuat dan hasil build/verifikasi dengan jujur.'
  ].join('\n');
}
