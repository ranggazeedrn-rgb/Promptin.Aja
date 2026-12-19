import type { PastedTextAttachment } from '../types';

export const PASTE_AUTO_CONVERT_CHAR_THRESHOLD = 300;
export const PASTE_AUTO_CONVERT_LINE_THRESHOLD = 5;
export const MAX_PASTED_ATTACHMENTS = 4;
export const MAX_SINGLE_ATTACHMENT_CONTENT_CHARS = 16000;
export const MAX_CHAT_MESSAGE_CHARS = 4000;

export interface PastedTextAnalysis {
  isLong: boolean;
  normalized: string;
  charCount: number;
  lineCount: number;
}

export function normalizeLineEndings(raw: string): string {
  return raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

export function analyzePastedText(raw: string): PastedTextAnalysis {
  const normalized = normalizeLineEndings(raw);
  const charCount = normalized.length;
  const lineCount = normalized ? normalized.split('\n').length : 0;
  const isLong =
    charCount >= PASTE_AUTO_CONVERT_CHAR_THRESHOLD ||
    lineCount >= PASTE_AUTO_CONVERT_LINE_THRESHOLD;

  return {
    isLong,
    normalized,
    charCount,
    lineCount
  };
}

/**
 * Fallback for Chrome Android / mobile clipboard managers that insert text directly
 * via `onChange` / `input` without firing a populated `onPaste` event.
 * Extracts the exact newly inserted slice if a single change adds >= 300 chars or >= 5 lines.
 */
export function extractBulkInsertedPaste(
  prevValue: string,
  nextValue: string
): { inserted: string; restoredValue: string } | null {
  if (!nextValue || nextValue.length <= prevValue.length) return null;

  let prefixLen = 0;
  const maxPrefix = Math.min(prevValue.length, nextValue.length);
  while (prefixLen < maxPrefix && prevValue[prefixLen] === nextValue[prefixLen]) {
    prefixLen += 1;
  }

  let suffixLen = 0;
  const remainingPrev = prevValue.length - prefixLen;
  const remainingNext = nextValue.length - prefixLen;
  const maxSuffix = Math.min(remainingPrev, remainingNext);
  while (
    suffixLen < maxSuffix &&
    prevValue[prevValue.length - 1 - suffixLen] === nextValue[nextValue.length - 1 - suffixLen]
  ) {
    suffixLen += 1;
  }

  const inserted = nextValue.slice(prefixLen, nextValue.length - suffixLen);
  if (!inserted) return null;

  const analysis = analyzePastedText(inserted);
  if (!analysis.isLong) return null;

  const restoredValue =
    nextValue.slice(0, prefixLen) + nextValue.slice(nextValue.length - suffixLen);

  return {
    inserted,
    restoredValue
  };
}

export function makePastedAttachment(raw: string): {
  attachment: PastedTextAttachment;
  wasTruncated: boolean;
} {
  const analysis = analyzePastedText(raw);
  const wasTruncated = analysis.normalized.length > MAX_SINGLE_ATTACHMENT_CONTENT_CHARS;
  const content = wasTruncated
    ? analysis.normalized.slice(0, MAX_SINGLE_ATTACHMENT_CONTENT_CHARS)
    : analysis.normalized;

  return {
    attachment: {
      id: `txt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      title: 'Teks ditempel',
      content,
      charCount: content.length,
      lineCount: content ? content.split('\n').length : 0
    },
    wasTruncated
  };
}

export function formatCompactCharCount(charCount: number): string {
  const safe = Math.max(0, Math.round(charCount));
  if (safe >= 1000) {
    const rb = (safe / 1000).toFixed(safe >= 10000 ? 0 : 1).replace('.', ',');
    return `${rb} rb kar`;
  }
  return `${safe} kar`;
}

export function formatAttachmentShortMeta(
  attachment: Pick<PastedTextAttachment, 'charCount' | 'lineCount'>
): string {
  if (attachment.lineCount >= PASTE_AUTO_CONVERT_LINE_THRESHOLD) {
    return `${attachment.lineCount} baris`;
  }
  return formatCompactCharCount(attachment.charCount);
}

export function formatAttachmentDetailMeta(
  attachment: Pick<PastedTextAttachment, 'charCount' | 'lineCount'>
): string {
  return `${attachment.lineCount.toLocaleString('id-ID')} baris · ${attachment.charCount.toLocaleString('id-ID')} karakter`;
}

/**
 * Combines user instruction + TXT attachments into a single clean message string
 * bounded within MAX_CHAT_MESSAGE_CHARS (4000) so backend validation keeps the
 * user's instruction intact without unexpected truncation.
 */
export function buildChatPayloadWithAttachments(
  instruction: string,
  attachments: ReadonlyArray<PastedTextAttachment>,
  maxChars = MAX_CHAT_MESSAGE_CHARS
): string {
  const cleanInstruction = instruction.trim();
  const validAttachments = attachments.filter((att) => att.content.trim().length > 0);

  if (validAttachments.length === 0) {
    return cleanInstruction.slice(0, maxChars);
  }

  const trimmedInstruction =
    cleanInstruction.length > Math.floor(maxChars * 0.45)
      ? cleanInstruction.slice(0, Math.floor(maxChars * 0.45)).trim()
      : cleanInstruction;

  const instructionBlock = trimmedInstruction ? `\n\nInstruksi pengguna:\n${trimmedInstruction}` : '';
  const availableForAttachments = Math.max(240, maxChars - instructionBlock.length);

  const count = validAttachments.length;
  const separatorOverhead = (count - 1) * 2;
  const perCardBudget = Math.max(
    140,
    Math.floor((availableForAttachments - separatorOverhead) / count)
  );

  const attachmentBlocks: string[] = [];
  let usedChars = 0;

  for (let i = 0; i < count; i += 1) {
    const att = validAttachments[i];
    const header = `[Lampiran TXT #${i + 1}: ${att.title} (${formatAttachmentDetailMeta(att)})]\n`;
    const remainingTotal = availableForAttachments - usedChars - (i > 0 ? 2 : 0);
    const cardMax = Math.min(perCardBudget, remainingTotal);
    const bodyBudget = Math.max(60, cardMax - header.length);
    const cleanBody = att.content.trim();
    const clippedBody =
      cleanBody.length > bodyBudget
        ? `${cleanBody.slice(0, Math.max(20, bodyBudget - 18)).trimEnd()}\n…[dipotong]`
        : cleanBody;
    const block = `${header}${clippedBody}`;
    attachmentBlocks.push(block);
    usedChars += block.length + (i > 0 ? 2 : 0);
  }

  const combined = `${attachmentBlocks.join('\n\n')}${instructionBlock}`;
  return combined.length <= maxChars ? combined : combined.slice(0, maxChars);
}
