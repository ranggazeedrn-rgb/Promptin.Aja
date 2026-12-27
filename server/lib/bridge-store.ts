import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import type {
  BridgeAuthContext,
  BridgeProjectDto,
  BridgeProjectSummaryDto,
  BridgeTokenRecord,
  BridgeTokenScope,
  CanvasFeedbackRecord,
  CanvasFeedbackStatus,
  CanvasFeedbackTargetScope,
  CanvasFrameKind,
  CanvasFrameRecord,
  McpToolDefinition,
  PrdSection,
  PrdSectionId,
  ProjectTypeId,
  PublicBridgeTokenDto,
  PublicCanvasFeedbackDto,
  PublicCanvasFrameDto
} from '../types.js';
import { ensureDesignFirstGate } from './design-first-gate.js';
import { getAdminFirestore } from './firebase-auth.js';
import { StorageUnavailableError, withFirestoreRetry } from './firestore-retry.js';
import { appendMcpToolLog } from './store.js';

export const BRIDGE_LAST_USED_THROTTLE_MS = 5 * 60 * 1000;

export function shouldUpdateBridgeLastUsedAt(
  lastUsedAt: unknown,
  nowMs = Date.now()
): boolean {
  if (typeof lastUsedAt !== 'string' || !lastUsedAt.trim()) return true;
  const parsed = Date.parse(lastUsedAt);
  if (!Number.isFinite(parsed)) return true;
  return nowMs - parsed >= BRIDGE_LAST_USED_THROTTLE_MS;
}

function tokenStorageUnavailable(error: unknown): StorageUnavailableError {
  console.error(
    '[Promptin.Aja] Firestore bridgeTokens gagal:',
    error instanceof Error ? error.message : 'unknown'
  );
  return new StorageUnavailableError('Penyimpanan token Harness sedang tidak tersedia. Coba lagi sebentar.');
}

export const BRIDGE_TOKEN_PREFIX = 'pa_live_';
export const MAX_HARNESS_FRAME_HTML_BYTES = 150 * 1024; // 153,600 bytes (150 KB)
export const MAX_COMBINED_FRAME_HTML_BYTES = 700 * 1024; // Safe ceiling under Firestore 1 MB doc limit
export const MAX_DESIGN_DOC_BYTES = 100 * 1024;
export const MAX_TOKENS_PER_USER = 20;
export const MAX_FRAMES_PER_PRD = 30;
export const MAX_FEEDBACK_ITEMS_PER_PRD = 50;
export const MAX_FEEDBACK_MESSAGE_CHARS = 1500;

const VALID_FRAME_KINDS = new Set<CanvasFrameKind>([
  'desktop',
  'mobile',
  'tablet',
  'component',
  'custom'
]);

const DEFAULT_DIMENSIONS: Record<CanvasFrameKind, { width: number; height: number }> = {
  desktop: { width: 1280, height: 800 },
  mobile: { width: 390, height: 844 },
  tablet: { width: 768, height: 1024 },
  component: { width: 720, height: 540 },
  custom: { width: 1024, height: 768 }
};

const VALID_PROJECT_TYPES = new Set<ProjectTypeId>([
  'web-crud',
  'mobile-app',
  'landing-page',
  'chatbot'
]);

const PROJECT_TYPE_LABELS: Record<ProjectTypeId, string> = {
  'web-crud': 'Web App / SaaS CRUD',
  'mobile-app': 'Mobile App',
  'landing-page': 'Landing Page',
  chatbot: 'Chatbot AI'
};

const PRD_SECTION_TITLES: Record<PrdSectionId, string> = {
  ringkasan: 'Ringkasan dan tujuan',
  masalah: 'Masalah yang diselesaikan',
  persona: 'User persona',
  fitur: 'Daftar fitur',
  alur: 'Alur pengguna',
  teknis: 'Kebutuhan teknis dan tech stack',
  data: 'Struktur data',
  nonfungsional: 'Kebutuhan non-fungsional',
  outscope: 'Out of scope',
  asumsi: 'Asumsi dan risiko'
};

export interface ValidatedCanvasFrameInput {
  frameId: string;
  label: string;
  kind: CanvasFrameKind;
  width: number;
  height: number;
  html: string;
}

export type BridgeServiceResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string };

export function isValidBridgeDocId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(value);
}

export function isValidFrameId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(value);
}

export function hashBridgeToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

export function timingSafeHashMatch(aHex: string, bHex: string): boolean {
  if (
    typeof aHex !== 'string' ||
    typeof bHex !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(aHex) ||
    !/^[a-f0-9]{64}$/i.test(bHex)
  ) {
    return false;
  }
  const bufA = Buffer.from(aHex.toLowerCase(), 'hex');
  const bufB = Buffer.from(bHex.toLowerCase(), 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function generateBridgeToken(): {
  rawToken: string;
  prefix: string;
  tokenHash: string;
} {
  const randomPart = crypto.randomBytes(24).toString('base64url');
  const rawToken = `${BRIDGE_TOKEN_PREFIX}${randomPart}`;
  const prefix = `${rawToken.slice(0, 14)}...`;
  const tokenHash = hashBridgeToken(rawToken);
  return { rawToken, prefix, tokenHash };
}

function normalizeTokenScope(rawScope: unknown, rawPrdId: unknown): {
  scope: BridgeTokenScope;
  prdId: string | null;
} {
  const cleanPrdId =
    typeof rawPrdId === 'string' && rawPrdId.trim() ? rawPrdId.trim() : null;
  if (rawScope === 'project') {
    return { scope: 'project', prdId: cleanPrdId };
  }
  if (rawScope === 'account') {
    return { scope: 'account', prdId: null };
  }
  // Backward compatibility: legacy tokens with prdId stay bound to that single project
  if (cleanPrdId) {
    return { scope: 'project', prdId: cleanPrdId };
  }
  return { scope: 'account', prdId: null };
}

export function assertBridgeTokenPrdScope(
  auth: BridgeAuthContext,
  prdId: string
): BridgeServiceResult<true> {
  if (auth.scope === 'project') {
    if (!auth.prdId || auth.prdId !== prdId) {
      return {
        ok: false,
        status: 403,
        error: 'Token lama ini dibatasi hanya untuk 1 proyek PRD. Buat Token Akun Global untuk mengakses seluruh proyek milik akun Anda.'
      };
    }
  }
  return { ok: true, data: true };
}

export function toPublicBridgeToken(record: BridgeTokenRecord): PublicBridgeTokenDto {
  const normalized = normalizeTokenScope(record.scope, record.prdId);
  return {
    id: record.id,
    name: record.name,
    prefix: record.prefix,
    scope: normalized.scope,
    prdId: normalized.prdId,
    createdAt: record.createdAt,
    lastUsedAt: record.lastUsedAt ?? null
  };
}

export function toPublicCanvasFrame(record: CanvasFrameRecord): PublicCanvasFrameDto {
  return {
    frameId: record.id,
    label: record.label,
    kind: record.kind,
    width: record.width,
    height: record.height,
    html: record.html,
    hasPreviousVersion: Boolean(typeof record.previousHtml === 'string' && record.previousHtml.trim()),
    previousUpdatedAt: record.previousUpdatedAt ?? null,
    version: typeof record.version === 'number' && Number.isFinite(record.version) ? Math.max(1, Math.round(record.version)) : 1,
    source: 'harness',
    createdAt: record.createdAt,
    updatedAt: record.updatedAt
  };
}

export function toPublicCanvasFeedback(record: CanvasFeedbackRecord): PublicCanvasFeedbackDto {
  return {
    id: record.id,
    prdId: record.prdId,
    targetScope: record.targetScope,
    targetFrameId: record.targetFrameId ?? null,
    targetFrameName: record.targetFrameName ?? null,
    frameId: record.targetFrameId ?? null,
    message: record.message,
    status: record.status,
    source: record.source,
    createdAt: record.createdAt,
    resolvedAt: record.resolvedAt ?? null,
    resolvedBy: record.resolvedBy ?? null
  };
}

export function computePreviousHtmlForFrame(
  existingHtml: string | null | undefined,
  existingUpdatedAt: string | null | undefined,
  existingPreviousHtml: string | null | undefined,
  existingPreviousUpdatedAt: string | null | undefined,
  nextHtml: string
): { previousHtml: string | null; previousUpdatedAt: string | null } {
  const nextBytes = Buffer.byteLength(nextHtml, 'utf8');
  if (typeof existingHtml === 'string' && existingHtml.trim().length > 0) {
    if (existingHtml !== nextHtml) {
      const combinedBytes = nextBytes + Buffer.byteLength(existingHtml, 'utf8');
      if (combinedBytes <= MAX_COMBINED_FRAME_HTML_BYTES) {
        return {
          previousHtml: existingHtml,
          previousUpdatedAt: typeof existingUpdatedAt === 'string' ? existingUpdatedAt : null
        };
      }
      return { previousHtml: null, previousUpdatedAt: null };
    }
    if (typeof existingPreviousHtml === 'string' && existingPreviousHtml.trim().length > 0) {
      const combinedBytes = nextBytes + Buffer.byteLength(existingPreviousHtml, 'utf8');
      if (combinedBytes <= MAX_COMBINED_FRAME_HTML_BYTES) {
        return {
          previousHtml: existingPreviousHtml,
          previousUpdatedAt:
            typeof existingPreviousUpdatedAt === 'string' ? existingPreviousUpdatedAt : null
        };
      }
    }
  }
  return { previousHtml: null, previousUpdatedAt: null };
}

export function validateTokenName(raw: unknown):
  | { ok: true; value: string }
  | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Nama token wajib diisi.' };
  }
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (cleaned.length < 2) {
    return { ok: false, error: 'Nama token minimal 2 karakter.' };
  }
  if (cleaned.length > 60) {
    return { ok: false, error: 'Nama token maksimal 60 karakter.' };
  }
  return { ok: true, value: cleaned };
}

