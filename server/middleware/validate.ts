import net from 'node:net';
import { config } from '../config.js';
import type {
  DesignStylePreset,
  PrdSection,
  PrdSectionId,
  ProjectTypeId,
  SkillCategory
} from '../types.js';

export const MAX_SKILL_BYTES = 50 * 1024;

export const SKILL_CATEGORIES: readonly SkillCategory[] = [
  'ui-design',
  'copywriting',
  'architecture',
  'general'
] as const;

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

export function isSkillCategory(value: unknown): value is SkillCategory {
  return typeof value === 'string' && (SKILL_CATEGORIES as readonly string[]).includes(value);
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

export interface ParsedGitHubSkillUrl {
  rawUrl?: string;
  isRepoRoot?: boolean;
  owner?: string;
  repo?: string;
  branch?: string;
  sourceUrl: string;
  suggestedName: string;
}

export function isAllowedGitHubSkillHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === 'github.com' || lower === 'api.github.com' || lower === 'raw.githubusercontent.com';
}

export function parseAndValidateGitHubSkillUrl(
  rawInput: unknown
): { ok: true; value: ParsedGitHubSkillUrl } | { ok: false; error: string } {
  if (typeof rawInput !== 'string') {
    return { ok: false, error: 'URL GitHub wajib diisi.' };
  }
  const trimmed = rawInput.trim().replace(/\.git$/, '');
  if (!trimmed || trimmed.length > 500) {
    return { ok: false, error: 'URL GitHub tidak valid atau terlalu panjang.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Format URL tidak valid.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'URL GitHub wajib menggunakan protokol https://.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'URL tidak boleh menyertakan kredensial.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!isAllowedGitHubSkillHost(host)) {
    return {
      ok: false,
      error: 'Hanya URL dari github.com, api.github.com, atau raw.githubusercontent.com yang diizinkan.'
    };
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.some((seg) => seg === '.' || seg === '..' || seg.includes('\0'))) {
    return { ok: false, error: 'Path URL mengandung segmen yang tidak diizinkan.' };
  }

  const ownerRe = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,38})$/;
  const repoRe = /^[a-zA-Z0-9._-]{1,100}$/;

  if (host === 'github.com') {
    // 1. Repo root: github.com/<owner>/<repo>
    if (segments.length === 2) {
      const [owner, repo] = segments;
      if (!ownerRe.test(owner) || !repoRe.test(repo)) {
        return { ok: false, error: 'Struktur repository GitHub tidak valid.' };
      }
      return {
        ok: true,
        value: {
          isRepoRoot: true,
          owner,
          repo,
          sourceUrl: parsed.origin + parsed.pathname,
          suggestedName: repo.replace(/[-_]+/g, ' ').trim() || 'Skill GitHub'
        }
      };
    }

    // 2. Branch root: github.com/<owner>/<repo>/tree/<branch>
    if (segments.length >= 4 && segments[2] === 'tree') {
      const [owner, repo, , branch, ...subParts] = segments;
      if (!ownerRe.test(owner) || !repoRe.test(repo) || !branch) {
        return { ok: false, error: 'Struktur URL tree GitHub tidak valid.' };
      }
      if (subParts.length === 0) {
        return {
          ok: true,
          value: {
            isRepoRoot: true,
            owner,
            repo,
            branch,
            sourceUrl: parsed.origin + parsed.pathname,
            suggestedName: repo.replace(/[-_]+/g, ' ').trim() || 'Skill GitHub'
          }
        };
      }
      // If points directly to a file under tree
      const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${subParts.join('/')}`;
      const fileName = subParts[subParts.length - 1] || 'skill';
      let decodedName = fileName;
      try {
        decodedName = decodeURIComponent(fileName);
      } catch {
        decodedName = fileName;
      }
      const baseName = decodedName
        .replace(/\.(md|markdown|txt)$/i, '')
        .replace(/[-_]+/g, ' ')
        .trim()
        .slice(0, 80);
      return {
        ok: true,
        value: {
          rawUrl,
          sourceUrl: parsed.origin + parsed.pathname,
          suggestedName: baseName || 'Skill GitHub'
        }
      };
    }

    // 3. Blob file: github.com/<owner>/<repo>/blob/<branch>/<path...>
    if (segments.length >= 5 && segments[2] === 'blob') {
      const [owner, repo, , branch, ...fileParts] = segments;
      if (!ownerRe.test(owner) || !repoRe.test(repo) || !branch || fileParts.length === 0) {
        return { ok: false, error: 'Struktur URL file GitHub tidak valid.' };
      }
      const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${fileParts.join('/')}`;
      const fileName = fileParts[fileParts.length - 1] || 'skill';
      let decodedName = fileName;
      try {
        decodedName = decodeURIComponent(fileName);
      } catch {
        decodedName = fileName;
      }
      const baseName = decodedName
        .replace(/\.(md|markdown|txt)$/i, '')
        .replace(/[-_]+/g, ' ')
        .trim()
        .slice(0, 80);
      return {
        ok: true,
        value: {
          rawUrl,
          sourceUrl: parsed.origin + parsed.pathname,
          suggestedName: baseName || 'Skill GitHub'
        }
      };
    }

    return {
      ok: false,
      error: 'Gunakan URL repository GitHub atau URL file Markdown (.md).'
    };
  }

  // raw.githubusercontent.com
  if (host === 'raw.githubusercontent.com') {
    if (segments.length < 4) {
      return { ok: false, error: 'Format URL raw.githubusercontent.com tidak lengkap.' };
    }
    const [owner, repo, branch, ...fileParts] = segments;
    if (!ownerRe.test(owner) || !repoRe.test(repo) || !branch || fileParts.length === 0) {
      return { ok: false, error: 'Struktur URL raw.githubusercontent.com tidak valid.' };
    }
    const rawUrl = `https://raw.githubusercontent.com/${segments.join('/')}`;
    const fileName = fileParts[fileParts.length - 1] || 'skill';
    let decodedName = fileName;
    try {
      decodedName = decodeURIComponent(fileName);
    } catch {
      decodedName = fileName;
    }
    const baseName = decodedName
      .replace(/\.(md|markdown|txt)$/i, '')
      .replace(/[-_]+/g, ' ')
      .trim()
      .slice(0, 80);
    return {
      ok: true,
      value: {
        rawUrl,
        sourceUrl: parsed.origin + parsed.pathname,
        suggestedName: baseName || 'Skill GitHub'
      }
    };
  }

  return { ok: false, error: 'URL GitHub tidak dikenali.' };
}

