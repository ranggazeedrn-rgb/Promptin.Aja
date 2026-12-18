import test from 'node:test';
import assert from 'node:assert/strict';
import type { PrdSection } from '../types';
import { computePrdCompletion } from './prd-completion';

const SAMPLE_SECTIONS: PrdSection[] = [
  {
    id: 'ringkasan',
    title: 'Ringkasan dan tujuan',
    content: 'Ringkasan lengkap produk yang menjelaskan sasaran dan metrik utama aplikasi.'
  },
  {
    id: 'masalah',
    title: 'Masalah yang diselesaikan',
    content: 'Pengguna kesulitan mencatat pengeluaran harian secara konsisten tanpa aplikasi.'
  },
  {
    id: 'persona',
    title: 'User persona',
    content: 'Mahasiswa aktif dengan kebutuhan pencatatan harian yang cepat dan ringan.'
  },
  {
    id: 'fitur',
    title: 'Daftar fitur',
    content: 'Must: catat transaksi, kategori, batas budget bulanan, dan ringkasan mingguan.'
  }
];

test('computePrdCompletion classifies initial populated sections as ready (100% complete)', () => {
  const result = computePrdCompletion(SAMPLE_SECTIONS, SAMPLE_SECTIONS);

  assert.equal(result.total, 4);
  assert.equal(result.readyCount, 4);
  assert.equal(result.editedCount, 0);
  assert.equal(result.emptyCount, 0);
  assert.equal(result.completedCount, 4);
  assert.equal(result.completionPct, 100);
  assert.equal(result.items[0].status, 'ready');
  assert.equal(result.items[0].num, '01');
});

test('computePrdCompletion tracks edited sections separately from unchanged baseline sections', () => {
  const updated: PrdSection[] = SAMPLE_SECTIONS.map((s, idx) =>
    idx === 1
      ? { ...s, content: 'Masalah diperbarui: pencatatan manual lambat dan sulit dievaluasi mingguan.' }
      : s
  );

  const result = computePrdCompletion(updated, SAMPLE_SECTIONS);

  assert.equal(result.readyCount, 3);
  assert.equal(result.editedCount, 1);
  assert.equal(result.emptyCount, 0);
  assert.equal(result.completionPct, 100);
  assert.equal(result.readyPct, 75);
  assert.equal(result.editedPct, 25);
  assert.equal(result.items[1].status, 'edited');
  assert.equal(result.items[1].statusLabel, 'Disunting');
});

test('computePrdCompletion marks short or blank sections as empty and reduces completionPct', () => {
  const partial: PrdSection[] = SAMPLE_SECTIONS.map((s, idx) =>
    idx >= 2 ? { ...s, content: idx === 2 ? 'Belum diisi' : '   ' } : s
  );

  const result = computePrdCompletion(partial, SAMPLE_SECTIONS);

  assert.equal(result.readyCount, 2);
  assert.equal(result.editedCount, 0);
  assert.equal(result.emptyCount, 2);
  assert.equal(result.completedCount, 2);
  assert.equal(result.completionPct, 50);
  assert.equal(result.emptyPct, 50);
  assert.equal(result.items[2].status, 'empty');
  assert.equal(result.items[3].status, 'empty');
});

test('computePrdCompletion handles empty section arrays cleanly', () => {
  const result = computePrdCompletion([]);
  assert.equal(result.total, 0);
  assert.equal(result.completionPct, 0);
  assert.deepEqual(result.items, []);
});