export function validateCanvasFrameInput(raw: unknown):
  | { ok: true; value: ValidatedCanvasFrameInput }
  | { ok: false; status: number; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, status: 400, error: 'Payload frame wajib berupa objek JSON.' };
  }
  const obj = raw as Record<string, unknown>;

  const rawFrameId = typeof obj.frameId === 'string' ? obj.frameId.trim() : '';
  if (!isValidFrameId(rawFrameId)) {
    return {
      ok: false,
      status: 400,
      error: 'frameId wajib berupa 1–64 karakter alfanumerik, "-" atau "_".'
    };
  }

  let kind: CanvasFrameKind = 'custom';
  if (obj.kind !== undefined) {
    if (typeof obj.kind !== 'string' || !VALID_FRAME_KINDS.has(obj.kind as CanvasFrameKind)) {
      return {
        ok: false,
        status: 400,
        error: 'kind harus salah satu dari: desktop, mobile, tablet, component, custom.'
      };
    }
    kind = obj.kind as CanvasFrameKind;
  }

  const defaults = DEFAULT_DIMENSIONS[kind];
  let width = defaults.width;
  if (obj.width !== undefined) {
    const parsedWidth = Number(obj.width);
    if (!Number.isFinite(parsedWidth) || parsedWidth < 200 || parsedWidth > 2400) {
      return {
        ok: false,
        status: 400,
        error: 'width harus berupa angka antara 200 dan 2400 px.'
      };
    }
    width = Math.round(parsedWidth);
  }

  let height = defaults.height;
  if (obj.height !== undefined) {
    const parsedHeight = Number(obj.height);
    if (!Number.isFinite(parsedHeight) || parsedHeight < 200 || parsedHeight > 3200) {
      return {
        ok: false,
        status: 400,
        error: 'height harus berupa angka antara 200 dan 3200 px.'
      };
    }
    height = Math.round(parsedHeight);
  }

  const rawLabel = typeof obj.label === 'string' ? obj.label.replace(/\s+/g, ' ').trim() : '';
  const label = (rawLabel || rawFrameId).slice(0, 80);

  if (typeof obj.html !== 'string' || obj.html.trim().length === 0) {
    return {
      ok: false,
      status: 400,
      error: 'html wajib berupa string HTML yang tidak kosong.'
    };
  }

  const htmlBytes = Buffer.byteLength(obj.html, 'utf8');
  if (htmlBytes > MAX_HARNESS_FRAME_HTML_BYTES) {
    return {
      ok: false,
      status: 413,
      error: `Ukuran HTML melebihi batas maksimal 150 KB (${Math.round(htmlBytes / 1024)} KB).`
    };
  }

  return {
    ok: true,
    value: {
      frameId: rawFrameId,
      label,
      kind,
      width,
      height,
      html: obj.html
    }
  };
}

export function synthesizeBridgeProjectDocs(
  prdData: Record<string, unknown>,
  customDesignMd?: string | null
): {
  title: string;
  projectType: ProjectTypeId;
  idea: string;
  currentVersion: number;
  updatedAt: string;
  sections: PrdSection[];
  prdMarkdown: string;
  designMarkdown: string;
} {
  const title =
    typeof prdData.title === 'string' && prdData.title.trim()
      ? prdData.title.trim()
      : 'Proyek Tanpa Judul';
  const rawType = prdData.projectType;
  const projectType: ProjectTypeId =
    typeof rawType === 'string' && VALID_PROJECT_TYPES.has(rawType as ProjectTypeId)
      ? (rawType as ProjectTypeId)
      : 'web-crud';
  const idea = typeof prdData.idea === 'string' ? prdData.idea.trim() : '';
  const currentVersion =
    typeof prdData.currentVersion === 'number' && Number.isFinite(prdData.currentVersion)
      ? Math.max(1, Math.round(prdData.currentVersion))
      : 1;
  const updatedAt =
    typeof prdData.updatedAt === 'string' && prdData.updatedAt.trim()
      ? prdData.updatedAt
      : new Date().toISOString();

  const sections: PrdSection[] = [];
  if (Array.isArray(prdData.sections)) {
    for (const item of prdData.sections) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const id = typeof rec.id === 'string' ? rec.id : '';
      if (!(id in PRD_SECTION_TITLES)) continue;
      const sectionId = id as PrdSectionId;
      const sectionTitle =
        typeof rec.title === 'string' && rec.title.trim()
          ? rec.title.trim()
          : PRD_SECTION_TITLES[sectionId];
      const content = typeof rec.content === 'string' ? rec.content.trim() : '';
      sections.push({
        id: sectionId,
        title: sectionTitle,
        content
      });
    }
  }

  const typeLabel = PROJECT_TYPE_LABELS[projectType];
  const prdHeader =
    `# ${title}\n\n` +
    `> Jenis proyek: ${typeLabel} · Versi: ${currentVersion} · Diperbarui: ${updatedAt}\n` +
    `> Dibuat dengan Promptin.Aja.\n`;
  const prdBody = sections
    .map((section, idx) => `## ${idx + 1}. ${section.title}\n\n${section.content}`)
    .join('\n\n');
  const prdMarkdown = prdBody ? `${prdHeader}\n${prdBody}\n` : prdHeader;

  const prdId = typeof prdData.id === 'string' && prdData.id.trim() ? prdData.id.trim() : null;

  const trimmedCustomDesign = typeof customDesignMd === 'string' ? customDesignMd.trim() : '';
  if (trimmedCustomDesign) {
    return {
      title,
      projectType,
      idea,
      currentVersion,
      updatedAt,
      sections,
      prdMarkdown,
      designMarkdown: ensureDesignFirstGate(trimmedCustomDesign, { title, prdId })
    };
  }

  const summarySec = sections.find((s) => s.id === 'ringkasan')?.content || idea || title;
  const flowSec = sections.find((s) => s.id === 'alur')?.content || '';
  const featuresSec = sections.find((s) => s.id === 'fitur')?.content || '';

  const rawDesignMarkdown =
    `# DESIGN.md · ${title}\n\n` +
    `> Panduan sistem desain antarmuka untuk **${title}** (${typeLabel}, PRD versi ${currentVersion}).\n\n` +
    `## 1. Konteks Produk\n\n${summarySec}\n\n` +
    `## 2. Alur & Fitur Utama\n\n${flowSec || featuresSec || 'Ikuti struktur alur utama di PRD.'}\n\n` +
    `## 3. Prinsip Antarmuka\n\n` +
    `- Utamakan kejelasan alur utama dan kontras teks yang nyaman dibaca.\n` +
    `- Pastikan tata letak bersih dari lebar mobile (360px–430px) hingga desktop (1280px–1440px).\n` +
    `- Sertakan state kosong, memuat, error, dan konfirmasi aksi penting.\n`;

  return {
    title,
    projectType,
    idea,
    currentVersion,
    updatedAt,
    sections,
    prdMarkdown,
    designMarkdown: ensureDesignFirstGate(rawDesignMarkdown, { title, prdId })
  };
}

