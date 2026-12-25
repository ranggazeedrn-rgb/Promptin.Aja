import { PRD_SECTION_DEFS } from '../middleware/validate.js';
import type {
  ClarifyQuestion,
  DesignStylePreset,
  PrdSection,
  PrdSectionId,
  ProjectTypeId,
  TaskPromptItem
} from '../types.js';
import type { ChatMessage } from './openai-client.js';

const PROJECT_TYPE_LABELS: Record<ProjectTypeId, string> = {
  'web-crud': 'Web CRUD (dasbor, inventaris, pencatatan berbasis data)',
  'mobile-app': 'Mobile App (aplikasi ponsel cepat, offline-ready)',
  'landing-page': 'Landing Page (satu halaman kampanye, satu tindakan utama)',
  chatbot: 'Chatbot (asisten percakapan berbasis basis pengetahuan)'
};

export function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const candidates: string[] = [trimmed];
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    candidates.unshift(fenceMatch[1].trim());
  }

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

export function buildClarifyMessages(idea: string, projectType: ProjectTypeId): ChatMessage[] {
  return [
    {
      role: 'system',
      content:
        'Kamu adalah product manager senior untuk Promptin.Aja. Tugasmu mengajukan 6 pertanyaan klarifikasi spesifik dalam bahasa Indonesia untuk mempertajam ide menjadi PRD yang siap dipakai vibe coding. ' +
        'Kembalikan HANYA JSON valid tanpa teks tambahan di luar JSON dengan skema: ' +
        '{ "questions": [ { "id": "string_camelCase", "tag": "[LABEL_SINGKAT]", "question": "pertanyaan jelas", "help": "penjelasan singkat 1 kalimat", "placeholder": "contoh jawaban", "quickPicks": ["opsi 1", "opsi 2", "opsi 3"] } ] }. ' +
        'Buat antara 5 sampai 8 pertanyaan yang mencakup pengguna sasaran, fitur wajib (MVP), alur utama, platform & autentikasi, batasan teknis/waktu/biaya, dan out of scope.'
    },
    {
      role: 'user',
      content:
        `Jenis proyek: ${PROJECT_TYPE_LABELS[projectType]}\n` +
        `Ide pengguna: ${idea}\n\n` +
        'Buat 6 pertanyaan klarifikasi yang relevan dengan ide ini dalam format JSON.'
    }
  ];
}

export function parseClarifyResponse(raw: string): ClarifyQuestion[] | null {
  const obj = extractJsonObject(raw);
  if (!obj || !Array.isArray(obj.questions)) return null;

  const out: ClarifyQuestion[] = [];
  for (let i = 0; i < obj.questions.length && out.length < 8; i++) {
    const item = obj.questions[i];
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const question = typeof rec.question === 'string' ? rec.question.trim() : '';
    if (!question) continue;
    const rawId = typeof rec.id === 'string' ? rec.id.trim().replace(/[^a-zA-Z0-9_-]/g, '') : '';
    const id = rawId || `q${i + 1}`;
    const rawTag = typeof rec.tag === 'string' ? rec.tag.trim() : `[PERTANYAAN ${i + 1}]`;
    const tag = rawTag.startsWith('[') ? rawTag : `[${rawTag}]`;
    const help =
      typeof rec.help === 'string' && rec.help.trim()
        ? rec.help.trim().slice(0, 240)
        : 'Tulis jawaban singkat atau tekan Lewati pertanyaan jika belum yakin.';
    const placeholder =
      typeof rec.placeholder === 'string' && rec.placeholder.trim()
        ? rec.placeholder.trim().slice(0, 200)
        : 'Tulis jawaban singkat di sini...';
    const quickPicks = Array.isArray(rec.quickPicks)
      ? rec.quickPicks
          .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
          .map((p) => p.trim().slice(0, 120))
          .slice(0, 4)
      : [];

    out.push({ id, tag, question: question.slice(0, 320), help, placeholder, quickPicks });
  }

  return out.length >= 5 ? out : null;
}

export type PrdBatchKey = 'A' | 'B';

export interface PrdBatchResult {
  title?: string;
  sections: PrdSection[];
}

export const PRD_BATCH_MAX_TOKENS = 3800;

export const PRD_BATCH_A_DEFS = PRD_SECTION_DEFS.slice(0, 5);
export const PRD_BATCH_B_DEFS = PRD_SECTION_DEFS.slice(5, 10);

