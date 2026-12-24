import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
  type Unsubscribe
} from 'firebase/firestore';
import {
  auth,
  db,
  ensureAnonymousSignedIn,
  handleFirestoreError,
  OperationType,
  testFirestoreConnectionOnce,
  waitForAuthReady
} from '../lib/firebase';
import { sanitizePastedAttachments, sanitizeRoleId, sortChatSessions } from '../lib/chat-storage';
import type {
  BridgeDesignSyncState,
  CanvasFeedbackItem,
  ChatMessageItem,
  ChatSessionRecord,
  HarnessCanvasFrame,
  HarnessFrameKind,
  PrdDocument,
  PrdSection,
  PrdVersion,
  ProjectTypeId,
  TemplateCatalogItem,
  WorkspaceMode
} from '../types';

function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val) {
    const ts = val as Timestamp;
    if (typeof ts.toDate === 'function') {
      return ts.toDate().toISOString();
    }
  }
  return new Date().toISOString();
}

function asProjectType(value: unknown): ProjectTypeId {
  if (
    value === 'web-crud' ||
    value === 'mobile-app' ||
    value === 'landing-page' ||
    value === 'chatbot'
  ) {
    return value;
  }
  return 'web-crud';
}

function asStringRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object') return {};
  const result: Record<string, string> = {};
  for (const [k, v] of Object.entries(value)) {
    if (typeof v === 'string') result[k] = v;
  }
  return result;
}

function asBooleanRecord(value: unknown): Record<string, boolean> {
  if (!value || typeof value !== 'object') return {};
  const result: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(value)) {
    if (typeof v === 'boolean') result[k] = v;
  }
  return result;
}

function asSections(value: unknown): PrdSection[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is PrdSection =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as PrdSection).id === 'string' &&
      typeof (item as PrdSection).title === 'string' &&
      typeof (item as PrdSection).content === 'string'
  );
}

