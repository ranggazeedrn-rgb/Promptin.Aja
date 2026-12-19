import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analyzePastedText,
  buildChatPayloadWithAttachments,
  formatAttachmentShortMeta,
  makePastedAttachment,
  MAX_CHAT_MESSAGE_CHARS
} from '../src/lib/pasted-text';

test('short pasted text stays inline in textarea', () => {
  const shortSingle = 'Buat PRD aplikasi catatan belanja harian dengan mode offline.';
  const shortMulti = ['Baris 1', 'Baris 2', 'Baris 3', 'Baris 4', 'Baris 5', 'Baris 6'].join('\n');

  assert.equal(analyzePastedText(shortSingle).isLong, false);
  assert.equal(analyzePastedText(shortMulti).isLong, false);
});

test('long pasted text over 400 chars or over 6 lines auto-converts to TXT attachment', () => {
  const overChars = 'a'.repeat(401);
  const overLines = ['1', '2', '3', '4', '5', '6', '7'].join('\n');

  const resChars = analyzePastedText(overChars);
  assert.equal(resChars.isLong, true);
  assert.equal(resChars.charCount, 401);

  const resLines = analyzePastedText(overLines);
  assert.equal(resLines.isLong, true);
  assert.equal(resLines.lineCount, 7);

  const { attachment } = makePastedAttachment(overLines);
  assert.equal(attachment.title, 'Teks ditempel');
  assert.equal(attachment.lineCount, 7);
  assert.equal(formatAttachmentShortMeta(attachment), '7 baris');
});

test('buildChatPayloadWithAttachments preserves instruction and fits MAX_CHAT_MESSAGE_CHARS', () => {
  const { attachment } = makePastedAttachment('Baris catatan\n'.repeat(500));
  const instruction = 'Ubah catatan ini menjadi konsep PRD ringkas.';

  const payload = buildChatPayloadWithAttachments(instruction, [attachment]);
  assert.ok(payload.length <= MAX_CHAT_MESSAGE_CHARS);
  assert.ok(payload.includes(instruction));
  assert.ok(payload.includes('[Lampiran TXT #1:'));
});
