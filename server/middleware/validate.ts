import net from 'node:net';
import { config } from '../config.js';
import type { DesignStylePreset, PrdSection, PrdSectionId, ProjectTypeId } from '../types.js';

export const PROJECT_TYPES: readonly ProjectTypeId[] = [
  'web-crud',
  'mobile-app',
  'landing-page',
  'chatbot'
] as const;

export const DESIGN_STYLE_PRESETS: readonly DesignStylePreset[] = [
  'otomatis',
  'clean-saas',
  'editorial',
  'warm-craft',
  'dark-tech'
] as const;

export const PRD_SECTION_DEFS: readonly { id: PrdSectionId; title: string }[] = [
  { id: 'ringkasan', title: 'Ringkasan dan tujuan' },
  { id: 'masalah', title: 'Masalah yang diselesaikan' },
  { id: 'persona', title: 'User persona' },
  { id: 'fitur', title: 'Daftar fitur' },
  { id: 'alur', title: 'Alur pengguna' },
  { id: 'teknis', title: 'Kebutuhan teknis dan tech stack' },
  { id: 'data', title: 'Struktur data' },
  { id: 'nonfungsional', title: 'Kebutuhan non-fungsional' },
  { id: 'outscope', title: 'Out of scope' },
  { id: 'asumsi', title: 'Asumsi dan risiko' }
] as const;

export function isProjectType(value: unknown): value is ProjectTypeId {
  return typeof value === 'string' && (PROJECT_TYPES as readonly string[]).includes(value);
}

export function isDesignStylePreset(value: unknown): value is DesignStylePreset {
  return typeof value === 'string' && (DESIGN_STYLE_PRESETS as readonly string[]).includes(value);
}

export function isSectionId(value: unknown): value is PrdSectionId {
  return typeof value === 'string' && PRD_SECTION_DEFS.some((item) => item.id === value);
}

export function cleanInputString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function sanitizeAnswers(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const record = raw as Record<string, unknown>;
  const result: Record<string, string> = {};
  const entries = Object.entries(record).slice(0, 12);
  for (const [key, val] of entries) {
    if (!/^[a-zA-Z0-9_-]{1,40}$/.test(key)) continue;
    if (typeof val !== 'string') continue;
    const trimmed = val.trim().slice(0, 1000);
    if (trimmed) {
      result[key] = trimmed;
    }
  }
  return result;
}

export function sanitizePrdSections(raw: unknown): PrdSection[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 12) return null;
  const out: PrdSection[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') return null;
    const obj = item as Record<string, unknown>;
    if (!isSectionId(obj.id)) return null;
    const title = cleanInputString(obj.title, 120);
    const content = cleanInputString(obj.content, 12000);
    if (!title || !content) return null;
    out.push({ id: obj.id, title, content });
  }
  return out;
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }

  const ipVersion = net.isIP(lower);
  if (ipVersion === 4) {
    const octets = lower.split('.').map(Number);
    const [a, b] = octets;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    return false;
  }

  if (ipVersion === 6) {
    if (lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:')) {
      return true;
    }
  }

  return false;
}

export function validateProviderBaseUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 240) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const allowedProtocol =
    parsed.protocol === 'https:' ||
    (config.allowLocalProviderUrl && parsed.protocol === 'http:');

  if (!allowedProtocol) return null;
  if (parsed.username || parsed.password) return null;

  if (!config.allowLocalProviderUrl && isPrivateOrLoopbackHost(parsed.hostname)) {
    return null;
  }

  return trimmed.replace(/\/+$/, '');
}

export function validateModelName(rawModel: unknown): string | null {
  if (typeof rawModel !== 'string') return null;
  const trimmed = rawModel.trim();
  if (trimmed.length < 1 || trimmed.length > 120) return null;
  if (!/^[a-zA-Z0-9._:/-]+$/.test(trimmed)) return null;
  return trimmed;
}