export async function loadPrdsFromFirestore(): Promise<PrdDocument[]> {
  await waitForAuthReady();
  if (!db) return [];
  const uid = auth?.currentUser?.uid;
  if (!uid) return [];
  void testFirestoreConnectionOnce();

  const path = 'prds';
  try {
    const q = query(
      collection(db, path),
      where('ownerAnonId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const currentVersion = Number(data.currentVersion) || 1;
      const sections = asSections(data.sections);
      return {
        id: typeof data.id === 'string' ? data.id : d.id,
        ownerAnonId: typeof data.ownerAnonId === 'string' ? data.ownerAnonId : uid,
        title: typeof data.title === 'string' ? data.title : 'PRD Tanpa Judul',
        projectType: asProjectType(data.projectType),
        idea: typeof data.idea === 'string' ? data.idea : '',
        ...(typeof data.techStack === 'string' && data.techStack.trim()
          ? { techStack: data.techStack.trim().slice(0, 240) }
          : {}),
        answers: asStringRecord(data.answers),
        skipped: asBooleanRecord(data.skipped),
        sections,
        currentVersion,
        versions: [
          {
            n: currentVersion,
            label: `Versi ${currentVersion}`,
            note: 'Versi terbaru',
            createdAt: toIsoString(data.updatedAt || data.createdAt),
            sections
          }
        ],
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
        versionsLoaded: false
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadPrdByIdFromFirestore(prdId: string): Promise<PrdDocument | null> {
  await waitForAuthReady();
  if (!db || !prdId) return null;
  const uid = auth?.currentUser?.uid;
  if (!uid) return null;
  void testFirestoreConnectionOnce();

  const prdPath = `prds/${prdId}`;
  let data: Record<string, unknown> | null = null;
  try {
    const snap = await getDoc(doc(db, 'prds', prdId));
    if (!snap.exists()) return null;
    data = snap.data();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, prdPath);
  }

  if (!data) return null;

  const versionsPath = 'prdVersions';
  let versions: PrdVersion[] = [];
  try {
    const vq = query(
      collection(db, versionsPath),
      where('ownerAnonId', '==', uid),
      where('prdId', '==', prdId),
      limit(50)
    );
    const vSnap = await getDocs(vq);
    versions = vSnap.docs
      .map((vd) => {
        const v = vd.data();
        const verNum = Number(v.versionNumber) || 1;
        return {
          n: verNum,
          label: typeof v.label === 'string' ? v.label : `Versi ${verNum}`,
          note: typeof v.note === 'string' ? v.note : 'Perubahan tersimpan',
          createdAt: toIsoString(v.createdAt),
          sections: asSections(v.sections)
        };
      })
      .sort((a, b) => a.n - b.n);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, versionsPath);
  }

  const sections = asSections(data.sections);
  const currentVersion = Number(data.currentVersion) || 1;

  if (!versions.length) {
    versions.push({
      n: currentVersion,
      label: `Versi ${currentVersion}`,
      note: 'PRD pertama dari ide dan klarifikasi',
      createdAt: toIsoString(data.createdAt),
      sections
    });
  }

  return {
    id: typeof data.id === 'string' ? data.id : prdId,
    ownerAnonId: typeof data.ownerAnonId === 'string' ? data.ownerAnonId : uid,
    title: typeof data.title === 'string' ? data.title : 'PRD Tanpa Judul',
    projectType: asProjectType(data.projectType),
    idea: typeof data.idea === 'string' ? data.idea : '',
    ...(typeof data.techStack === 'string' && data.techStack.trim()
      ? { techStack: data.techStack.trim().slice(0, 240) }
      : {}),
    answers: asStringRecord(data.answers),
    skipped: asBooleanRecord(data.skipped),
    sections,
    currentVersion,
    versions,
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
    versionsLoaded: true
  };
}

export async function saveNewPrdToFirestore(prdInput: PrdDocument): Promise<void> {
  await waitForAuthReady();
  if (!db) throw new Error('Firestore belum siap.');
  const user = await ensureAnonymousSignedIn();
  if (!user) throw new Error('Autentikasi anonim gagal.');

  const prdId = prdInput.id;
  const versionDocId = `${prdId}-v1`;
  const batch = writeBatch(db);

  const cleanTechStack = typeof prdInput.techStack === 'string'
    ? prdInput.techStack.trim().slice(0, 240)
    : '';

  batch.set(doc(db, 'prds', prdId), {
    id: prdId,
    ownerAnonId: user.uid,
    title: String(prdInput.title || '').slice(0, 200),
    projectType: prdInput.projectType,
    idea: String(prdInput.idea || '').slice(0, 2000),
    ...(cleanTechStack ? { techStack: cleanTechStack } : {}),
    answers: prdInput.answers || {},
    skipped: prdInput.skipped || {},
    sections: prdInput.sections,
    currentVersion: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });

  batch.set(doc(db, 'prdVersions', versionDocId), {
    prdId,
    ownerAnonId: user.uid,
    versionNumber: 1,
    label: 'Versi 1',
    note: 'PRD pertama dari ide dan klarifikasi',
    sections: prdInput.sections,
    createdAt: serverTimestamp()
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `prds/${prdId}`);
  }
}

export async function addPrdVersionToFirestore(
  prd: PrdDocument,
  newSections: PrdSection[],
  note: string
): Promise<PrdVersion> {
  await waitForAuthReady();
  if (!db) throw new Error('Firestore belum siap.');
  const user = await ensureAnonymousSignedIn();
  if (!user) throw new Error('Autentikasi anonim gagal.');

  const nextN =
    prd.versions.reduce((max, v) => Math.max(max, Number(v.n) || 0), 0) + 1;
  const versionDocId = `${prd.id}-v${nextN}`;
  const label = `Versi ${nextN}`;
  const cleanNote = String(note || 'Perubahan tersimpan').slice(0, 300);

  const batch = writeBatch(db);
  batch.update(doc(db, 'prds', prd.id), {
    title: String(prd.title || '').slice(0, 200),
    sections: newSections,
    currentVersion: nextN,
    updatedAt: serverTimestamp()
  });
  batch.set(doc(db, 'prdVersions', versionDocId), {
    prdId: prd.id,
    ownerAnonId: user.uid,
    versionNumber: nextN,
    label,
    note: cleanNote,
    sections: newSections,
    createdAt: serverTimestamp()
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `prds/${prd.id}`);
  }

  return {
    n: nextN,
    label,
    note: cleanNote,
    createdAt: new Date().toISOString(),
    sections: newSections
  };
}

export async function updatePrdTitleInFirestore(prdId: string, title: string): Promise<void> {
  await waitForAuthReady();
  if (!db) throw new Error('Firestore belum siap.');
  const user = await ensureAnonymousSignedIn();
  if (!user) throw new Error('Autentikasi anonim gagal.');

  const cleanTitle = String(title || '').trim().slice(0, 200);
  if (!cleanTitle) throw new Error('Judul PRD tidak boleh kosong.');

  try {
    await updateDoc(doc(db, 'prds', prdId), {
      title: cleanTitle,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `prds/${prdId}`);
  }
}

export async function updatePrdTechStackInFirestore(
  prdId: string,
  techStack: string
): Promise<string> {
  await waitForAuthReady();
  if (!db) throw new Error('Firestore belum siap.');
  const user = await ensureAnonymousSignedIn();
  if (!user) throw new Error('Autentikasi anonim gagal.');

  const cleaned = String(techStack || '').replace(/\s+/g, ' ').trim().slice(0, 240);

  try {
    await updateDoc(doc(db, 'prds', prdId), {
      techStack: cleaned,
      updatedAt: serverTimestamp()
    });
    return cleaned;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `prds/${prdId}`);
  }
}

export async function loadUserWorkspaceMode(): Promise<WorkspaceMode | null> {
  await waitForAuthReady();
  if (!db) return null;
  const currentUser = auth?.currentUser;
  if (!currentUser || currentUser.isAnonymous) return null;

  const prefPath = `userPreferences/${currentUser.uid}`;
  try {
    const snap = await getDoc(doc(db, 'userPreferences', currentUser.uid));
    if (!snap.exists()) return null;
    const raw = snap.data()?.workspaceMode;
    return raw === 'developer' ? 'developer' : raw === 'simple' ? 'simple' : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, prefPath);
  }
}

export async function saveUserWorkspaceMode(mode: WorkspaceMode): Promise<void> {
  await waitForAuthReady();
  if (!db) return;
  const currentUser = auth?.currentUser;
  if (!currentUser || currentUser.isAnonymous) return;

  const normalized: WorkspaceMode = mode === 'developer' ? 'developer' : 'simple';
  const prefPath = `userPreferences/${currentUser.uid}`;
  try {
    await setDoc(doc(db, 'userPreferences', currentUser.uid), {
      workspaceMode: normalized,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, prefPath);
  }
}

export async function loadTemplatesFromFirestore(): Promise<TemplateCatalogItem[]> {
  await waitForAuthReady();
  if (!db) return [];
  const path = 'templates';
  try {
    const q = query(collection(db, path), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<TemplateCatalogItem, 'id'>)
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function sanitizeMessagesForFirestore(messages: ChatMessageItem[]): Array<Record<string, unknown>> {
  return messages.slice(-60).map((m) => {
    const attachments = sanitizePastedAttachments(m.attachments);
    return {
      id: String(m.id || '').slice(0, 80) || `m_${Date.now().toString(36)}`,
      role: m.role === 'model' ? 'model' : 'user',
      text: String(m.text || '').slice(0, 20000),
      ...(typeof m.displayText === 'string' && m.displayText.trim()
        ? { displayText: m.displayText.trim().slice(0, 4000) }
        : {}),
      ...(attachments.length > 0 ? { attachments } : {}),
      ...(typeof m.thinkingLevel === 'string' && m.thinkingLevel
        ? { thinkingLevel: m.thinkingLevel.slice(0, 40) }
        : {}),
      ...(typeof m.latencyMs === 'number' && Number.isFinite(m.latencyMs)
        ? { latencyMs: Math.max(0, Math.round(m.latencyMs)) }
        : {}),
      createdAt: typeof m.createdAt === 'string' && m.createdAt ? m.createdAt : new Date().toISOString()
    };
  });
}

export async function loadChatSessionsFromFirestore(): Promise<ChatSessionRecord[]> {
  await waitForAuthReady();
  if (!db) return [];
  const currentUser = auth?.currentUser;
  if (!currentUser || currentUser.isAnonymous) return [];

  const path = 'chatSessions';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', currentUser.uid),
      limit(50)
    );
    const snap = await getDocs(q);
    const items: ChatSessionRecord[] = snap.docs.map((d) => {
      const data = d.data();
      const rawMessages = Array.isArray(data.messages) ? (data.messages as ChatMessageItem[]) : [];
      return {
        id: typeof data.id === 'string' ? data.id : d.id,
        ownerId: typeof data.ownerId === 'string' ? data.ownerId : currentUser.uid,
        title: typeof data.title === 'string' && data.title.trim() ? data.title : 'Chat Baru',
        roleId: sanitizeRoleId(data.roleId),
        ...(typeof data.customInstruction === 'string' && data.customInstruction
          ? { customInstruction: data.customInstruction }
          : {}),
        attachedPrdId: typeof data.attachedPrdId === 'string' ? data.attachedPrdId : '',
        messages: rawMessages,
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt)
      };
    });
    return sortChatSessions(items);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveChatSessionToFirestore(session: ChatSessionRecord): Promise<void> {
  await waitForAuthReady();
  if (!db) return;
  const currentUser = auth?.currentUser;
  if (!currentUser || currentUser.isAnonymous) return;
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(session.id)) return;

  const ref = doc(db, 'chatSessions', session.id);
  const title = String(session.title || 'Chat Baru').trim().slice(0, 160) || 'Chat Baru';
  const roleId = sanitizeRoleId(session.roleId);
  const customInstruction = String(session.customInstruction || '').slice(0, 1500);
  const attachedPrdId = String(session.attachedPrdId || '').slice(0, 128);
  const messages = sanitizeMessagesForFirestore(session.messages);

  const mutableFields = {
    title,
    roleId,
    customInstruction,
    attachedPrdId,
    messages,
    updatedAt: serverTimestamp()
  };

  try {
    await updateDoc(ref, mutableFields);
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code.includes('not-found')) {
      try {
        await setDoc(ref, {
          id: session.id,
          ownerId: currentUser.uid,
          ...mutableFields,
          createdAt: serverTimestamp()
        });
        return;
      } catch (createError) {
        handleFirestoreError(createError, OperationType.CREATE, `chatSessions/${session.id}`);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, `chatSessions/${session.id}`);
  }
}

export async function deleteChatSessionFromFirestore(sessionId: string): Promise<void> {
  await waitForAuthReady();
  if (!db) return;
  const currentUser = auth?.currentUser;
  if (!currentUser || currentUser.isAnonymous) return;
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(sessionId)) return;

  try {
    await deleteDoc(doc(db, 'chatSessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `chatSessions/${sessionId}`);
  }
}

export async function deletePrdFromFirestore(prdId: string): Promise<void> {
  await waitForAuthReady();
  if (!db) return;
  if (!prdId || prdId === 'sample' || !/^[a-zA-Z0-9_-]{1,128}$/.test(prdId)) return;
  const currentUser = auth?.currentUser;
  if (!currentUser) return;

  try {
    await deleteDoc(doc(db, 'prds', prdId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `prds/${prdId}`);
  }
}

const VALID_HARNESS_KINDS = new Set<HarnessFrameKind>([
  'desktop',
  'mobile',
  'tablet',
  'component',
  'custom'
]);

export function subscribeCanvasFrames(
  prdId: string,
  onFrames: (frames: HarnessCanvasFrame[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db || !prdId || prdId === 'sample' || prdId === 'general') {
    onFrames([]);
    return () => {};
  }
  const currentUser = auth?.currentUser;
  if (!currentUser || currentUser.isAnonymous) {
    onFrames([]);
    return () => {};
  }

  const framesPath = `prds/${prdId}/canvasFrames`;
  const q = query(collection(db, 'prds', prdId, 'canvasFrames'), limit(30));

  return onSnapshot(
    q,
    (snap) => {
      const next: HarnessCanvasFrame[] = [];
      for (const docSnap of snap.docs) {
        const data = docSnap.data();
        if (typeof data.html !== 'string' || !data.html.trim()) continue;
        const kind: HarnessFrameKind =
          typeof data.kind === 'string' && VALID_HARNESS_KINDS.has(data.kind as HarnessFrameKind)
            ? (data.kind as HarnessFrameKind)
            : 'custom';
        const width =
          typeof data.width === 'number' && Number.isFinite(data.width)
            ? Math.min(2400, Math.max(200, Math.round(data.width)))
            : kind === 'mobile'
            ? 390
            : 1280;
        const height =
          typeof data.height === 'number' && Number.isFinite(data.height)
            ? Math.min(3200, Math.max(200, Math.round(data.height)))
            : kind === 'mobile'
            ? 844
            : 800;

        next.push({
          frameId: typeof data.id === 'string' && data.id ? data.id : docSnap.id,
          label:
            typeof data.label === 'string' && data.label.trim()
              ? data.label.trim()
              : docSnap.id,
          kind,
          width,
          height,
          html: data.html,
          hasPreviousVersion: Boolean(
            typeof data.previousHtml === 'string' && data.previousHtml.trim()
          ),
          previousUpdatedAt:
            typeof data.previousUpdatedAt === 'string' ? data.previousUpdatedAt : null,
          version:
            typeof data.version === 'number' && Number.isFinite(data.version)
              ? Math.max(1, Math.round(data.version))
              : 1,
          source: 'harness',
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt)
        });
      }

      next.sort((a, b) => {
        const timeDiff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        if (timeDiff !== 0) return timeDiff;
        return a.frameId.localeCompare(b.frameId);
      });

      onFrames(next);
    },
    (error) => {
      const code =
        typeof (error as { code?: unknown })?.code === 'string'
          ? (error as { code: string }).code
          : '';
      const detail =
        code === 'permission-denied'
          ? 'permission-denied: akses live frame Firestore ditolak. Memuat lewat REST fallback.'
          : error?.message || 'Gagal sinkronisasi live frame.';
      try {
        handleFirestoreError(error, OperationType.LIST, framesPath);
      } catch {
        onError?.(new Error(detail));
      }
    }
  );
}

export function subscribeCanvasFeedback(
  prdId: string,
  onFeedback: (items: CanvasFeedbackItem[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db || !prdId || prdId === 'sample' || prdId === 'general') {
    onFeedback([]);
    return () => {};
  }
  const currentUser = auth?.currentUser;
  if (!currentUser || currentUser.isAnonymous) {
    onFeedback([]);
    return () => {};
  }

  const feedbackPath = `prds/${prdId}/canvasFeedback`;
  const q = query(
    collection(db, 'prds', prdId, 'canvasFeedback'),
    where('ownerAnonId', '==', currentUser.uid),
    limit(50)
  );

  return onSnapshot(
    q,
    (snap) => {
      const next: CanvasFeedbackItem[] = [];
      for (const docSnap of snap.docs) {
        const data = docSnap.data();
        if (typeof data.message !== 'string' || !data.message.trim()) continue;
        const rawFrameId =
          typeof data.targetFrameId === 'string' && data.targetFrameId.trim()
            ? data.targetFrameId.trim()
            : typeof data.frameId === 'string' && data.frameId.trim()
            ? data.frameId.trim()
            : null;
        const targetScope: 'frame' | 'all' =
          data.targetScope === 'all'
            ? 'all'
            : data.targetScope === 'frame' || rawFrameId
            ? 'frame'
            : 'all';
        const targetFrameId = targetScope === 'frame' ? rawFrameId : null;
        const targetFrameName =
          targetScope === 'frame' &&
          typeof data.targetFrameName === 'string' &&
          data.targetFrameName.trim()
            ? data.targetFrameName.trim()
            : null;
        next.push({
          id: typeof data.id === 'string' && data.id ? data.id : docSnap.id,
          prdId: typeof data.prdId === 'string' && data.prdId ? data.prdId : prdId,
          targetScope,
          targetFrameId,
          targetFrameName,
          frameId: targetFrameId,
          message: data.message.trim(),
          status: data.status === 'resolved' ? 'resolved' : 'pending',
          source: 'user_canvas',
          createdAt: toIsoString(data.createdAt),
          resolvedAt: typeof data.resolvedAt === 'string' ? data.resolvedAt : null,
          resolvedBy:
            typeof data.resolvedBy === 'string' && data.resolvedBy.trim()
              ? data.resolvedBy.trim()
              : null
        });
      }

      next.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onFeedback(next);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, feedbackPath);
      } catch (err) {
        onError?.(err instanceof Error ? err : new Error('Gagal menyinkronkan catatan revisi.'));
      }
    }
  );
}

export function subscribeBridgeDesignDoc(
  prdId: string,
  onDesignDoc: (state: BridgeDesignSyncState | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db || !prdId || prdId === 'sample' || prdId === 'general') {
    return () => {};
  }
  const currentUser = auth?.currentUser;
  if (!currentUser || currentUser.isAnonymous) {
    return () => {};
  }

  const designPath = `prds/${prdId}/bridgeMeta/design`;
  const ref = doc(db, 'prds', prdId, 'bridgeMeta', 'design');

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onDesignDoc(null);
        return;
      }
      const data = snap.data();
      if (typeof data.designMarkdown !== 'string' || !data.designMarkdown.trim()) {
        return;
      }
      onDesignDoc({
        designMarkdown: data.designMarkdown.trim(),
        updatedAt: toIsoString(data.updatedAt),
        updatedBy: data.updatedBy === 'agent' ? 'agent' : 'user'
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, designPath);
      } catch (err) {
        onError?.(err instanceof Error ? err : new Error('Gagal menyinkronkan DESIGN.md live.'));
      }
    }
  );
}
