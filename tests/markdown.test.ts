import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { renderInline } from '../src/components/MarkdownView';

function renderText(input: string): string {
  return renderToStaticMarkup(createElement('span', null, ...renderInline(input)));
}

test('renderInline handles nested italic inside bold without raw asterisks', () => {
  const html = renderText('**Kriteria Keberhasilan (*Acceptance Criteria*):**');
  assert.equal(
    html,
    '<span><strong>Kriteria Keberhasilan (<em>Acceptance Criteria</em>):</strong></span>'
  );
  assert.ok(!html.includes('*'));
});

test('renderInline handles standalone italic inside parentheses', () => {
  const html = renderText('Lihat (*Frontend Design Guidance*) sebelum mulai.');
  assert.equal(
    html,
    '<span>Lihat (<em>Frontend Design Guidance</em>) sebelum mulai.</span>'
  );
  assert.ok(!html.includes('*'));
});

test('renderInline handles italic ending immediately before closing bold and triple asterisks', () => {
  assert.equal(
    renderText('**Fokus utama *MVP***'),
    '<span><strong>Fokus utama <em>MVP</em></strong></span>'
  );
  assert.equal(
    renderText('***Sangat Penting***'),
    '<span><strong><em>Sangat Penting</em></strong></span>'
  );
});

test('renderInline preserves inline code and snake_case identifiers', () => {
  assert.equal(
    renderText('Gunakan `**raw**` pada field user_id dan _catatan_'),
    '<span>Gunakan <code>**raw**</code> pada field user_id dan <em>catatan</em></span>'
  );
});
