import type { PrdDocument, PrdSectionId, ProjectContextPayload, WorkspaceMode } from '../types';

const DEFAULT_MAX_SUMMARY_CHARS = 2800;
const DEFAULT_MAX_DESIGN_CHARS = 900;
const DEFAULT_MAX_TECH_STACK_CHARS = 240;

const PRIORITY_SECTION_IDS: readonly PrdSectionId[] = [
  'ringkasan',
  'fitur',
  'alur',
  'teknis',
  'data',
  'outscope'
];

export const UNTRUSTED_DATA_START = '<<<DATA_PENGGUNA_MULAI>>>';
export const UNTRUSTED_DATA_END = '<<<DATA_PENGGUNA_AKHIR>>>';

export function sanitizeUntrustedContextText(raw: string, maxChars: number): string {
  if (!raw) return '';
  return raw
    .replaceAll(UNTRUSTED_DATA_START, '[marker-dihapus]')
    .replaceAll(UNTRUSTED_DATA_END, '[marker-dihapus]')
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, Math.max(0, maxChars));
}

export interface BuildProjectContextOptions {
  workspaceMode?: WorkspaceMode;
  designMd?: string;
  maxSummaryChars?: number;
  maxDesignChars?: number;
}

/**
 * Builds a concise, token-safe snapshot of a PRD project to share consistently
 * across the AI Assistant and document generation flows.
 */
export function buildProjectContext(
  prd: PrdDocument,
  options: BuildProjectContextOptions = {}
): ProjectContextPayload {
  const workspaceMode: WorkspaceMode = options.workspaceMode === 'developer' ? 'developer' : 'simple';
  const maxSummaryChars = options.maxSummaryChars ?? DEFAULT_MAX_SUMMARY_CHARS;
  const maxDesignChars = options.maxDesignChars ?? DEFAULT_MAX_DESIGN_CHARS;

  const prioritized = PRIORITY_SECTION_IDS
    .map((id) => prd.sections.find((sec) => sec.id === id))
    .filter((sec): sec is NonNullable<typeof sec> => Boolean(sec && sec.content.trim()));

  const summarySource =
    prioritized.length > 0
      ? prioritized.map((sec) => `## ${sec.title}\n${sec.content.trim()}`).join('\n\n')
      : prd.idea || prd.title;

  const title = sanitizeUntrustedContextText(prd.title || 'Proyek Tanpa Judul', 160);
  const projectType = sanitizeUntrustedContextText(prd.projectType || 'web-crud', 60);
  const techStack = prd.techStack
    ? sanitizeUntrustedContextText(prd.techStack, DEFAULT_MAX_TECH_STACK_CHARS)
    : '';
  const summary = sanitizeUntrustedContextText(summarySource, maxSummaryChars);
  const designSummary = options.designMd
    ? sanitizeUntrustedContextText(options.designMd, maxDesignChars)
    : '';

  return {
    title,
    projectType,
    ...(techStack ? { techStack } : {}),
    summary,
    ...(designSummary ? { designSummary } : {}),
    workspaceMode
  };
}