// Local file fallback for bridgeTokens when Firestore Admin SDK is unconfigured (dev/test)
function getTokenFallbackPath(): string {
  return config.isVercel
    ? path.join('/tmp', 'promptin-aja-bridge-tokens.json')
    : path.join(config.rootDir, 'server', 'data', 'bridge-tokens.json');
}

function rejectProductionTokenFallback(): void {
  if (config.isProduction) {
    throw new StorageUnavailableError(
      'Firestore wajib digunakan di produksi untuk token Harness; fallback file /tmp/lokal ditolak.'
    );
  }
}

function readTokenFallbackStore(): BridgeTokenRecord[] {
  rejectProductionTokenFallback();
  const filePath = getTokenFallbackPath();
  try {
    if (!fs.existsSync(filePath)) return [];
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is BridgeTokenRecord =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof (item as BridgeTokenRecord).id === 'string' &&
            typeof (item as BridgeTokenRecord).uid === 'string' &&
            typeof (item as BridgeTokenRecord).tokenHash === 'string'
        )
    );
  } catch {
    return [];
  }
}

function writeTokenFallbackStore(records: BridgeTokenRecord[]): void {
  rejectProductionTokenFallback();
  const filePath = getTokenFallbackPath();
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  const tmpPath = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(records, null, 2), { encoding: 'utf-8', mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
}

function mapDocToTokenRecord(id: string, data: Record<string, unknown>): BridgeTokenRecord | null {
  if (
    typeof data.uid !== 'string' ||
    typeof data.name !== 'string' ||
    typeof data.prefix !== 'string' ||
    typeof data.tokenHash !== 'string' ||
    typeof data.createdAt !== 'string'
  ) {
    return null;
  }
  const normalized = normalizeTokenScope(data.scope, data.prdId);
  return {
    id,
    uid: data.uid,
    name: data.name,
    prefix: data.prefix,
    tokenHash: data.tokenHash,
    scope: normalized.scope,
    prdId: normalized.prdId,
    createdAt: data.createdAt,
    lastUsedAt: typeof data.lastUsedAt === 'string' ? data.lastUsedAt : null
  };
}

export async function listBridgeTokensForUser(uid: string): Promise<PublicBridgeTokenDto[]> {
  const db = getAdminFirestore();
  if (db) {
    let snap;
    try {
      snap = await withFirestoreRetry('listBridgeTokensForUser', () =>
        db.collection('bridgeTokens').where('uid', '==', uid).get()
      );
    } catch (error) {
      throw tokenStorageUnavailable(error);
    }
    const list: BridgeTokenRecord[] = [];
    for (const docSnap of snap.docs) {
      const mapped = mapDocToTokenRecord(docSnap.id, docSnap.data());
      if (mapped) list.push(mapped);
    }
    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return list.map(toPublicBridgeToken);
  }

  return readTokenFallbackStore()
    .filter((item) => item.uid === uid)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map(toPublicBridgeToken);
}

export async function createBridgeTokenForUser(
  uid: string,
  rawName: unknown,
  options?: { scope?: BridgeTokenScope; prdId?: string | null }
): Promise<BridgeServiceResult<{ token: string; record: PublicBridgeTokenDto }>> {
  const nameCheck = validateTokenName(rawName);
  if (!nameCheck.ok) {
    return { ok: false, status: 400, error: nameCheck.error };
  }

  const scope: BridgeTokenScope = options?.scope === 'project' ? 'project' : 'account';
  let boundPrdId: string | null = null;
  if (scope === 'project') {
    const candidatePrdId = typeof options?.prdId === 'string' ? options.prdId.trim() : '';
    if (!isValidBridgeDocId(candidatePrdId)) {
      return { ok: false, status: 400, error: 'ID proyek PRD wajib valid untuk token proyek.' };
    }
    const owned = await loadOwnedPrdDoc(candidatePrdId, uid);
    if (!owned.ok) {
      return owned;
    }
    boundPrdId = candidatePrdId;
  }

  const existing = await listBridgeTokensForUser(uid);
  if (existing.length >= MAX_TOKENS_PER_USER) {
    return {
      ok: false,
      status: 400,
      error: `Batas maksimal ${MAX_TOKENS_PER_USER} token per akun tercapai. Cabut token lama terlebih dahulu.`
    };
  }

  const { rawToken, prefix, tokenHash } = generateBridgeToken();
  const id = `bt_${crypto.randomBytes(9).toString('hex')}`;
  const createdAt = new Date().toISOString();

  const record: BridgeTokenRecord = {
    id,
    uid,
    name: nameCheck.value,
    prefix,
    tokenHash,
    scope,
    prdId: boundPrdId,
    createdAt,
    lastUsedAt: null
  };

  const db = getAdminFirestore();
  if (db) {
    try {
      await withFirestoreRetry('createBridgeTokenForUser', () =>
        db.collection('bridgeTokens').doc(id).set(record)
      );
    } catch (error) {
      throw tokenStorageUnavailable(error);
    }
  } else {
    const list = readTokenFallbackStore();
    list.unshift(record);
    writeTokenFallbackStore(list);
  }

  return {
    ok: true,
    data: {
      token: rawToken,
      record: toPublicBridgeToken(record)
    }
  };
}

export async function revokeBridgeTokenForUser(
  uid: string,
  tokenId: string
): Promise<BridgeServiceResult<{ revoked: true; id: string }>> {
  if (!isValidBridgeDocId(tokenId)) {
    return { ok: false, status: 400, error: 'ID token tidak valid.' };
  }

  const db = getAdminFirestore();
  if (db) {
    const ref = db.collection('bridgeTokens').doc(tokenId);
    let snap;
    try {
      snap = await withFirestoreRetry('revokeBridgeTokenForUser.get', () => ref.get());
    } catch (error) {
      throw tokenStorageUnavailable(error);
    }
    if (!snap.exists) {
      return { ok: false, status: 404, error: 'Token tidak ditemukan.' };
    }
    const data = snap.data();
    if (!data || data.uid !== uid) {
      return { ok: false, status: 403, error: 'Anda tidak memiliki akses untuk mencabut token ini.' };
    }
    try {
      await withFirestoreRetry('revokeBridgeTokenForUser.delete', () => ref.delete());
    } catch (error) {
      throw tokenStorageUnavailable(error);
    }
    return { ok: true, data: { revoked: true, id: tokenId } };
  }

  const list = readTokenFallbackStore();
  const target = list.find((item) => item.id === tokenId);
  if (!target) {
    return { ok: false, status: 404, error: 'Token tidak ditemukan.' };
  }
  if (target.uid !== uid) {
    return { ok: false, status: 403, error: 'Anda tidak memiliki akses untuk mencabut token ini.' };
  }
  writeTokenFallbackStore(list.filter((item) => item.id !== tokenId));
  return { ok: true, data: { revoked: true, id: tokenId } };
}

export async function verifyBridgeToken(
  rawToken: string
): Promise<BridgeAuthContext | null> {
  if (
    typeof rawToken !== 'string' ||
    !rawToken.startsWith(BRIDGE_TOKEN_PREFIX) ||
    rawToken.length < 16 ||
    rawToken.length > 160
  ) {
    return null;
  }

  const candidateHash = hashBridgeToken(rawToken);
  const nowIso = new Date().toISOString();

  const db = getAdminFirestore();
  if (db) {
    let snap;
    try {
      snap = await withFirestoreRetry('verifyBridgeToken', () =>
        db.collection('bridgeTokens').where('tokenHash', '==', candidateHash).limit(1).get()
      );
    } catch (error) {
      throw tokenStorageUnavailable(error);
    }

    if (snap.empty) {
      return null;
    }

    const docSnap = snap.docs[0];
    const mapped = mapDocToTokenRecord(docSnap.id, docSnap.data());
    if (!mapped || !timingSafeHashMatch(mapped.tokenHash, candidateHash)) {
      return null;
    }

    if (shouldUpdateBridgeLastUsedAt(mapped.lastUsedAt)) {
      try {
        await withFirestoreRetry('verifyBridgeToken.updateLastUsedAt', () =>
          docSnap.ref.update({ lastUsedAt: nowIso })
        );
      } catch {
        // Ignore non-critical lastUsedAt timestamp update failure
      }
    }

    const normalized = normalizeTokenScope(mapped.scope, mapped.prdId);
    return {
      tokenId: mapped.id,
      uid: mapped.uid,
      scope: normalized.scope,
      prdId: normalized.prdId
    };
  }

  const list = readTokenFallbackStore();
  const matched = list.find((item) => timingSafeHashMatch(item.tokenHash, candidateHash));
  if (!matched) return null;
  if (shouldUpdateBridgeLastUsedAt(matched.lastUsedAt)) {
    matched.lastUsedAt = nowIso;
    writeTokenFallbackStore(list);
  }
  const normalized = normalizeTokenScope(matched.scope, matched.prdId);
  return {
    tokenId: matched.id,
    uid: matched.uid,
    scope: normalized.scope,
    prdId: normalized.prdId
  };
}

function mapDocToCanvasFrame(id: string, prdId: string, data: Record<string, unknown>): CanvasFrameRecord | null {
  if (typeof data.html !== 'string' || !data.html.trim()) return null;
  const kind: CanvasFrameKind =
    typeof data.kind === 'string' && VALID_FRAME_KINDS.has(data.kind as CanvasFrameKind)
      ? (data.kind as CanvasFrameKind)
      : 'custom';
  const defaults = DEFAULT_DIMENSIONS[kind];
  const width =
    typeof data.width === 'number' && Number.isFinite(data.width)
      ? Math.min(2400, Math.max(200, Math.round(data.width)))
      : defaults.width;
  const height =
    typeof data.height === 'number' && Number.isFinite(data.height)
      ? Math.min(3200, Math.max(200, Math.round(data.height)))
      : defaults.height;

  return {
    id,
    prdId,
    ownerUid: typeof data.ownerUid === 'string' ? data.ownerUid : '',
    label: typeof data.label === 'string' && data.label.trim() ? data.label.trim() : id,
    kind,
    width,
    height,
    html: data.html,
    previousHtml: typeof data.previousHtml === 'string' ? data.previousHtml : null,
    previousUpdatedAt:
      typeof data.previousUpdatedAt === 'string' ? data.previousUpdatedAt : null,
    version:
      typeof data.version === 'number' && Number.isFinite(data.version)
        ? Math.max(1, Math.round(data.version))
        : 1,
    source: 'harness',
    createdAt: typeof data.createdAt === 'string' ? data.createdAt : new Date().toISOString(),
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString()
  };
}

async function loadOwnedPrdDoc(
  prdId: string,
  uid: string
): Promise<BridgeServiceResult<{ prdData: Record<string, unknown> }>> {
  if (!isValidBridgeDocId(prdId)) {
    return { ok: false, status: 400, error: 'ID proyek PRD tidak valid.' };
  }

  const db = getAdminFirestore();
  if (!db) {
    return {
      ok: false,
      status: 503,
      error: 'Firestore Admin SDK belum dikonfigurasi di server.'
    };
  }

  const prdSnap = await db.collection('prds').doc(prdId).get();
  if (!prdSnap.exists) {
    return { ok: false, status: 404, error: 'Proyek PRD tidak ditemukan.' };
  }

  const prdData = prdSnap.data() ?? {};
  const ownerUid = typeof prdData.ownerAnonId === 'string' ? prdData.ownerAnonId : '';
  if (!ownerUid || ownerUid !== uid) {
    return { ok: false, status: 403, error: 'Token tidak memiliki akses ke proyek PRD ini.' };
  }

  return { ok: true, data: { prdData } };
}

export async function getBridgeProject(
  prdId: string,
  uid: string
): Promise<BridgeServiceResult<BridgeProjectDto>> {
  const owned = await loadOwnedPrdDoc(prdId, uid);
  if (!owned.ok) return owned;

  const db = getAdminFirestore()!;
  const prdRef = db.collection('prds').doc(prdId);

  const [designMetaSnap, framesSnap] = await Promise.all([
    prdRef.collection('bridgeMeta').doc('design').get(),
    prdRef.collection('canvasFrames').limit(MAX_FRAMES_PER_PRD).get()
  ]);

  const customDesignMd =
    designMetaSnap.exists && typeof designMetaSnap.data()?.designMarkdown === 'string'
      ? (designMetaSnap.data()!.designMarkdown as string)
      : null;

  const docs = synthesizeBridgeProjectDocs(owned.data.prdData, customDesignMd);

  const frames: PublicCanvasFrameDto[] = [];
  for (const frameDoc of framesSnap.docs) {
    const mapped = mapDocToCanvasFrame(frameDoc.id, prdId, frameDoc.data());
    if (mapped) {
      frames.push(toPublicCanvasFrame(mapped));
    }
  }
  frames.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  return {
    ok: true,
    data: {
      id: prdId,
      title: docs.title,
      projectType: docs.projectType,
      idea: docs.idea,
      currentVersion: docs.currentVersion,
      updatedAt: docs.updatedAt,
      sections: docs.sections,
      prdMarkdown: docs.prdMarkdown,
      designMarkdown: docs.designMarkdown,
      frames
    }
  };
}

function coerceIsoTimestamp(value: unknown): string {
  if (typeof value === 'string' && value.trim()) return value;
  if (value && typeof (value as { toDate?: () => Date }).toDate === 'function') {
    try {
      return (value as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  return new Date().toISOString();
}

export async function listBridgeProjectsForUser(
  uid: string,
  options?: { allowedPrdId?: string | null }
): Promise<BridgeServiceResult<BridgeProjectSummaryDto[]>> {
  const db = getAdminFirestore();
  if (!db) {
    return {
      ok: false,
      status: 503,
      error: 'Firestore Admin SDK belum dikonfigurasi di server.'
    };
  }

  const docsToSummarize: Array<{ id: string; data: Record<string, unknown> }> = [];
  if (options?.allowedPrdId) {
    const owned = await loadOwnedPrdDoc(options.allowedPrdId, uid);
    if (!owned.ok) return owned;
    docsToSummarize.push({ id: options.allowedPrdId, data: owned.data.prdData });
  } else {
    const snap = await db.collection('prds').where('ownerAnonId', '==', uid).limit(50).get();
    for (const docSnap of snap.docs) {
      docsToSummarize.push({ id: docSnap.id, data: docSnap.data() ?? {} });
    }
  }

  const summaries: BridgeProjectSummaryDto[] = await Promise.all(
    docsToSummarize.map(async ({ id, data }) => {
      let frameCount = 0;
      try {
        const countSnap = await db.collection('prds').doc(id).collection('canvasFrames').count().get();
        const rawCount = countSnap.data()?.count;
        if (typeof rawCount === 'number' && Number.isFinite(rawCount)) {
          frameCount = rawCount;
        }
      } catch {
        frameCount = 0;
      }

      const projectType: ProjectTypeId =
        typeof data.projectType === 'string' && VALID_PROJECT_TYPES.has(data.projectType as ProjectTypeId)
          ? (data.projectType as ProjectTypeId)
          : 'web-crud';

      return {
        prdId: id,
        id,
        title: typeof data.title === 'string' && data.title.trim() ? data.title.trim() : 'PRD Tanpa Judul',
        projectType,
        currentVersion:
          typeof data.currentVersion === 'number' && Number.isFinite(data.currentVersion)
            ? data.currentVersion
            : 1,
        updatedAt: coerceIsoTimestamp(data.updatedAt || data.createdAt),
        mode: 'prd',
        frameCount
      };
    })
  );

  summaries.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  return { ok: true, data: summaries };
}

export async function listBridgeFramesForProject(
  prdId: string,
  uid: string
): Promise<BridgeServiceResult<{ prdId: string; frames: PublicCanvasFrameDto[] }>> {
  const owned = await loadOwnedPrdDoc(prdId, uid);
  if (!owned.ok) return owned;

  const db = getAdminFirestore()!;
  const framesSnap = await db
    .collection('prds')
    .doc(prdId)
    .collection('canvasFrames')
    .limit(MAX_FRAMES_PER_PRD)
    .get();

  const frames: PublicCanvasFrameDto[] = [];
  for (const frameDoc of framesSnap.docs) {
    const mapped = mapDocToCanvasFrame(frameDoc.id, prdId, frameDoc.data());
    if (mapped) {
      frames.push(toPublicCanvasFrame(mapped));
    }
  }
  frames.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  return { ok: true, data: { prdId, frames } };
}

export async function saveBridgeDesignDoc(
  prdId: string,
  uid: string,
  designMarkdown: unknown,
  updatedBy: 'user' | 'agent' = 'user'
): Promise<BridgeServiceResult<{ updatedAt: string; updatedBy: 'user' | 'agent' }>> {
  if (typeof designMarkdown !== 'string' || !designMarkdown.trim()) {
    return { ok: false, status: 400, error: 'Konten DESIGN.md wajib berupa teks non-kosong.' };
  }
  if (Buffer.byteLength(designMarkdown, 'utf8') > MAX_DESIGN_DOC_BYTES) {
    return { ok: false, status: 413, error: 'Konten DESIGN.md melebihi batas 100 KB.' };
  }

  const owned = await loadOwnedPrdDoc(prdId, uid);
  if (!owned.ok) return owned;

  const db = getAdminFirestore()!;
  const updatedAt = new Date().toISOString();
  await db
    .collection('prds')
    .doc(prdId)
    .collection('bridgeMeta')
    .doc('design')
    .set({
      ownerUid: uid,
      designMarkdown: designMarkdown.trim(),
      updatedAt,
      updatedBy
    });

  return { ok: true, data: { updatedAt, updatedBy } };
}

export async function upsertBridgeCanvasFrame(
  prdId: string,
  uid: string,
  rawInput: unknown
): Promise<BridgeServiceResult<PublicCanvasFrameDto>> {
  const validated = validateCanvasFrameInput(rawInput);
  if (!validated.ok) {
    return { ok: false, status: validated.status, error: validated.error };
  }

  const owned = await loadOwnedPrdDoc(prdId, uid);
  if (!owned.ok) return owned;

  const db = getAdminFirestore()!;
  const framesCol = db.collection('prds').doc(prdId).collection('canvasFrames');
  const frameRef = framesCol.doc(validated.value.frameId);
  const existingSnap = await frameRef.get();

  if (!existingSnap.exists) {
    const countSnap = await framesCol.limit(MAX_FRAMES_PER_PRD).get();
    if (countSnap.size >= MAX_FRAMES_PER_PRD) {
      return {
        ok: false,
        status: 400,
        error: `Batas maksimal ${MAX_FRAMES_PER_PRD} frame Harness per proyek PRD tercapai.`
      };
    }
  }

  const nowIso = new Date().toISOString();
  const existingData = existingSnap.exists ? (existingSnap.data() ?? {}) : {};
  const existingCreatedAt =
    typeof existingData.createdAt === 'string' ? existingData.createdAt : nowIso;

  const prevState = computePreviousHtmlForFrame(
    typeof existingData.html === 'string' ? existingData.html : null,
    typeof existingData.updatedAt === 'string' ? existingData.updatedAt : null,
    typeof existingData.previousHtml === 'string' ? existingData.previousHtml : null,
    typeof existingData.previousUpdatedAt === 'string' ? existingData.previousUpdatedAt : null,
    validated.value.html
  );

  const existingVersion =
    typeof existingData.version === 'number' && Number.isFinite(existingData.version)
      ? Math.max(1, Math.round(existingData.version))
      : existingSnap.exists
      ? 1
      : 0;

  const record: CanvasFrameRecord = {
    id: validated.value.frameId,
    prdId,
    ownerUid: uid,
    label: validated.value.label,
    kind: validated.value.kind,
    width: validated.value.width,
    height: validated.value.height,
    html: validated.value.html,
    previousHtml: prevState.previousHtml,
    previousUpdatedAt: prevState.previousUpdatedAt,
    version: existingVersion + 1,
    source: 'harness',
    createdAt: existingCreatedAt,
    updatedAt: nowIso
  };

  await frameRef.set(record);
  return { ok: true, data: toPublicCanvasFrame(record) };
}

export async function revertBridgeCanvasFrame(
  prdId: string,
  uid: string,
  frameId: string
): Promise<BridgeServiceResult<PublicCanvasFrameDto>> {
  if (!isValidFrameId(frameId)) {
    return { ok: false, status: 400, error: 'frameId tidak valid.' };
  }

  const owned = await loadOwnedPrdDoc(prdId, uid);
  if (!owned.ok) return owned;

  const db = getAdminFirestore()!;
  const frameRef = db.collection('prds').doc(prdId).collection('canvasFrames').doc(frameId);
  const snap = await frameRef.get();
  if (!snap.exists) {
    return { ok: false, status: 404, error: 'Frame tidak ditemukan.' };
  }

  const mapped = mapDocToCanvasFrame(snap.id, prdId, snap.data() ?? {});
  if (!mapped) {
    return { ok: false, status: 404, error: 'Data frame tidak valid.' };
  }
  if (!mapped.previousHtml || !mapped.previousHtml.trim()) {
    return { ok: false, status: 400, error: 'Belum ada versi sebelumnya untuk dikembalikan.' };
  }

  const nowIso = new Date().toISOString();
  const prevVersion =
    typeof mapped.version === 'number' && Number.isFinite(mapped.version)
      ? Math.max(1, Math.round(mapped.version))
      : 1;
  const reverted: CanvasFrameRecord = {
    ...mapped,
    html: mapped.previousHtml,
    previousHtml: null,
    previousUpdatedAt: null,
    version: prevVersion + 1,
    updatedAt: nowIso
  };

  await frameRef.set(reverted);
  return { ok: true, data: toPublicCanvasFrame(reverted) };
}

export async function deleteBridgeCanvasFrame(
  prdId: string,
  uid: string,
  frameId: string
): Promise<BridgeServiceResult<{ deleted: true; frameId: string }>> {
  if (!isValidFrameId(frameId)) {
    return { ok: false, status: 400, error: 'frameId tidak valid.' };
  }

  const owned = await loadOwnedPrdDoc(prdId, uid);
  if (!owned.ok) return owned;

  const db = getAdminFirestore()!;
  const frameRef = db.collection('prds').doc(prdId).collection('canvasFrames').doc(frameId);
  const snap = await frameRef.get();
  if (!snap.exists) {
    return { ok: false, status: 404, error: 'Frame tidak ditemukan.' };
  }

  await frameRef.delete();
  return { ok: true, data: { deleted: true, frameId } };
}

// ==========================================
// Bidirectional Revision Queue (canvasFeedback)
// ==========================================

export function validateCanvasFeedbackInput(raw: unknown):
  | {
      ok: true;
      value: {
        message: string;
        targetScope: CanvasFeedbackTargetScope;
        targetFrameId: string | null;
        targetFrameName: string | null;
      };
    }
  | { ok: false; status: number; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, status: 400, error: 'Payload catatan revisi wajib berupa objek JSON.' };
  }
  const obj = raw as Record<string, unknown>;
  const rawMessage = typeof obj.message === 'string' ? obj.message.replace(/\s+/g, ' ').trim() : '';
  if (rawMessage.length === 0) {
    return { ok: false, status: 400, error: 'Isi catatan revisi tidak boleh kosong.' };
  }
  if (rawMessage.length > MAX_FEEDBACK_MESSAGE_CHARS) {
    return {
      ok: false,
      status: 400,
      error: `Catatan revisi maksimal ${MAX_FEEDBACK_MESSAGE_CHARS} karakter.`
    };
  }

  const rawScope = typeof obj.targetScope === 'string' ? obj.targetScope.trim() : '';
  if (rawScope !== '' && rawScope !== 'frame' && rawScope !== 'all') {
    return {
      ok: false,
      status: 400,
      error: 'targetScope wajib bernilai "frame" atau "all".'
    };
  }

  const rawFrameIdInput = obj.targetFrameId !== undefined ? obj.targetFrameId : obj.frameId;
  let targetFrameId: string | null = null;
  if (rawScope !== 'all' && rawFrameIdInput !== undefined && rawFrameIdInput !== null && rawFrameIdInput !== '') {
    if (typeof rawFrameIdInput !== 'string' || !isValidFrameId(rawFrameIdInput.trim())) {
      return {
        ok: false,
        status: 400,
        error: 'targetFrameId wajib berupa 1–64 karakter alfanumerik, "-" atau "_".'
      };
    }
    targetFrameId = rawFrameIdInput.trim();
  }

  if (rawScope === 'frame' && !targetFrameId) {
    return {
      ok: false,
      status: 400,
      error: 'targetFrameId wajib diisi saat targetScope adalah "frame".'
    };
  }

  const targetScope: CanvasFeedbackTargetScope =
    rawScope === 'all' ? 'all' : targetFrameId ? 'frame' : 'all';

  let targetFrameName: string | null = null;
  if (targetScope === 'frame' && typeof obj.targetFrameName === 'string') {
    const cleaned = obj.targetFrameName.replace(/\s+/g, ' ').trim();
    if (cleaned.length > 0) {
      targetFrameName = cleaned.slice(0, 100);
    }
  }

  return {
    ok: true,
    value: {
      message: rawMessage,
      targetScope,
      targetFrameId: targetScope === 'frame' ? targetFrameId : null,
      targetFrameName: targetScope === 'frame' ? targetFrameName : null
    }
  };
}

function normalizeFeedbackStatusFilter(
  raw: unknown,
  fallback: 'pending' | 'resolved' | 'all'
): 'pending' | 'resolved' | 'all' {
  if (raw === 'pending' || raw === 'open') return 'pending';
  if (raw === 'resolved') return 'resolved';
  if (raw === 'all') return 'all';
  return fallback;
}

function mapDocToCanvasFeedback(
  id: string,
  prdId: string,
  data: Record<string, unknown>
): CanvasFeedbackRecord | null {
  if (typeof data.message !== 'string' || !data.message.trim()) return null;
  const status: CanvasFeedbackStatus = data.status === 'resolved' ? 'resolved' : 'pending';
  const rawFrameId =
    typeof data.targetFrameId === 'string' && data.targetFrameId.trim()
      ? data.targetFrameId.trim()
      : typeof data.frameId === 'string' && data.frameId.trim()
      ? data.frameId.trim()
      : null;
  const targetScope: CanvasFeedbackTargetScope =
    data.targetScope === 'all'
      ? 'all'
      : data.targetScope === 'frame' || rawFrameId
      ? 'frame'
      : 'all';
  const targetFrameId = targetScope === 'frame' ? rawFrameId : null;
  const targetFrameName =
    targetScope === 'frame' && typeof data.targetFrameName === 'string' && data.targetFrameName.trim()
      ? data.targetFrameName.trim().slice(0, 100)
      : null;
  const ownerAnonId =
    typeof data.ownerAnonId === 'string' && data.ownerAnonId.trim()
      ? data.ownerAnonId.trim()
      : typeof data.ownerUid === 'string'
      ? data.ownerUid.trim()
      : '';
  return {
    id,
    prdId,
    ownerAnonId,
    targetScope,
    targetFrameId,
    targetFrameName,
    message: data.message.trim(),
    status,
    source: 'user_canvas',
    createdAt: typeof data.createdAt === 'string' ? data.createdAt : new Date().toISOString(),
    resolvedAt: typeof data.resolvedAt === 'string' ? data.resolvedAt : null,
    resolvedBy: typeof data.resolvedBy === 'string' && data.resolvedBy.trim() ? data.resolvedBy.trim() : null
  };
}

export async function listBridgeFeedback(
  prdId: string,
  uid: string,
  statusFilter: 'pending' | 'open' | 'resolved' | 'all' = 'pending'
): Promise<BridgeServiceResult<PublicCanvasFeedbackDto[]>> {
  const owned = await loadOwnedPrdDoc(prdId, uid);
  if (!owned.ok) return owned;

  const normalizedFilter = normalizeFeedbackStatusFilter(statusFilter, 'pending');
  const db = getAdminFirestore()!;
  const snap = await db
    .collection('prds')
    .doc(prdId)
    .collection('canvasFeedback')
    .limit(MAX_FEEDBACK_ITEMS_PER_PRD)
    .get();

  const items: CanvasFeedbackRecord[] = [];
  for (const docSnap of snap.docs) {
    const mapped = mapDocToCanvasFeedback(docSnap.id, prdId, docSnap.data());
    if (!mapped) continue;
    if (normalizedFilter === 'pending' && mapped.status !== 'pending') continue;
    if (normalizedFilter === 'resolved' && mapped.status !== 'resolved') continue;
    items.push(mapped);
  }

  items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return { ok: true, data: items.map(toPublicCanvasFeedback) };
}

export async function createBridgeFeedback(
  prdId: string,
  uid: string,
  rawInput: unknown
): Promise<BridgeServiceResult<PublicCanvasFeedbackDto>> {
  const validated = validateCanvasFeedbackInput(rawInput);
  if (!validated.ok) {
    return { ok: false, status: validated.status, error: validated.error };
  }

  const owned = await loadOwnedPrdDoc(prdId, uid);
  if (!owned.ok) return owned;

  const db = getAdminFirestore()!;
  const feedbackCol = db.collection('prds').doc(prdId).collection('canvasFeedback');
  const existingSnap = await feedbackCol.limit(MAX_FEEDBACK_ITEMS_PER_PRD).get();

  if (existingSnap.size >= MAX_FEEDBACK_ITEMS_PER_PRD) {
    const resolvedDocs = existingSnap.docs
      .map((d) => mapDocToCanvasFeedback(d.id, prdId, d.data()))
      .filter((item): item is CanvasFeedbackRecord => Boolean(item && item.status === 'resolved'))
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    if (resolvedDocs.length > 0) {
      await feedbackCol.doc(resolvedDocs[0].id).delete();
    } else {
      return {
        ok: false,
        status: 400,
        error: `Batas maksimal ${MAX_FEEDBACK_ITEMS_PER_PRD} catatan revisi menunggu tercapai. Tandai selesai atau hapus catatan lama.`
      };
    }
  }

  const id = `fb_${crypto.randomBytes(8).toString('hex')}`;
  const nowIso = new Date().toISOString();
  const record: CanvasFeedbackRecord = {
    id,
    prdId,
    ownerAnonId: uid,
    targetScope: validated.value.targetScope,
    targetFrameId: validated.value.targetFrameId,
    targetFrameName: validated.value.targetFrameName,
    message: validated.value.message,
    status: 'pending',
    source: 'user_canvas',
    createdAt: nowIso,
    resolvedAt: null,
    resolvedBy: null
  };

  await feedbackCol.doc(id).set(record);
  return { ok: true, data: toPublicCanvasFeedback(record) };
}

export async function updateBridgeFeedbackStatus(
  prdId: string,
  uid: string,
  feedbackId: string,
  status: CanvasFeedbackStatus | 'open',
  resolvedBy?: string | null
): Promise<BridgeServiceResult<PublicCanvasFeedbackDto>> {
  if (!isValidBridgeDocId(feedbackId)) {
    return { ok: false, status: 400, error: 'ID catatan revisi tidak valid.' };
  }
  const normalizedStatus: CanvasFeedbackStatus | null =
    status === 'resolved'
      ? 'resolved'
      : status === 'pending' || status === 'open'
      ? 'pending'
      : null;
  if (!normalizedStatus) {
    return { ok: false, status: 400, error: 'Status revisi wajib "pending" atau "resolved".' };
  }

  const owned = await loadOwnedPrdDoc(prdId, uid);
  if (!owned.ok) return owned;

  const db = getAdminFirestore()!;
  const feedbackRef = db
    .collection('prds')
    .doc(prdId)
    .collection('canvasFeedback')
    .doc(feedbackId);
  const snap = await feedbackRef.get();
  if (!snap.exists) {
    return { ok: false, status: 404, error: 'Catatan revisi tidak ditemukan.' };
  }

  const existing = mapDocToCanvasFeedback(snap.id, prdId, snap.data() ?? {});
  if (!existing) {
    return { ok: false, status: 404, error: 'Data catatan revisi tidak valid.' };
  }

  const cleanResolvedBy =
    typeof resolvedBy === 'string' && resolvedBy.trim() ? resolvedBy.trim().slice(0, 128) : null;

  const updated: CanvasFeedbackRecord = {
    ...existing,
    ownerAnonId: existing.ownerAnonId || uid,
    status: normalizedStatus,
    resolvedAt: normalizedStatus === 'resolved' ? new Date().toISOString() : null,
    resolvedBy: normalizedStatus === 'resolved' ? cleanResolvedBy : null
  };

  await feedbackRef.set(updated);
  return { ok: true, data: toPublicCanvasFeedback(updated) };
}

export async function deleteBridgeFeedback(
  prdId: string,
  uid: string,
  feedbackId: string
): Promise<BridgeServiceResult<{ deleted: true; id: string }>> {
  if (!isValidBridgeDocId(feedbackId)) {
    return { ok: false, status: 400, error: 'ID catatan revisi tidak valid.' };
  }

  const owned = await loadOwnedPrdDoc(prdId, uid);
  if (!owned.ok) return owned;

  const db = getAdminFirestore()!;
  const feedbackRef = db
    .collection('prds')
    .doc(prdId)
    .collection('canvasFeedback')
    .doc(feedbackId);
  const snap = await feedbackRef.get();
  if (!snap.exists) {
    return { ok: false, status: 404, error: 'Catatan revisi tidak ditemukan.' };
  }

  await feedbackRef.delete();
  return { ok: true, data: { deleted: true, id: feedbackId } };
}

// ==========================================
// Lightweight JSON-RPC 2.0 MCP Server Handler
// ==========================================

export const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'list_projects',
    description:
      'BACA (aman): Daftar seluruh proyek PRD milik akun pemilik token (prdId, title, updatedAt, projectType, frameCount). Panggil tool ini lebih dulu untuk mengetahui proyek yang tersedia.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false
    }
  },
  {
    name: 'get_project',
    description:
      'BACA (aman): Ambil isi PRD.md, DESIGN.md, metadata, dan daftar frame aktif untuk satu proyek PRD milik akun (wajib prdId).',
    inputSchema: {
      type: 'object',
      properties: {
        prdId: { type: 'string', description: 'ID proyek PRD dari hasil list_projects' }
      },
      required: ['prdId'],
      additionalProperties: false
    }
  },
  {
    name: 'list_frames',
    description:
      'BACA (aman): Ambil daftar frame Live Design Canvas milik satu proyek PRD (wajib prdId).',
    inputSchema: {
      type: 'object',
      properties: {
        prdId: { type: 'string', description: 'ID proyek PRD dari hasil list_projects' }
      },
      required: ['prdId'],
      additionalProperties: false
    }
  },
  {
    name: 'get_project_blueprint',
    description:
      'BACA (aman, alias get_project): Ambil blueprint proyek PRD (prdMarkdown, designMarkdown, metadata, dan daftar frame canvas aktif).',
    inputSchema: {
      type: 'object',
      properties: {
        prdId: { type: 'string', description: 'ID proyek PRD dari hasil list_projects atau URL #/desain/:prdId' }
      },
      required: ['prdId'],
      additionalProperties: false
    }
  },
  {
    name: 'list_canvas_feedback',
    description:
      'BACA (aman): Baca antrean catatan revisi yang ditulis pengguna di Live Design Canvas (termasuk targetScope, targetFrameId, targetFrameName, dan pesan revisi).',
    inputSchema: {
      type: 'object',
      properties: {
        prdId: { type: 'string', description: 'ID proyek PRD' },
        status: {
          type: 'string',
          enum: ['pending', 'open', 'resolved', 'all'],
          description: 'Filter status catatan revisi (default: pending)'
        }
      },
      required: ['prdId'],
      additionalProperties: false
    }
  },
  {
    name: 'push_canvas_frame',
    description:
      'TULIS (mengubah kanvas): Kirim atau perbarui 1 frame UI/UX HTML (maks. 150 KB) ke Live Design Canvas. HANYA panggil jika pengguna meminta secara eksplisit dan sudah mengonfirmasi rencana perubahan.',
    inputSchema: {
      type: 'object',
      properties: {
        prdId: { type: 'string', description: 'ID proyek PRD' },
        frameId: { type: 'string', description: 'Slug ID unik frame (alfanumerik, -, _)' },
        label: { type: 'string', description: 'Nama tampilan frame di atas canvas' },
        kind: {
          type: 'string',
          enum: ['desktop', 'mobile', 'tablet', 'component', 'custom'],
          description: 'Kategori ukuran viewport frame'
        },
        width: { type: 'integer', minimum: 200, maximum: 2400 },
        height: { type: 'integer', minimum: 200, maximum: 3200 },
        html: { type: 'string', description: 'Dokumen HTML lengkap (maks. 150 KB)' }
      },
      required: ['prdId', 'frameId', 'html'],
      additionalProperties: false
    }
  },
  {
    name: 'delete_canvas_frame',
    description:
      'TULIS (hapus permanen): Hapus 1 frame UI/UX dari Live Design Canvas. HANYA panggil jika pengguna meminta secara eksplisit.',
    inputSchema: {
      type: 'object',
      properties: {
        prdId: { type: 'string', description: 'ID proyek PRD' },
        frameId: { type: 'string', description: 'ID frame yang akan dihapus' }
      },
      required: ['prdId', 'frameId'],
      additionalProperties: false
    }
  },
  {
    name: 'resolve_canvas_feedback',
    description:
      'TULIS (ubah status revisi): Tandai catatan revisi sebagai resolved/pending beserta resolvedAt & resolvedBy. HANYA panggil jika pengguna meminta secara eksplisit.',
    inputSchema: {
      type: 'object',
      properties: {
        prdId: { type: 'string', description: 'ID proyek PRD' },
        feedbackId: { type: 'string', description: 'ID catatan revisi' },
        status: {
          type: 'string',
          enum: ['resolved', 'pending', 'open'],
          description: 'Status baru (default: resolved)'
        },
        resolvedBy: {
          type: 'string',
          description: 'Identitas agen atau pelaksana revisi (opsional, default: agent_mcp)'
        }
      },
      required: ['prdId', 'feedbackId'],
      additionalProperties: false
    }
  },
  {
    name: 'update_design_md',
    description:
      'TULIS (timpa DESIGN.md): Simpan DESIGN.md yang diperbarui ke proyek (maks. 100 KB). HANYA panggil jika pengguna meminta secara eksplisit.',
    inputSchema: {
      type: 'object',
      properties: {
        prdId: { type: 'string', description: 'ID proyek PRD' },
        designMarkdown: { type: 'string', description: 'Konten lengkap DESIGN.md' }
      },
      required: ['prdId', 'designMarkdown'],
      additionalProperties: false
    }
  }
];

