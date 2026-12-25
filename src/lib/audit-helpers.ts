import type { ChatSessionRecord, ProjectTypeId, ProviderFormInput } from '../types';

export interface LocalTemplateItem {
  id: string;
  title: string;
  projectType: ProjectTypeId;
  sourceLabel: string;
  desc: string;
  tags: string[];
  isCustom?: boolean;
}

export const LOCAL_TEMPLATES_STORAGE_KEY = 'promptin_local_templates_v1';

export const BUILTIN_SAMPLE_TEMPLATES: LocalTemplateItem[] = [
  {
    id: 'builtin-pos-umkm',
    title: 'Sistem Manajemen Gudang & POS UMKM',
    projectType: 'web-crud',
    sourceLabel: 'Contoh Internal',
    desc: 'Aplikasi kasir dan stok barang real-time untuk toko ritel dan UMKM dengan laporan laba rugi.',
    tags: ['POS', 'Inventori', 'UMKM']
  },
  {
    id: 'builtin-klinik-booking',
    title: 'Aplikasi Reservasi Klinik & Telemedisin',
    projectType: 'mobile-app',
    sourceLabel: 'Contoh Internal',
    desc: 'Booking jadwal dokter, konsultasi chat aman, dan rekam medis digital pasien klinik pratama.',
    tags: ['Kesehatan', 'Booking', 'Mobile']
  },
  {
    id: 'builtin-saas-landing',
    title: 'Landing Page SaaS AI Copywriting',
    projectType: 'landing-page',
    sourceLabel: 'Contoh Internal',
    desc: 'Halaman pemasaran SaaS dengan tabel harga interaktif, grid studi kasus, dan demo generator.',
    tags: ['SaaS', 'AI', 'Conversion']
  }
];

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function sanitizeLocalTemplateItem(raw: unknown): LocalTemplateItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Partial<LocalTemplateItem>;
  if (typeof rec.id !== 'string' || !rec.id.trim()) return null;
  if (typeof rec.title !== 'string' || !rec.title.trim()) return null;
  if (typeof rec.desc !== 'string' || !rec.desc.trim()) return null;
  const validTypes: ProjectTypeId[] = ['web-crud', 'mobile-app', 'landing-page', 'chatbot'];
  const projectType: ProjectTypeId = validTypes.includes(rec.projectType as ProjectTypeId)
    ? (rec.projectType as ProjectTypeId)
    : 'web-crud';
  const tags = Array.isArray(rec.tags)
    ? rec.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 6)
    : [];

  return {
    id: rec.id.trim(),
    title: rec.title.trim(),
    projectType,
    sourceLabel:
      typeof rec.sourceLabel === 'string' && rec.sourceLabel.trim()
        ? rec.sourceLabel.trim()
        : 'Koleksi Lokal',
    desc: rec.desc.trim(),
    tags: tags.length ? tags : ['Lokal'],
    isCustom: true
  };
}

export function loadCustomTemplatesFromStorage(
  storage: StorageLike | null | undefined
): LocalTemplateItem[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(LOCAL_TEMPLATES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: LocalTemplateItem[] = [];
    for (const item of parsed) {
      const clean = sanitizeLocalTemplateItem(item);
      if (clean) out.push(clean);
    }
    return out;
  } catch {
    return [];
  }
}

export function saveCustomTemplatesToStorage(
  storage: StorageLike | null | undefined,
  customItems: LocalTemplateItem[]
): void {
  if (!storage) return;
  try {
    storage.setItem(LOCAL_TEMPLATES_STORAGE_KEY, JSON.stringify(customItems));
  } catch {
    // ignore storage quota failures cleanly
  }
}

export function computeEffectiveBonusLimit(serverBonusLimit?: number | null): number {
  const num = Number(serverBonusLimit);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.floor(num));
}

export function sanitizeClarifyAnswerUpdate(
  answers: Record<string, string> | undefined,
  skipped: Record<string, boolean> | undefined,
  questionId: string,
  rawText: string,
  options: { markSkippedWhenEmpty?: boolean } = {}
): {
  answers: Record<string, string>;
  skipped: Record<string, boolean>;
} {
  const trimmed = rawText.trim();
  const nextAnswers = { ...(answers || {}) };
  const nextSkipped = { ...(skipped || {}) };

  if (trimmed) {
    nextAnswers[questionId] = trimmed;
    delete nextSkipped[questionId];
  } else {
    delete nextAnswers[questionId];
    if (options.markSkippedWhenEmpty) {
      nextSkipped[questionId] = true;
    } else {
      delete nextSkipped[questionId];
    }
  }

  return {
    answers: nextAnswers,
    skipped: nextSkipped
  };
}

