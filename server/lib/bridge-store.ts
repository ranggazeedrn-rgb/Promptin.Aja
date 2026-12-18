import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import type {
  BridgeProjectDto,
  BridgeTokenRecord,
  CanvasFrameKind,
  CanvasFrameRecord,
  PrdSection,
  PrdSectionId,
  ProjectTypeId,
  PublicBridgeTokenDto,
  PublicCanvasFrameDto
} from '../types.js';
import { getAdminFirestore } from './firebase-auth.js';

export const BRIDGE_TOKEN_PREFIX = 'pa_live_';
export const MAX_HARNESS_FRAME_HTML_BYTES = 150 * 1024; // 153,600 bytes (150 KB)
export const MAX_DESIGN_DOC_BYTES = 100 * 1024;
export const MAX_TOKENS_PER_USER = 20;
export const MAX_FRAMES_PER_PRD = 30;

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

export function toPublicBridgeToken(record: BridgeTokenRecord): PublicBridgeTokenDto {
  return {
    id: record.id,
    name: record.name,
    prefix: record.prefix,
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
    source: 'harness',
    createdAt: record.createdAt,
    updatedAt: record.updatedAt
  };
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
      designMarkdown: trimmedCustomDesign
    };
  }

  const summarySec = sections.find((s) => s.id === 'ringkasan')?.content || idea || title;
  const flowSec = sections.find((s) => s.id === 'alur')?.content || '';
  const featuresSec = sections.find((s) => s.id === 'fitur')?.content || '';

  const designMarkdown =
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
    designMarkdown
  };
}

// Local file fallback for bridgeTokens when Firestore Admin SDK is unconfigured (dev/test)
function getTokenFallbackPath(): string {
  return config.isVercel
    ? path.join('/tmp', 'promptin-aja-bridge-tokens.json')
    : path.join(config.rootDir, 'server', 'data', 'bridge-tokens.json');
}

function readTokenFallbackStore(): BridgeTokenRecord[] {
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
  return {
    id,
    uid: data.uid,
    name: data.name,
    prefix: data.prefix,
    tokenHash: data.tokenHash,
    createdAt: data.createdAt,
    lastUsedAt: typeof data.lastUsedAt === 'string' ? data.lastUsedAt : null
  };
}

export async function listBridgeTokensForUser(uid: string): Promise<PublicBridgeTokenDto[]> {
  const db = getAdminFirestore();
  if (db) {
    const snap = await db.collection('bridgeTokens').where('uid', '==', uid).get();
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
  rawName: unknown
): Promise<BridgeServiceResult<{ token: string; record: PublicBridgeTokenDto }>> {
  const nameCheck = validateTokenName(rawName);
  if (!nameCheck.ok) {
    return { ok: false, status: 400, error: nameCheck.error };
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
    createdAt,
    lastUsedAt: null
  };

  const db = getAdminFirestore();
  if (db) {
    await db.collection('bridgeTokens').doc(id).set(record);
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
    const snap = await ref.get();
    if (!snap.exists) {
      return { ok: false, status: 404, error: 'Token tidak ditemukan.' };
    }
    const data = snap.data();
    if (!data || data.uid !== uid) {
      return { ok: false, status: 403, error: 'Anda tidak memiliki akses untuk mencabut token ini.' };
    }
    await ref.delete();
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
): Promise<{ tokenId: string; uid: string } | null> {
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
    const snap = await db
      .collection('bridgeTokens')
      .where('tokenHash', '==', candidateHash)
      .limit(1)
      .get();

    if (snap.empty) {
      return null;
    }

    const docSnap = snap.docs[0];
    const mapped = mapDocToTokenRecord(docSnap.id, docSnap.data());
    if (!mapped || !timingSafeHashMatch(mapped.tokenHash, candidateHash)) {
      return null;
    }

    try {
      await docSnap.ref.update({ lastUsedAt: nowIso });
    } catch {
      // Ignore non-critical lastUsedAt timestamp update failure
    }

    return { tokenId: mapped.id, uid: mapped.uid };
  }

  const list = readTokenFallbackStore();
  const matched = list.find((item) => timingSafeHashMatch(item.tokenHash, candidateHash));
  if (!matched) return null;
  matched.lastUsedAt = nowIso;
  writeTokenFallbackStore(list);
  return { tokenId: matched.id, uid: matched.uid };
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

export async function saveBridgeDesignDoc(
  prdId: string,
  uid: string,
  designMarkdown: unknown
): Promise<BridgeServiceResult<{ updatedAt: string }>> {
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
      updatedAt
    });

  return { ok: true, data: { updatedAt } };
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
  const existingCreatedAt =
    existingSnap.exists && typeof existingSnap.data()?.createdAt === 'string'
      ? (existingSnap.data()!.createdAt as string)
      : nowIso;

  const record: CanvasFrameRecord = {
    id: validated.value.frameId,
    prdId,
    ownerUid: uid,
    label: validated.value.label,
    kind: validated.value.kind,
    width: validated.value.width,
    height: validated.value.height,
    html: validated.value.html,
    source: 'harness',
    createdAt: existingCreatedAt,
    updatedAt: nowIso
  };

  await frameRef.set(record);
  return { ok: true, data: toPublicCanvasFrame(record) };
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
