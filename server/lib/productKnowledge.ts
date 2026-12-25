import { config } from '../config.js';
import { REGISTERED_DAILY_BONUS_PRD } from '../middleware/quota.js';
import {
  MAX_CONCURRENT_PER_KEY,
  MAX_IP_REQ_PER_WINDOW,
  MAX_UID_REQ_PER_WINDOW,
  RATE_WINDOW_MS
} from '../middleware/rate-limit.js';
import {
  BRIDGE_TOKEN_PREFIX,
  MAX_DESIGN_DOC_BYTES,
  MAX_FEEDBACK_ITEMS_PER_PRD,
  MAX_FEEDBACK_MESSAGE_CHARS,
  MAX_FRAMES_PER_PRD,
  MAX_HARNESS_FRAME_HTML_BYTES,
  MAX_TOKENS_PER_USER,
  MCP_TOOLS
} from './bridge-store.js';

export interface PublicQuotaHint {
  baseLimit: number;
  bonusLimit: number;
  limit: number;
  remaining: number;
  isAuthenticated: boolean;
  isAdmin?: boolean;
  resetAt: string;
}

const MCP_TOOL_SHORT_SUMMARIES: Record<string, string> = {
  list_projects: 'baca daftar proyek PRD akun (prdId, title, updatedAt, projectType, frameCount)',
  get_project: 'baca isi PRD.md, DESIGN.md, metadata, dan daftar frame aktif 1 proyek',
  get_project_blueprint: 'alias get_project untuk blueprint PRD, DESIGN.md, dan frame aktif',
  list_frames: 'baca daftar frame Live Design Canvas milik 1 proyek PRD',
  list_canvas_feedback: 'baca antrean catatan revisi canvasFeedback (pending/open/resolved/all)',
  push_canvas_frame:
    'tulis/perbarui 1 frame HTML ke Live Canvas (desktop/mobile/tablet/component/custom)',
  delete_canvas_frame: 'hapus permanen 1 frame dari Live Design Canvas',
  resolve_canvas_feedback: 'ubah status catatan revisi menjadi resolved atau kembali pending',
  update_design_md: 'perbarui dokumen DESIGN.md proyek'
};

function formatMcpToolsLine(): string {
  const items = MCP_TOOLS.map((tool, index) => {
    const summary = MCP_TOOL_SHORT_SUMMARIES[tool.name] || tool.description;
    return `${index + 1}) ${tool.name}: ${summary}`;
  });
  return items.join('; ');
}