export const PRD_BATCH_DEFS: Record<PrdBatchKey, readonly { id: PrdSectionId; title: string }[]> = {
  A: PRD_BATCH_A_DEFS,
  B: PRD_BATCH_B_DEFS
};

function formatAnswerLines(answers: Record<string, string>): string {
  const lines = Object.entries(answers)
    .map(([key, value]) => `- ${key}: ${value}`)
    .join('\n');
  return lines || '(Pengguna melewati semua pertanyaan klarifikasi)';
}

export function buildGeneratePrdBatchMessages(
  batch: PrdBatchKey,
  idea: string,
  projectType: ProjectTypeId,
  answers: Record<string, string>
): ChatMessage[] {
  const defs = PRD_BATCH_DEFS[batch];
  const offset = batch === 'A' ? 1 : 6;
  const sectionList = defs.map((s, idx) => `${offset + idx}. id="${s.id}" (${s.title})`).join('\n');

  const batchSpecificRules =
    batch === 'A'
      ? 'Sertakan field "title" (judul proyek singkat, maks 8 kata). Bagian "fitur" wajib memakai prioritas MoSCoW (Must, Should, Could, Won\'t). Bagian "alur" wajib berupa langkah bernomor ringkas.'
      : 'Fokus tajam pada aspek teknis & batasan: "teknis" sebutkan stack konkret, "data" sebutkan entitas & field utama, "nonfungsional" sebutkan metrik terukur, "outscope" tegas melarang fitur di luar MVP, "asumsi" pasangkan risiko dengan mitigasi singkat.';

  const schemaHint =
    batch === 'A'
      ? '{ "title": "judul singkat proyek", "sections": [ { "id": "...", "title": "...", "content": "markdown ringkas" } ] }'
      : '{ "sections": [ { "id": "...", "title": "...", "content": "markdown ringkas" } ] }';

  return [
    {
      role: 'system',
      content:
        `Kamu adalah product manager dan arsitek sistem senior Promptin.Aja. Susun Batch ${batch} (bagian ${offset}–${offset + defs.length - 1}) PRD berbahasa Indonesia yang tajam, konkret, dan siap dipakai AI coding tools. ` +
        'Gaya wajib: padat, terstruktur (### subjudul, - bullet, 1. bernomor, **tebal**), tanpa basa-basi panjang (~60–140 kata per bagian). ' +
        `Kembalikan HANYA JSON valid: ${schemaHint}. ` +
        `Wajib sertakan TEPAT ${defs.length} bagian dengan id persis:\n${sectionList}\n${batchSpecificRules}`
    },
    {
      role: 'user',
      content:
        `Jenis proyek: ${PROJECT_TYPE_LABELS[projectType]}\n` +
        `Ide awal: ${idea}\n` +
        `Klarifikasi:\n${formatAnswerLines(answers)}\n\n` +
        `Hasilkan JSON Batch ${batch} (${defs.length} bagian) yang ringkas dan siap eksekusi.`
    }
  ];
}

export function buildPrdBatchJsonSchema(batch: PrdBatchKey): Record<string, unknown> {
  const allowedIds = PRD_BATCH_DEFS[batch].map((d) => d.id);
  const properties: Record<string, unknown> = {
    sections: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', enum: allowedIds },
          title: { type: 'string' },
          content: { type: 'string' }
        },
        required: ['id', 'title', 'content']
      }
    }
  };
  const required = ['sections'];
  if (batch === 'A') {
    properties.title = { type: 'string' };
    required.unshift('title');
  }
  return {
    type: 'object',
    properties,
    required
  };
}

export function parseGeneratePrdBatchResponse(
  batch: PrdBatchKey,
  raw: string
): PrdBatchResult | null {
  const obj = extractJsonObject(raw);
  if (!obj || !Array.isArray(obj.sections)) return null;

  const defs = PRD_BATCH_DEFS[batch];
  const byId = new Map<PrdSectionId, string>();
  for (const item of obj.sections) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? (rec.id.trim() as PrdSectionId) : null;
    const content = typeof rec.content === 'string' ? rec.content.trim() : '';
    if (id && content && defs.some((d) => d.id === id)) {
      byId.set(id, content);
    }
  }

  if (byId.size < defs.length) {
    return null;
  }

  const rawTitle = typeof obj.title === 'string' ? obj.title.trim().slice(0, 140) : '';
  const sections: PrdSection[] = defs.map((def) => ({
    id: def.id,
    title: def.title,
    content: byId.get(def.id) || ''
  }));

  return rawTitle ? { title: rawTitle, sections } : { sections };
}

