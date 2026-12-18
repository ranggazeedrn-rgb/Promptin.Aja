import type { PrdSection, PrdSectionId } from '../types';

export type PrdSectionCompletionStatus = 'ready' | 'edited' | 'empty';

export interface PrdSectionStatusItem {
  id: PrdSectionId;
  num: string;
  title: string;
  status: PrdSectionCompletionStatus;
  statusLabel: string;
  wordCount: number;
}

export interface PrdCompletionBreakdown {
  total: number;
  readyCount: number;
  editedCount: number;
  emptyCount: number;
  completedCount: number;
  completionPct: number;
  readyPct: number;
  editedPct: number;
  emptyPct: number;
  items: PrdSectionStatusItem[];
}

const MIN_POPULATED_LENGTH = 20;

const STATUS_LABELS: Record<PrdSectionCompletionStatus, string> = {
  ready: 'Tersusun',
  edited: 'Disunting',
  empty: 'Kosong'
};

function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}

export function computePrdCompletion(
  sections: ReadonlyArray<PrdSection>,
  baselineSections?: ReadonlyArray<PrdSection>
): PrdCompletionBreakdown {
  const baselineById = new Map<PrdSectionId, string>();
  if (baselineSections) {
    for (const item of baselineSections) {
      baselineById.set(item.id, (item.content || '').trim());
    }
  }

  let readyCount = 0;
  let editedCount = 0;
  let emptyCount = 0;

  const items: PrdSectionStatusItem[] = sections.map((section, index) => {
    const trimmed = (section.content || '').trim();
    const baselineText = baselineById.get(section.id);

    let status: PrdSectionCompletionStatus;
    if (trimmed.length < MIN_POPULATED_LENGTH) {
      status = 'empty';
      emptyCount += 1;
    } else if (baselineText !== undefined && baselineText !== trimmed) {
      status = 'edited';
      editedCount += 1;
    } else {
      status = 'ready';
      readyCount += 1;
    }

    return {
      id: section.id,
      num: String(index + 1).padStart(2, '0'),
      title: section.title || `Bagian ${index + 1}`,
      status,
      statusLabel: STATUS_LABELS[status],
      wordCount: countWords(trimmed)
    };
  });

  const total = sections.length;
  const completedCount = readyCount + editedCount;

  return {
    total,
    readyCount,
    editedCount,
    emptyCount,
    completedCount,
    completionPct: total > 0 ? Math.round((completedCount / total) * 100) : 0,
    readyPct: total > 0 ? Math.round((readyCount / total) * 100) : 0,
    editedPct: total > 0 ? Math.round((editedCount / total) * 100) : 0,
    emptyPct: total > 0 ? Math.round((emptyCount / total) * 100) : 0,
    items
  };
}