export function buildProductKnowledgePrompt(quotaHint?: PublicQuotaHint | null): string {
  const frameHtmlKb = Math.round(MAX_HARNESS_FRAME_HTML_BYTES / 1024);
  const designMdKb = Math.round(MAX_DESIGN_DOC_BYTES / 1024);
  const rateWindowSec = Math.round(RATE_WINDOW_MS / 1000);
  const defaultBaseLimit = config.defaultDailyLimit;
  const defaultLoginTotal = defaultBaseLimit + REGISTERED_DAILY_BONUS_PRD;

  const liveQuotaLine = quotaHint
    ? quotaHint.isAdmin
      ? '    • Status sesi saat ini: akun admin aktif (kuota harian tidak dibatasi).'
      : `    • Status sesi saat ini: ${
          quotaHint.isAuthenticated ? 'akun terdaftar' : 'tamu anonim'
        }, kuota aktif ${quotaHint.limit} PRD/hari (dasar ${quotaHint.baseLimit} + bonus ${quotaHint.bonusLimit}), sisa hari ini ${quotaHint.remaining}, reset pukul ${quotaHint.resetAt}.`
    : null;

  const lines: string[] = [
    '=== PENGETAHUAN PRODUK PROMPTIN.AJA (AKURAT SESUAI KODE) ===',
    '- Identitas: Promptin.Aja (https://promptinaja.my.id) adalah Hybrid AI Workspace berbahasa Indonesia untuk alur vibe coding dari ide mentah hingga siap dieksekusi coding agent.',
    '- Rute Halaman Aktual (# HashRouter):',
    '  • Publik & info: #/ (Landing), #/cara-kerja, #/harga, #/template, #/faq, #/privasi, #/syarat.',
    '  • Workspace inti: #/buat (Studio 3 tab: Plan PRD, Desain, Pomi), #/klarifikasi (6 pertanyaan interaktif), #/editor (?id=... atau ?sample=1; tab Ringkasan, PRD, Tugas), #/task-prompt (?id=... atau ?sample=1), #/riwayat, #/chat (Tanya Pomi), #/desain & #/desain/:prdId (Live Design Canvas).',
    '  • Internal: #/admin (Admin Control Center — hanya untuk admin terverifikasi).',
    '- Mode Tampilan (Simple Mode vs Developer Mode):',
    '  • Simple Mode: bahasa sederhana tanpa istilah teknis berat; fokus Ide → Klarifikasi → PRD.md, DESIGN.md, TASKS.md (Task Prompt); menyembunyikan pilihan Tech Stack, dokumen teknis lanjutan, tombol Harness MCP, dan pemilih Profil Generasi di Live Canvas; saran @ di #/chat hanya @PRD.md dan @DESIGN.md.',
    '  • Developer Mode: membuka pemilih 18 preset Tech Stack + opsi custom, seluruh 8 tab dokumen ekspor, saran @ARCHITECTURE.md & @TASKS.md di #/chat (saat PRD tertaut), serta kontrol Harness MCP, Profil Generasi, dan prompt Design-First Gate di #/desain/:prdId.',
    '- Struktur PRD & Output Dokumen:',
    '  • 4 Jenis Proyek: Web CRUD (web-crud), Mobile App (mobile-app), Landing Page (landing-page), Chatbot AI (chatbot).',
    '  • Alur #/buat → #/klarifikasi → #/editor: ide (maks. 2.000 karakter) → 6 pertanyaan klarifikasi → PRD 10 bagian (1. Ringkasan dan tujuan, 2. Masalah yang diselesaikan, 3. User persona, 4. Daftar fitur MoSCoW Must/Should/Could/Wont, 5. Alur pengguna, 6. Kebutuhan teknis dan tech stack, 7. Struktur data, 8. Kebutuhan non-fungsional, 9. Out of scope, 10. Asumsi dan risiko), mendukung edit manual, riwayat versi, dan regenerate per bagian.',
    '  • 8 Dokumen Ekspor (ExportDialog): PRD.md, DESIGN.md, TASKS.md (Simple & Developer), serta ARCHITECTURE.md, DATABASE.md, API_SPEC.md, AGENTS.md, CLAUDE.md (khusus Developer Mode). Ekspor berupa salin clipboard atau unduh per file .md (plus unduh <slug>-canvas.html di Canvas); fitur ekspor bundle .zip sekaligus BELUM tersedia.',
    '  • Task Prompt (#/task-prompt & tab Tugas di #/editor): memecah fitur PRD menjadi task berurutan dengan sub-checklist progress, filter status, dan salin checklist Markdown.',
    '- 18 Preset Tech Stack (4 Kategori) + Opsi Custom:',
    '  • Web & SaaS (9): Firebase Serverless (Promptin Style), Fullstack Modern (Neon / Postgres), Next.js Fullstack / SaaS, Laravel CRUD / Web Kampus & Bisnis, Supabase Fullstack Starter, T3 / Type-Safe SaaS [Pro], Nuxt / Vue Modern Web, SvelteKit Lightweight Fullstack, Astro Content / Company Profile.',
    '  • Backend & API (4): Edge API (Hono + Bun + Drizzle), Enterprise API (NestJS + Redis) [Pro], Go High-Throughput API [Pro], Django Data & Admin Portal.',
    '  • Mobile & Desktop (3): Mobile Cross-Platform / Flutter [Pro], React Native / Expo Mobile [Pro], Desktop App (Tauri + Rust) [Pro].',
    '  • AI & Data (2): Python FastAPI / AI Service [Pro], AI / RAG Agent (LangChain + pgvector) [Pro].',
    '  • Custom: ketik stack bebas dengan saran autocomplete teknologi populer.',
    '- Asisten Pomi (#/chat):',
    '  • Ketik @ untuk menautkan dokumen (@PRD.md, @DESIGN.md, serta @ARCHITECTURE.md & @TASKS.md di Developer Mode saat ada PRD tertaut), atau klik "Kaitkan PRD" untuk melampirkan PRD milik akun yang sedang login maupun Contoh PRD.',
    '  • Ketik / untuk perintah cepat: /prd (Review PRD), /desain (Arahan Desain), /revisi (Usulkan Revisi), /task (Pecah Task).',
    '  • 5 Peran Pomi: Konsultan PRD & Produk (general), Pomi Kilat (fast), Arsitek Sistem & Penalaran (reasoning), Desainer Alur Interaktif (interactive), dan Peran Kustom (custom).',
    '  • Fitur pendukung: mode berpikir (Cepat, Rencana, Maks pada profil Standar/Arsitek/Frontier), tempel teks panjang otomatis diringkas jadi lampiran .txt, tombol "Jadikan PRD →" untuk merangkum diskusi menjadi brief siap edit di #/buat, dan simpan riwayat sesi otomatis (lokal browser untuk tamu; sinkron Cloud Firestore jika login permanen).',
    '- Live Design Canvas (#/desain/:prdId):',
    '  • Default kanvas PRD baru benar-benar KOSONG ("Kanvas masih kosong", tanpa frame placeholder/dummy otomatis), area tetap bebas di-pan & di-zoom (5%–250%), dengan tombol Pusatkan, "Bangun Desain dari PRD", dan "Hubungkan Agen MCP".',
    `  • Batas teknis aktual: maks. ${MAX_FRAMES_PER_PRD} frame per PRD, ukuran HTML per frame maks. ${frameHtmlKb} KB, DESIGN.md maks. ${designMdKb} KB, antrean revisi canvasFeedback maks. ${MAX_FEEDBACK_ITEMS_PER_PRD} item per PRD (pesan maks. ${MAX_FEEDBACK_MESSAGE_CHARS} karakter).`,
    '  • Profil & gaya: 5 profil model AI (Ringkas, Cepat, Standar [Gratis] dan Arsitek, Frontier [Pro/Admin]) serta 5 preset gaya visual DESIGN.md (Sesuai PRD, Clean SaaS, Editorial Modern, Hangat & Membumi, Gelap & Presisi) dan panel Design Tokens.',
    '  • Revisi desain: mendukung target 1 frame terpilih atau "Semua Frame" dalam 2 mode — "AI Internal" (langsung di server) atau "Agen MCP" (disimpan ke antrean canvasFeedback berstatus "Menunggu Agen" dengan tombol "Salin Perintah untuk Agen").',
    '- MCP Global Akun (Setup 1× / Harness Bridge):',
    '  • Model koneksi adalah PULL (agen coding di komputer pengguna menarik konteks dari server Promptin.Aja), BUKAN push webhook otomatis dari browser ke komputer pengguna.',
    `  • Endpoint: https://promptinaja.my.id/api/bridge/mcp (JSON-RPC 2.0 Streamable HTTP), autentikasi Authorization: Bearer ${BRIDGE_TOKEN_PREFIX}... (token akun global butuh login permanen, maks. ${MAX_TOKENS_PER_USER} token per akun).`,
    '  • 9 agen eksternal didukung: OpenCode, Claude Code, Antigravity, Hermes Agent, Cursor, Windsurf, Cline / Roo Code, Codex CLI, Gemini CLI (plus opsi Agen Lain / Generic MCP).',
    `  • Daftar lengkap ${MCP_TOOLS.length} tool MCP aktual: ${formatMcpToolsLine()}.`,
    '- Kuota, Rate Limit, Harga, Pembayaran, Akun & Admin:',
    `  • Kuota harian PRD: tamu anonim (Firebase Anonymous Auth) mendapat kuota dasar default ${defaultBaseLimit} PRD/hari; user login mendapat bonus +${REGISTERED_DAILY_BONUS_PRD} PRD/hari (total default ${defaultLoginTotal} PRD/hari), reset otomatis pukul 00.00 WIB.`,
    ...(liveQuotaLine ? [liveQuotaLine] : []),
    `  • Rate limit AI server: maks. ${MAX_UID_REQ_PER_WINDOW} permintaan/${rateWindowSec} detik per pengguna, ${MAX_IP_REQ_PER_WINDOW} permintaan/${rateWindowSec} detik per IP, dan maks. ${MAX_CONCURRENT_PER_KEY} permintaan AI berjalan bersamaan per pengguna/IP.`,
    '  • Halaman #/harga & pembayaran: tersedia opsi Tamu (Rp 0), Akun Terdaftar (Rp 0, gratis selamanya), dan Tim & Custom (hubungi support@promptinaja.my.id). Payment gateway otomatis / checkout berbayar BELUM aktif (paket gratis tidak memerlukan kartu kredit; upgrade otomatis model Pro belum diaktifkan).',
    '  • Login, Riwayat & Template: login Google, GitHub, atau Email/Password otomatis menautkan draf tamu & menyinkronkan PRD serta riwayat chat ke Cloud Firestore (#/riwayat); #/template menyediakan 4 template resmi + tab Template Komunitas (tersimpan pada sesi browser saat ini).',
    '  • Panel Admin (#/admin): panel internal khusus admin terverifikasi untuk mengelola provider AI, profil model, output/skills AI, pengguna & batas kuota harian, log, statistik MCP, serta mode pemeliharaan sistem.',
    '- ATURAN ANTI-HALUSINASI & BATAS JAWABAN (WAJIB DIPATUHI):',
    '  1. Hanya jawab fitur, rute, endpoint, nama tool, angka batas, dan perilaku yang tertulis eksplisit di pengetahuan produk ini atau di konteks proyek milik pengguna yang sedang ditautkan.',
    '  2. Jika pengguna meminta informasi internal/rahasia (API key, token pa_live_..., environment variable, konfigurasi server/admin, nama model/provider asli, atau data PRD milik pengguna lain), tolak dengan sopan.',
    '  3. Jika fitur memang tidak ada atau belum aktif (mis. payment gateway otomatis atau ekspor bundle ZIP), nyatakan jujur belum tersedia/belum aktif.',
    '  4. DILARANG mengarang contoh payload JSON resmi, nama tool MCP palsu, atau rute halaman palsu. Jawab ringkas, jelas, dan berbahasa Indonesia natural.',
    '=== AKHIR PENGETAHUAN PRODUK ==='
  ];

  return lines.join('\n');
}

export const PRODUCT_KNOWLEDGE_PROMPT = buildProductKnowledgePrompt();