export function validateSkillTextBuffer(
  buffer: Buffer,
  contentTypeHeader: string | null
): { ok: true; text: string } | { ok: false; error: string } {
  if (buffer.byteLength === 0) {
    return { ok: false, error: 'File skill kosong.' };
  }
  if (buffer.byteLength > MAX_SKILL_BYTES) {
    return {
      ok: false,
      error: `Ukuran file melebihi batas maksimal ${Math.round(MAX_SKILL_BYTES / 1024)} KB.`
    };
  }

  const ct = (contentTypeHeader || '').toLowerCase();
  if (
    ct &&
    (/^(image|audio|video|font)\//.test(ct) ||
      ct.includes('application/octet-stream') ||
      ct.includes('application/pdf') ||
      ct.includes('application/zip') ||
      ct.includes('application/gzip') ||
      ct.includes('text/html'))
  ) {
    return { ok: false, error: 'File non-teks, biner, atau HTML ditolak.' };
  }

  for (let i = 0; i < buffer.length; i++) {
    const byte = buffer[i];
    if (byte === 0) {
      return { ok: false, error: 'File terdeteksi sebagai biner dan ditolak.' };
    }
  }

  let decoded: string;
  try {
    decoded = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return { ok: false, error: 'File bukan teks UTF-8 yang valid.' };
  }

  // Reject excessive control characters (allow \t=9, \n=10, \r=13)
  for (let i = 0; i < decoded.length; i++) {
    const code = decoded.charCodeAt(i);
    if (code < 32 && code !== 9 && code !== 10 && code !== 13) {
      return { ok: false, error: 'File mengandung karakter kontrol biner yang tidak valid.' };
    }
  }

  const trimmed = decoded.replace(/\r\n/g, '\n').trim();
  if (!trimmed) {
    return { ok: false, error: 'Isi file Markdown kosong.' };
  }
  if (/^(?:<!doctype\s+html|<html[\s>])/i.test(trimmed)) {
    return { ok: false, error: 'File terdeteksi sebagai dokumen HTML, bukan Markdown.' };
  }

  return { ok: true, text: trimmed };
}