export type McpToolExecutor = (
  uid: string,
  toolName: string,
  args: Record<string, unknown>,
  auth?: BridgeAuthContext
) => Promise<BridgeServiceResult<unknown>>;

export const defaultMcpToolExecutor: McpToolExecutor = async (uid, toolName, args, auth) => {
  const effectiveAuth: BridgeAuthContext = auth ?? {
    tokenId: 'direct',
    uid,
    scope: 'account',
    prdId: null
  };

  if (toolName === 'list_projects') {
    const allowedPrdId = effectiveAuth.scope === 'project' ? effectiveAuth.prdId : null;
    const res = await listBridgeProjectsForUser(effectiveAuth.uid, { allowedPrdId });
    if (!res.ok) return res;
    return { ok: true, data: { projects: res.data } };
  }

  const prdId = typeof args.prdId === 'string' ? args.prdId.trim() : '';
  if (!prdId) {
    return { ok: false, status: 400, error: 'Argumen prdId wajib diisi.' };
  }

  const scopeCheck = assertBridgeTokenPrdScope(effectiveAuth, prdId);
  if (!scopeCheck.ok) {
    return scopeCheck;
  }

  switch (toolName) {
    case 'get_project':
    case 'get_project_blueprint':
      return getBridgeProject(prdId, effectiveAuth.uid);
    case 'list_frames':
      return listBridgeFramesForProject(prdId, effectiveAuth.uid);
    case 'push_canvas_frame':
      return upsertBridgeCanvasFrame(prdId, effectiveAuth.uid, args);
    case 'delete_canvas_frame': {
      const frameId = typeof args.frameId === 'string' ? args.frameId.trim() : '';
      return deleteBridgeCanvasFrame(prdId, effectiveAuth.uid, frameId);
    }
    case 'list_canvas_feedback': {
      const statusFilter = normalizeFeedbackStatusFilter(args.status, 'pending');
      return listBridgeFeedback(prdId, effectiveAuth.uid, statusFilter);
    }
    case 'resolve_canvas_feedback': {
      const feedbackId = typeof args.feedbackId === 'string' ? args.feedbackId.trim() : '';
      const nextStatus: CanvasFeedbackStatus =
        args.status === 'pending' || args.status === 'open' ? 'pending' : 'resolved';
      const resolvedBy =
        typeof args.resolvedBy === 'string' && args.resolvedBy.trim()
          ? args.resolvedBy.trim()
          : 'agent_mcp';
      return updateBridgeFeedbackStatus(
        prdId,
        effectiveAuth.uid,
        feedbackId,
        nextStatus,
        nextStatus === 'resolved' ? resolvedBy : null
      );
    }
    case 'update_design_md': {
      const content = args.designMarkdown ?? args.content ?? args.markdown;
      return saveBridgeDesignDoc(prdId, effectiveAuth.uid, content, 'agent');
    }
    default:
      return { ok: false, status: 404, error: `Tool MCP "${toolName}" tidak dikenali.` };
  }
};