export function mergePrdBatches(
  batchA: PrdBatchResult,
  batchB: PrdBatchResult,
  fallbackTitle = 'Rencana Produk Baru'
): { title: string; sections: PrdSection[] } | null {
  const byId = new Map<PrdSectionId, string>();
  for (const section of [...batchA.sections, ...batchB.sections]) {
    if (!section || typeof section.id !== 'string' || typeof section.content !== 'string') {
      continue;
    }
    const content = section.content.trim();
    if (!content) continue;
    if (PRD_SECTION_DEFS.some((def) => def.id === section.id)) {
      byId.set(section.id, content);
    }
  }

  if (byId.size < PRD_SECTION_DEFS.length) {
    return null;
  }

  const title =
    batchA.title?.trim().slice(0, 140) ||
    batchB.title?.trim().slice(0, 140) ||
    fallbackTitle;

  const sections: PrdSection[] = PRD_SECTION_DEFS.map((def) => ({
    id: def.id,
    title: def.title,
    content: byId.get(def.id) || ''
  }));

  return { title, sections };
}

export function buildGeneratePrdMessages(
  idea: string,
  projectType: ProjectTypeId,
  answers: Record<string, string>
): ChatMessage[] {
  const sectionList = PRD_SECTION_DEFS.map((s, idx) => `${idx + 1}. id="${s.id}" (${s.title})`).join('\n');

  return [
    {
      role: 'system',
      content:
        'Kamu adalah product manager dan arsitek sistem berpengalaman untuk Promptin.Aja. Susun PRD terstruktur berbahasa Indonesia yang konkret, padat, dan siap dijadikan acuan AI coding tools tanpa basa-basi panjang. ' +
        'Kembalikan HANYA JSON valid dengan skema: { "title": "judul singkat proyek", "sections": [ { "id": "ringkasan", "title": "Ringkasan dan tujuan", "content": "Markdown (### subjudul, - bullet, 1. bernomor, **tebal**)" } ] }. ' +
        'Wajib sertakan TEPAT 10 bagian dengan id persis berikut:\n' +
        sectionList +
        '\nPastikan bagian "fitur" memakai prioritas MoSCoW (Must, Should, Could, Won\'t) dan bagian "outscope" tegas melarang fitur di luar MVP.'
    },
    {
      role: 'user',
      content:
        `Jenis proyek: ${PROJECT_TYPE_LABELS[projectType]}\n` +
        `Ide awal: ${idea}\n` +
        `Jawaban klarifikasi:\n${formatAnswerLines(answers)}\n\n` +
        'Hasilkan judul proyek dan 10 bagian PRD lengkap dalam format JSON.'
    }
  ];
}

export function parseGeneratePrdResponse(
  raw: string
): { title: string; sections: PrdSection[] } | null {
  const obj = extractJsonObject(raw);
  if (!obj || !Array.isArray(obj.sections)) return null;

  const byId = new Map<PrdSectionId, string>();
  for (const item of obj.sections) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? (rec.id.trim() as PrdSectionId) : null;
    const content = typeof rec.content === 'string' ? rec.content.trim() : '';
    if (id && content && PRD_SECTION_DEFS.some((d) => d.id === id)) {
      byId.set(id, content);
    }
  }

  if (byId.size < PRD_SECTION_DEFS.length) {
    return null;
  }

  const title =
    typeof obj.title === 'string' && obj.title.trim()
      ? obj.title.trim().slice(0, 140)
      : 'Rencana Produk Baru';

  const sections: PrdSection[] = PRD_SECTION_DEFS.map((def) => ({
    id: def.id,
    title: def.title,
    content: byId.get(def.id) || ''
  }));

  return { title, sections };
}

