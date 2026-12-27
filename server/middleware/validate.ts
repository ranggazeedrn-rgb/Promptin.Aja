import dns from 'node:dns/promises';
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

function parseIPv4(ip: string): number[] | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const value = Number(part);
    if (!Number.isInteger(value) || value < 0 || value > 255) return null;
    octets.push(value);
  }
  return octets;
}

function parseIPv6(ip: string): number[] | null {
  let input = ip.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const zoneIndex = input.indexOf('%');
  if (zoneIndex >= 0) {
    input = input.slice(0, zoneIndex);
  }
  if (input.includes('.')) {
    const lastColon = input.lastIndexOf(':');
    const v4 = parseIPv4(input.slice(lastColon + 1));
    if (!v4) return null;
    const high = ((v4[0] << 8) | v4[1]).toString(16);
    const low = ((v4[2] << 8) | v4[3]).toString(16);
    input = `${input.slice(0, lastColon + 1)}${high}:${low}`;
  }

  const doubleColonParts = input.split('::');
  if (doubleColonParts.length > 2) return null;
  const head = doubleColonParts[0] ? doubleColonParts[0].split(':') : [];
  const tail = doubleColonParts.length === 2 && doubleColonParts[1] ? doubleColonParts[1].split(':') : [];
  if (doubleColonParts.length === 1 && head.length !== 8) return null;
  const missing = 8 - head.length - tail.length;
  if (doubleColonParts.length === 2 && missing < 1) return null;
  const groups = [
    ...head,
    ...Array.from({ length: doubleColonParts.length === 2 ? missing : 0 }, () => '0'),
    ...tail
  ];
  if (groups.length !== 8) return null;
  const values: number[] = [];
  for (const group of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(group)) return null;
    values.push(parseInt(group, 16));
  }
  return values;
}

function isDisallowedIPv4(octets: number[]): boolean {
  const [a, b, c] = octets;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // private
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 127) return true; // loopback
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // private
  if (a === 192 && b === 168) return true; // private
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF / TEST-NET-1
  if (a === 192 && b === 88 && c === 99) return true; // 6to4 relay anycast
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast (224/4) + reserved/broadcast (240/4)
  return false;
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().replace(/^\[|\]$/g, '');
  const version = net.isIP(ip);
  if (version === 4) {
    const octets = parseIPv4(ip);
    return octets ? isDisallowedIPv4(octets) : true;
  }
  if (version === 6) {
    const groups = parseIPv6(ip);
    if (!groups) return true;
    const allZero = groups.every((group) => group === 0);
    if (allZero) return true; // ::
    if (groups.slice(0, 7).every((group) => group === 0) && groups[7] === 1) {
      return true; // ::1
    }
    const first = groups[0];
    if ((first & 0xfe00) === 0xfc00) return true; // unique local fc00::/7
    if ((first & 0xffc0) === 0xfe80) return true; // link-local fe80::/10
    if ((first & 0xffc0) === 0xfec0) return true; // site-local fec0::/10
    if ((first & 0xff00) === 0xff00) return true; // multicast ff00::/8
    if (first === 0x2001 && groups[1] === 0x0db8) return true; // documentation
    const embedded = (high: number, low: number) => [
      (high >> 8) & 0xff,
      high & 0xff,
      (low >> 8) & 0xff,
      low & 0xff
    ];
    // IPv4-mapped ::ffff:a.b.c.d and IPv4-compatible ::a.b.c.d
    if (
      groups.slice(0, 5).every((group) => group === 0) &&
      (groups[5] === 0xffff || groups[5] === 0)
    ) {
      if (isDisallowedIPv4(embedded(groups[6], groups[7]))) return true;
    }
    // NAT64 64:ff9b::/96
    if (first === 0x0064 && groups[1] === 0xff9b) {
      if (isDisallowedIPv4(embedded(groups[6], groups[7]))) return true;
    }
    return false;
  }
  return false;
}

export function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '');
  if (
    !lower ||
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.endsWith('.home.arpa')
  ) {
    return true;
  }
  if (net.isIP(lower)) {
    return isPrivateOrReservedIp(lower);
  }
  return false;
}

function validateProviderBaseUrlInternal(rawUrl: unknown, allowLocal: boolean): string | null {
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
    parsed.protocol === 'https:' || (allowLocal && parsed.protocol === 'http:');

  if (!allowedProtocol) return null;
  if (parsed.username || parsed.password) return null;

  if (!allowLocal && isPrivateOrLoopbackHost(parsed.hostname)) {
    return null;
  }

  return trimmed.replace(/\/+$/, '');
}

export function validateProviderBaseUrl(rawUrl: unknown): string | null {
  return validateProviderBaseUrlInternal(rawUrl, config.allowLocalProviderUrl);
}

export type DnsLookupFn = (
  hostname: string
) => Promise<Array<{ address: string; family?: number }>>;

export type ProviderUrlDnsResult =
  | { ok: true; url: string; addresses: Array<{ address: string; family?: number }> }
  | { ok: false; error: string };

export async function resolveProviderUrlWithDns(
  rawUrl: unknown,
  options: { lookup?: DnsLookupFn; allowLocal?: boolean } = {}
): Promise<ProviderUrlDnsResult> {
  const allowLocal = options.allowLocal ?? config.allowLocalProviderUrl;
  const validated = validateProviderBaseUrlInternal(rawUrl, allowLocal);
  if (!validated) {
    return {
      ok: false,
      error: 'Base URL harus berupa alamat https:// publik yang valid (localhost dan IP privat ditolak).'
    };
  }

  const parsed = new URL(validated);
  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
  const literalVersion = net.isIP(hostname);
  if (literalVersion > 0) {
    if (!allowLocal && isPrivateOrReservedIp(hostname)) {
      return { ok: false, error: 'Base URL mengarah ke alamat IP privat/reserved yang ditolak.' };
    }
    return { ok: true, url: validated, addresses: [{ address: hostname, family: literalVersion }] };
  }

  const lookup: DnsLookupFn =
    options.lookup ??
    (async (name) => {
      const results = await dns.lookup(name, { all: true, verbatim: true });
      return results.map((entry) => ({ address: entry.address, family: entry.family }));
    });

  let addresses: Array<{ address: string; family?: number }>;
  try {
    addresses = await lookup(hostname);
  } catch {
    return { ok: false, error: 'Nama host provider tidak dapat diresolusi.' };
  }
  if (!Array.isArray(addresses) || addresses.length === 0) {
    return { ok: false, error: 'Nama host provider tidak memiliki alamat IP yang valid.' };
  }
  if (!allowLocal) {
    for (const entry of addresses) {
      if (!entry || typeof entry.address !== 'string' || !net.isIP(entry.address)) {
        return { ok: false, error: 'Hasil resolusi DNS provider tidak valid.' };
      }
      if (isPrivateOrReservedIp(entry.address)) {
        return {
          ok: false,
          error: 'Nama host provider diresolusi ke alamat IP privat/reserved yang ditolak.'
        };
      }
    }
  }
  return { ok: true, url: validated, addresses };
}

export async function validateProviderBaseUrlWithDns(
  rawUrl: unknown,
  options: { lookup?: DnsLookupFn; allowLocal?: boolean } = {}
): Promise<string | null> {
  const result = await resolveProviderUrlWithDns(rawUrl, options);
  return result.ok ? result.url : null;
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