export interface McpJsonRpcResponse {
  statusCode: number;
  body: Record<string, unknown> | null;
}

export async function handleBridgeMcpJsonRpc(
  uidOrAuth: string | BridgeAuthContext,
  rawPayload: unknown,
  executor: McpToolExecutor = defaultMcpToolExecutor
): Promise<McpJsonRpcResponse> {
  const auth: BridgeAuthContext =
    typeof uidOrAuth === 'string'
      ? { tokenId: 'direct', uid: uidOrAuth, scope: 'account', prdId: null }
      : uidOrAuth;
  const uid = auth.uid;
  if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
    return {
      statusCode: 400,
      body: {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request object.' }
      }
    };
  }

  const reqObj = rawPayload as Record<string, unknown>;
  const hasId = 'id' in reqObj && reqObj.id !== undefined && reqObj.id !== null;
  const rpcId = hasId ? (reqObj.id as string | number) : null;
  const method = typeof reqObj.method === 'string' ? reqObj.method.trim() : '';

  if (reqObj.jsonrpc !== '2.0' || !method) {
    return {
      statusCode: 400,
      body: {
        jsonrpc: '2.0',
        id: rpcId,
        error: { code: -32600, message: 'Invalid JSON-RPC 2.0 envelope.' }
      }
    };
  }

  if (method === 'notifications/initialized' || !hasId) {
    return { statusCode: 202, body: null };
  }

  if (method === 'initialize') {
    return {
      statusCode: 200,
      body: {
        jsonrpc: '2.0',
        id: rpcId,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: {
            name: 'promptin-aja-bridge',
            version: '1.0.0'
          }
        }
      }
    };
  }

  if (method === 'ping') {
    return {
      statusCode: 200,
      body: { jsonrpc: '2.0', id: rpcId, result: {} }
    };
  }

  if (method === 'tools/list') {
    return {
      statusCode: 200,
      body: {
        jsonrpc: '2.0',
        id: rpcId,
        result: { tools: MCP_TOOLS }
      }
    };
  }

  if (method === 'tools/call') {
    const params =
      reqObj.params && typeof reqObj.params === 'object' && !Array.isArray(reqObj.params)
        ? (reqObj.params as Record<string, unknown>)
        : null;
    const toolName = params && typeof params.name === 'string' ? params.name.trim() : '';
    const args =
      params?.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments)
        ? (params.arguments as Record<string, unknown>)
        : {};

    if (!toolName) {
      return {
        statusCode: 200,
        body: {
          jsonrpc: '2.0',
          id: rpcId,
          error: { code: -32602, message: 'Parameter "name" wajib diisi untuk tools/call.' }
        }
      };
    }

    const isKnownTool = MCP_TOOLS.some((t) => t.name === toolName);
    if (!isKnownTool) {
      return {
        statusCode: 200,
        body: {
          jsonrpc: '2.0',
          id: rpcId,
          error: { code: -32602, message: `Tool "${toolName}" tidak ditemukan.` }
        }
      };
    }

    const startedAt = Date.now();
    const outcome = await executor(uid, toolName, args, auth);
    const latencyMs = Math.max(0, Date.now() - startedAt);
    void appendMcpToolLog({
      toolName,
      ok: outcome.ok,
      latencyMs,
      uid,
      scope: auth.scope,
      ...(!outcome.ok ? { errorCategory: outcome.error.slice(0, 60) } : {})
    }).catch(() => {
      // Telemetry must never break MCP tool calls
    });
    if (!outcome.ok) {
      return {
        statusCode: 200,
        body: {
          jsonrpc: '2.0',
          id: rpcId,
          result: {
            isError: true,
            content: [{ type: 'text', text: outcome.error }]
          }
        }
      };
    }

    return {
      statusCode: 200,
      body: {
        jsonrpc: '2.0',
        id: rpcId,
        result: {
          content: [{ type: 'text', text: JSON.stringify(outcome.data, null, 2) }]
        }
      }
    };
  }

  return {
    statusCode: 200,
    body: {
      jsonrpc: '2.0',
      id: rpcId,
      error: { code: -32601, message: `Method "${method}" tidak didukung.` }
    }
  };
}