export function buildRegenerateSectionMessages(params: {
  title: string;
  projectType: ProjectTypeId;
  idea: string;
  answers: Record<string, string>;
  section: PrdSection;
  instruction: string;
}): ChatMessage[] {
  const answerLines = Object.entries(params.answers)
    .map(([key, value]) => `- ${key}: ${value}`)
    .join('\n');

  return [
    {
      role: 'system',
      content:
        'Kamu memperbarui HANYA satu bagian dari dokumen PRD Promptin.Aja dalam bahasa Indonesia dengan Markdown sederhana (### subjudul, - daftar, 1. bernomor, **tebal**). ' +
        'Kembalikan HANYA JSON valid: { "content": "isi markdown baru" }. Jangan ubah ruang lingkup bagian lain.'
    },
    {
      role: 'user',
      content:
        `Judul PRD: ${params.title}\n` +
        `Jenis proyek: ${PROJECT_TYPE_LABELS[params.projectType]}\n` +
        `Ide awal: ${params.idea}\n` +
        `Jawaban klarifikasi:\n${answerLines || '-'}\n\n` +
        `Bagian yang diperbarui: ${params.section.id} (${params.section.title})\n` +
        `Isi saat ini:\n${params.section.content}\n\n` +
        `Arahan revisi pengguna: ${params.instruction || 'Pertajam struktur, buat lebih konkret dan mudah diuji.'}`
    }
  ];
}

export function parseRegenerateResponse(raw: string): string | null {
  const obj = extractJsonObject(raw);
  if (obj && typeof obj.content === 'string' && obj.content.trim()) {
    return obj.content.trim();
  }
  const trimmed = raw.trim();
  if (trimmed && !trimmed.startsWith('{')) {
    return trimmed;
  }
  return null;
}

export function buildTasksMessages(
  title: string,
  projectType: ProjectTypeId,
  sections: PrdSection[]
): ChatMessage[] {
  const prdSummary = sections
    .map((s) => `## ${s.title}\n${s.content}`)
    .join('\n\n')
    .slice(0, 9000);

  return [
    {
      role: 'system',
      content:
        'Kamu memecah PRD menjadi urutan task prompt kecil berurutan untuk AI coding tools (vibe coding) dalam bahasa Indonesia. ' +
        'Setiap task harus fokus pada satu tahap kecil, mencantumkan Lingkup, Batasan (Out of scope), dan Kriteria selesai agar AI tidak mengarang fitur tambahan. ' +
        'Kembalikan HANYA JSON valid: { "tasks": [ { "n": 1, "title": "judul singkat", "tag": "[TAHAP]", "text": "prompt siap salin lengkap" } ] }. Buat 6 sampai 8 task.'
    },
    {
      role: 'user',
      content:
        `Judul proyek: ${title}\nJenis proyek: ${PROJECT_TYPE_LABELS[projectType]}\n\n` +
        `Dokumen PRD:\n${prdSummary}`
    }
  ];
}

export function parseTasksResponse(raw: string): TaskPromptItem[] | null {
  const obj = extractJsonObject(raw);
  if (!obj || !Array.isArray(obj.tasks)) return null;

  const out: TaskPromptItem[] = [];
  for (let i = 0; i < obj.tasks.length && out.length < 10; i++) {
    const item = obj.tasks[i];
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const title = typeof rec.title === 'string' ? rec.title.trim() : '';
    const text = typeof rec.text === 'string' ? rec.text.trim() : '';
    if (!title || !text) continue;
    const n = out.length + 1;
    const rawTag = typeof rec.tag === 'string' ? rec.tag.trim() : `[TAHAP ${n}]`;
    const tag = rawTag.startsWith('[') ? rawTag : `[${rawTag}]`;
    out.push({
      n,
      num: String(n).padStart(2, '0'),
      title: title.slice(0, 120),
      tag: tag.slice(0, 30),
      text
    });
  }

  return out.length >= 4 ? out : null;
}

export function buildExportAgentsMessages(
  format: 'agents' | 'claude',
  title: string,
  projectType: ProjectTypeId,
  sections: PrdSection[]
): ChatMessage[] {
  const filename = format === 'claude' ? 'CLAUDE.md' : 'AGENTS.md';
  const prdSummary = sections
    .map((s) => `## ${s.title}\n${s.content}`)
    .join('\n\n')
    .slice(0, 9000);

  return [
    {
      role: 'system',
      content:
        `Kamu menyusun file ${filename} berbahasa Indonesia sebagai panduan kerja AI coding tool berdasarkan PRD. ` +
        'Sertakan aturan wajib, ringkasan proyek, fitur Must, batasan Out of scope, tech stack, serta alur kerja bertahap. ' +
        'Jangan mengarang perintah CLI/skrip yang tidak ada di PRD. ' +
        'Kembalikan HANYA JSON valid: { "content": "isi markdown lengkap" }.'
    },
    {
      role: 'user',
      content:
        `Format: ${filename}\nJudul proyek: ${title}\nJenis proyek: ${PROJECT_TYPE_LABELS[projectType]}\n\n` +
        `PRD:\n${prdSummary}`
    }
  ];
}

