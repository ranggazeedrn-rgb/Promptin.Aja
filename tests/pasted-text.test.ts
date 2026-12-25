import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analyzePastedText,
  buildChatPayloadWithAttachments,
  extractBulkInsertedPaste,
  formatAttachmentShortMeta,
  makePastedAttachment,
  MAX_CHAT_MESSAGE_CHARS
} from '../src/lib/pasted-text';

test('short pasted text stays inline in textarea', () => {
  const shortSingle = 'a'.repeat(299);
  const shortMulti = ['Baris 1', 'Baris 2', 'Baris 3', 'Baris 4'].join('\n');

  assert.equal(analyzePastedText(shortSingle).isLong, false);
  assert.equal(analyzePastedText(shortMulti).isLong, false);
});

test('long pasted text >= 300 chars or >= 5 lines auto-converts to TXT attachment', () => {
  const exactChars = 'a'.repeat(300);
  const exactLines = ['1', '2', '3', '4', '5'].join('\n');

  const resChars = analyzePastedText(exactChars);
  assert.equal(resChars.isLong, true);
  assert.equal(resChars.charCount, 300);

  const resLines = analyzePastedText(exactLines);
  assert.equal(resLines.isLong, true);
  assert.equal(resLines.lineCount, 5);

  const { attachment } = makePastedAttachment(exactLines);
  assert.equal(attachment.title, 'Teks ditempel');
  assert.equal(attachment.lineCount, 5);
  assert.equal(formatAttachmentShortMeta(attachment), '5 baris');
});

test('extractBulkInsertedPaste catches Chrome Android direct onChange paste fallback', () => {
  const pasted = Array.from({ length: 12 }, (_, idx) => `Baris catatan ${idx + 1} `.repeat(4)).join('\n');
  assert.ok(pasted.length > 700);

  // Empty textarea -> bulk insert
  const emptyCase = extractBulkInsertedPaste('', pasted);
  assert.ok(emptyCase);
  assert.equal(emptyCase.inserted, pasted);
  assert.equal(emptyCase.restoredValue, '');

  // Existing instruction + mid-text paste
  const midCase = extractBulkInsertedPaste('Tolong cek ini ya', `Tolong cek ${pasted}ini ya`);
  assert.ok(midCase);
  assert.equal(midCase.inserted, pasted);
  assert.equal(midCase.restoredValue, 'Tolong cek ini ya');

  // Normal short typing does NOT trigger
  assert.equal(extractBulkInsertedPaste('Halo', 'Halo Pomi'), null);
});

test('buildChatPayloadWithAttachments preserves instruction and fits MAX_CHAT_MESSAGE_CHARS', () => {
  const { attachment } = makePastedAttachment('Baris catatan\n'.repeat(500));
  const instruction = 'Ubah catatan ini menjadi konsep PRD ringkas.';

  const payload = buildChatPayloadWithAttachments(instruction, [attachment]);
  assert.ok(payload.length <= MAX_CHAT_MESSAGE_CHARS);
  assert.ok(payload.includes(instruction));
  assert.ok(payload.includes('[Lampiran TXT #1:'));
});
