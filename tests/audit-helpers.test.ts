import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BUILTIN_SAMPLE_TEMPLATES,
  LOCAL_TEMPLATES_STORAGE_KEY,
  buildTaskCodePreview,
  captureChatSessionSnapshot,
  computeEffectiveBonusLimit,
  filterRemainingBatchPayloads,
  formatTaskDoneToast,
  loadCustomTemplatesFromStorage,
  revertChatSessionAfterFailure,
  sanitizeClarifyAnswerUpdate,
  saveCustomTemplatesToStorage,
  type LocalTemplateItem,
  type StorageLike
} from '../src/lib/audit-helpers';
import type { ChatSessionRecord, ProviderFormInput } from '../src/types';

function makeMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, val) => {
      map.set(key, val);
    }
  };
}

test('Template localStorage helpers persist and sanitize custom templates cleanly', () => {
  const storage = makeMemoryStorage();
  const item: LocalTemplateItem = {
    id: 'local-1',
    title: 'Portal Alumni Sekolah',
    projectType: 'web-crud',
    sourceLabel: 'Koleksi Lokal',
    desc: 'Direktori alumni, lowongan kerja, dan pengumuman kegiatan.',
    tags: ['Alumni', 'Komunitas'],
    isCustom: true
  };

  saveCustomTemplatesToStorage(storage, [item]);
  assert.ok(storage.getItem(LOCAL_TEMPLATES_STORAGE_KEY));
  const loaded = loadCustomTemplatesFromStorage(storage);
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].title, 'Portal Alumni Sekolah');
  assert.equal(loaded[0].isCustom, true);

  for (const sample of BUILTIN_SAMPLE_TEMPLATES) {
    assert.equal(sample.sourceLabel, 'Contoh Internal');
  }
});

test('computeEffectiveBonusLimit never forces 0 to 2', () => {
  assert.equal(computeEffectiveBonusLimit(0), 0);
  assert.equal(computeEffectiveBonusLimit(undefined), 0);
  assert.equal(computeEffectiveBonusLimit(null), 0);
  assert.equal(computeEffectiveBonusLimit(-3), 0);
  assert.equal(computeEffectiveBonusLimit(2), 2);
  assert.equal(computeEffectiveBonusLimit(5), 5);
});

test('sanitizeClarifyAnswerUpdate removes stale answer when trimmed text is empty', () => {
  const initialAnswers = { q1: 'Jawaban lama', q2: 'Jawaban lain' };
  const initialSkipped = { q2: false };

  const clearedOnJump = sanitizeClarifyAnswerUpdate(
    initialAnswers,
    initialSkipped,
    'q1',
    '   '
  );
  assert.equal('q1' in clearedOnJump.answers, false);
  assert.equal(clearedOnJump.answers.q2, 'Jawaban lain');
  assert.equal('q1' in clearedOnJump.skipped, false);

  const skippedEmpty = sanitizeClarifyAnswerUpdate(
    initialAnswers,
    initialSkipped,
    'q1',
    '',
    { markSkippedWhenEmpty: true }
  );
  assert.equal('q1' in skippedEmpty.answers, false);
  assert.equal(skippedEmpty.skipped.q1, true);
});

test('buildTaskCodePreview escapes quotes, backticks, dollar-braces, and newlines safely', () => {
  const preview = buildTaskCodePreview(
    {
      n: 2,
      num: '02',
      title: 'Form "Checkout" `${unsafe}`\nBaris baru',
      text: 'Pastikan input \'nama\' & ${total} tervalidasi.\nJangan crash.'
    },
    'Toko "Maju" `v1`'
  );

  assert.match(preview, /CONTOH KERANGKA ILUSTRATIF/);
  assert.match(preview, /TASK_TITLE = "Form \\"Checkout\\" `\$\{unsafe\}` Baris baru"/);
  assert.match(preview, /TASK_SUMMARY = "Pastikan input 'nama' & \$\{total\} tervalidasi\. Jangan crash\."/);
  assert.equal(preview.includes('...'), false);
});

test('formatTaskDoneToast celebrates completion on last task or when all done', () => {
  const nums = [1, 2, 3];
  assert.equal(
    formatTaskDoneToast(1, nums, { 1: true }),
    'Task 1 ditandai selesai. Lanjut ke task berikutnya!'
  );
  assert.equal(
    formatTaskDoneToast(3, nums, { 3: true }),
    'Semua task selesai.'
  );
  assert.equal(
    formatTaskDoneToast(2, nums, { 1: true, 2: true, 3: true }),
    'Semua task selesai.'
  );
});

test('revertChatSessionAfterFailure restores title, updatedAt, and removes optimistic user message', () => {
  const baseSession: ChatSessionRecord = {
    id: 's1',
    title: 'Chat Baru',
    roleId: 'general',
    attachedPrdId: '',
    messages: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  };
  const snapshot = captureChatSessionSnapshot(baseSession);

  const optimisticSessions: ChatSessionRecord[] = [
    {
      ...baseSession,
      attachedPrdId: 'prd-1',
      title: 'Pesan pertama yang gagal terkirim',
      updatedAt: '2026-01-02T12:00:00.000Z',
      messages: [
        {
          id: 'u_temp',
          role: 'user',
          text: 'Pesan pertama yang gagal terkirim',
          createdAt: '2026-01-02T12:00:00.000Z'
        }
      ]
    }
  ];

  const reverted = revertChatSessionAfterFailure(
    optimisticSessions,
    's1',
    'u_temp',
    snapshot
  );
  assert.equal(reverted[0].title, 'Chat Baru');
  assert.equal(reverted[0].updatedAt, '2026-01-01T00:00:00.000Z');
  assert.equal(reverted[0].attachedPrdId, '');
  assert.equal(reverted[0].messages.length, 0);
});

test('filterRemainingBatchPayloads skips already-created models on retry', () => {
  const payloads: ProviderFormInput[] = [
    {
      name: 'Gemini A',
      baseUrl: 'https://example.com/v1',
      model: 'model-a',
      apiKey: 'secret',
      isActive: true,
      dailyLimit: 100
    },
    {
      name: 'Gemini B',
      baseUrl: 'https://example.com/v1',
      model: 'model-b',
      apiKey: 'secret',
      isActive: true,
      dailyLimit: 100
    }
  ];
  const remaining = filterRemainingBatchPayloads(payloads, new Set(['model-a']));
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].model, 'model-b');
});