export function parseExportAgentsResponse(raw: string): string | null {
  const obj = extractJsonObject(raw);
  if (obj && typeof obj.content === 'string' && obj.content.trim()) {
    return obj.content.trim();
  }
  const trimmed = raw.trim();
  if (trimmed && trimmed.startsWith('#')) {
    return trimmed;
  }
  return null;
}

const DESIGN_PRESET_GUIDANCE: Record<DesignStylePreset, string> = {
  otomatis: 'Pilih arah visual yang paling selaras dengan target pengguna, platform, dan tujuan produk di PRD.',
  'clean-saas':
    'Gaya Clean SaaS: latar terang netral (#F8FAFC / #FFFFFF), border halus 1px, aksen indigo/biru tegas, tipografi sans-serif bersih, kepadatan data nyaman untuk kerja harian.',
  editorial:
    'Gaya Editorial Modern: latar krem hangat (#FCFBF9), teks charcoal pekat (#171717), pairing serif elegan untuk judul + sans bersih untuk isi + monospace untuk label teknis, banyak whitespace.',
  'warm-craft':
    'Gaya Hangat & Membumi: permukaan lembut bertekstur kertas hangat (#FAF7F2), aksen hangat yang ramah pemula, sudut membulat lembut, hierarki sangat jelas.',
  'dark-tech':
    'Gaya Gelap & Presisi: latar gelap netral (#0B0D12), permukaan kartu bertingkat (#131722), border halus transparan, aksen elektrik kontras tinggi, fokus kecepatan teknis.'
};

export function buildExportDesignMessages(params: {
  title: string;
  projectType: ProjectTypeId;
  sections: PrdSection[];
  stylePreset: DesignStylePreset;
  direction: string;
}): ChatMessage[] {
  const prdSummary = params.sections
    .map((s) => `## ${s.title}\n${s.content}`)
    .join('\n\n')
    .slice(0, 9000);

  return [
    {
      role: 'system',
      content:
        'Kamu adalah product designer dan design-system architect senior untuk Promptin.Aja. ' +
        'Susun file DESIGN.md berbahasa Indonesia yang konkret, konsisten, dan siap dipakai sebagai panduan visual oleh AI coding tools (vibe coding) berdasarkan PRD proyek ini. ' +
        'Wajib mencakup bagian-bagian berikut dengan nilai konkret (bukan deskripsi abstrak):\n' +
        '1. Ringkasan Gaya & Prinsip Visual (arah visual, kepribadian antarmuka, dan hierarki informasi)\n' +
        '2. Palet Warna (tabel token dengan kode HEX pasti untuk latar utama, latar permukaan/kartu, teks utama, teks sekunder, border, aksen utama, dan status sukses/peringatan/error beserta aturan kontras)\n' +
        '3. Tipografi (pasangan font heading, isi, dan label/angka, skala ukuran mobile-desktop, bobot, serta line-height)\n' +
        '4. Tata Letak, Grid & Spasi (lebar kontainer maksimal, sistem grid, skala spasi, dan perilaku responsif 360px hingga desktop tanpa luapan horizontal)\n' +
        '5. Komponen Inti & State UI (aturan tombol, form/input, kartu, navigasi, serta wajib state loading, kosong, error, dan berhasil sesuai fitur PRD)\n' +
        '6. Motion, Aksesibilitas & Larangan Desain (durasi/easing transisi, fokus keyboard terlihat, target sentuh minimal 44px, dukungan prefers-reduced-motion, dan daftar larangan MUST-NOT agar AI coding tool tidak merusak konsistensi visual).\n' +
        'Kembalikan HANYA JSON valid tanpa teks tambahan di luar JSON: { "content": "isi DESIGN.md dalam format Markdown lengkap" }.'
    },
    {
      role: 'user',
      content:
        `Judul proyek: ${params.title}\n` +
        `Jenis proyek: ${PROJECT_TYPE_LABELS[params.projectType]}\n` +
        `Preset gaya visual: ${DESIGN_PRESET_GUIDANCE[params.stylePreset]}\n` +
        `Arahan tambahan pengguna: ${params.direction || 'Tidak ada arahan tambahan; sesuaikan sepenuhnya dengan persona dan alur di PRD.'}\n\n` +
        `Dokumen PRD:\n${prdSummary}`
    }
  ];
}

export function parseExportDesignResponse(raw: string): string | null {
  return parseExportAgentsResponse(raw);
}

