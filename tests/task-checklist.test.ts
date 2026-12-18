import assert from 'node:assert/strict';
import test from 'node:test';
import {
  filterTasksByStatusAndSubtasks,
  formatSubtasksMarkdownChecklist,
  getOverallSubtaskTotals,
  getTaskSubtaskStats,
  subtaskStorageKey
} from '../src/lib/task-checklist.ts';
import type { TaskPromptItem } from '../src/types/index.ts';

const SAMPLE_TASKS: TaskPromptItem[] = [
  {
    n: 1,
    num: '01',
    title: 'Siapkan skema data',
    tag: '[DATA]',
    text: 'Buat model data utama.',
    subtasks: [
      { id: 's1', title: 'Buat skema tabel utama' },
      { id: 's2', title: 'Tambahkan validasi server' }
    ]
  },
  {
    n: 2,
    num: '02',
    title: 'Bangun halaman utama',
    tag: '[UI]',
    text: 'Rancang tampilan daftar dan filter.',
    subtasks: [
      { id: 's1', title: 'Buat komponen daftar' },
      { id: 's2', title: 'Tambahkan state kosong' }
    ]
  },
  {
    n: 3,
    num: '03',
    title: 'Tulis uji ringkas',
    tag: '[TEST]',
    text: 'Verifikasi alur utama.',
    subtasks: []
  }
];

test('getTaskSubtaskStats and getOverallSubtaskTotals compute pending and completed subtask counts', () => {
  const subChecklist: Record<string, boolean> = {
    [subtaskStorageKey(1, 's1')]: true,
    [subtaskStorageKey(1, 's2')]: true,
    [subtaskStorageKey(2, 's1')]: true
  };

  const t1 = getTaskSubtaskStats(SAMPLE_TASKS[0], subChecklist);
  assert.equal(t1.done, 2);
  assert.equal(t1.pending, 0);
  assert.equal(t1.hasCompleted, true);
  assert.equal(t1.hasPending, false);

  const t2 = getTaskSubtaskStats(SAMPLE_TASKS[1], subChecklist);
  assert.equal(t2.done, 1);
  assert.equal(t2.pending, 1);
  assert.equal(t2.hasCompleted, false);
  assert.equal(t2.hasPending, true);

  const totals = getOverallSubtaskTotals(SAMPLE_TASKS, subChecklist);
  assert.equal(totals.totalSubtasks, 4);
  assert.equal(totals.doneSubtasks, 3);
  assert.equal(totals.tasksWithCompletedSubtasks, 1);
  assert.equal(totals.tasksWithPendingSubtasks, 1);
});

test('filterTasksByStatusAndSubtasks filters by pending or completed subtasks cleanly', () => {
  const checklist: Record<number, boolean> = { 1: true };
  const subChecklist: Record<string, boolean> = {
    [subtaskStorageKey(1, 's1')]: true,
    [subtaskStorageKey(1, 's2')]: true,
    [subtaskStorageKey(2, 's1')]: true
  };

  const pendingSub = filterTasksByStatusAndSubtasks(
    SAMPLE_TASKS,
    checklist,
    subChecklist,
    'all',
    'pending'
  );
  assert.deepEqual(
    pendingSub.map((t) => t.n),
    [2]
  );

  const completedSub = filterTasksByStatusAndSubtasks(
    SAMPLE_TASKS,
    checklist,
    subChecklist,
    'all',
    'completed'
  );
  assert.deepEqual(
    completedSub.map((t) => t.n),
    [1]
  );

  const todoAndCompletedSub = filterTasksByStatusAndSubtasks(
    SAMPLE_TASKS,
    checklist,
    subChecklist,
    'todo',
    'completed'
  );
  assert.equal(todoAndCompletedSub.length, 0);
});

test('formatSubtasksMarkdownChecklist renders Markdown checklist with checked states and summary', () => {
  const checklist: Record<number, boolean> = { 1: true };
  const subChecklist: Record<string, boolean> = {
    [subtaskStorageKey(1, 's1')]: true,
    [subtaskStorageKey(1, 's2')]: true,
    [subtaskStorageKey(2, 's1')]: true
  };

  const md = formatSubtasksMarkdownChecklist('Kasir Pintar', SAMPLE_TASKS, checklist, subChecklist);
  assert.ok(md.includes('# Checklist Sub-task: Kasir Pintar'));
  assert.ok(md.includes('> Progres sub-task: 3/4 selesai'));
  assert.ok(md.includes('## Task 01 · Siapkan skema data (Selesai)'));
  assert.ok(md.includes('- [x] Buat skema tabel utama'));
  assert.ok(md.includes('- [x] Buat komponen daftar'));
  assert.ok(md.includes('- [ ] Tambahkan state kosong'));
  assert.ok(md.includes('- [ ] Tulis uji ringkas'));
});
