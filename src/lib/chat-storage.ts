import type {
  ChatMessageItem,
  ChatRoleId,
  ChatSessionRecord,
  PastedTextAttachment,
  PrdDocument
} from '../types';
import { MAX_PASTED_ATTACHMENTS, MAX_SINGLE_ATTACHMENT_CONTENT_CHARS } from './pasted-text';

export const CHAT_SESSIONS_STORAGE_KEY = 'promptin-chat-sessions-v1';
export const ACTIVE_CHAT_ID_STORAGE_KEY = 'promptin-active-chat-id-v1';
const LEGACY_CHAT_STORAGE_KEY = 'promptin-gemini-chat-v2';
export const LOCAL_PRDS_STORAGE_KEY = 'promptin-prds-cache-v1';

const VALID_ROLES: ReadonlySet<ChatRoleId> = new Set([
  'general',
  'fast',
  'reasoning',
  'interactive',
  'custom'
]);

export function makeChatSessionId(): string {
  return `chat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function sanitizeRoleId(value: unknown): ChatRoleId {
  if (typeof value === 'string' && VALID_ROLES.has(value as ChatRoleId)) {
    return value as ChatRoleId;
  }
  return 'general';
}

export function sanitizePastedAttachments(raw: unknown): PastedTextAttachment[] {
  if (!Array.isArray(raw)) return [];
  const out: PastedTextAttachment[] = [];
  for (const item of raw.slice(0, MAX_PASTED_ATTACHMENTS)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<PastedTextAttachment>;
    if (typeof rec.content !== 'string' || !rec.content.trim()) continue;
    const content = rec.content.slice(0, MAX_SINGLE_ATTACHMENT_CONTENT_CHARS);
    const charCount =
      typeof rec.charCount === 'number' && Number.isFinite(rec.charCount) && rec.charCount > 0
        ? Math.round(rec.charCount)
        : content.length;
    const lineCount =
      typeof rec.lineCount === 'number' && Number.isFinite(rec.lineCount) && rec.lineCount > 0
        ? Math.round(rec.lineCount)
        : content.split(/\r?\n/).length;
    out.push({
      id: typeof rec.id === 'string' && rec.id ? rec.id.slice(0, 80) : `txt_${out.length}`,
      title:
        typeof rec.title === 'string' && rec.title.trim()
          ? rec.title.trim().slice(0, 60)
          : 'Teks ditempel',
      content,
      charCount,
      lineCount
    });
  }
  return out;
}

export function deriveChatTitle(
  messages: ChatMessageItem[],
  attachedPrdTitle?: string | null
): string {
  const firstUser = messages.find((m) => m.role === 'user' && m.text.trim());
  if (firstUser) {
    const preferred =
      typeof firstUser.displayText === 'string' && firstUser.displayText.trim()
        ? firstUser.displayText
        : firstUser.attachments?.[0]?.content
          ? firstUser.attachments[0].content.split(/\r?\n/).find((line) => line.trim()) ||
            'Diskusi teks ditempel'
          : firstUser.text;
    const cleaned = preferred.replace(/\s+/g, ' ').trim();
    return cleaned.length > 56 ? `${cleaned.slice(0, 53).trim()}...` : cleaned;
  }
  if (attachedPrdTitle && attachedPrdTitle.trim()) {
    const cleaned = attachedPrdTitle.trim();
    return `Diskusi ${cleaned}`.slice(0, 64);
  }
  return 'Chat Baru';
}

function sanitizeMessages(raw: unknown): ChatMessageItem[] {
  if (!Array.isArray(raw)) return [];
  const out: ChatMessageItem[] = [];
  for (const item of raw.slice(-60)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<ChatMessageItem>;
    if (rec.role !== 'user' && rec.role !== 'model') continue;
    if (typeof rec.text !== 'string' || !rec.text.trim()) continue;
    const attachments = sanitizePastedAttachments(rec.attachments);
    out.push({
      id: typeof rec.id === 'string' && rec.id ? rec.id : `m_${out.length}`,
      role: rec.role,
      text: rec.text,
      ...(typeof rec.displayText === 'string' && rec.displayText.trim()
        ? { displayText: rec.displayText.trim().slice(0, 4000) }
        : {}),
      ...(attachments.length > 0 ? { attachments } : {}),
      ...(typeof rec.thinkingLevel === 'string' ? { thinkingLevel: rec.thinkingLevel } : {}),
      ...(typeof rec.latencyMs === 'number' ? { latencyMs: rec.latencyMs } : {}),
      createdAt:
        typeof rec.createdAt === 'string' && rec.createdAt
          ? rec.createdAt
          : new Date().toISOString()
    });
  }
  return out;
}

export function sanitizeChatSession(raw: unknown): ChatSessionRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Partial<ChatSessionRecord>;
  const id = typeof rec.id === 'string' ? rec.id.trim() : '';
  if (!id || !/^[a-zA-Z0-9_-]{1,128}$/.test(id)) return null;
  const messages = sanitizeMessages(rec.messages);
  const now = new Date().toISOString();
  const title =
    typeof rec.title === 'string' && rec.title.trim()
      ? rec.title.trim().slice(0, 160)
      : deriveChatTitle(messages);

  return {
    id,
    ...(typeof rec.ownerId === 'string' && rec.ownerId ? { ownerId: rec.ownerId } : {}),
    title,
    roleId: sanitizeRoleId(rec.roleId),
    ...(typeof rec.customInstruction === 'string' && rec.customInstruction
      ? { customInstruction: rec.customInstruction.slice(0, 1500) }
      : {}),
    attachedPrdId: typeof rec.attachedPrdId === 'string' ? rec.attachedPrdId.slice(0, 128) : '',
    messages,
    createdAt: typeof rec.createdAt === 'string' && rec.createdAt ? rec.createdAt : now,
    updatedAt: typeof rec.updatedAt === 'string' && rec.updatedAt ? rec.updatedAt : now
  };
}

export function sortChatSessions(sessions: ChatSessionRecord[]): ChatSessionRecord[] {
  return sessions.slice().sort((a, b) => {
    const ta = new Date(a.updatedAt || a.createdAt).getTime() || 0;
    const tb = new Date(b.updatedAt || b.createdAt).getTime() || 0;
    return tb - ta;
  });
}

export function loadChatSessionsFromStorage(): ChatSessionRecord[] {
  try {
    const raw = window.localStorage.getItem(CHAT_SESSIONS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const cleaned = parsed
          .map(sanitizeChatSession)
          .filter((item): item is ChatSessionRecord => item !== null);
        return sortChatSessions(cleaned).slice(0, 50);
      }
    }

    // One-time migration from legacy single-session chat storage
    const legacyRaw = window.localStorage.getItem(LEGACY_CHAT_STORAGE_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as {
        sessionId?: unknown;
        roleId?: unknown;
        customInstruction?: unknown;
        selectedPrdId?: unknown;
        messages?: unknown;
      };
      const messages = sanitizeMessages(legacy?.messages);
      if (messages.length > 0) {
        const now = messages[messages.length - 1]?.createdAt || new Date().toISOString();
        const migrated: ChatSessionRecord = {
          id:
            typeof legacy?.sessionId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(legacy.sessionId)
              ? legacy.sessionId
              : makeChatSessionId(),
          title: deriveChatTitle(messages),
          roleId: sanitizeRoleId(legacy?.roleId),
          ...(typeof legacy?.customInstruction === 'string' && legacy.customInstruction
            ? { customInstruction: legacy.customInstruction.slice(0, 1500) }
            : {}),
          attachedPrdId:
            typeof legacy?.selectedPrdId === 'string' ? legacy.selectedPrdId.slice(0, 128) : '',
          messages,
          createdAt: messages[0]?.createdAt || now,
          updatedAt: now
        };
        saveChatSessionsToStorage([migrated]);
        return [migrated];
      }
    }
  } catch {
    // Ignore storage error
  }
  return [];
}

export function saveChatSessionsToStorage(sessions: ChatSessionRecord[]): void {
  try {
    const cleaned = sortChatSessions(sessions).slice(0, 50);
    window.localStorage.setItem(CHAT_SESSIONS_STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    // Ignore quota or restricted storage
  }
}

export function loadActiveChatIdFromStorage(): string {
  try {
    return window.localStorage.getItem(ACTIVE_CHAT_ID_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveActiveChatIdToStorage(id: string): void {
  try {
    if (id) {
      window.localStorage.setItem(ACTIVE_CHAT_ID_STORAGE_KEY, id);
    } else {
      window.localStorage.removeItem(ACTIVE_CHAT_ID_STORAGE_KEY);
    }
  } catch {
    // Ignore storage error
  }
}

export function mergeChatSessions(
  cloudSessions: ChatSessionRecord[],
  localSessions: ChatSessionRecord[]
): ChatSessionRecord[] {
  const byId = new Map<string, ChatSessionRecord>();
  for (const item of cloudSessions) {
    byId.set(item.id, item);
  }
  for (const local of localSessions) {
    const existing = byId.get(local.id);
    if (!existing) {
      byId.set(local.id, local);
      continue;
    }
    const existingTime = new Date(existing.updatedAt || existing.createdAt).getTime() || 0;
    const localTime = new Date(local.updatedAt || local.createdAt).getTime() || 0;
    if (
      local.messages.length > existing.messages.length ||
      (localTime > existingTime && local.messages.length >= existing.messages.length)
    ) {
      byId.set(local.id, { ...existing, ...local });
    }
  }
  return sortChatSessions(Array.from(byId.values())).slice(0, 50);
}

export function loadPrdsFromStorage(): PrdDocument[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_PRDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is PrdDocument =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          typeof item.title === 'string' &&
          Array.isArray(item.sections)
      )
      .slice(0, 50);
  } catch {
    return [];
  }
}

export function savePrdsToStorage(prds: PrdDocument[]): void {
  try {
    const compact = prds
      .filter((item) => !item.sample)
      .slice(0, 50)
      .map((item) => ({
        ...item,
        // Keep only the latest snapshot per PRD in localStorage cache to avoid quota overflow
        versions: Array.isArray(item.versions) ? item.versions.slice(-2) : []
      }));
    window.localStorage.setItem(LOCAL_PRDS_STORAGE_KEY, JSON.stringify(compact));
  } catch {
    // Ignore storage quota errors
  }
}

export function mergePrdDocuments(
  cloudPrds: PrdDocument[],
  localPrds: PrdDocument[]
): PrdDocument[] {
  const byId = new Map<string, PrdDocument>();
  for (const item of cloudPrds) {
    byId.set(item.id, item);
  }
  for (const local of localPrds) {
    if (local.sample) continue;
    const existing = byId.get(local.id);
    if (!existing) {
      byId.set(local.id, local);
      continue;
    }
    const existingTime = new Date(existing.updatedAt || existing.createdAt).getTime() || 0;
    const localTime = new Date(local.updatedAt || local.createdAt).getTime() || 0;
    if (
      local.currentVersion > existing.currentVersion ||
      (localTime > existingTime && local.currentVersion >= existing.currentVersion)
    ) {
      byId.set(local.id, { ...existing, ...local });
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) =>
      (new Date(b.updatedAt || b.createdAt).getTime() || 0) -
      (new Date(a.updatedAt || a.createdAt).getTime() || 0)
  );
}