export function buildTaskCodePreview(
  task: { n: number; num: string; title: string; text: string },
  prdTitle?: string
): string {
  const safePrdComment = (prdTitle || 'Proyek').replace(/\s+/g, ' ').trim();
  const safeTitleComment = task.title.replace(/\s+/g, ' ').trim();
  const summaryRaw = task.text.replace(/\s+/g, ' ').trim();
  const summary =
    summaryRaw.length > 140 ? `${summaryRaw.slice(0, 140).trim()}…` : summaryRaw;

  const titleLiteral = JSON.stringify(safeTitleComment);
  const summaryLiteral = JSON.stringify(summary);
  const componentSuffix = Number.isInteger(task.n) && task.n > 0 ? task.n : 1;

  return [
    `// CONTOH KERANGKA ILUSTRATIF (Starter Snippet) untuk Task ${task.num}: ${safeTitleComment}`,
    `// Konteks PRD: ${safePrdComment}`,
    '// Catatan: Ini adalah contoh komponen starter untuk referensi struktur UI, bukan kode produksi siap pakai.',
    '',
    "import React, { useState } from 'react';",
    '',
    `const TASK_TITLE = ${titleLiteral};`,
    `const TASK_SUMMARY = ${summaryLiteral};`,
    '',
    `export function TaskScaffold_${componentSuffix}() {`,
    '  const [isCompleted, setIsCompleted] = useState(false);',
    '',
    '  return (',
    '    <div className="p-6 bg-white rounded-2xl shadow-sm border border-gray-200">',
    '      <h3 className="text-xl font-bold text-gray-900">{TASK_TITLE}</h3>',
    '      <p className="text-sm text-gray-600 mt-2">{TASK_SUMMARY}</p>',
    '      <div className="mt-4 flex gap-3">',
    '        <button',
    '          type="button"',
    '          onClick={() => setIsCompleted((prev) => !prev)}',
    '          className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 transition"',
    '        >',
    "          {isCompleted ? 'Selesai' : 'Tandai Selesai'}",
    '        </button>',
    '      </div>',
    '    </div>',
    '  );',
    '}',
    ''
  ].join('\n');
}

export function formatTaskDoneToast(
  taskNum: number,
  taskNums: number[],
  nextChecklist: Record<number, boolean>
): string {
  const allDone =
    taskNums.length > 0 && taskNums.every((n) => Boolean(nextChecklist[n]));
  const lastTaskNum = taskNums.length > 0 ? taskNums[taskNums.length - 1] : taskNum;
  if (allDone || taskNum === lastTaskNum) {
    return 'Semua task selesai.';
  }
  return `Task ${taskNum} ditandai selesai. Lanjut ke task berikutnya!`;
}

export interface ChatSessionPreSendSnapshot {
  title: string;
  updatedAt: string;
  attachedPrdId: string;
}

export function captureChatSessionSnapshot(
  session: ChatSessionRecord
): ChatSessionPreSendSnapshot {
  return {
    title: session.title,
    updatedAt: session.updatedAt,
    attachedPrdId: session.attachedPrdId
  };
}

export function revertChatSessionAfterFailure(
  sessions: ChatSessionRecord[],
  targetSessionId: string,
  userMsgId: string,
  snapshot: ChatSessionPreSendSnapshot
): ChatSessionRecord[] {
  return sessions.map((s) =>
    s.id === targetSessionId
      ? {
          ...s,
          title: snapshot.title,
          updatedAt: snapshot.updatedAt,
          attachedPrdId: snapshot.attachedPrdId,
          messages: s.messages.filter((item) => item.id !== userMsgId)
        }
      : s
  );
}

export function filterRemainingBatchPayloads(
  payloads: ProviderFormInput[],
  succeededModels: Set<string>
): ProviderFormInput[] {
  return payloads.filter((item) => !succeededModels.has(item.model));
}
