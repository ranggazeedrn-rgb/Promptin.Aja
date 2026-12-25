import {
  ArrowRight,
  Check,
  Cloud,
  Copy,
  FileText,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { AuthDialog } from '../components/AuthDialog';
import { Dialog } from '../components/Dialog';
import { MarkdownView } from '../components/MarkdownView';
import {
  LatticeLoader,
  type LatticeStatus
} from '../components/ui/LatticeLoader';
import { PastedTextPreviewModal } from '../components/ui/PastedTextPreviewModal';
import {
  PromptBar,
  slotSupportsThinking,
  type PromptBarCommand,
  type PromptBarSource,
  type PromptThinkingMode
} from '../components/ui/PromptBar';
import { useAiSlot } from '../hooks/useAiSlot';
import { useAuth } from '../hooks/useAuth';
import { usePrdStore } from '../hooks/usePrdStore';
import { useToast } from '../hooks/useToast';
import { useWorkspaceMode } from '../hooks/useWorkspaceMode';
import {
  captureChatSessionSnapshot,
  revertChatSessionAfterFailure
} from '../lib/audit-helpers';
import {
  deriveChatTitle,
  loadActiveChatIdFromStorage,
  loadChatSessionsFromStorage,
  makeChatSessionId,
  mergeChatSessions,
  saveActiveChatIdToStorage,
  saveChatSessionsToStorage,
  sortChatSessions
} from '../lib/chat-storage';
import { copyText } from '../lib/clipboard';
import { getSamplePrd } from '../lib/export-builders';
import { formatRelative, truncate } from '../lib/formatters';
import {
  buildChatPayloadWithAttachments,
  formatAttachmentShortMeta
} from '../lib/pasted-text';
import { buildProjectContext } from '../lib/project-context';
import { requestGeminiChat, requestPrdBriefFromChat } from '../services/api';
import {
  deleteChatSessionFromFirestore,
  loadChatSessionsFromFirestore,
  saveChatSessionToFirestore
} from '../services/firestore';
import type {
  ChatMessageItem,
  ChatRoleId,
  ChatSessionRecord,
  PastedTextAttachment,
  PrdDocument
} from '../types';

interface RoleOption {
  id: ChatRoleId;
  label: string;
  tag: string;
  description: string;
  defaultInstruction: string;
}

const ROLE_OPTIONS: ReadonlyArray<RoleOption> = [
  {
    id: 'general',
    label: 'Konsultan PRD & Produk',
    tag: 'UMUM',
    description: 'Membantu konsep produk, prioritas MVP (MoSCoW), dan ruang lingkup.',
    defaultInstruction:
      'Konsultan Produk & PRD senior Promptin.Aja: memberi masukan terstruktur untuk mematangkan ide, persona, dan batas MVP.'
  },
  {
    id: 'fast',
    label: 'Pomi Kilat',
    tag: 'CEPAT',
    description: 'Jawaban ringkas langsung ke inti untuk tanya istilah atau cek daftar.',
    defaultInstruction:
      'Pomi Kilat dari Promptin.Aja: menjawab sangat singkat, padat, dan praktis tanpa basa-basi panjang.'
  },
  {
    id: 'reasoning',
    label: 'Arsitek Sistem & Penalaran',
    tag: 'MENDALAM',
    description: 'Analisis arsitektur, struktur data, keamanan, dan kasus tepi.',
    defaultInstruction:
      'Arsitek Sistem & Penalaran Mendalam: membedah skema data, aturan akses server, risiko teknis, dan kasus tepi secara sistematis.'
  },
  {
    id: 'interactive',
    label: 'Desainer Alur Interaktif',
    tag: 'INTERAKTIF',
    description: 'Merancang user flow, state antarmuka, dan microcopy ramah pengguna.',
    defaultInstruction:
      'Desainer Alur Interaktif & UX: menyusun alur layar langkah demi langkah, state UI, aksesibilitas, dan microcopy bahasa Indonesia.'
  },
  {
    id: 'custom',
    label: 'Peran Kustom',
    tag: 'KUSTOM',
    description: 'Tulis sendiri instruksi peran sesuai kebutuhan spesifikmu.',
    defaultInstruction:
      'Kamu adalah reviewer kode dan spesifikasi teknis yang teliti, kritis, dan selalu memberi langkah uji yang konkret.'
  }
] as const;

interface SuggestionChip {
  id: string;
  label: string;
  prompt: string;
  useLatestPrd?: boolean;
}

const DEFAULT_SUGGESTIONS: ReadonlyArray<SuggestionChip> = [
  {
    id: 'idea-to-prd',
    label: 'Ubah ide saya jadi PRD',
    prompt:
      'Saya ingin mengubah ide aplikasi saya menjadi PRD yang terstruktur. Tanyakan 4 hal terpenting tentang pengguna, masalah utama, alur inti, dan batas versi pertama.'
  },
  {
    id: 'design-direction',
    label: 'Susun arah DESIGN.md',
    prompt:
      'Bantu susun arah DESIGN.md yang modern dan rapi (palet warna, tipografi, tata letak responsif, dan prinsip antarmuka bebas visual klise).'
  },
  {
    id: 'agents-rules',
    label: 'Buat aturan AGENTS.md',
    prompt:
      'Susunkan contoh file AGENTS.md yang efektif agar AI coding agent disiplin mengikuti arsitektur, standar kode, dan batasan proyek.'
  },
  {
    id: 'review-latest-prd',
    label: 'Review PRD terakhir saya',
    prompt:
      'Tolong review PRD aktif ini: identifikasi celah logika, kasus tepi, fitur yang terlalu gemuk untuk MVP, dan saran task prompt awalnya.',
    useLatestPrd: true
  }
];

function createFreshSession(overrides: Partial<ChatSessionRecord> = {}): ChatSessionRecord {
  const now = new Date().toISOString();
  return {
    id: makeChatSessionId(),
    title: overrides.title || 'Chat Baru',
    roleId: overrides.roleId || 'general',
    ...(overrides.customInstruction ? { customInstruction: overrides.customInstruction } : {}),
    attachedPrdId: overrides.attachedPrdId || '',
    messages: overrides.messages || [],
    createdAt: now,
    updatedAt: now
  };
}

const DRAFT_BRIEF_STORAGE_KEY = 'promptinaja_draft_brief';

interface ChatRouteState {
  initialMessage?: string;
  initialRoleId?: ChatRoleId;
  initialPrdId?: string;
}

export function ChatAI() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { prds, quota, syncPrds, setQuotaFromServer } = usePrdStore();
  const { showToast } = useToast();
  const { mode: workspaceMode } = useWorkspaceMode();
  const {
    slots: aiSlots,
    activeSlot,
    selectedSlotId,
    setSelectedSlotId,
    isAdmin: slotsIsAdmin
  } = useAiSlot();
  const isAdminUser = Boolean(slotsIsAdmin || quota.isAdmin);
  const [thinkingMode, setThinkingMode] = useState<PromptThinkingMode>('default');
  const activeThinkingMode: PromptThinkingMode = slotSupportsThinking(activeSlot)
    ? thinkingMode
    : 'default';
  const isThinkingMode = activeThinkingMode !== 'default';

  const routeState = (location.state as ChatRouteState | null) ?? null;

  const initialBootstrapRef = useRef<{
    sessions: ChatSessionRecord[];
    activeId: string;
  } | null>(null);

  if (!initialBootstrapRef.current) {
    const storedSessions = loadChatSessionsFromStorage();
    const storedActiveId = loadActiveChatIdFromStorage();
    const hasRouteLaunch = Boolean(
      routeState?.initialMessage?.trim() || typeof routeState?.initialPrdId === 'string'
    );

    if (hasRouteLaunch) {
      const fresh = createFreshSession({
        roleId: routeState?.initialRoleId || 'general',
        attachedPrdId: typeof routeState?.initialPrdId === 'string' ? routeState.initialPrdId : ''
      });
      initialBootstrapRef.current = {
        sessions: [fresh, ...storedSessions],
        activeId: fresh.id
      };
    } else if (storedSessions.length > 0) {
      const matched = storedSessions.find((s) => s.id === storedActiveId) ?? storedSessions[0];
      initialBootstrapRef.current = {
        sessions: storedSessions,
        activeId: matched.id
      };
    } else {
      const fresh = createFreshSession();
      initialBootstrapRef.current = {
        sessions: [fresh],
        activeId: fresh.id
      };
    }
  }

  const [sessions, setSessions] = useState<ChatSessionRecord[]>(initialBootstrapRef.current.sessions);
  const [activeSessionId, setActiveSessionId] = useState<string>(initialBootstrapRef.current.activeId);
  const [draft, setDraft] = useState('');
  const [pastedAttachments, setPastedAttachments] = useState<PastedTextAttachment[]>([]);
  const [previewAttachment, setPreviewAttachment] = useState<PastedTextAttachment | null>(null);
  const [sending, setSending] = useState(false);
  const [buildingBrief, setBuildingBrief] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 960px)').matches
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [prdModalOpen, setPrdModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mql = window.matchMedia('(max-width: 960px)');
    const syncViewport = () => {
      setIsMobileViewport(mql.matches);
      if (!mql.matches) setMobileDrawerOpen(false);
    };
    syncViewport();
    mql.addEventListener('change', syncViewport);
    return () => mql.removeEventListener('change', syncViewport);
  }, []);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMobileDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileDrawerOpen]);

  const [latticeState, setLatticeState] = useState<{
    sessionId: string;
    status: LatticeStatus;
    elapsed?: number;
  } | null>(null);
  const latticeTimerRef = useRef<number | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const threadRef = useRef<HTMLDivElement | null>(null);
  const launchedFromRouteRef = useRef(false);
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;

  const clearLatticeTimer = useCallback(() => {
    if (latticeTimerRef.current !== null) {
      window.clearTimeout(latticeTimerRef.current);
      latticeTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearLatticeTimer, [clearLatticeTimer]);

  useEffect(() => {
    clearLatticeTimer();
    setLatticeState((prev) => (prev && prev.sessionId !== activeSessionId ? null : prev));
    setChatError(null);
    setBriefError(null);
  }, [activeSessionId, clearLatticeTimer]);

  const isPermanentUser = Boolean(user && !user.isAnonymous);
  const samplePrd = useMemo(() => getSamplePrd(), []);

  const sortedPrds = useMemo(
    () =>
      prds
        .slice()
        .sort(
          (a, b) =>
            (new Date(b.updatedAt || b.createdAt).getTime() || 0) -
            (new Date(a.updatedAt || a.createdAt).getTime() || 0)
        ),
    [prds]
  );

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? sessions[0] ?? createFreshSession(),
    [sessions, activeSessionId]
  );

  const activeRole = ROLE_OPTIONS.find((r) => r.id === activeSession.roleId) ?? ROLE_OPTIONS[0];
  const customInstruction =
    activeSession.customInstruction ?? ROLE_OPTIONS[4].defaultInstruction;
  const hasDiscussionTurn = useMemo(() => {
    let hasUser = false;
    let hasModel = false;
    for (const msg of activeSession.messages) {
      if (msg.role === 'user') hasUser = true;
      if (msg.role === 'model') hasModel = true;
      if (hasUser && hasModel) return true;
    }
    return false;
  }, [activeSession.messages]);

  const findPrdById = useCallback(
    (id: string): PrdDocument | null => {
      if (!id) return null;
      if (id === 'sample') return samplePrd;
      return sortedPrds.find((item) => item.id === id) ?? null;
    },
    [samplePrd, sortedPrds]
  );

  const selectedPrd = findPrdById(activeSession.attachedPrdId);

  // Persist sessions & active ID locally on every update
  useEffect(() => {
    saveChatSessionsToStorage(sessions);
  }, [sessions]);

  useEffect(() => {
    saveActiveChatIdToStorage(activeSessionId);
  }, [activeSessionId]);

  // Refresh PRD list whenever user enters ChatAI so newly created PRDs appear immediately
  useEffect(() => {
    void syncPrds();
  }, [syncPrds]);

  // Sync chat sessions from/to Cloud Firestore when permanent user is signed in
  useEffect(() => {
    if (!isPermanentUser || !user?.uid) return;
    let active = true;

    void loadChatSessionsFromFirestore()
      .then(async (cloudSessions) => {
        if (!active) return;
        const localSessions = sessionsRef.current;
        const merged = mergeChatSessions(cloudSessions, localSessions);
        setSessions(merged);

        const cloudIds = new Set(cloudSessions.map((s) => s.id));
        const toUpload = localSessions.filter(
          (local) => local.messages.length > 0 && !cloudIds.has(local.id)
        );
        for (const guestSession of toUpload) {
          if (!active) break;
          await saveChatSessionToFirestore(guestSession).catch(() => undefined);
        }
      })
      .catch(() => {
        // Keep local sessions intact if cloud sync is temporarily unavailable
      });

    return () => {
      active = false;
    };
  }, [isPermanentUser, user?.uid]);

  // Smooth auto-scroll thread when messages arrive
  useEffect(() => {
    const el = threadRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [activeSession.messages.length, sending, activeSessionId]);

  const persistSessionIfCloud = useCallback(
    (session: ChatSessionRecord) => {
      if (!isPermanentUser || session.messages.length === 0) return;
      void saveChatSessionToFirestore(session).catch(() => undefined);
    },
    [isPermanentUser]
  );

  const mutateSession = useCallback(
    (targetId: string, updater: (prev: ChatSessionRecord) => ChatSessionRecord, syncCloud = false) => {
      let updatedSnapshot: ChatSessionRecord | null = null;
      setSessions((prev) => {
        const next = prev.map((item) => {
          if (item.id !== targetId) return item;
          updatedSnapshot = updater(item);
          return updatedSnapshot;
        });
        return sortChatSessions(next);
      });
      if (syncCloud && updatedSnapshot) {
        persistSessionIfCloud(updatedSnapshot);
      }
    },
    [persistSessionIfCloud]
  );

  const sendMessage = useCallback(
    async (
      rawText: string,
      overridePrdId?: string,
      overrideSessionId?: string,
      rawAttachments?: PastedTextAttachment[]
    ) => {
      const instruction = rawText.trim();
      const attachments = (rawAttachments ?? []).filter((item) => item.content.trim().length > 0);
      if ((!instruction && attachments.length === 0) || sending) return;

      const payloadMessage = buildChatPayloadWithAttachments(instruction, attachments);
      if (!payloadMessage) return;

      const targetSessionId = overrideSessionId || activeSession.id;
      const targetSession =
        sessionsRef.current.find((s) => s.id === targetSessionId) ?? activeSession;

      const effectivePrdId =
        overridePrdId !== undefined ? overridePrdId : targetSession.attachedPrdId;
      const contextPrd = findPrdById(effectivePrdId);

      const userMsg: ChatMessageItem = {
        id: `u_${Date.now().toString(36)}`,
        role: 'user',
        text: payloadMessage,
        ...(instruction ? { displayText: instruction } : {}),
        ...(attachments.length > 0 ? { attachments } : {}),
        createdAt: new Date().toISOString()
      };

      const priorHistory = targetSession.messages.slice(-24).map((m) => ({
        role: m.role,
        text: m.text
      }));

      const sessionSnapshot = captureChatSessionSnapshot(targetSession);
      const optimisticMessages = [...targetSession.messages, userMsg];
      const nextTitle = deriveChatTitle(optimisticMessages, contextPrd?.title);

      setSessions((prev) =>
        sortChatSessions(
          prev.map((s) =>
            s.id === targetSessionId
              ? {
                  ...s,
                  attachedPrdId: effectivePrdId,
                  title: nextTitle,
                  messages: optimisticMessages,
                  updatedAt: userMsg.createdAt
                }
              : s
          )
        )
      );
      setDraft('');
      setPastedAttachments([]);
      setChatError(null);
      setSending(true);
      const startedAtMs = Date.now();
      clearLatticeTimer();
      setLatticeState({ sessionId: targetSessionId, status: 'working' });

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const activeSlotId =
          selectedSlotId || localStorage.getItem('promptin_active_model_slot') || undefined;
        const res = await requestGeminiChat(
          {
            sessionId: targetSessionId,
            roleId: targetSession.roleId,
            message: payloadMessage,
            history: priorHistory,
            customSystemInstruction:
              targetSession.roleId === 'custom'
                ? targetSession.customInstruction || ROLE_OPTIONS[4].defaultInstruction
                : undefined,
            prdContext: contextPrd
              ? buildProjectContext(contextPrd, { workspaceMode })
              : null,
            slotId: activeSlotId,
            thinkingEnabled: isThinkingMode,
            thinkingMode: activeThinkingMode,
            effort: activeThinkingMode
          },
          { signal: controller.signal }
        );

        if (res.quota) {
          setQuotaFromServer(res.quota);
        }

        const assistantMsg: ChatMessageItem = {
          id: `m_${Date.now().toString(36)}`,
          role: 'model',
          text: res.reply,
          thinkingLevel: res.thinkingLevel,
          createdAt: new Date().toISOString()
        };

        let finalizedSession: ChatSessionRecord | null = null;
        setSessions((prev) =>
          sortChatSessions(
            prev.map((s) => {
              if (s.id !== targetSessionId) return s;
              const nextMessages = [...s.messages, assistantMsg].slice(-60);
              finalizedSession = {
                ...s,
                attachedPrdId: effectivePrdId,
                title: deriveChatTitle(nextMessages, contextPrd?.title),
                messages: nextMessages,
                updatedAt: assistantMsg.createdAt
              };
              return finalizedSession;
            })
          )
        );

        if (finalizedSession) {
          persistSessionIfCloud(finalizedSession);
        }
        clearLatticeTimer();
        setLatticeState({
          sessionId: targetSessionId,
          status: 'done',
          elapsed: Date.now() - startedAtMs
        });
        latticeTimerRef.current = window.setTimeout(() => {
          latticeTimerRef.current = null;
          setLatticeState((prev) =>
            prev?.sessionId === targetSessionId && prev.status === 'done' ? null : prev
          );
        }, 2600);
      } catch (error) {
        const isAbort =
          error instanceof DOMException
            ? error.name === 'AbortError'
            : error instanceof Error && error.name === 'AbortError';

        if (isAbort) {
          clearLatticeTimer();
          setSessions((prev) =>
            sortChatSessions(
              revertChatSessionAfterFailure(prev, targetSessionId, userMsg.id, sessionSnapshot)
            )
          );
          setDraft(instruction);
          setPastedAttachments(attachments);
          setLatticeState(null);
          showToast('Respons Pomi dihentikan.');
          return;
        }

        const msg =
          error instanceof Error && error.message
            ? error.message
            : 'Pomi sedang sibuk. Coba lagi sebentar.';
        clearLatticeTimer();
        setSessions((prev) =>
          sortChatSessions(
            revertChatSessionAfterFailure(prev, targetSessionId, userMsg.id, sessionSnapshot)
          )
        );
        setDraft(instruction);
        setPastedAttachments(attachments);
        setChatError(msg);
        setLatticeState({
          sessionId: targetSessionId,
          status: 'error',
          elapsed: Date.now() - startedAtMs
        });
        latticeTimerRef.current = window.setTimeout(() => {
          latticeTimerRef.current = null;
          setLatticeState((prev) =>
            prev?.sessionId === targetSessionId && prev.status === 'error' ? null : prev
          );
        }, 4500);
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setSending(false);
      }
    },
    [
      activeSession,
      clearLatticeTimer,
      findPrdById,
      persistSessionIfCloud,
      selectedSlotId,
      sending,
      setQuotaFromServer,
      showToast,
      workspaceMode
    ]
  );

  const handleStopGeneration = useCallback(() => {
    if (!abortControllerRef.current) return;
    abortControllerRef.current.abort();
  }, []);

  // Route-state launch handler (e.g. from Klarifikasi / EditorPRD / Template)
  useEffect(() => {
    if (!routeState || launchedFromRouteRef.current) return;
    const incomingMsg = routeState.initialMessage?.trim();
    const incomingPrd = routeState.initialPrdId;
    if (!incomingMsg && !incomingPrd) return;

    launchedFromRouteRef.current = true;
    const targetId = activeSession.id;
    navigate(location.pathname, { replace: true, state: null });
    if (incomingMsg) {
      void sendMessage(incomingMsg, incomingPrd, targetId);
    }
  }, [activeSession.id, location.pathname, navigate, routeState, sendMessage]);

  const handleNewChat = () => {
    if (sending || buildingBrief) return;
    const existingEmpty = sessions.find((s) => s.messages.length === 0 && !s.attachedPrdId);
    if (existingEmpty) {
      setActiveSessionId(existingEmpty.id);
    } else {
      const fresh = createFreshSession({ roleId: activeSession.roleId });
      setSessions((prev) => [fresh, ...prev]);
      setActiveSessionId(fresh.id);
    }
    setChatError(null);
    setBriefError(null);
    setPastedAttachments([]);
    setConfirmDeleteId(null);
    setMobileDrawerOpen(false);
    window.setTimeout(() => document.getElementById('chat-input-textarea')?.focus(), 60);
  };

  const handleSelectSession = (sessionId: string) => {
    if (sending || buildingBrief) return;
    setActiveSessionId(sessionId);
    setChatError(null);
    setBriefError(null);
    setConfirmDeleteId(null);
    setMobileDrawerOpen(false);
  };

  const handleOpenPrdInChat = (prd: PrdDocument) => {
    if (sending || buildingBrief) return;
    const prdId = prd.sample ? 'sample' : prd.id;
    const title = `Diskusi ${prd.title}`.slice(0, 64);

    // Reuse active empty session if it has no messages yet, otherwise create a fresh session with the PRD attached
    if (activeSession.messages.length === 0) {
      mutateSession(activeSession.id, (prev) => ({
        ...prev,
        attachedPrdId: prdId,
        title,
        updatedAt: new Date().toISOString()
      }));
    } else {
      const fresh = createFreshSession({
        title,
        roleId: activeSession.roleId,
        attachedPrdId: prdId
      });
      setSessions((prev) => [fresh, ...prev]);
      setActiveSessionId(fresh.id);
    }

    setChatError(null);
    setBriefError(null);
    setConfirmDeleteId(null);
    setMobileDrawerOpen(false);
    showToast(`PRD "${truncate(prd.title, 32)}" dimuat sebagai konteks.`);
    window.setTimeout(() => document.getElementById('chat-input-textarea')?.focus(), 80);
  };

  const handleDeleteSession = (sessionId: string) => {
    if (sending || buildingBrief) return;
    const nextList = sessions.filter((s) => s.id !== sessionId);
    if (nextList.length === 0) {
      const fresh = createFreshSession();
      setSessions([fresh]);
      setActiveSessionId(fresh.id);
    } else {
      setSessions(nextList);
      if (activeSessionId === sessionId) {
        setActiveSessionId(nextList[0].id);
      }
    }
    setConfirmDeleteId(null);
    if (isPermanentUser) {
      void deleteChatSessionFromFirestore(sessionId).catch(() => undefined);
    }
    showToast('Sesi chat dihapus dari daftar.');
  };

  const handleDetachPrd = () => {
    mutateSession(
      activeSession.id,
      (prev) => ({
        ...prev,
        attachedPrdId: '',
        title: prev.messages.length === 0 ? 'Chat Baru' : prev.title,
        updatedAt: new Date().toISOString()
      }),
      true
    );
    showToast('Konteks PRD dilepas.');
  };

  const handleAttachPrd = (prdId: string, label: string) => {
    mutateSession(
      activeSession.id,
      (prev) => ({
        ...prev,
        attachedPrdId: prdId,
        title:
          prev.messages.length === 0
            ? prdId
              ? `Diskusi ${label}`.slice(0, 64)
              : 'Chat Baru'
            : prev.title,
        updatedAt: new Date().toISOString()
      }),
      true
    );
    setPrdModalOpen(false);
    showToast(
      prdId ? `PRD "${truncate(label, 32)}" dipilih sebagai konteks.` : 'Konteks PRD dilepas.'
    );
  };

  const handleSuggestionClick = (chip: SuggestionChip) => {
    if (sending) return;
    if (chip.useLatestPrd && !activeSession.attachedPrdId) {
      const targetPrd = sortedPrds[0] ?? samplePrd;
      const targetPrdId = targetPrd.sample ? 'sample' : targetPrd.id;
      void sendMessage(chip.prompt, targetPrdId, activeSession.id);
      return;
    }
    void sendMessage(chip.prompt);
  };

  const handleCopyReply = (item: ChatMessageItem) => {
    copyText(item.text)
      .then(() => {
        setCopiedId(item.id);
        showToast('Jawaban disalin ke papan klip.');
        window.setTimeout(() => {
          setCopiedId((prev) => (prev === item.id ? null : prev));
        }, 2000);
      })
      .catch(() => {
        showToast('Gagal menyalin otomatis. Pilih teks lalu salin manual.');
      });
  };

  const handleBuildPrdBrief = useCallback(async () => {
    if (buildingBrief || sending || !hasDiscussionTurn) return;

    const history = activeSession.messages.slice(-24).map((m) => ({
      role: m.role,
      text:
        m.attachments && m.attachments.length > 0
          ? buildChatPayloadWithAttachments(m.displayText || '', m.attachments, 2000)
          : m.text
    }));
    const fastSlotId: 'ringkas' | 'cepat' =
      selectedSlotId === 'cepat' ? 'cepat' : 'ringkas';

    setBriefError(null);
    setBuildingBrief(true);
    try {
      const res = await requestPrdBriefFromChat({
        history,
        slotId: fastSlotId
      });
      if (res.quota) {
        setQuotaFromServer(res.quota);
      }
      const cleanBrief = (res.brief || '').trim();
      if (!cleanBrief) {
        throw new Error('Hasil rangkuman brief kosong. Coba lagi sebentar.');
      }
      try {
        window.sessionStorage.setItem(DRAFT_BRIEF_STORAGE_KEY, cleanBrief);
      } catch {
        // Fallback through router state only if sessionStorage is unavailable
        navigate('/buat', { state: { initialIdea: cleanBrief } });
        return;
      }
      navigate('/buat');
    } catch (error) {
      const msg =
        error instanceof Error && error.message
          ? error.message
          : 'Gagal menyusun brief PRD dari percakapan. Silakan coba lagi.';
      setBriefError(msg);
      showToast(msg);
    } finally {
      setBuildingBrief(false);
    }
  }, [
    activeSession.messages,
    buildingBrief,
    hasDiscussionTurn,
    navigate,
    selectedSlotId,
    sending,
    setQuotaFromServer,
    showToast
  ]);

  const contextualSuggestions: ReadonlyArray<SuggestionChip> = selectedPrd
    ? [
        {
          id: 'prd-review',
          label: `Review risiko "${truncate(selectedPrd.title, 26)}"`,
          prompt: `Review kekurangan, kasus tepi, dan risiko tersembunyi dari PRD "${selectedPrd.title}".`
        },
        {
          id: 'prd-design',
          label: 'Susun arah DESIGN.md',
          prompt: `Berdasarkan PRD "${selectedPrd.title}", susunkan arah DESIGN.md (palet warna, tipografi, komponen kunci, dan layout responsif).`
        },
        {
          id: 'prd-agents',
          label: 'Buat aturan AGENTS.md',
          prompt: `Buatkan draf aturan AGENTS.md yang ketat untuk membangun "${selectedPrd.title}" tanpa fitur melebar.`
        },
        {
          id: 'prd-tasks',
          label: 'Pecah jadi Task Prompt',
          prompt: `Pecah fitur Must pada PRD "${selectedPrd.title}" menjadi urutan Task Prompt siap eksekusi dari fondasi hingga pengujian.`
        }
      ]
    : DEFAULT_SUGGESTIONS;

  const visibleSessions = sessions.filter(
    (s) => s.messages.length > 0 || s.id === activeSession.id || Boolean(s.attachedPrdId)
  );

  const sidebarAside = (
    <aside
      className={`chat-sidebar${mobileDrawerOpen ? ' is-mobile-open' : ''}`}
      aria-label="Riwayat chat dan dokumen PRD"
    >
          <div className="chat-sidebar__head">
            <button
              type="button"
              className="btn btn--primary btn--sm chat-new-session-btn"
              disabled={sending}
              onClick={handleNewChat}
            >
              <Plus size={16} aria-hidden="true" />
              <span>Chat Baru</span>
            </button>

            <button
              type="button"
              className="chat-icon-btn chat-sidebar__mobile-close"
              aria-label="Tutup sidebar"
              onClick={() => setMobileDrawerOpen(false)}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <div className="chat-sidebar__list">
            {/* Chat Sessions Group */}
            <div className="chat-sidebar__group">
              <div className="chat-sidebar__section-label mono">SESI CHAT</div>
              <div className="chat-sidebar__items">
                {visibleSessions.map((session) => {
                  const isActive = session.id === activeSession.id;
                  const isConfirming = confirmDeleteId === session.id;
                  const linkedPrd = findPrdById(session.attachedPrdId);

                  return (
                    <div
                      key={session.id}
                      className={`chat-session-row${isActive ? ' is-active' : ''}`}
                    >
                      {isConfirming ? (
                        <div className="chat-session-confirm" role="group" aria-label="Konfirmasi hapus chat">
                          <span className="chat-session-confirm__text">Hapus sesi ini?</span>
                          <div className="chat-session-confirm__actions">
                            <button
                              type="button"
                              className="chat-mini-btn is-danger"
                              onClick={() => handleDeleteSession(session.id)}
                            >
                              Hapus
                            </button>
                            <button
                              type="button"
                              className="chat-mini-btn"
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Batal
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="chat-session-btn"
                            onClick={() => handleSelectSession(session.id)}
                          >
                            <MessageSquare
                              size={15}
                              className="chat-session-btn__icon"
                              aria-hidden="true"
                            />
                            <span className="chat-session-btn__body">
                              <span className="chat-session-btn__title">
                                {truncate(session.title, 34)}
                              </span>
                              <span className="chat-session-btn__meta">
                                {linkedPrd ? (
                                  <span className="chat-session-btn__badge mono">PRD</span>
                                ) : null}
                                <span>{formatRelative(session.updatedAt)}</span>
                              </span>
                            </span>
                          </button>

                          {visibleSessions.length > 1 || session.messages.length > 0 ? (
                            <button
                              type="button"
                              className="chat-session-del"
                              aria-label={`Hapus sesi ${session.title}`}
                              title="Hapus sesi chat"
                              onClick={() => setConfirmDeleteId(session.id)}
                            >
                              <Trash2 size={14} aria-hidden="true" />
                            </button>
                          ) : null}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Saved PRDs Group */}
            <div className="chat-sidebar__group">
              <div className="chat-sidebar__section-label mono">
                PRD TERSIMPAN ({sortedPrds.length})
              </div>
              <div className="chat-sidebar__items">
                {sortedPrds.map((prd) => {
                  const isAttached = activeSession.attachedPrdId === prd.id;
                  return (
                    <button
                      key={prd.id}
                      type="button"
                      className={`chat-prd-item${isAttached ? ' is-attached' : ''}`}
                      onClick={() => handleOpenPrdInChat(prd)}
                    >
                      <FileText
                        size={15}
                        className="chat-prd-item__icon"
                        aria-hidden="true"
                      />
                      <span className="chat-prd-item__body">
                        <span className="chat-prd-item__title">{truncate(prd.title, 34)}</span>
                        <span className="chat-prd-item__meta">
                          v{prd.currentVersion} · {formatRelative(prd.updatedAt)}
                        </span>
                      </span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  className={`chat-prd-item${
                    activeSession.attachedPrdId === 'sample' ? ' is-attached' : ''
                  }`}
                  onClick={() => handleOpenPrdInChat(samplePrd)}
                >
                  <FileText size={15} className="chat-prd-item__icon" aria-hidden="true" />
                  <span className="chat-prd-item__body">
                    <span className="chat-prd-item__title">
                      Contoh · {truncate(samplePrd.title, 26)}
                    </span>
                    <span className="chat-prd-item__meta">Template PRD interaktif</span>
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Account & Sync Footer */}
          <div className="chat-sidebar__foot">
            {isPermanentUser && user ? (
              <div className="chat-account-card">
                <div className="chat-account-card__info">
                  <span className="chat-account-card__status">
                    <Cloud size={13} aria-hidden="true" />
                    <span>Tersinkron ke Cloud</span>
                  </span>
                  <strong className="chat-account-card__email">
                    {user.email || 'Akun Cloud'}
                  </strong>
                </div>
                <button
                  type="button"
                  className="chat-mini-btn"
                  title="Keluar akun"
                  onClick={() => {
                    void signOut().then(() => {
                      showToast('Keluar ke mode tamu lokal.');
                    });
                  }}
                >
                  <LogOut size={13} aria-hidden="true" />
                  <span>Keluar</span>
                </button>
              </div>
            ) : (
              <div className="chat-account-card is-guest">
                <div className="chat-account-card__info">
                  <span className="chat-account-card__status">
                    <span>Mode Tamu · Tersimpan lokal</span>
                  </span>
                  <span className="chat-account-card__hint">
                    Riwayat tetap aman di perangkat ini
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn--outline btn--xs chat-account-login-btn"
                  onClick={() => setAuthModalOpen(true)}
                >
                  <LogIn size={13} aria-hidden="true" />
                  <span>Masuk / Simpan ke Cloud</span>
                </button>
              </div>
            )}
          </div>
        </aside>
  );

  return (
    <div className="app-main chat-workspace-page">
      <div className={`chat-shell${desktopSidebarOpen ? '' : ' is-sidebar-collapsed'}`}>
        {isMobileViewport && typeof document !== 'undefined'
          ? createPortal(
              <>
                {mobileDrawerOpen ? (
                  <button
                    type="button"
                    className="chat-sidebar-backdrop"
                    aria-label="Tutup panel riwayat"
                    onClick={() => setMobileDrawerOpen(false)}
                  />
                ) : null}
                {sidebarAside}
              </>,
              document.body
            )
          : sidebarAside}

        {/* Main Full-Height Conversation Pane */}
        <section className="chat-main" aria-label="Area percakapan bareng Pomi">
          <header className="chat-main__topbar">
            <div className="chat-main__left">
              <button
                type="button"
                className="chat-icon-btn chat-toggle-mobile"
                aria-label="Buka riwayat chat dan PRD"
                onClick={() => setMobileDrawerOpen(true)}
              >
                <Menu size={18} aria-hidden="true" />
              </button>

              <button
                type="button"
                className="chat-icon-btn chat-toggle-desktop"
                aria-label={desktopSidebarOpen ? 'Sembunyikan sidebar' : 'Tampilkan sidebar'}
                onClick={() => setDesktopSidebarOpen((prev) => !prev)}
              >
                {desktopSidebarOpen ? (
                  <PanelLeftClose size={18} aria-hidden="true" />
                ) : (
                  <PanelLeftOpen size={18} aria-hidden="true" />
                )}
              </button>

              <div className="chat-main__heading">
                <h1 className="chat-main__title">
                  {activeSession.messages.length > 0 || activeSession.attachedPrdId
                    ? truncate(activeSession.title, 44)
                    : 'Chat sama Pomi'}
                </h1>
              </div>
            </div>

            <div className="chat-main__actions">
              <button
                type="button"
                className="chat-role-trigger"
                onClick={() => setRoleModalOpen(true)}
                aria-label="Pilih peran Pomi"
              >
                <SlidersHorizontal size={14} aria-hidden="true" />
                <span>{activeRole.label}</span>
              </button>

              <button
                type="button"
                className="chat-icon-btn chat-topbar-new-mobile"
                aria-label="Mulai chat baru"
                title="Chat Baru"
                disabled={sending}
                onClick={handleNewChat}
              >
                <Plus size={18} aria-hidden="true" />
              </button>
            </div>
          </header>

          {/* Scrollable Centered Message Thread */}
          <div
            ref={threadRef}
            className="chat-thread"
            role="log"
            aria-live="polite"
            aria-label="Riwayat percakapan bareng Pomi"
          >
            <div className="chat-container">
              {activeSession.messages.length === 0 ? (
                <div className="chat-empty">
                  <span className="mono chat-empty__eyebrow">
                    POMI · {activeRole.tag}
                  </span>
                  <h2 className="chat-empty__title">
                    {selectedPrd ? (
                      <>
                        Bahas blueprint <em>{truncate(selectedPrd.title, 38)}.</em>
                      </>
                    ) : (
                      <>
                        Mau bahas apa <em>bareng Pomi?</em>
                      </>
                    )}
                  </h2>
                  <p className="chat-empty__copy">
                    {selectedPrd
                      ? `PRD "${selectedPrd.title}" sudah aktif di memori Pomi. Minta review, susun DESIGN.md, AGENTS.md, atau turunkan menjadi task prompt.`
                      : `${activeRole.description} Semua diskusi tamu tersimpan otomatis di perangkat ini.`}
                  </p>

                  <div className="chat-suggestions">
                    {contextualSuggestions.map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        className="chat-suggestion-card"
                        disabled={sending}
                        onClick={() => handleSuggestionClick(chip)}
                      >
                        <Sparkles
                          size={15}
                          className="chat-suggestion-card__icon"
                          aria-hidden="true"
                        />
                        <span className="chat-suggestion-card__label">{chip.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="chat-messages">
                  {activeSession.messages.map((item) => (
                    <article
                      key={item.id}
                      className={`chat-msg chat-msg--${item.role}`}
                      aria-label={item.role === 'user' ? 'Pesan pengguna' : 'Balasan Pomi'}
                    >
                      {item.role === 'user' ? (
                        <div className="chat-msg__bubble">
                          {item.attachments && item.attachments.length > 0 ? (
                            <div className="flex flex-wrap gap-2 mb-1.5 last:mb-0">
                              {item.attachments.map((att) => (
                                <button
                                  key={att.id}
                                  type="button"
                                  className="inline-flex items-center gap-2 max-w-full px-2.5 py-1.5 rounded-xl bg-white/90 hover:bg-white border border-[#4338ca]/20 hover:border-[#4338ca]/45 text-left transition-colors shadow-[0_1px_2px_rgba(23,23,23,0.04)] cursor-pointer"
                                  title={`Lihat isi penuh ${att.title} (${formatAttachmentShortMeta(att)})`}
                                  onClick={() => setPreviewAttachment(att)}
                                >
                                  <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md bg-indigo-50 border border-[#4338ca]/25 text-[#4338ca] font-mono text-[10px] font-semibold tracking-wider shrink-0">
                                    TXT
                                  </span>
                                  <span className="min-w-0">
                                    <span className="block text-xs font-medium text-[#171717] truncate">
                                      {att.title}
                                    </span>
                                    <span className="block font-mono text-[10px] text-[#666666] truncate">
                                      {formatAttachmentShortMeta(att)}
                                    </span>
                                  </span>
                                </button>
                              ))}
                            </div>
                          ) : null}
                          {item.attachments && item.attachments.length > 0 ? (
                            item.displayText ? (
                              <p className="chat-msg__plain">{item.displayText}</p>
                            ) : null
                          ) : (
                            <p className="chat-msg__plain">{item.text}</p>
                          )}
                        </div>
                      ) : (
                        <div className="chat-msg__editorial">
                          <div className="chat-msg__head">
                            <span className="mono chat-msg__author">POMI</span>
                            <div className="chat-msg__tools">
                              <span className="mono chat-msg__time">
                                {formatRelative(item.createdAt)}
                              </span>
                              <button
                                type="button"
                                className="chat-msg__action"
                                disabled={buildingBrief || sending}
                                title="Rangkum diskusi ini menjadi brief PRD siap edit"
                                onClick={() => {
                                  void handleBuildPrdBrief();
                                }}
                              >
                                <span>{buildingBrief ? 'Menyusun…' : 'Jadikan PRD'}</span>
                                <ArrowRight size={12} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className={`chat-msg__copy${copiedId === item.id ? ' is-copied' : ''}`}
                                aria-label="Salin balasan Pomi"
                                onClick={() => handleCopyReply(item)}
                              >
                                {copiedId === item.id ? (
                                  <>
                                    <Check size={13} aria-hidden="true" />
                                    <span>Tersalin</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy size={13} aria-hidden="true" />
                                    <span>Salin</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                          <div className="chat-msg__prose">
                            <MarkdownView content={item.text} />
                          </div>
                        </div>
                      )}
                    </article>
                  ))}

                  {sending || (latticeState && latticeState.sessionId === activeSession.id) ? (
                    <div className="chat-msg chat-msg--model chat-msg--loading" role="status">
                      <div className="chat-msg__editorial">
                        <div className="chat-msg__head">
                          <span className="mono chat-msg__author">POMI</span>
                        </div>
                        <LatticeLoader
                          grid={isThinkingMode ? 4 : 3}
                          pattern={isThinkingMode ? 'spiral' : 'orbit'}
                          autoCycle
                          cyclePatterns={
                            isThinkingMode
                              ? ['spiral', 'pulse', 'spin']
                              : ['orbit', 'ripple', 'dots']
                          }
                          shape="round"
                          color="#4338ca"
                          doneColor="#22c55e"
                          errorColor="#ef4444"
                          cellSize={isThinkingMode ? 5 : 6}
                          gap={2}
                          fontSize={13}
                          status={sending ? 'working' : latticeState?.status ?? 'done'}
                          elapsed={sending ? undefined : latticeState?.elapsed}
                          label={isThinkingMode ? 'Menganalisis lebih dalam…' : 'Berpikir…'}
                          doneLabel="Selesai dalam"
                          errorLabel="Gagal setelah"
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          </div>

          {/* Sticky Bottom Composer */}
          <div className="chat-composer-dock">
            <div className="chat-container">
              {hasDiscussionTurn ? (
                <div className="chat-brief-bar" role="region" aria-label="Lanjutkan diskusi ke PRD">
                  {buildingBrief ? (
                    <div className="chat-brief-bar__loading" role="status" aria-live="polite">
                      <LatticeLoader
                        grid={3}
                        pattern="snake"
                        shape="round"
                        color="#4338ca"
                        cellSize={5}
                        gap={2}
                        fontSize={13}
                        label="Menyusun brief PRD…"
                      />
                    </div>
                  ) : (
                    <>
                      <span className="chat-brief-bar__hint">
                        Diskusi sudah cukup? Rangkum otomatis jadi brief produk siap edit.
                      </span>
                      <button
                        type="button"
                        id="chat-to-prd-btn"
                        className="chat-brief-btn"
                        disabled={buildingBrief || sending}
                        onClick={() => {
                          void handleBuildPrdBrief();
                        }}
                      >
                        <FileText size={15} aria-hidden="true" />
                        <span>Jadikan PRD</span>
                        <ArrowRight size={14} aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              ) : null}

              {briefError ? (
                <div className="chat-error chat-brief-error" role="alert">
                  <span>{briefError}</span>
                  <button
                    type="button"
                    className="chat-brief-retry"
                    disabled={buildingBrief || sending}
                    onClick={() => {
                      void handleBuildPrdBrief();
                    }}
                  >
                    Coba lagi
                  </button>
                </div>
              ) : null}

              {chatError ? (
                <div className="chat-error" role="alert">
                  <span>{chatError}</span>
                </div>
              ) : null}

              <div className="rounded-[var(--radius-lg)]">
                <PromptBar
                  value={draft}
                  onChange={setDraft}
                  attachments={pastedAttachments}
                  onChangeAttachments={setPastedAttachments}
                  onNotify={showToast}
                  onSubmit={(val, atts) => {
                    void sendMessage(val, undefined, undefined, atts);
                  }}
                  busy={sending}
                  onStop={handleStopGeneration}
                  placeholder={
                    selectedPrd
                      ? `Tanya Pomi tentang "${truncate(selectedPrd.title, 28)}"…`
                      : 'Tanya Pomi, ketik @ untuk dokumen, atau / untuk perintah…'
                  }
                  sources={
                    (selectedPrd
                      ? ([
                          {
                            id: 'prd',
                            label: 'PRD.md',
                            description: `Ringkasan & spesifikasi "${truncate(selectedPrd.title, 28)}"`,
                            token: '@PRD.md'
                          },
                          {
                            id: 'design',
                            label: 'DESIGN.md',
                            description: 'Sistem visual, palet warna, dan tipografi proyek',
                            token: '@DESIGN.md'
                          },
                          ...(workspaceMode === 'developer'
                            ? ([
                                {
                                  id: 'arch',
                                  label: 'ARCHITECTURE.md',
                                  description: 'Alur data, komponen, dan integrasi API',
                                  token: '@ARCHITECTURE.md'
                                },
                                {
                                  id: 'tasks',
                                  label: 'TASKS.md',
                                  description: 'Daftar tugas implementasi bertahap',
                                  token: '@TASKS.md'
                                }
                              ] satisfies PromptBarSource[])
                            : [])
                        ] satisfies PromptBarSource[])
                      : ([
                          {
                            id: 'prd',
                            label: 'PRD.md',
                            description: 'Fokus pada spesifikasi fitur & tujuan produk',
                            token: '@PRD.md'
                          },
                          {
                            id: 'design',
                            label: 'DESIGN.md',
                            description: 'Bahas arah visual, tema terang, & komponen UI',
                            token: '@DESIGN.md'
                          }
                        ] satisfies PromptBarSource[]))
                  }
                  commands={
                    ([
                      {
                        id: 'cmd-prd',
                        command: '/prd',
                        label: 'Review PRD',
                        description: 'Audit celah scope, risiko MVP, dan metrik sukses',
                        template: 'Review risiko, celah ruang lingkup, dan prioritas MVP dari ide/PRD ini.'
                      },
                      {
                        id: 'cmd-desain',
                        command: '/desain',
                        label: 'Arahan Desain',
                        description: 'Susun palet warna, font, dan hierarki komponen',
                        template: 'Bantu rumuskan DESIGN.md (palet, tipografi, layout mobile-first) untuk proyek ini.'
                      },
                      {
                        id: 'cmd-revisi',
                        command: '/revisi',
                        label: 'Usulkan Revisi',
                        description: 'Saran perbaikan konkret dari sudut pandang UX',
                        template: 'Berikan 5 saran revisi konkret untuk meningkatkan kemudahan penggunaan alur utama.'
                      },
                      {
                        id: 'cmd-task',
                        command: '/task',
                        label: 'Pecah Task',
                        description: 'Ubah spesifikasi menjadi langkah pengerjaan bertahap',
                        template: 'Pecah spesifikasi ini menjadi daftar task berurutan yang siap dikerjakan coding agent.'
                      }
                    ] satisfies PromptBarCommand[])
                  }
                  models={aiSlots}
                  activeModelId={selectedSlotId}
                  isAdmin={isAdminUser}
                  thinkingMode={activeThinkingMode}
                  onChangeThinkingMode={(nextMode) => {
                    setThinkingMode(nextMode);
                  }}
                  thinkingEnabled={isThinkingMode}
                  onToggleThinking={(next) => {
                    setThinkingMode(next ? 'max' : 'default');
                  }}
                  onSelectModel={(slot) => {
                    const isLocked = isAdminUser ? false : slot.locked;
                    if (isLocked) {
                      showToast('Model ini tersedia di paket Pro.');
                      navigate('/harga');
                      return;
                    }
                    setSelectedSlotId(slot.id);
                    showToast(`Model aktif diganti ke ${slot.label}.`);
                  }}
                  background="#ffffff"
                  color="#171717"
                  menuBackground="#ffffff"
                  headerLeft={
                    selectedPrd ? (
                      <div className="chat-context-pill">
                        <FileText size={13} aria-hidden="true" />
                        <span className="chat-context-pill__text">
                          Konteks: <strong>{truncate(selectedPrd.title, 34)}</strong>
                        </span>
                        <button
                          type="button"
                          className="chat-context-pill__clear"
                          aria-label="Lepas konteks PRD"
                          onClick={handleDetachPrd}
                        >
                          <X size={13} aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          className="chat-context-add"
                          onClick={() => setPrdModalOpen(true)}
                        >
                          <FileText size={13} aria-hidden="true" />
                          <span>Kaitkan PRD</span>
                        </button>
                        {isAdminUser ? (
                          <span className="prompt-bar__quota-admin tabular-nums">
                            Admin · Tanpa batas
                          </span>
                        ) : null}
                      </div>
                    )
                  }
                />
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Role Selection Dialog */}
      <Dialog
        open={roleModalOpen}
        onClose={() => setRoleModalOpen(false)}
        narrow
        eyebrow="PILIH PERAN POMI"
        title="Sesuaikan gaya ngobrol Pomi"
      >
        <div className="dialog__body dialog-form">
          <div className="chat-roles-list" role="radiogroup" aria-label="Pilih peran Pomi">
            {ROLE_OPTIONS.map((role) => {
              const active = role.id === activeSession.roleId;
              return (
                <button
                  key={role.id}
                  type="button"
                  role="radio"
                  aria-checked={active ? 'true' : 'false'}
                  className={`chat-role-opt${active ? ' is-active' : ''}`}
                  onClick={() => {
                    mutateSession(
                      activeSession.id,
                      (prev) => ({
                        ...prev,
                        roleId: role.id,
                        updatedAt: new Date().toISOString()
                      }),
                      true
                    );
                    setRoleModalOpen(false);
                    showToast(`Peran diubah ke ${role.label}.`);
                  }}
                >
                  <div className="chat-role-opt__top">
                    <strong>{role.label}</strong>
                    <span className="mono chat-role-opt__tag">{role.tag}</span>
                  </div>
                  <p className="chat-role-opt__desc">{role.description}</p>
                </button>
              );
            })}
          </div>

          {activeSession.roleId === 'custom' ? (
            <div className="field" style={{ marginTop: '1rem' }}>
              <label className="field__label" htmlFor="chat-custom-modal-input">
                Instruksi peran kustom
              </label>
              <textarea
                id="chat-custom-modal-input"
                className="textarea chat-custom-textarea"
                rows={3}
                maxLength={1500}
                value={customInstruction}
                onChange={(event) => {
                  const val = event.target.value;
                  mutateSession(activeSession.id, (prev) => ({
                    ...prev,
                    customInstruction: val
                  }));
                }}
                placeholder="Contoh: Kamu adalah QA engineer yang mencari celah validasi..."
              />
            </div>
          ) : null}
        </div>
      </Dialog>

      {/* PRD Context Selection Dialog */}
      <Dialog
        open={prdModalOpen}
        onClose={() => setPrdModalOpen(false)}
        narrow
        eyebrow="KONTEKS PRD"
        title="Pilih dokumen PRD untuk dibahas"
      >
        <div className="dialog__body dialog-form">
          <div className="chat-prd-list">
            <button
              type="button"
              className={`chat-prd-opt${!activeSession.attachedPrdId ? ' is-active' : ''}`}
              onClick={() => handleAttachPrd('', 'Tanpa PRD')}
            >
              <div className="chat-prd-opt__main">
                <strong>Tanpa konteks PRD</strong>
                <span className="chat-prd-opt__sub">Diskusi umum tanpa dokumen acuan</span>
              </div>
            </button>

            <button
              type="button"
              className={`chat-prd-opt${
                activeSession.attachedPrdId === 'sample' ? ' is-active' : ''
              }`}
              onClick={() => handleAttachPrd('sample', samplePrd.title)}
            >
              <div className="chat-prd-opt__main">
                <strong>Contoh PRD · {samplePrd.title}</strong>
                <span className="chat-prd-opt__sub">Contoh interaktif lengkap dengan 10 bagian</span>
              </div>
            </button>

            {sortedPrds.map((item) => {
              const active = activeSession.attachedPrdId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`chat-prd-opt${active ? ' is-active' : ''}`}
                  onClick={() => handleAttachPrd(item.id, item.title)}
                >
                  <div className="chat-prd-opt__main">
                    <strong>{item.title}</strong>
                    <span className="chat-prd-opt__sub">
                      Versi {item.currentVersion} · {formatRelative(item.updatedAt)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </Dialog>

      {/* Account Sign-In / Link Dialog */}
      <AuthDialog open={authModalOpen} onClose={() => setAuthModalOpen(false)} />

      {/* Pasted TXT Attachment Full Preview Modal */}
      <PastedTextPreviewModal
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
        onCopyToast={showToast}
      />
    </div>
  );
}
