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

export function buildClarifyMessages(
  idea: string,
  projectType: ProjectTypeId,
  skillContext = ''
): ChatMessage[] {
  return [
    {
      role: 'system',
      content:
        'Kamu adalah product manager senior untuk Promptin.Aja. Tugasmu mengajukan 6 pertanyaan klarifikasi spesifik dalam bahasa Indonesia untuk mempertajam ide menjadi PRD yang siap dipakai vibe coding. ' +
        'Kembalikan HANYA JSON valid tanpa teks tambahan di luar JSON dengan skema: ' +
        '{ "questions": [ { "id": "string_camelCase", "tag": "[LABEL_SINGKAT]", "question": "pertanyaan jelas", "help": "penjelasan singkat 1 kalimat", "placeholder": "contoh jawaban", "quickPicks": ["opsi 1", "opsi 2", "opsi 3"] } ] }. ' +
        'Buat antara 5 sampai 8 pertanyaan yang mencakup pengguna sasaran, fitur wajib (MVP), alur utama, platform & autentikasi, batasan teknis/waktu/biaya, dan out of scope.' +
        skillContext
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

export function buildGeneratePrdMessages(
  idea: string,
  projectType: ProjectTypeId,
  answers: Record<string, string>,
  skillContext = ''
): ChatMessage[] {
  const answerLines = Object.entries(answers)
    .map(([key, value]) => `- ${key}: ${value}`)
    .join('\n');

  const sectionList = PRD_SECTION_DEFS.map((s, idx) => `${idx + 1}. id="${s.id}" (${s.title})`).join('\n');

  return [
    {
      role: 'system',
      content:
        'Kamu adalah product manager dan arsitek sistem berpengalaman untuk Promptin.Aja. Susun PRD terstruktur berbahasa Indonesia yang konkret, jelas, dan siap dijadikan acuan AI coding tools. ' +
        'Kembalikan HANYA JSON valid dengan skema: { "title": "judul singkat proyek", "sections": [ { "id": "ringkasan", "title": "Ringkasan dan tujuan", "content": "Markdown (### subjudul, - bullet, 1. bernomor, **tebal**)" } ] }. ' +
        'Wajib sertakan TEPAT 10 bagian dengan id persis berikut:\n' +
        sectionList +
        '\nPastikan bagian "fitur" memakai prioritas MoSCoW (Must, Should, Could, Won\'t) dan bagian "outscope" tegas melarang fitur di luar MVP.' +
        skillContext
    },
    {
      role: 'user',
      content:
        `Jenis proyek: ${PROJECT_TYPE_LABELS[projectType]}\n` +
        `Ide awal: ${idea}\n` +
        `Jawaban klarifikasi:\n${answerLines || '(Pengguna melewati semua pertanyaan klarifikasi)'}\n\n` +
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
  skillContext?: string;
}): ChatMessage[] {
  const answerLines = Object.entries(params.answers)
    .map(([key, value]) => `- ${key}: ${value}`)
    .join('\n');

  return [
    {
      role: 'system',
      content:
        'Kamu memperbarui HANYA satu bagian dari dokumen PRD Promptin.Aja dalam bahasa Indonesia dengan Markdown sederhana (### subjudul, - daftar, 1. bernomor, **tebal**). ' +
        'Kembalikan HANYA JSON valid: { "content": "isi markdown baru" }. Jangan ubah ruang lingkup bagian lain.' +
        (params.skillContext || '')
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
  sections: PrdSection[],
  skillContext = ''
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
        'Setiap task harus fokus pada satu tahap kecil, mencantumkan Lingkup, Batasan (Out of scope), dan Kriteria selesai agar AI tidak mengarang fitur tambahan, serta menyertakan 2 sampai 4 sub-task konkret yang bisa dicentang satu per satu. ' +
        'Kembalikan HANYA JSON valid: { "tasks": [ { "n": 1, "title": "judul singkat", "tag": "[TAHAP]", "text": "prompt siap salin lengkap", "subtasks": [ { "id": "s1", "title": "langkah konkret kecil yang dapat diuji" } ] } ] }. Buat 6 sampai 8 task.' +
        skillContext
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

    const subtasks: { id: string; title: string }[] = [];
    if (Array.isArray(rec.subtasks)) {
      for (let j = 0; j < rec.subtasks.length && subtasks.length < 6; j++) {
        const sub = rec.subtasks[j];
        if (typeof sub === 'string' && sub.trim()) {
          subtasks.push({ id: `s${j + 1}`, title: sub.trim().slice(0, 140) });
        } else if (sub && typeof sub === 'object') {
          const subRec = sub as Record<string, unknown>;
          const subTitle = typeof subRec.title === 'string' ? subRec.title.trim() : '';
          if (!subTitle) continue;
          const rawSubId =
            typeof subRec.id === 'string' ? subRec.id.trim().replace(/[^a-zA-Z0-9_-]/g, '') : '';
          subtasks.push({
            id: rawSubId || `s${j + 1}`,
            title: subTitle.slice(0, 140)
          });
        }
      }
    }

    out.push({
      n,
      num: String(n).padStart(2, '0'),
      title: title.slice(0, 120),
      tag: tag.slice(0, 30),
      text,
      ...(subtasks.length > 0 ? { subtasks } : {})
    });
  }

  return out.length >= 4 ? out : null;
}

export function buildExportAgentsMessages(
  format: 'agents' | 'claude',
  title: string,
  projectType: ProjectTypeId,
  sections: PrdSection[],
  skillContext = ''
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
        'Kembalikan HANYA JSON valid: { "content": "isi markdown lengkap" }.' +
        skillContext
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
  stylePreset?: DesignStylePreset | null;
  direction: string;
  skillContext?: string;
}): ChatMessage[] {
  const prdSummary = params.sections
    .map((s) => `## ${s.title}\n${s.content}`)
    .join('\n\n')
    .slice(0, 9000);

  const presetGuidance = params.stylePreset
    ? DESIGN_PRESET_GUIDANCE[params.stylePreset]
    : 'Tidak ada preset khusus yang dipilih — turunkan arah visual, palet warna HEX, tipografi, dan tata letak murni dari deskripsi pengguna, persona, serta konteks PRD.';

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
        'Kembalikan HANYA JSON valid tanpa teks tambahan di luar JSON: { "content": "isi DESIGN.md dalam format Markdown lengkap" }.' +
        (params.skillContext || '')
    },
    {
      role: 'user',
      content:
        `Judul proyek: ${params.title}\n` +
        `Jenis proyek: ${PROJECT_TYPE_LABELS[params.projectType]}\n` +
        `Preset gaya visual: ${presetGuidance}\n` +
        `Arahan tambahan pengguna: ${params.direction || 'Tidak ada arahan tambahan; sesuaikan sepenuhnya dengan persona dan alur di PRD.'}\n\n` +
        `Dokumen PRD:\n${prdSummary}`
    }
  ];
}

export function parseExportDesignResponse(raw: string): string | null {
  return parseExportAgentsResponse(raw);
}

export function buildDesignCanvasMessages(params: {
  title: string;
  projectType: ProjectTypeId;
  sections: PrdSection[];
  stylePreset?: DesignStylePreset | null;
  direction: string;
  designMd: string;
  revisionPrompt: string;
  skillContext?: string;
}): ChatMessage[] {
  const prdSummary = params.sections
    .slice(0, 6)
    .map((s) => `## ${s.title}\n${s.content}`)
    .join('\n\n')
    .slice(0, 4800);

  const designSummary = params.designMd ? params.designMd.slice(0, 5000) : '';
  const presetGuidance = params.stylePreset
    ? DESIGN_PRESET_GUIDANCE[params.stylePreset]
    : 'Tidak ada preset khusus yang dipilih — turunkan palet warna, tipografi, dan gaya visual langsung dari deskripsi/arahan pengguna serta konteks PRD.';

  return [
    {
      role: 'system',
      content:
        'Kamu adalah Principal UI/UX Engineer. Tugasmu menghasilkan SATU file HTML5 lengkap (self-contained single-file prototype) sebagai Live Design Canvas interaktif berdasarkan PRD dan DESIGN.md proyek ini. ' +
        'Aturan wajib:\n' +
        '- Gunakan copy antarmuka bahasa Indonesia yang realistis dan relevan dengan produk (bukan Lorem Ipsum).\n' +
        '- Semua CSS ditulis rapi di dalam tag <style> pada <head> menggunakan variabel CSS (:root tokens) sesuai palet warna, tipografi, border, dan hierarki dari DESIGN.md / preset gaya.\n' +
        '- Jangan pakai gambar eksternal yang bisa rusak (gunakan ilustrasi geometris CSS atau SVG inline sederhana bila perlu).\n' +
        '- Buat tampilan responsif (nyaman di 390px mobile maupun 1200px desktop) tanpa overflow horizontal.\n' +
        '- Tambahkan interaksi ringan dengan inline <script> (misalnya ganti tab, filter status, buka form/modal mini, atau centang item) agar prototipe terasa hidup di pratinjau sandbox.\n' +
        '- Hindari tampilan generik "AI slop" (jangan pakai gradien ungu neon murahan, kartu penuh emoji berlebihan, atau shadow berat tanpa hierarki).\n' +
        '- Kembalikan HANYA JSON valid: { "html": "<!DOCTYPE html><html lang=\\"id\\">...</html>" }.' +
        (params.skillContext || '')
    },
    {
      role: 'user',
      content:
        `Judul proyek: ${params.title}\n` +
        `Jenis proyek: ${PROJECT_TYPE_LABELS[params.projectType]}\n` +
        `Preset gaya visual: ${presetGuidance}\n` +
        `Arahan gaya: ${params.direction || '-'}\n` +
        `Instruksi revisi desain saat ini: ${params.revisionPrompt || 'Bangun halaman utama/workspace paling representatif sesuai PRD & DESIGN.md.'}\n\n` +
        (designSummary ? `Spesifikasi DESIGN.md:\n${designSummary}\n\n` : '') +
        `Ringkasan PRD:\n${prdSummary}`
    }
  ];
}

export function parseDesignCanvasHtmlResponse(raw: string): string | null {
  const obj = extractJsonObject(raw);
  let htmlCandidate = obj && typeof obj.html === 'string' ? obj.html.trim() : '';

  if (!htmlCandidate) {
    const htmlFence = raw.match(/```(?:html)?\s*([\s\S]*?)```/i);
    if (htmlFence && htmlFence[1]) {
      htmlCandidate = htmlFence[1].trim();
    } else {
      const trimmed = raw.trim();
      const docIdx = trimmed.search(/<!doctype\s+html|<html[\s>]/i);
      if (docIdx >= 0) {
        htmlCandidate = trimmed.slice(docIdx).trim();
      } else if (trimmed.startsWith('<') && /<\/[a-z]+>/i.test(trimmed)) {
        htmlCandidate = trimmed;
      }
    }
  }

  if (!htmlCandidate || htmlCandidate.length < 120) {
    return null;
  }

  if (!/<html[\s>]|<!doctype\s+html/i.test(htmlCandidate)) {
    return (
      '<!DOCTYPE html>\n<html lang="id">\n<head>\n' +
      '<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
      '<title>Live Design Canvas</title>\n</head>\n<body>\n' +
      htmlCandidate +
      '\n</body>\n</html>'
    );
  }

  return htmlCandidate;
}

