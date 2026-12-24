import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  Download,
  Hand,
  Link2,
  Maximize2,
  MessageSquarePlus,
  Minus,
  MousePointerClick,
  Palette,
  Plug,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent
} from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { AuthDialog } from '../components/AuthDialog';
import { Dialog } from '../components/Dialog';
import { HarnessBridgeDialog } from '../components/HarnessBridgeDialog';
import { MarkdownView } from '../components/MarkdownView';
import { ModelSelector } from '../components/ModelSelector';
import { LatticeLoader } from '../components/ui/LatticeLoader';
import { SlideCommit } from '../components/ui/SlideCommit';
import { useAuth } from '../hooks/useAuth';
import { usePrdStore } from '../hooks/usePrdStore';
import { useToast } from '../hooks/useToast';
import { useWorkspaceMode } from '../hooks/useWorkspaceMode';
import { copyText } from '../lib/clipboard';
import {
  buildDesignPromptForAgent,
  buildFullstackPromptAfterAcc,
  ensureDesignFirstGate
} from '../lib/design-first-gate';
import { formatDateTime, truncate } from '../lib/formatters';
import {
  DESIGN_STYLE_PRESETS,
  buildDesignMarkdown,
  type DesignPresetMeta
} from '../lib/export-builders';
import {
  ARTBOARD_SPECS,
  clampCanvasZoom,
  computeFitCamera,
  computeHarnessFramePositions,
  extractTokensFromCanvas,
  extractUxSummaryFromPrd,
  formatFrameLiveStatus,
  getDefaultArtboardPositions,
  MAX_CANVAS_ZOOM,
  MIN_CANVAS_ZOOM,
  type ArtboardId,
  type ArtboardPosition,
  type ArtboardPositions,
  type CameraState,
  type CanvasBoundingBox
} from '../lib/spatial-canvas';
import {
  createUserCanvasFeedback,
  deleteUserBridgeFrame,
  deleteUserCanvasFeedback,
  fetchUserBridgeFrames,
  requestCanvasDesign,
  revertUserBridgeFrame,
  syncBridgeDesignDoc,
  updateUserCanvasFeedback
} from '../services/api';
import {
  subscribeBridgeDesignDoc,
  subscribeCanvasFeedback,
  subscribeCanvasFrames
} from '../services/firestore';
import type {
  CanvasFeedbackItem,
  DesignStylePreset,
  HarnessCanvasFrame,
  PrdDocument
} from '../types';

type CanvasArtboardKey = ArtboardId | `harness:${string}`;

interface SavedDesignState {
  designMd: string;
  canvasHtml: string;
  presetId: DesignStylePreset | null;
  canvasRevision: string;
  updatedAt: string;
}

interface DesignRouteState {
  initialDirection?: string;
  initialPreset?: DesignStylePreset | null;
}

const VALID_PRESET_IDS: ReadonlySet<string> = new Set(DESIGN_STYLE_PRESETS.map((p) => p.id));

const LIVE_STAGES = [
  'Menyusun token desain & palet…',
  'Merancang tata letak layar Desktop…',
  'Merancang tata letak layar Mobile…',
  'Menyelaraskan alur & catatan UX…'
] as const;

function loadDesignStateFromStorage(prdId: string): SavedDesignState | null {
  try {
    const raw = window.localStorage.getItem(`design-state-${prdId || 'general'}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      const rawPreset = typeof parsed.presetId === 'string' && VALID_PRESET_IDS.has(parsed.presetId)
        ? (parsed.presetId as DesignStylePreset)
        : null;
      return {
        designMd: typeof parsed.designMd === 'string' ? parsed.designMd : '',
        canvasHtml: typeof parsed.canvasHtml === 'string' ? parsed.canvasHtml : '',
        presetId: rawPreset,
        canvasRevision: typeof parsed.canvasRevision === 'string' ? parsed.canvasRevision : '',
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString()
      };
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function saveDesignStateToStorage(prdId: string, state: SavedDesignState): void {
  try {
    window.localStorage.setItem(`design-state-${prdId || 'general'}`, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function DesignWorkspace() {
  const { prdId } = useParams<{ prdId?: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, authReady } = useAuth();
  const { prds, findPrd } = usePrdStore();
  const { showToast } = useToast();
  const { isDeveloperMode } = useWorkspaceMode();

  const routePrdId =
    prdId && prdId !== 'sample' && prdId !== 'general' ? prdId.trim() : null;

  const currentPrd: PrdDocument | null = useMemo(() => {
    if (prdId && prdId !== 'sample') {
      return findPrd(prdId) ?? null;
    }
    if (prdId === 'sample') {
      return null;
    }
    if (prds.length > 0) {
      return prds
        .slice()
        .sort(
          (a, b) =>
            new Date(b.updatedAt || b.createdAt).getTime() -
            new Date(a.updatedAt || a.createdAt).getTime()
        )[0];
    }
    return null;
  }, [prdId, prds, findPrd]);

  const activePrdId = routePrdId || currentPrd?.id || prdId || 'general';
  const livePrdId =
    routePrdId ||
    (currentPrd && !currentPrd.sample && currentPrd.id !== 'sample' && currentPrd.id !== 'general'
      ? currentPrd.id
      : null);
  const hasRealPrd = Boolean(livePrdId);

  // View mode: 'canvas' or 'markdown'
  const [viewMode, setViewMode] = useState<'canvas' | 'markdown'>('canvas');

  // Design state loaded from localStorage or computed
  const [designMd, setDesignMd] = useState('');
  const [canvasHtml, setCanvasHtml] = useState('');
  const [presetId, setPresetId] = useState<DesignStylePreset | null>(null);
  const [canvasRevision, setCanvasRevision] = useState('');
  const [canvasLoading, setCanvasLoading] = useState(false);
  const [canvasError, setCanvasError] = useState<string | null>(null);
  const [copiedGatePromptKey, setCopiedGatePromptKey] = useState<'design' | 'build' | null>(null);

  // Harness Bridge live frames, feedback queue & dialogs
  const isAuthenticatedUser = Boolean(user && !user.isAnonymous);
  const [harnessFrames, setHarnessFrames] = useState<HarnessCanvasFrame[]>([]);
  const [harnessSyncError, setHarnessSyncError] = useState<string | null>(null);
  const [harnessSyncMode, setHarnessSyncMode] = useState<'live' | 'rest' | null>(null);
  const [refreshingFrames, setRefreshingFrames] = useState(false);
  const [harnessAnimMap, setHarnessAnimMap] = useState<
    Record<string, 'entering' | 'updating' | 'updating-alt'>
  >({});
  const [canvasPulse, setCanvasPulse] = useState<'updating' | 'updating-alt' | null>(null);
  const prevHarnessSigRef = useRef<Map<string, string>>(new Map());
  const harnessAnimTimersRef = useRef<Map<string, number>>(new Map());
  const activeLivePrdIdRef = useRef<string | null>(null);
  const prevCanvasHtmlSigRef = useRef<string>('');
  const canvasPulseTimerRef = useRef<number | null>(null);
  const [harnessPositions, setHarnessPositions] = useState<Record<string, ArtboardPosition>>({});
  const [harnessInteractive, setHarnessInteractive] = useState<Record<string, boolean>>({});
  const [harnessDialogOpen, setHarnessDialogOpen] = useState(() => {
    try {
      return isDeveloperMode && new URLSearchParams(location.search).get('harness') === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (isDeveloperMode && params.get('harness') === '1') {
      setHarnessDialogOpen(true);
    } else if (!isDeveloperMode && harnessDialogOpen) {
      setHarnessDialogOpen(false);
    }
  }, [location.search, isDeveloperMode]);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [syncResetOpen, setSyncResetOpen] = useState(false);
  const [canvasFeedback, setCanvasFeedback] = useState<CanvasFeedbackItem[]>([]);
  const [feedbackPanelOpen, setFeedbackPanelOpen] = useState(false);
  const [feedbackTargetFrame, setFeedbackTargetFrame] = useState<{
    frameId: string;
    label: string;
  } | null>(null);
  const [feedbackDraft, setFeedbackDraft] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [busyFeedbackId, setBusyFeedbackId] = useState<string | null>(null);
  const [revertingFrameId, setRevertingFrameId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Connection selector popup state
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [styleMenuOpen, setStyleMenuOpen] = useState(false);
  const [selectorPos, setSelectorPos] = useState<{ top: number; left: number }>({ top: 68, left: 16 });
  const [exportPos, setExportPos] = useState<{ top: number; right: number }>({ top: 68, right: 16 });
  const [stylePos, setStylePos] = useState<{ bottom: number; left: number }>({ bottom: 84, left: 16 });

  const selectorBtnRef = useRef<HTMLButtonElement | null>(null);
  const exportBtnRef = useRef<HTMLButtonElement | null>(null);
  const styleBtnRef = useRef<HTMLButtonElement | null>(null);

  // Canvas interaction states
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [positions, setPositions] = useState<ArtboardPositions>(getDefaultArtboardPositions);
  const [camera, setCamera] = useState<CameraState>({ x: 40, y: 90, zoom: 0.5 });
  const [topArtboardId, setTopArtboardId] = useState<CanvasArtboardKey>('desktop');
  const [isPanning, setIsPanning] = useState(false);
  const [draggingId, setDraggingId] = useState<CanvasArtboardKey | null>(null);
  const [interactiveFrames, setInteractiveFrames] = useState<Record<'desktop' | 'mobile', boolean>>({
    desktop: false,
    mobile: false
  });

  const [stageIdx, setStageIdx] = useState(0);
  const [revealedCount, setRevealedCount] = useState(4);
  const prevLoadingRef = useRef(false);

  const panStartRef = useRef<{ pointerId: number; clientX: number; clientY: number; camX: number; camY: number } | null>(null);
  const dragStartRef = useRef<{
    id: CanvasArtboardKey;
    pointerId: number;
    clientX: number;
    clientY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const pinchRef = useRef<{
    dist: number;
    midX: number;
    midY: number;
    camX: number;
    camY: number;
    zoom: number;
  } | null>(null);
  const activeTouchIdsRef = useRef<Set<number>>(new Set());
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  const positionsRef = useRef(positions);
  positionsRef.current = positions;
  const harnessFramesRef = useRef(harnessFrames);
  harnessFramesRef.current = harnessFrames;
  const harnessPositionsRef = useRef(harnessPositions);
  harnessPositionsRef.current = harnessPositions;
  const manualHarnessPositionsRef = useRef<Set<string>>(new Set());
  const lastSyncedDesignMdRef = useRef<string>('');
  const designMdRef = useRef(designMd);
  designMdRef.current = designMd;
  const canvasHtmlRef = useRef(canvasHtml);
  canvasHtmlRef.current = canvasHtml;
  const canvasRevisionRef = useRef(canvasRevision);
  canvasRevisionRef.current = canvasRevision;
  const presetIdRef = useRef(presetId);
  presetIdRef.current = presetId;

  // Load design state whenever activePrdId, connected PRD, or incoming studio direction changes
  useEffect(() => {
    const incoming = (location.state as DesignRouteState | null) ?? null;
    if (incoming && (incoming.initialDirection || incoming.initialPreset !== undefined)) {
      const nextPreset = incoming.initialPreset ?? null;
      const nextDirection = incoming.initialDirection?.trim() || '';
      setPresetId(nextPreset);
      setCanvasRevision(nextDirection);
      if (currentPrd) {
        setDesignMd(
          buildDesignMarkdown(
            currentPrd,
            currentPrd.sections,
            currentPrd.currentVersion || 1,
            nextPreset,
            nextDirection
          )
        );
      } else {
        setDesignMd(
          ensureDesignFirstGate(
            `# DESIGN.md\n\n> Arah visual: ${nextDirection || 'Ditentukan dari deskripsi produk.'}\n`,
            { prdId: activePrdId || null }
          )
        );
      }
      setCanvasHtml('');
      navigate(location.pathname, { replace: true, state: null });
      return;
    }

    const saved = loadDesignStateFromStorage(activePrdId);
    if (saved) {
      setDesignMd(saved.designMd);
      setCanvasHtml(saved.canvasHtml);
      setPresetId(saved.presetId);
      setCanvasRevision(saved.canvasRevision);
    } else if (currentPrd) {
      const generatedMd = buildDesignMarkdown(
        currentPrd,
        currentPrd.sections,
        currentPrd.currentVersion || 1,
        presetIdRef.current,
        ''
      );
      setDesignMd(generatedMd);
      setCanvasHtml('');
      setCanvasRevision('');
    } else {
      setDesignMd(
        ensureDesignFirstGate('# DESIGN.md\n\n> Pilih PRD atau mulai buat ide produk baru.\n', {
          prdId: activePrdId || null
        })
      );
    }
  }, [activePrdId, currentPrd, location.pathname, location.state, navigate]);

  const selectedPresetMeta: DesignPresetMeta | null = useMemo(
    () => (presetId ? DESIGN_STYLE_PRESETS.find((item) => item.id === presetId) ?? null : null),
    [presetId]
  );

  const activePresetMeta: DesignPresetMeta = useMemo(
    () => selectedPresetMeta ?? DESIGN_STYLE_PRESETS[2],
    [selectedPresetMeta]
  );

  const tokens = useMemo(
    () => extractTokensFromCanvas(canvasHtml, activePresetMeta, designMd),
    [canvasHtml, activePresetMeta, designMd]
  );

  const dummyPrd: PrdDocument = useMemo(() => currentPrd || {
    id: 'general',
    title: 'Aplikasi Web Modern',
    projectType: 'web-crud',
    idea: '',
    answers: {},
    skipped: {},
    sections: [],
    currentVersion: 1,
    versions: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }, [currentPrd]);

  const uxSummary = useMemo(
    () => extractUxSummaryFromPrd(dummyPrd, dummyPrd.sections, canvasRevision || ''),
    [dummyPrd, canvasRevision]
  );

  const fitCanvas = useCallback((customPositions?: ArtboardPositions) => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const h = typeof window !== 'undefined' ? window.innerHeight : 800;
    const extraBoxes: CanvasBoundingBox[] = [];
    let cursorX = 0;
    for (const frame of harnessFramesRef.current) {
      const pos = harnessPositionsRef.current[frame.frameId] ?? { x: cursorX, y: 920 };
      extraBoxes.push({ x: pos.x, y: pos.y, width: frame.width, height: frame.height });
      cursorX = Math.max(cursorX, pos.x + frame.width + 70);
    }
    setCamera(computeFitCamera(customPositions ?? positionsRef.current, w, h, extraBoxes));
  }, []);

  useEffect(() => {
    const defaults = getDefaultArtboardPositions();
    setPositions(defaults);
    setHarnessPositions({});
    manualHarnessPositionsRef.current.clear();
    lastSyncedDesignMdRef.current = '';
    fitCanvas(defaults);
  }, [activePrdId, fitCanvas]);

  // Keep relative "baru saja" freshness label accurate
  useEffect(() => {
    if (harnessFrames.length === 0) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15_000);
    return () => {
      window.clearInterval(timer);
    };
  }, [harnessFrames.length]);

  // Pulse built-in desktop & mobile frames when generated canvas HTML is added or updated
  useEffect(() => {
    const nextSig = canvasHtml ? `${canvasHtml.length}:${canvasHtml.slice(0, 64)}:${canvasHtml.slice(-64)}` : '';
    const prevSig = prevCanvasHtmlSigRef.current;
    prevCanvasHtmlSigRef.current = nextSig;
    if (!nextSig || nextSig === prevSig) return;

    setCanvasPulse((curr) => (curr === 'updating' ? 'updating-alt' : 'updating'));
    if (canvasPulseTimerRef.current !== null) {
      window.clearTimeout(canvasPulseTimerRef.current);
    }
    canvasPulseTimerRef.current = window.setTimeout(() => {
      setCanvasPulse(null);
      canvasPulseTimerRef.current = null;
    }, 560);
  }, [canvasHtml]);

  useEffect(() => {
    const timersRef = harnessAnimTimersRef.current;
    return () => {
      for (const timer of timersRef.values()) {
        window.clearTimeout(timer);
      }
      timersRef.clear();
      if (canvasPulseTimerRef.current !== null) {
        window.clearTimeout(canvasPulseTimerRef.current);
      }
    };
  }, []);

  const applyHarnessFrames = useCallback((frames: HarnessCanvasFrame[]) => {
    const prevSigs = prevHarnessSigRef.current;
    const nextSigs = new Map<string, string>();
    const changed: Array<{ frameId: string; mode: 'entering' | 'updating' }> = [];

    for (const frame of frames) {
      const sig = `${frame.version ?? 0}|${frame.updatedAt || ''}|${frame.width}x${frame.height}|${frame.html.length}`;
      nextSigs.set(frame.frameId, sig);
      const prevSig = prevSigs.get(frame.frameId);
      if (prevSig === undefined) {
        changed.push({ frameId: frame.frameId, mode: 'entering' });
      } else if (prevSig !== sig) {
        changed.push({ frameId: frame.frameId, mode: 'updating' });
      }
    }
    prevHarnessSigRef.current = nextSigs;

    if (changed.length > 0) {
      setHarnessAnimMap((curr) => {
        const next = { ...curr };
        for (const item of changed) {
          if (item.mode === 'entering') {
            next[item.frameId] = 'entering';
          } else {
            next[item.frameId] =
              curr[item.frameId] === 'updating' ? 'updating-alt' : 'updating';
          }
        }
        return next;
      });

      for (const item of changed) {
        const existingTimer = harnessAnimTimersRef.current.get(item.frameId);
        if (existingTimer !== undefined) {
          window.clearTimeout(existingTimer);
        }
        const timer = window.setTimeout(() => {
          harnessAnimTimersRef.current.delete(item.frameId);
          setHarnessAnimMap((curr) => {
            if (!(item.frameId in curr)) return curr;
            const copy = { ...curr };
            delete copy[item.frameId];
            return copy;
          });
        }, 560);
        harnessAnimTimersRef.current.set(item.frameId, timer);
      }
    }

    setHarnessFrames(frames);
    setHarnessPositions((prev) =>
      computeHarnessFramePositions(frames, prev, manualHarnessPositionsRef.current)
    );
  }, []);

  const handleRefreshHarnessFrames = useCallback(async () => {
    if (!authReady || !isAuthenticatedUser || !livePrdId) {
      setAuthDialogOpen(true);
      return;
    }
    const targetPrdId = livePrdId;
    setRefreshingFrames(true);
    try {
      const data = await fetchUserBridgeFrames(targetPrdId);
      if (activeLivePrdIdRef.current !== targetPrdId) return;
      applyHarnessFrames(data.frames);
      setHarnessSyncMode('rest');
      setHarnessSyncError(null);
      showToast(
        data.frames.length > 0
          ? `${data.frames.length} frame live diperbarui.`
          : 'Belum ada frame live untuk proyek ini.'
      );
    } catch (err) {
      if (activeLivePrdIdRef.current !== targetPrdId) return;
      const msg = err instanceof Error ? err.message : 'Gagal memuat ulang frame dari server.';
      setHarnessSyncError(`Gagal memuat frame live: ${msg}`);
      showToast(msg);
    } finally {
      if (activeLivePrdIdRef.current === targetPrdId) {
        setRefreshingFrames(false);
      }
    }
  }, [applyHarnessFrames, authReady, isAuthenticatedUser, livePrdId, showToast]);

  // Real-time Firestore onSnapshot for external Harness frames, feedback queue, and reverse DESIGN.md sync
  useEffect(() => {
    if (!authReady || !isAuthenticatedUser || !livePrdId) {
      activeLivePrdIdRef.current = null;
      setHarnessFrames([]);
      setHarnessAnimMap({});
      setHarnessSyncError(null);
      setHarnessSyncMode(null);
      prevHarnessSigRef.current = new Map();
      setCanvasFeedback([]);
      return;
    }

    const prdKey = livePrdId;
    activeLivePrdIdRef.current = prdKey;
    let cancelled = false;
    prevHarnessSigRef.current = new Map();
    setHarnessAnimMap({});
    setHarnessSyncError(null);
    setHarnessSyncMode(null);

    const loadFramesViaRestFallback = async (reasonMessage: string) => {
      try {
        const fallback = await fetchUserBridgeFrames(prdKey);
        if (cancelled || activeLivePrdIdRef.current !== prdKey) return;
        applyHarnessFrames(fallback.frames);
        setHarnessSyncMode('rest');
        setHarnessSyncError(
          `Sinkronisasi real-time terkendala (${reasonMessage}). Frame ditampilkan via REST fallback — klik Refresh Frame untuk update.`
        );
      } catch (restErr) {
        if (cancelled || activeLivePrdIdRef.current !== prdKey) return;
        const restMsg =
          restErr instanceof Error ? restErr.message : 'REST fallback gagal memuat frame.';
        setHarnessSyncMode(null);
        setHarnessSyncError(`Gagal memuat frame live (${reasonMessage}). ${restMsg}`);
      }
    };

    const unsubFrames = subscribeCanvasFrames(
      prdKey,
      (frames) => {
        if (cancelled || activeLivePrdIdRef.current !== prdKey) return;
        applyHarnessFrames(frames);
        setHarnessSyncMode('live');
        setHarnessSyncError(null);
      },
      (err) => {
        if (cancelled || activeLivePrdIdRef.current !== prdKey) return;
        const msg = err.message || 'Gagal sinkronisasi live frame.';
        console.warn('[Harness Live Sync]', msg);
        setHarnessSyncError(
          `Sinkronisasi real-time terkendala (${msg}). Mencoba memuat frame via server...`
        );
        void loadFramesViaRestFallback(msg);
      }
    );

    const unsubFeedback = subscribeCanvasFeedback(
      prdKey,
      (items) => {
        if (cancelled || activeLivePrdIdRef.current !== prdKey) return;
        setCanvasFeedback(items);
      },
      (err) => {
        console.warn('[Harness Feedback Sync]', err.message);
      }
    );

    const unsubDesign = subscribeBridgeDesignDoc(
      prdKey,
      (state) => {
        if (cancelled || activeLivePrdIdRef.current !== prdKey) return;
        if (!state || !state.designMarkdown) return;
        const incomingMd = state.designMarkdown.trim();
        const currentTrimmed = designMdRef.current.trim();
        if (incomingMd === currentTrimmed) {
          lastSyncedDesignMdRef.current = incomingMd;
          return;
        }
        if (state.updatedBy === 'agent' || incomingMd !== lastSyncedDesignMdRef.current) {
          lastSyncedDesignMdRef.current = incomingMd;
          setDesignMd(incomingMd);
          saveDesignStateToStorage(prdKey, {
            designMd: incomingMd,
            canvasHtml: canvasHtmlRef.current,
            presetId: presetIdRef.current,
            canvasRevision: canvasRevisionRef.current,
            updatedAt: state.updatedAt
          });
          if (state.updatedBy === 'agent') {
            showToast('DESIGN.md diperbarui oleh agent.');
          }
        }
      },
      (err) => {
        console.warn('[Harness DESIGN.md Sync]', err.message);
      }
    );

    return () => {
      cancelled = true;
      unsubFrames();
      unsubFeedback();
      unsubDesign();
    };
  }, [applyHarnessFrames, authReady, isAuthenticatedUser, livePrdId, showToast]);

  // Sync active DESIGN.md to Bridge metadata for external agents
  useEffect(() => {
    if (!authReady || !isAuthenticatedUser || !livePrdId) return;
    const trimmed = designMd.trim();
    if (!trimmed || trimmed === lastSyncedDesignMdRef.current) return;

    const timer = window.setTimeout(() => {
      lastSyncedDesignMdRef.current = trimmed;
      void syncBridgeDesignDoc(livePrdId, trimmed).catch(() => {
        // Non-critical background sync
      });
    }, 800);

    return () => {
      window.clearTimeout(timer);
    };
  }, [authReady, isAuthenticatedUser, livePrdId, designMd]);

  // Lock body scroll
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Anchor popovers cleanly to viewport & allow Escape to close
  useEffect(() => {
    if (!selectorOpen && !exportMenuOpen && !styleMenuOpen) return;

    const syncPopoverPositions = () => {
      if (selectorOpen && selectorBtnRef.current) {
        const rect = selectorBtnRef.current.getBoundingClientRect();
        const maxLeft = Math.max(12, window.innerWidth - 332);
        setSelectorPos({
          top: rect.bottom + 8,
          left: Math.max(12, Math.min(rect.left, maxLeft))
        });
      }
      if (exportMenuOpen && exportBtnRef.current) {
        const rect = exportBtnRef.current.getBoundingClientRect();
        setExportPos({
          top: rect.bottom + 8,
          right: Math.max(12, window.innerWidth - rect.right)
        });
      }
      if (styleMenuOpen && styleBtnRef.current) {
        const rect = styleBtnRef.current.getBoundingClientRect();
        setStylePos({
          bottom: window.innerHeight - rect.top + 10,
          left: Math.max(12, Math.min(rect.left, window.innerWidth - 248))
        });
      }
    };

    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setSelectorOpen(false);
        setExportMenuOpen(false);
        setStyleMenuOpen(false);
      }
    };

    syncPopoverPositions();
    window.addEventListener('resize', syncPopoverPositions);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('resize', syncPopoverPositions);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [selectorOpen, exportMenuOpen, styleMenuOpen]);

  // Staged progress during generate
  useEffect(() => {
    if (canvasLoading && !prevLoadingRef.current) {
      setStageIdx(0);
      setRevealedCount(1);
    }

    let stepTimer: number | undefined;
    let revealTimer: number | undefined;

    if (canvasLoading) {
      stepTimer = window.setInterval(() => {
        setStageIdx((prev) => (prev + 1) % LIVE_STAGES.length);
      }, 1600);
      revealTimer = window.setInterval(() => {
        setRevealedCount((prev) => (prev < 4 ? prev + 1 : 4));
      }, 800);
    } else if (prevLoadingRef.current && !canvasLoading) {
      setRevealedCount(1);
      const t1 = window.setTimeout(() => setRevealedCount(2), 100);
      const t2 = window.setTimeout(() => setRevealedCount(3), 200);
      const t3 = window.setTimeout(() => setRevealedCount(4), 300);
      prevLoadingRef.current = canvasLoading;
      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
        window.clearTimeout(t3);
      };
    }

    prevLoadingRef.current = canvasLoading;
    return () => {
      if (stepTimer) window.clearInterval(stepTimer);
      if (revealTimer) window.clearInterval(revealTimer);
    };
  }, [canvasLoading]);

  // Mouse wheel zoom + native 2-finger pinch-to-zoom & 1-finger touch pan lock
  useEffect(() => {
    if (viewMode !== 'canvas') return;
    const el = viewportRef.current;
    if (!el) return;

    const handleWheel = (event: WheelEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && target.closest('.design-toolbar, .spatial-popover, .design-markdown-panel')) {
        return;
      }
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const anchorX = event.clientX - rect.left;
      const anchorY = event.clientY - rect.top;

      setCamera((prev) => {
        const delta = -event.deltaY;
        const factor = Math.exp(delta * 0.0016);
        const nextZoom = clampCanvasZoom(prev.zoom * factor);
        const scale = nextZoom / prev.zoom;
        return {
          x: anchorX - (anchorX - prev.x) * scale,
          y: anchorY - (anchorY - prev.y) * scale,
          zoom: nextZoom
        };
      });
    };

    const startPinch = (t0: Touch, t1: Touch) => {
      const rect = el.getBoundingClientRect();
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY) || 1;
      const midX = (t0.clientX + t1.clientX) / 2 - rect.left;
      const midY = (t0.clientY + t1.clientY) / 2 - rect.top;

      panStartRef.current = null;
      dragStartRef.current = null;
      setIsPanning(false);
      setDraggingId(null);

      pinchRef.current = {
        dist,
        midX,
        midY,
        camX: cameraRef.current.x,
        camY: cameraRef.current.y,
        zoom: cameraRef.current.zoom
      };
    };

    const handleTouchStart = (event: TouchEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && target.closest('.design-toolbar, .spatial-popover, .design-markdown-panel')) {
        return;
      }
      if (event.touches.length === 2) {
        event.preventDefault();
        startPinch(event.touches[0], event.touches[1]);
      }
    };

    const handleTouchMove = (event: TouchEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && target.closest('.design-toolbar, .spatial-popover, .design-markdown-panel')) {
        return;
      }
      if (event.touches.length === 2) {
        event.preventDefault();
        const t0 = event.touches[0];
        const t1 = event.touches[1];
        if (!pinchRef.current) {
          startPinch(t0, t1);
          return;
        }
        const rect = el.getBoundingClientRect();
        const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY) || 1;
        const midX = (t0.clientX + t1.clientX) / 2 - rect.left;
        const midY = (t0.clientY + t1.clientY) / 2 - rect.top;

        const base = pinchRef.current;
        const nextZoom = clampCanvasZoom(base.zoom * (dist / base.dist));
        const scale = nextZoom / base.zoom;

        setCamera({
          x: midX - (base.midX - base.camX) * scale,
          y: midY - (base.midY - base.camY) * scale,
          zoom: nextZoom
        });
      } else if (event.touches.length === 1 && (panStartRef.current || dragStartRef.current)) {
        event.preventDefault();
      }
    };

    const handleTouchEnd = (event: TouchEvent) => {
      if (event.touches.length === 0) {
        activeTouchIdsRef.current.clear();
      }
      if (event.touches.length < 2 && pinchRef.current) {
        pinchRef.current = null;
        panStartRef.current = null;
        setIsPanning(false);
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    el.addEventListener('touchstart', handleTouchStart, { passive: false });
    el.addEventListener('touchmove', handleTouchMove, { passive: false });
    el.addEventListener('touchend', handleTouchEnd, { passive: false });
    el.addEventListener('touchcancel', handleTouchEnd, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('touchend', handleTouchEnd);
      el.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [viewMode]);

  const zoomAtCenter = (targetZoom: number) => {
    const el = viewportRef.current;
    const rect = el?.getBoundingClientRect();
    const cx = rect ? rect.width / 2 : 640;
    const cy = rect ? rect.height / 2 : 400;

    setCamera((prev) => {
      const nextZoom = clampCanvasZoom(targetZoom);
      const scale = nextZoom / prev.zoom;
      return {
        x: cx - (cx - prev.x) * scale,
        y: cy - (cy - prev.y) * scale,
        zoom: nextZoom
      };
    });
  };

  const handleViewportPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') {
      activeTouchIdsRef.current.add(event.pointerId);
      if (activeTouchIdsRef.current.size >= 2) {
        panStartRef.current = null;
        dragStartRef.current = null;
        setIsPanning(false);
        setDraggingId(null);
        return;
      }
    }
    if (pinchRef.current) return;
    const target = event.target as HTMLElement | null;
    if (
      target &&
      target.closest('.design-toolbar, .spatial-popover, .spatial-frame__head, button, input, a')
    ) {
      return;
    }

    setExportMenuOpen(false);
    setStyleMenuOpen(false);
    setSelectorOpen(false);

    if (event.pointerType === 'mouse' && event.button !== 0 && event.button !== 1) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    panStartRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      camX: cameraRef.current.x,
      camY: cameraRef.current.y
    };
    setIsPanning(true);
  };

  const handleViewportPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (pinchRef.current || (event.pointerType === 'touch' && activeTouchIdsRef.current.size >= 2)) {
      return;
    }

    if (dragStartRef.current && dragStartRef.current.pointerId === event.pointerId) {
      const drag = dragStartRef.current;
      const dx = (event.clientX - drag.clientX) / cameraRef.current.zoom;
      const dy = (event.clientY - drag.clientY) / cameraRef.current.zoom;
      const nextPos = {
        x: Math.round(drag.origX + dx),
        y: Math.round(drag.origY + dy)
      };
      if (drag.id.startsWith('harness:')) {
        const frameId = drag.id.slice('harness:'.length);
        manualHarnessPositionsRef.current.add(frameId);
        setHarnessPositions((prev) => ({
          ...prev,
          [frameId]: nextPos
        }));
      } else {
        const baseId = drag.id as ArtboardId;
        setPositions((prev) => ({
          ...prev,
          [baseId]: nextPos
        }));
      }
      return;
    }

    if (panStartRef.current && panStartRef.current.pointerId === event.pointerId) {
      const pan = panStartRef.current;
      const dx = event.clientX - pan.clientX;
      const dy = event.clientY - pan.clientY;
      setCamera((prev) => ({
        ...prev,
        x: pan.camX + dx,
        y: pan.camY + dy
      }));
    }
  };

  const handleViewportPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') {
      activeTouchIdsRef.current.delete(event.pointerId);
    }
    if (dragStartRef.current && dragStartRef.current.pointerId === event.pointerId) {
      dragStartRef.current = null;
      setDraggingId(null);
    }
    if (panStartRef.current && panStartRef.current.pointerId === event.pointerId) {
      panStartRef.current = null;
      setIsPanning(false);
    }
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  const handleArtboardHeaderPointerDown = (
    id: CanvasArtboardKey,
    event: ReactPointerEvent<HTMLDivElement>
  ) => {
    const target = event.target as HTMLElement | null;
    if (target && target.closest('button')) return;
    if (pinchRef.current || (event.pointerType === 'touch' && activeTouchIdsRef.current.size >= 1)) {
      if (event.pointerType === 'touch') {
        activeTouchIdsRef.current.add(event.pointerId);
        if (activeTouchIdsRef.current.size >= 2) return;
      }
    }

    event.stopPropagation();
    setTopArtboardId(id);
    setExportMenuOpen(false);
    setStyleMenuOpen(false);
    setSelectorOpen(false);

    const pos = id.startsWith('harness:')
      ? harnessPositionsRef.current[id.slice('harness:'.length)] ?? { x: 0, y: 920 }
      : positionsRef.current[id as ArtboardId];

    dragStartRef.current = {
      id,
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      origX: pos.x,
      origY: pos.y
    };
    setDraggingId(id);
    viewportRef.current?.setPointerCapture(event.pointerId);
  };

  // Generate or update canvas design via AI
  const handleGenerateDesign = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (canvasLoading) return;

    setCanvasLoading(true);
    setCanvasError(null);

    const title = dummyPrd.title;
    const projectType = dummyPrd.projectType;
    const sections = dummyPrd.sections;
    const instruction = canvasRevision.trim();

    try {
      const activeSlotId = localStorage.getItem('promptin_active_model_slot') || undefined;
      const res = await requestCanvasDesign({
        title,
        projectType,
        sections,
        presetId,
        instruction,
        slotId: activeSlotId
      });

      const nextHtml = res?.html || '';
      const nextMd = res?.designMarkdown || buildDesignMarkdown(dummyPrd, sections, dummyPrd.currentVersion || 1, presetId, instruction);

      setCanvasHtml(nextHtml);
      setDesignMd(nextMd);

      saveDesignStateToStorage(activePrdId, {
        designMd: nextMd,
        canvasHtml: nextHtml,
        presetId,
        canvasRevision,
        updatedAt: new Date().toISOString()
      });

      showToast('Desain & Live Canvas berhasil dirender.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal merender desain canvas.';
      setCanvasError(msg);
      showToast(msg);
    } finally {
      setCanvasLoading(false);
    }
  };

  const handleSyncFromPrd = () => {
    if (!currentPrd) {
      showToast('Belum ada PRD yang terhubung.');
      return;
    }
    const freshMd = buildDesignMarkdown(currentPrd, currentPrd.sections, currentPrd.currentVersion || 1, presetId, '');
    setDesignMd(freshMd);
    saveDesignStateToStorage(activePrdId, {
      designMd: freshMd,
      canvasHtml,
      presetId,
      canvasRevision,
      updatedAt: new Date().toISOString()
    });
    showToast('DESIGN.md disinkronkan ulang dari PRD.');
  };

  const displayDesignMd = useMemo(
    () =>
      ensureDesignFirstGate(
        designMd || `# DESIGN.md · ${dummyPrd.title}\n\nBelum ada konten DESIGN.md yang dihasilkan.`,
        {
          title: dummyPrd.title,
          prdId: livePrdId
        }
      ),
    [designMd, dummyPrd.title, livePrdId]
  );

  const handleCopyDesignMd = () => {
    copyText(displayDesignMd)
      .then(() => showToast('DESIGN.md disalin ke papan klip.'))
      .catch(() => showToast('Gagal menyalin DESIGN.md.'));
  };

  const handleDownloadDesignMd = () => {
    const blob = new Blob([displayDesignMd], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'DESIGN.md';
    a.click();
    URL.revokeObjectURL(url);
    showToast('DESIGN.md diunduh.');
  };

  const handleCopyGatePrompt = (mode: 'design' | 'build') => {
    const text =
      mode === 'design'
        ? buildDesignPromptForAgent({
            title: dummyPrd.title,
            prdId: livePrdId,
            hasRealPrd
          })
        : buildFullstackPromptAfterAcc({
            title: dummyPrd.title,
            prdId: livePrdId,
            hasRealPrd
          });
    copyText(text)
      .then(() => {
        setCopiedGatePromptKey(mode);
        showToast(
          mode === 'design' ? 'Prompt Desain Tersalin.' : 'Prompt lanjut build tersalin.'
        );
        window.setTimeout(() => {
          setCopiedGatePromptKey((curr) => (curr === mode ? null : curr));
        }, 1800);
      })
      .catch(() => showToast('Gagal menyalin prompt otomatis.'));
  };

  const handleCopyHtml = () => {
    if (!canvasHtml) return;
    copyText(canvasHtml)
      .then(() => showToast('HTML Canvas disalin ke papan klip.'))
      .catch(() => showToast('Gagal menyalin HTML.'));
  };

  const handleDownloadHtml = () => {
    if (!canvasHtml) return;
    const blob = new Blob([canvasHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'index.html';
    a.click();
    URL.revokeObjectURL(url);
    showToast('HTML Canvas diunduh.');
  };

  const openFeedbackModalForFrame = (frameId?: string, label?: string) => {
    if (!isAuthenticatedUser) {
      setAuthDialogOpen(true);
      return;
    }
    if (!livePrdId) {
      showToast('Simpan atau pilih PRD terlebih dahulu untuk mengirim catatan revisi.');
      return;
    }
    setFeedbackTargetFrame(frameId ? { frameId, label: label || frameId } : null);
    setFeedbackPanelOpen(true);
  };

  const handleCreateFeedback = async (message: string, frameId?: string | null) => {
    const cleanMsg = message.trim();
    if (!cleanMsg) {
      showToast('Tulis catatan revisi terlebih dahulu.');
      return false;
    }
    if (!isAuthenticatedUser) {
      setAuthDialogOpen(true);
      return false;
    }
    if (!livePrdId) {
      showToast('Simpan atau pilih PRD terlebih dahulu.');
      return false;
    }
    setSubmittingFeedback(true);
    try {
      await createUserCanvasFeedback(livePrdId, {
        message: cleanMsg,
        ...(frameId ? { frameId } : {})
      });
      showToast('Catatan revisi dikirim ke antrean Harness.');
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengirim catatan revisi.');
      return false;
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const handleToggleFeedbackStatus = async (item: CanvasFeedbackItem) => {
    if (!livePrdId || busyFeedbackId) return;
    const nextStatus = item.status === 'resolved' ? 'open' : 'resolved';
    setBusyFeedbackId(item.id);
    try {
      await updateUserCanvasFeedback(livePrdId, item.id, nextStatus);
      showToast(
        nextStatus === 'resolved'
          ? 'Catatan revisi ditandai selesai.'
          : 'Catatan revisi dibuka kembali.'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui status catatan.');
    } finally {
      setBusyFeedbackId(null);
    }
  };

  const handleDeleteFeedback = async (feedbackId: string) => {
    if (!livePrdId || busyFeedbackId) return;
    setBusyFeedbackId(feedbackId);
    try {
      await deleteUserCanvasFeedback(livePrdId, feedbackId);
      showToast('Catatan revisi dihapus.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus catatan.');
    } finally {
      setBusyFeedbackId(null);
    }
  };

  const handleRevertHarnessFrame = async (frame: HarnessCanvasFrame) => {
    if (!livePrdId || revertingFrameId) return;
    setRevertingFrameId(frame.frameId);
    try {
      await revertUserBridgeFrame(livePrdId, frame.frameId);
      showToast(`Frame "${frame.label}" dikembalikan ke versi sebelumnya.`);
      if (harnessSyncMode === 'rest') {
        void handleRefreshHarnessFrames();
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengembalikan versi frame.');
    } finally {
      setRevertingFrameId(null);
    }
  };

  const harnessFeedbackMode = harnessFrames.length > 0 && isAuthenticatedUser && hasRealPrd;
  const openFeedbackCount = useMemo(
    () => canvasFeedback.filter((item) => item.status === 'open').length,
    [canvasFeedback]
  );

  const handleBottomFormSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (harnessFeedbackMode) {
      if (submittingFeedback) return;
      const ok = await handleCreateFeedback(canvasRevision, null);
      if (ok) {
        setCanvasRevision('');
      }
      return;
    }
    await handleGenerateDesign(e);
  };

  const zoomPct = Math.round(camera.zoom * 100);
  const gridSpacing = 24 * camera.zoom;
  const isInteracting = isPanning || draggingId !== null;
  const frameVisibility = (idx: number) => idx < revealedCount;

  return (
    <div className="fixed inset-0 z-[60] h-[100dvh] design-workspace-root flex flex-col bg-[#fcfbf9] text-[#171717] overflow-hidden overflow-x-clip overscroll-none select-none">
      {/* Top Header Bar: 2 neat rows on mobile (< md), single aligned row on desktop (>= md) */}
      <header className="design-toolbar design-toolbar--top flex flex-col gap-2 px-3 py-2.5 md:flex-row md:items-center md:justify-between md:gap-3 md:px-5 lg:px-6 md:py-0 md:h-14 border-b border-[#e5e5e5] bg-[#fcfbf9]/95 backdrop-blur-md z-30">
        {/* Mobile Row 1: Kembali (left) + Ekspor (right). Dissolves on md+ */}
        <div className="flex items-center justify-between gap-2 md:contents">
          <button
            type="button"
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 sm:px-3.5 rounded-full border border-[#e5e5e5] bg-white text-xs font-medium text-[#171717] hover:border-[#171717] transition shrink-0 whitespace-nowrap md:order-1"
            onClick={() => {
              if (currentPrd && currentPrd.id !== 'sample') {
                navigate(`/editor?id=${currentPrd.id}`);
              } else {
                navigate('/buat');
              }
            }}
            aria-label="Kembali ke PRD"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span className="hidden lg:inline">Kembali ke PRD</span>
            <span className="lg:hidden">Kembali</span>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 md:order-5">
            {!canvasHtml ? (
              <button
                type="button"
                className="hidden md:inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full bg-[#171717] text-white text-xs font-medium hover:bg-[#4338ca] transition disabled:opacity-50 whitespace-nowrap shrink-0"
                disabled={canvasLoading}
                onClick={() => handleGenerateDesign()}
              >
                <Sparkles size={13} aria-hidden="true" />
                <span className="hidden xl:inline">Bangun Desain dari PRD</span>
                <span className="xl:hidden">Bangun Desain</span>
              </button>
            ) : null}

            {isAuthenticatedUser && livePrdId ? (
              <button
                type="button"
                className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 sm:px-3 rounded-full border border-[#e5e5e5] bg-white text-xs font-medium text-[#171717] hover:border-[#4338ca] transition whitespace-nowrap shrink-0 disabled:opacity-55"
                disabled={refreshingFrames}
                onClick={() => void handleRefreshHarnessFrames()}
                title="Refresh Frame"
                aria-label="Refresh Frame"
              >
                <RefreshCw
                  size={13}
                  className={`text-[#4338ca] shrink-0${refreshingFrames ? ' animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span className="hidden lg:inline">Refresh Frame</span>
              </button>
            ) : null}

            {isDeveloperMode ? (
              <button
                type="button"
                className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 sm:px-3.5 rounded-full border border-[#e5e5e5] bg-white text-xs font-medium text-[#171717] hover:border-[#4338ca] transition whitespace-nowrap shrink-0 mode-inline-reveal"
                onClick={() => {
                  setExportMenuOpen(false);
                  setStyleMenuOpen(false);
                  setSelectorOpen(false);
                  setHarnessDialogOpen(true);
                }}
                aria-label="Hubungkan Harness"
              >
                <Plug size={13} className="text-[#4338ca] shrink-0" aria-hidden="true" />
                <span>Harness</span>
                {harnessFrames.length > 0 ? (
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      harnessSyncMode === 'rest' ? 'bg-[#d97706]' : 'bg-[#15803d]'
                    }`}
                    aria-label={`${harnessFrames.length} frame live`}
                  />
                ) : null}
              </button>
            ) : null}

            <div className="relative shrink-0">
              <button
                ref={exportBtnRef}
                type="button"
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 sm:px-3.5 rounded-full border border-[#e5e5e5] bg-white text-xs font-medium text-[#171717] hover:border-[#171717] transition whitespace-nowrap shrink-0"
                onClick={() => {
                  setExportMenuOpen((prev) => !prev);
                  setStyleMenuOpen(false);
                  setSelectorOpen(false);
                }}
              >
                <span>Ekspor</span>
                <ChevronDown size={13} className="text-[#666666]" aria-hidden="true" />
              </button>

              {exportMenuOpen && typeof document !== 'undefined'
                ? createPortal(
                    <>
                      <div
                        className="spatial-popover__backdrop"
                        aria-hidden="true"
                        onClick={() => setExportMenuOpen(false)}
                      />
                      <div
                        className="spatial-popover"
                        style={{ top: `${exportPos.top}px`, right: `${exportPos.right}px` }}
                        role="menu"
                      >
                        <button
                          type="button"
                          className="spatial-popover__item"
                          role="menuitem"
                          onClick={() => {
                            handleCopyGatePrompt('design');
                            setExportMenuOpen(false);
                          }}
                        >
                          <Sparkles size={14} aria-hidden="true" />
                          <span>Salin Prompt Desain → OpenCode</span>
                        </button>
                        <button
                          type="button"
                          className="spatial-popover__item"
                          role="menuitem"
                          onClick={() => {
                            handleCopyGatePrompt('build');
                            setExportMenuOpen(false);
                          }}
                        >
                          <Check size={14} aria-hidden="true" />
                          <span>Salin Prompt Build (Setelah ACC)</span>
                        </button>
                        <div className="spatial-popover__rule" aria-hidden="true" />
                        <button
                          type="button"
                          className="spatial-popover__item"
                          role="menuitem"
                          onClick={() => {
                            handleCopyDesignMd();
                            setExportMenuOpen(false);
                          }}
                        >
                          <Copy size={14} aria-hidden="true" />
                          <span>Salin DESIGN.md</span>
                        </button>
                        <button
                          type="button"
                          className="spatial-popover__item"
                          role="menuitem"
                          onClick={() => {
                            handleDownloadDesignMd();
                            setExportMenuOpen(false);
                          }}
                        >
                          <Download size={14} aria-hidden="true" />
                          <span>Unduh DESIGN.md</span>
                        </button>
                        <div className="spatial-popover__rule" aria-hidden="true" />
                        <button
                          type="button"
                          className="spatial-popover__item"
                          role="menuitem"
                          disabled={!canvasHtml}
                          onClick={() => {
                            handleCopyHtml();
                            setExportMenuOpen(false);
                          }}
                        >
                          <Copy size={14} aria-hidden="true" />
                          <span>Salin HTML Canvas</span>
                        </button>
                        <button
                          type="button"
                          className="spatial-popover__item"
                          role="menuitem"
                          disabled={!canvasHtml}
                          onClick={() => {
                            handleDownloadHtml();
                            setExportMenuOpen(false);
                          }}
                        >
                          <Download size={14} aria-hidden="true" />
                          <span>Unduh HTML Canvas</span>
                        </button>
                      </div>
                    </>,
                    document.body
                  )
                : null}
            </div>
          </div>
        </div>

        {/* Mobile Row 2: Hubungkan PRD (flex-1 truncate) + ModelSelector (shrink-0). Dissolves on md+ */}
        <div className="flex items-center gap-2 min-w-0 md:contents">
          <div className="relative min-w-0 flex-1 md:flex-initial md:max-w-[200px] lg:max-w-[250px] md:order-2">
            <button
              ref={selectorBtnRef}
              type="button"
              className="flex w-full md:w-auto items-center justify-between md:justify-start gap-1.5 px-3 min-h-[40px] rounded-full border border-[#e5e5e5] bg-white text-xs font-medium text-[#171717] hover:border-[#4338ca] transition min-w-0 whitespace-nowrap"
              onClick={() => {
                setSelectorOpen((prev) => !prev);
                setExportMenuOpen(false);
                setStyleMenuOpen(false);
              }}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <Link2 size={13} className="text-[#4338ca] shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {currentPrd ? currentPrd.title : 'Hubungkan PRD'}
                </span>
              </span>
              <ChevronDown size={13} className="shrink-0 text-[#666666]" aria-hidden="true" />
            </button>

            {selectorOpen && typeof document !== 'undefined'
              ? createPortal(
                  <>
                    <div
                      className="spatial-popover__backdrop"
                      aria-hidden="true"
                      onClick={() => setSelectorOpen(false)}
                    />
                    <div
                      className="spatial-popover sm:w-80 max-h-96 overflow-y-auto bg-white border border-[#e5e5e5] rounded-2xl shadow-xl p-2"
                      style={{ top: `${selectorPos.top}px`, left: `${selectorPos.left}px` }}
                    >
                      <div className="px-3 py-2 border-b border-[#e5e5e5] flex items-center justify-between gap-2">
                        <span className="font-sans text-[0.6875rem] font-semibold tracking-[0.06em] text-[#666666] uppercase">
                          PRD Terhubung
                        </span>
                        <button
                          type="button"
                          className="min-h-[36px] px-2 text-xs font-medium text-[#4338ca] hover:underline"
                          onClick={() => {
                            setSelectorOpen(false);
                            setSyncResetOpen(true);
                          }}
                        >
                          Sinkronkan ulang
                        </button>
                      </div>
                      <div className="py-1">
                        {prds.length === 0 ? (
                          <div className="px-3 py-4 text-xs text-center text-[#666666]">
                            Belum ada PRD tersimpan. Buat PRD baru di tab Buat PRD.
                          </div>
                        ) : (
                          prds.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              className={`w-full text-left min-h-[44px] px-3 py-2 rounded-xl text-xs hover:bg-[#f5f3ff] transition flex flex-col justify-center gap-0.5 ${
                                p.id === activePrdId ? 'bg-[#eef2ff] font-medium text-[#4338ca]' : ''
                              }`}
                              onClick={() => {
                                navigate(`/desain/${p.id}`);
                                setSelectorOpen(false);
                              }}
                            >
                              <span className="truncate">{p.title}</span>
                              <span className="font-mono text-[0.65rem] text-[#666666]">
                                {p.projectType} · Versi {p.currentVersion || 1}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  </>,
                  document.body
                )
              : null}
          </div>

          {isDeveloperMode ? (
            <div className="shrink-0 md:order-4 mode-inline-reveal">
              <ModelSelector compact align="right" />
            </div>
          ) : null}
        </div>

        {/* Desktop Center View Mode Switcher */}
        <div className="hidden md:flex md:order-3 items-center bg-[#f3f0e8] p-1 rounded-full border border-[#e5e5e5] shrink-0 whitespace-nowrap">
          <button
            type="button"
            className={`min-h-[32px] px-4 py-1 rounded-full text-xs font-medium transition whitespace-nowrap ${viewMode === 'canvas' ? 'bg-white text-[#171717] shadow-xs' : 'text-[#666666] hover:text-[#171717]'}`}
            onClick={() => setViewMode('canvas')}
          >
            Live Canvas
          </button>
          <button
            type="button"
            className={`min-h-[32px] px-4 py-1 rounded-full text-xs font-medium transition whitespace-nowrap ${viewMode === 'markdown' ? 'bg-white text-[#171717] shadow-xs' : 'text-[#666666] hover:text-[#171717]'}`}
            onClick={() => setViewMode('markdown')}
          >
            DESIGN.md
          </button>
        </div>
      </header>

      {/* Mobile Mode Switcher Bar */}
      <div className="md:hidden flex items-center justify-center bg-[#fcfbf9]/95 px-3 py-1.5 border-b border-[#e5e5e5]">
        <div className="flex items-center bg-[#f3f0e8] p-0.5 rounded-full border border-[#e5e5e5] w-full max-w-[248px]">
          <button
            type="button"
            className={`flex-1 min-h-[34px] py-1 rounded-full text-xs font-medium transition ${viewMode === 'canvas' ? 'bg-white text-[#171717] shadow-xs' : 'text-[#666666]'}`}
            onClick={() => setViewMode('canvas')}
          >
            Live Canvas
          </button>
          <button
            type="button"
            className={`flex-1 min-h-[34px] py-1 rounded-full text-xs font-medium transition ${viewMode === 'markdown' ? 'bg-white text-[#171717] shadow-xs' : 'text-[#666666]'}`}
            onClick={() => setViewMode('markdown')}
          >
            DESIGN.md
          </button>
        </div>
      </div>

      {/* Main Content Area: Canvas vs Markdown View */}
      {viewMode === 'markdown' ? (
        <div className="flex-1 overflow-y-auto px-3 py-4 sm:p-8 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] max-w-3xl mx-auto w-full design-markdown-panel select-text">
          <div className="bg-white border border-[#e5e5e5] rounded-2xl p-5 sm:p-9 shadow-[0_10px_30px_rgba(23,23,23,0.04)]">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-5 mb-6 border-b border-[#ece9e2]">
              <div className="min-w-0">
                <p className="font-sans text-[0.6875rem] font-semibold tracking-[0.06em] text-[#4338ca] uppercase">
                  DESIGN.MD · {selectedPresetMeta ? selectedPresetMeta.label : 'Sesuai Deskripsi'}
                </p>
                <h1 className="text-2xl sm:text-3xl font-serif font-normal mt-1 italic text-[#171717] [text-wrap:balance]">
                  {dummyPrd.title}
                </h1>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full border border-[#e5e5e5] bg-white text-xs font-medium text-[#171717] hover:border-[#171717] transition"
                  onClick={handleCopyDesignMd}
                >
                  <Copy size={13} aria-hidden="true" />
                  <span>Salin</span>
                </button>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full bg-[#171717] text-white text-xs font-medium hover:bg-[#4338ca] transition"
                  onClick={handleDownloadDesignMd}
                >
                  <Download size={13} aria-hidden="true" />
                  <span>Unduh</span>
                </button>
              </div>
            </div>

            <div className="mb-6 rounded-2xl border border-[#c7d2fe] bg-[#eef2ff]/65 p-4 space-y-2.5">
              <div>
                <p className="font-mono text-[0.65rem] font-semibold tracking-[0.06em] text-[#3730a3] uppercase">
                  DESIGN-FIRST GATE · 2 TAHAP
                </p>
                <p className="font-sans text-xs text-[#1e1b4b] leading-relaxed mt-0.5">
                  Arahkan OpenCode / Claude Code / Cursor untuk mengirim desain ke Live Canvas dulu dan menunggu ACC sebelum membuat file kode lokal.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyGatePrompt('design')}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-full bg-[#4338ca] text-white text-xs font-medium hover:bg-[#312e81] transition cursor-pointer"
                >
                  {copiedGatePromptKey === 'design' ? (
                    <Check size={14} aria-hidden="true" />
                  ) : (
                    <Copy size={14} aria-hidden="true" />
                  )}
                  <span>
                    {copiedGatePromptKey === 'design'
                      ? 'Prompt Desain Tersalin'
                      : 'Salin Prompt Desain → OpenCode'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyGatePrompt('build')}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-full border border-[#c7d2fe] bg-white text-[#3730a3] text-xs font-medium hover:border-[#4338ca] transition cursor-pointer"
                >
                  {copiedGatePromptKey === 'build' ? (
                    <Check size={14} aria-hidden="true" />
                  ) : (
                    <Copy size={14} aria-hidden="true" />
                  )}
                  <span>
                    {copiedGatePromptKey === 'build'
                      ? 'Prompt Build Tersalin'
                      : 'Salin Prompt Lanjut Build (Setelah ACC)'}
                  </span>
                </button>
              </div>
            </div>

            <MarkdownView content={displayDesignMd} />
          </div>
        </div>
      ) : (
        /* Infinite Spatial Canvas View */
        <div
          ref={viewportRef}
          className={`flex-1 relative overflow-hidden touch-none select-none overscroll-none spatial-viewport${isPanning ? ' is-panning' : ''}${isInteracting ? ' is-interacting' : ''}`}
          style={{
            backgroundPosition: `${camera.x}px ${camera.y}px`,
            backgroundSize: `${gridSpacing}px ${gridSpacing}px`
          }}
          onPointerDown={handleViewportPointerDown}
          onPointerMove={handleViewportPointerMove}
          onPointerUp={handleViewportPointerUp}
          onPointerCancel={handleViewportPointerUp}
        >
          {/* Loading / Error Status Banner anchored cleanly below top header */}
          {canvasLoading ? (
            <div className="pointer-events-none absolute top-3.5 left-1/2 -translate-x-1/2 z-30 bg-white/95 backdrop-blur border border-[#4338ca]/25 px-4 py-2 rounded-full shadow-md max-w-[calc(100vw-2rem)]">
              <LatticeLoader
                grid={4}
                pattern="sweep"
                autoCycle
                cyclePatterns={['sweep', 'pulse']}
                shape="round"
                color="#4338ca"
                cellSize={4}
                gap={2}
                fontSize={12}
                label={LIVE_STAGES[stageIdx]}
              />
            </div>
          ) : canvasError ? (
            <div className="pointer-events-none absolute top-3.5 left-1/2 -translate-x-1/2 z-30 bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] px-4 py-2 rounded-full shadow-md text-xs font-medium max-w-[calc(100vw-2rem)] truncate">
              {canvasError}
            </div>
          ) : harnessSyncError ? (
            <div
              role="alert"
              className="absolute top-3.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 bg-[#fffbeb]/95 backdrop-blur border border-[#fde68a] text-[#92400e] px-3.5 py-2 rounded-2xl shadow-md text-xs font-medium max-w-[calc(100vw-1.5rem)]"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <AlertTriangle size={14} className="text-[#d97706] shrink-0" aria-hidden="true" />
              <span className="leading-snug">{harnessSyncError}</span>
              <button
                type="button"
                disabled={refreshingFrames}
                onClick={() => void handleRefreshHarnessFrames()}
                className="inline-flex items-center gap-1 min-h-[30px] px-2.5 rounded-full bg-white border border-[#fcd34d] text-[#92400e] hover:bg-[#fef3c7] transition whitespace-nowrap shrink-0 disabled:opacity-55"
              >
                <RefreshCw
                  size={12}
                  className={refreshingFrames ? 'animate-spin' : ''}
                  aria-hidden="true"
                />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => setHarnessSyncError(null)}
                aria-label="Tutup peringatan sinkronisasi"
                className="inline-flex items-center justify-center w-7 h-7 rounded-full hover:bg-[#fef3c7] transition shrink-0"
              >
                <X size={12} aria-hidden="true" />
              </button>
            </div>
          ) : null}

          <div
            className="spatial-stage absolute top-0 left-0"
            style={{
              transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.zoom})`,
              transformOrigin: '0 0'
            }}
          >
            {/* FRAME 01: Design Tokens & Components */}
            <article
              className={`spatial-frame${topArtboardId === 'tokens' ? ' is-top' : ''}${frameVisibility(0) ? ' is-revealed' : ' is-pending'}`}
              style={{
                width: ARTBOARD_SPECS[0].width,
                transform: `translate3d(${positions.tokens.x}px, ${positions.tokens.y}px, 0)`
              }}
            >
              <div
                className="spatial-frame__head"
                onPointerDown={(e) => handleArtboardHeaderPointerDown('tokens', e)}
              >
                <span className="mono spatial-frame__code">{ARTBOARD_SPECS[0].code}</span>
                <span className="spatial-frame__title">{ARTBOARD_SPECS[0].title}</span>
                <span className="mono spatial-frame__dim tabular-nums">{ARTBOARD_SPECS[0].dimensions}</span>
              </div>

              <div className="spatial-frame__body spatial-tokens-board">
                <header className="spatial-board-head">
                  <span className="mono spatial-board-eyebrow">{tokens.sourceLabel}</span>
                  <h3 className="spatial-board-h">{dummyPrd.title}</h3>
                </header>

                <section className="spatial-token-group">
                  <span className="mono spatial-token-label">PALET WARNA</span>
                  <div className="spatial-swatch-grid">
                    {[
                      { name: 'Latar', hex: tokens.bg },
                      { name: 'Permukaan', hex: tokens.surface },
                      { name: 'Teks Utama', hex: tokens.ink },
                      { name: 'Sekunder', hex: tokens.muted },
                      { name: 'Garis', hex: tokens.border },
                      { name: 'Aksen', hex: tokens.accent }
                    ].map((sw) => (
                      <div key={sw.name} className="spatial-swatch">
                        <span
                          className="spatial-swatch__color"
                          style={{ backgroundColor: sw.hex }}
                          aria-hidden="true"
                        />
                        <div className="spatial-swatch__meta">
                          <strong>{sw.name}</strong>
                          <code className="mono">{sw.hex.toUpperCase()}</code>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="spatial-token-group">
                  <span className="mono spatial-token-label">TIPOGRAFI &amp; RADIUS</span>
                  <div className="spatial-type-card">
                    <p className="spatial-type-specimen">
                      Headline produk berkarakter <em>editorial</em> yang jernih.
                    </p>
                    <div className="spatial-type-meta">
                      <div>
                        <span>Heading</span>
                        <strong>{tokens.headingFont}</strong>
                      </div>
                      <div>
                        <span>Body</span>
                        <strong>{tokens.bodyFont}</strong>
                      </div>
                      <div>
                        <span>Mono</span>
                        <strong>{tokens.monoFont}</strong>
                      </div>
                      <div>
                        <span>Radius</span>
                        <strong>{tokens.radius}</strong>
                      </div>
                    </div>
                  </div>
                </section>

                <section className="spatial-token-group">
                  <span className="mono spatial-token-label">KOMPONEN UI INTI</span>
                  <div
                    className="spatial-comp-stage"
                    style={{
                      backgroundColor: tokens.bg,
                      borderColor: tokens.border,
                      color: tokens.ink
                    }}
                  >
                    <div className="spatial-comp-row">
                      <span
                        className="spatial-comp-btn is-primary"
                        style={{ backgroundColor: tokens.accent, color: '#ffffff' }}
                      >
                        Aksi Utama
                      </span>
                      <span
                        className="spatial-comp-btn is-outline"
                        style={{ borderColor: tokens.border, color: tokens.ink }}
                      >
                        Sekunder
                      </span>
                      <span
                        className="spatial-comp-badge"
                        style={{
                          backgroundColor: `${tokens.accent}18`,
                          color: tokens.accent
                        }}
                      >
                        Aktif
                      </span>
                    </div>

                    <div
                      className="spatial-comp-input"
                      style={{
                        backgroundColor: tokens.surface,
                        borderColor: tokens.border,
                        color: tokens.muted
                      }}
                    >
                      <span>Cari atau masukkan data…</span>
                    </div>

                    <div
                      className="spatial-comp-card"
                      style={{
                        backgroundColor: tokens.surface,
                        borderColor: tokens.border
                      }}
                    >
                      <strong style={{ color: tokens.ink }}>
                        {uxSummary.mustFeatures[0] || 'Alur utama produk'}
                      </strong>
                      <span style={{ color: tokens.muted }}>
                        Kartu ringkasan komponen siap pakai
                      </span>
                    </div>
                  </div>
                </section>
              </div>
            </article>

            {/* FRAME 02: Desktop Screen (1280x800) */}
            <article
              className={`spatial-frame${topArtboardId === 'desktop' ? ' is-top' : ''}${frameVisibility(1) ? ' is-revealed' : ' is-pending'}${canvasPulse ? ` is-${canvasPulse}` : ''}`}
              style={{
                width: ARTBOARD_SPECS[1].width,
                transform: `translate3d(${positions.desktop.x}px, ${positions.desktop.y}px, 0)`
              }}
            >
              <div
                className="spatial-frame__head"
                onPointerDown={(e) => handleArtboardHeaderPointerDown('desktop', e)}
              >
                <span className="mono spatial-frame__code">{ARTBOARD_SPECS[1].code}</span>
                <span className="spatial-frame__title">{ARTBOARD_SPECS[1].title}</span>
                <span className="mono spatial-frame__dim tabular-nums">{ARTBOARD_SPECS[1].dimensions}</span>
                {isAuthenticatedUser && hasRealPrd ? (
                  <button
                    type="button"
                    className="spatial-frame__interact"
                    onClick={() => openFeedbackModalForFrame('desktop', ARTBOARD_SPECS[1].title)}
                    title="Tambah catatan revisi untuk layar Desktop"
                  >
                    <MessageSquarePlus size={12} aria-hidden="true" />
                    <span>Catatan Revisi</span>
                  </button>
                ) : null}
                {canvasHtml ? (
                  <button
                    type="button"
                    className={`spatial-frame__interact${interactiveFrames.desktop ? ' is-active' : ''}`}
                    onClick={() => setInteractiveFrames((prev) => ({ ...prev, desktop: !prev.desktop }))}
                    title="Aktifkan klik langsung di dalam preview Desktop"
                  >
                    {interactiveFrames.desktop ? <MousePointerClick size={12} /> : <Hand size={12} />}
                    <span>{interactiveFrames.desktop ? 'Interaktif' : 'Mode Pan'}</span>
                  </button>
                ) : null}
              </div>

              <div
                className="spatial-frame__body spatial-frame__device"
                style={{ width: ARTBOARD_SPECS[1].width, height: ARTBOARD_SPECS[1].height }}
              >
                {canvasHtml ? (
                  <iframe
                    className={`spatial-iframe${interactiveFrames.desktop && !isInteracting ? ' is-interactive' : ''}`}
                    srcDoc={canvasHtml}
                    sandbox="allow-scripts"
                    title="Desktop Preview"
                  />
                ) : (
                  <div
                    className="spatial-wireframe"
                    style={{ backgroundColor: tokens.bg, color: tokens.ink }}
                  >
                    <div
                      className="spatial-wireframe__nav"
                      style={{ borderColor: tokens.border, backgroundColor: tokens.surface }}
                    >
                      <strong style={{ color: tokens.ink }}>{dummyPrd.title}</strong>
                      <div className="spatial-wireframe__nav-links" style={{ color: tokens.muted }}>
                        <span>Ringkasan</span>
                        <span>Alur Utama</span>
                        <span>Pengaturan</span>
                      </div>
                    </div>
                    <div className="spatial-wireframe__center">
                      <span className="mono spatial-wireframe__eyebrow" style={{ color: tokens.accent }}>
                        PROTOTIPE DESKTOP SIAP DIRANCANG
                      </span>
                      <h4 className="spatial-wireframe__title [text-wrap:balance]">{dummyPrd.title}</h4>
                      <p className="spatial-wireframe__desc" style={{ color: tokens.muted }}>
                        Klik tombol di bawah untuk merender prototipe UI desktop &amp; mobile lengkap dari{' '}
                        <strong>DESIGN.md</strong> dan PRD.
                      </p>
                      <button
                        type="button"
                        className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-[#171717] text-white text-sm font-medium hover:bg-[#4338ca] transition disabled:opacity-50"
                        disabled={canvasLoading}
                        onClick={() => handleGenerateDesign()}
                      >
                        <Sparkles size={15} aria-hidden="true" />
                        <span>{canvasLoading ? 'Merancang Desain…' : 'Bangun Desain dari PRD'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </article>

            {/* FRAME 03: Mobile Screen (390x844) */}
            <article
              className={`spatial-frame${topArtboardId === 'mobile' ? ' is-top' : ''}${frameVisibility(2) ? ' is-revealed' : ' is-pending'}${canvasPulse ? ` is-${canvasPulse}` : ''}`}
              style={{
                width: ARTBOARD_SPECS[2].width,
                transform: `translate3d(${positions.mobile.x}px, ${positions.mobile.y}px, 0)`
              }}
            >
              <div
                className="spatial-frame__head"
                onPointerDown={(e) => handleArtboardHeaderPointerDown('mobile', e)}
              >
                <span className="mono spatial-frame__code">{ARTBOARD_SPECS[2].code}</span>
                <span className="spatial-frame__title">{ARTBOARD_SPECS[2].title}</span>
                <span className="mono spatial-frame__dim tabular-nums">{ARTBOARD_SPECS[2].dimensions}</span>
                {isAuthenticatedUser && hasRealPrd ? (
                  <button
                    type="button"
                    className="spatial-frame__interact"
                    onClick={() => openFeedbackModalForFrame('mobile', ARTBOARD_SPECS[2].title)}
                    title="Tambah catatan revisi untuk layar Mobile"
                  >
                    <MessageSquarePlus size={12} aria-hidden="true" />
                    <span>Catatan</span>
                  </button>
                ) : null}
                {canvasHtml ? (
                  <button
                    type="button"
                    className={`spatial-frame__interact${interactiveFrames.mobile ? ' is-active' : ''}`}
                    onClick={() => setInteractiveFrames((prev) => ({ ...prev, mobile: !prev.mobile }))}
                    title="Aktifkan klik langsung di dalam preview Mobile"
                  >
                    {interactiveFrames.mobile ? <MousePointerClick size={12} /> : <Hand size={12} />}
                    <span>{interactiveFrames.mobile ? 'Interaktif' : 'Mode Pan'}</span>
                  </button>
                ) : null}
              </div>

              <div
                className="spatial-frame__body spatial-frame__device spatial-frame__device--mobile"
                style={{ width: ARTBOARD_SPECS[2].width, height: ARTBOARD_SPECS[2].height }}
              >
                {canvasHtml ? (
                  <iframe
                    className={`spatial-iframe${interactiveFrames.mobile && !isInteracting ? ' is-interactive' : ''}`}
                    srcDoc={canvasHtml}
                    sandbox="allow-scripts"
                    title="Mobile Preview"
                  />
                ) : (
                  <div
                    className="spatial-wireframe spatial-wireframe--mobile"
                    style={{ backgroundColor: tokens.bg, color: tokens.ink }}
                  >
                    <div
                      className="spatial-wireframe__nav"
                      style={{ borderColor: tokens.border, backgroundColor: tokens.surface }}
                    >
                      <strong>{truncate(dummyPrd.title, 22)}</strong>
                      <span className="mono" style={{ fontSize: '0.58rem', color: tokens.accent }}>
                        MOBILE
                      </span>
                    </div>
                    <div className="spatial-wireframe__mobile-stack">
                      {uxSummary.mustFeatures.slice(0, 3).map((feat, idx) => (
                        <div
                          key={feat}
                          className="spatial-wireframe__mobile-card"
                          style={{
                            backgroundColor: tokens.surface,
                            borderColor: tokens.border
                          }}
                        >
                          <span className="mono" style={{ color: tokens.accent, fontSize: '0.55rem' }}>
                            MODUL 0{idx + 1}
                          </span>
                          <p style={{ color: tokens.ink }}>{truncate(feat, 72)}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </article>

            {/* FRAME 04: UX Flow & Notes */}
            <article
              className={`spatial-frame${topArtboardId === 'flow' ? ' is-top' : ''}${frameVisibility(3) ? ' is-revealed' : ' is-pending'}`}
              style={{
                width: ARTBOARD_SPECS[3].width,
                transform: `translate3d(${positions.flow.x}px, ${positions.flow.y}px, 0)`
              }}
            >
              <div
                className="spatial-frame__head"
                onPointerDown={(e) => handleArtboardHeaderPointerDown('flow', e)}
              >
                <span className="mono spatial-frame__code">{ARTBOARD_SPECS[3].code}</span>
                <span className="spatial-frame__title">{ARTBOARD_SPECS[3].title}</span>
                <span className="mono spatial-frame__dim tabular-nums">{ARTBOARD_SPECS[3].dimensions}</span>
              </div>

              <div className="spatial-frame__body spatial-flow-board">
                <header className="spatial-board-head">
                  <span className="mono spatial-board-eyebrow">RINGKASAN ALUR PENGGUNA</span>
                  <h3 className="spatial-board-h">{uxSummary.personaTitle}</h3>
                  {uxSummary.personaDetail ? (
                    <p className="spatial-flow-sub">{truncate(uxSummary.personaDetail, 120)}</p>
                  ) : null}
                </header>

                <ol className="spatial-flow-steps">
                  {uxSummary.flowSteps.map((step, idx) => (
                    <li key={step} className="spatial-flow-step">
                      <span className="mono spatial-flow-step__num">0{idx + 1}</span>
                      <p className="spatial-flow-step__text">{step}</p>
                    </li>
                  ))}
                </ol>

                <div className="spatial-sticky-notes">
                  <span className="mono spatial-token-label">CATATAN UX &amp; PRINSIP</span>
                  <div className="spatial-sticky-grid">
                    {uxSummary.uxNotes.map((note, idx) => (
                      <div
                        key={note}
                        className={`spatial-sticky${idx % 2 === 0 ? ' is-indigo' : ' is-cream'}`}
                      >
                        <span className="mono spatial-sticky__tag">CATATAN 0{idx + 1}</span>
                        <p>{note}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </article>

            {/* DYNAMIC HARNESS LIVE FRAMES */}
            {harnessFrames.map((frame, index) => {
              const artboardKey: CanvasArtboardKey = `harness:${frame.frameId}`;
              const pos = harnessPositions[frame.frameId] ?? {
                x: index * (frame.width + 70),
                y: 920
              };
              const isInteractive = Boolean(harnessInteractive[frame.frameId]);
              const animState = harnessAnimMap[frame.frameId];
              return (
                <article
                  key={frame.frameId}
                  className={`spatial-frame is-revealed${animState ? ` is-${animState}` : ''}${topArtboardId === artboardKey ? ' is-top' : ''}`}
                  style={{
                    width: frame.width,
                    transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`
                  }}
                >
                  <div
                    className="spatial-frame__head"
                    onPointerDown={(e) => handleArtboardHeaderPointerDown(artboardKey, e)}
                  >
                    <span className="mono spatial-frame__code">HARNESS</span>
                    <span className="spatial-frame__title">
                      {`${frame.label} · ${frame.width} × ${frame.height}`}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[0.65rem] px-2 py-0.5 rounded-full bg-[#ecfdf5] text-[#15803d] border border-[#bbf7d0] shrink-0 whitespace-nowrap">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#15803d]" />
                      <span>{formatFrameLiveStatus(frame.updatedAt, nowMs)}</span>
                    </span>
                    <button
                      type="button"
                      className={`spatial-frame__interact${isInteractive ? ' is-active' : ''}`}
                      onClick={() =>
                        setHarnessInteractive((prev) => ({
                          ...prev,
                          [frame.frameId]: !prev[frame.frameId]
                        }))
                      }
                      title="Aktifkan klik langsung di dalam frame Harness"
                    >
                      {isInteractive ? <MousePointerClick size={12} /> : <Hand size={12} />}
                      <span>{isInteractive ? 'Interaktif' : 'Mode Pan'}</span>
                    </button>
                    {livePrdId ? (
                      <>
                        <button
                          type="button"
                          className="spatial-frame__interact"
                          onClick={() => openFeedbackModalForFrame(frame.frameId, frame.label)}
                          title={`Tulis catatan revisi untuk frame ${frame.label}`}
                        >
                          <MessageSquarePlus size={12} aria-hidden="true" />
                          <span>Catatan Revisi</span>
                        </button>
                        {frame.hasPreviousVersion ? (
                          <button
                            type="button"
                            disabled={revertingFrameId === frame.frameId}
                            className="spatial-frame__interact disabled:opacity-50"
                            onClick={() => void handleRevertHarnessFrame(frame)}
                            title="Kembalikan frame ke versi sebelum revisi agent"
                          >
                            <RotateCcw size={12} aria-hidden="true" />
                            <span>
                              {revertingFrameId === frame.frameId ? 'Memulihkan…' : 'Urungkan'}
                            </span>
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-[#e5e5e5] bg-white text-[#737373] hover:text-[#b91c1c] hover:border-[#fecaca] transition shrink-0"
                          title={`Hapus frame ${frame.label}`}
                          aria-label={`Hapus frame ${frame.label}`}
                          onClick={() => {
                            void deleteUserBridgeFrame(livePrdId, frame.frameId)
                              .then(() => {
                                showToast(`Frame "${frame.label}" dihapus.`);
                                if (harnessSyncMode === 'rest') {
                                  void handleRefreshHarnessFrames();
                                }
                              })
                              .catch((err) =>
                                showToast(
                                  err instanceof Error ? err.message : 'Gagal menghapus frame.'
                                )
                              );
                          }}
                        >
                          <Trash2 size={12} aria-hidden="true" />
                        </button>
                      </>
                    ) : null}
                  </div>

                  <div
                    className={`spatial-frame__body spatial-frame__device${frame.kind === 'mobile' ? ' spatial-frame__device--mobile' : ''}`}
                    style={{ width: frame.width, height: frame.height }}
                  >
                    <iframe
                      className={`spatial-iframe${isInteractive && !isInteracting ? ' is-interactive' : ''}`}
                      srcDoc={frame.html}
                      sandbox="allow-scripts"
                      title={`${frame.label} · ${frame.width} × ${frame.height} · live`}
                    />
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* Open Revision Queue Indicator + Mobile Compact Zoom Pill */}
      {isDeveloperMode && viewMode === 'canvas' && isAuthenticatedUser && hasRealPrd && (openFeedbackCount > 0 || harnessFrames.length > 0) ? (
        <button
          type="button"
          onClick={() => {
            setFeedbackTargetFrame(null);
            setFeedbackPanelOpen(true);
          }}
          className={`design-toolbar absolute bottom-[calc(4.65rem+env(safe-area-inset-bottom,0px))] left-3 md:left-1/2 md:-translate-x-1/2 md:bottom-[calc(4.85rem+env(safe-area-inset-bottom,0px))] z-40 inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-full border shadow-[0_8px_24px_rgba(23,23,23,0.08)] text-xs font-medium transition whitespace-nowrap ${
            openFeedbackCount > 0
              ? 'bg-[#eef2ff] border-[#c7d2fe] text-[#3730a3] hover:bg-[#e0e7ff]'
              : 'bg-white/95 backdrop-blur-md border-[#e5e5e5] text-[#171717] hover:border-[#4338ca]'
          }`}
        >
          <MessageSquarePlus size={13} className="shrink-0" aria-hidden="true" />
          <span>
            {openFeedbackCount > 0
              ? `${openFeedbackCount} revisi menunggu`
              : `Catatan Revisi (${canvasFeedback.length})`}
          </span>
        </button>
      ) : null}

      {/* Mobile Compact Floating Zoom & Fit Pill (canvas mode only) */}
      {viewMode === 'canvas' ? (
        <div
          className="design-toolbar md:hidden absolute bottom-[calc(4.65rem+env(safe-area-inset-bottom,0px))] right-3 z-40 inline-flex items-center gap-0.5 px-1 py-0.5 rounded-full bg-white/95 backdrop-blur-md border border-[#e5e5e5] shadow-[0_8px_24px_rgba(23,23,23,0.08)]"
          role="group"
          aria-label="Kontrol zoom canvas"
        >
          <button
            type="button"
            className="w-9 h-9 rounded-full hover:bg-[#f3f0e8] flex items-center justify-center text-[#171717] disabled:opacity-35 transition"
            disabled={camera.zoom <= MIN_CANVAS_ZOOM}
            onClick={() => zoomAtCenter(camera.zoom - 0.15)}
            aria-label="Perkecil zoom"
          >
            <Minus size={13} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="font-mono tabular-nums text-[0.7rem] h-9 min-w-[2.75rem] px-1 rounded-full hover:bg-[#f3f0e8] text-[#525252] hover:text-[#4338ca] transition"
            onClick={() => zoomAtCenter(1)}
            title="Reset zoom 100%"
          >
            {zoomPct}%
          </button>
          <button
            type="button"
            className="w-9 h-9 rounded-full hover:bg-[#f3f0e8] flex items-center justify-center text-[#171717] disabled:opacity-35 transition"
            disabled={camera.zoom >= MAX_CANVAS_ZOOM}
            onClick={() => zoomAtCenter(camera.zoom + 0.15)}
            aria-label="Perbesar zoom"
          >
            <Plus size={13} aria-hidden="true" />
          </button>
          <span className="h-4 w-[1px] bg-[#e5e5e5] mx-0.5" aria-hidden="true" />
          <button
            type="button"
            className="inline-flex items-center gap-1 h-9 px-2.5 rounded-full bg-[#f7f5ef] hover:bg-[#ede9de] text-xs font-medium text-[#171717] transition whitespace-nowrap"
            onClick={() => fitCanvas()}
            title="Paskan semua frame ke layar"
          >
            <Maximize2 size={12} aria-hidden="true" />
            <span>Fit</span>
          </button>
        </div>
      ) : null}

      {/* Floating Revision Input & Desktop Inline Zoom Bar at Bottom */}
      <div className="design-toolbar absolute bottom-[max(0.75rem,env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-40 w-[calc(100vw-1.5rem)] max-w-md md:max-w-2xl">
        <form
          className="bg-white/95 backdrop-blur-md border border-[#e5e5e5] rounded-full shadow-[0_12px_32px_rgba(23,23,23,0.10)] p-1 md:p-1.5 flex items-center gap-1 md:gap-1.5"
          onSubmit={handleBottomFormSubmit}
          noValidate
        >
          {/* Style Preset + Revision Input + Send */}
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            <div className="relative shrink-0">
              <button
                ref={styleBtnRef}
                type="button"
                className="flex items-center justify-center gap-1.5 h-10 px-3 rounded-full bg-[#f7f5ef] border border-[#e5e5e5] text-xs font-medium text-[#171717] hover:border-[#171717] transition whitespace-nowrap"
                disabled={canvasLoading}
                aria-label="Pilih preset gaya visual"
                onClick={() => {
                  setStyleMenuOpen((prev) => !prev);
                  setExportMenuOpen(false);
                  setSelectorOpen(false);
                }}
              >
                <Palette size={14} className="text-[#4338ca] shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {selectedPresetMeta ? selectedPresetMeta.label : 'Gaya Bebas'}
                </span>
              </button>

              {styleMenuOpen && typeof document !== 'undefined'
                ? createPortal(
                    <>
                      <div
                        className="spatial-popover__backdrop"
                        aria-hidden="true"
                        onClick={() => setStyleMenuOpen(false)}
                      />
                      <div
                        className="spatial-popover"
                        style={{ bottom: `${stylePos.bottom}px`, left: `${stylePos.left}px` }}
                        role="listbox"
                        aria-label="Pilih gaya visual"
                      >
                        {DESIGN_STYLE_PRESETS.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            role="option"
                            aria-selected={p.id === presetId}
                            className={`spatial-popover__item${p.id === presetId ? ' is-active' : ''}`}
                            onClick={() => {
                              setPresetId((prev) => (prev === p.id ? null : p.id));
                              setStyleMenuOpen(false);
                            }}
                          >
                            <span
                              className="spatial-preset-dot"
                              style={{ backgroundColor: p.palette.accent }}
                              aria-hidden="true"
                            />
                            <span>{p.label}</span>
                          </button>
                        ))}
                      </div>
                    </>,
                    document.body
                  )
                : null}
            </div>

            <input
              type="text"
              className="flex-1 min-w-0 h-10 px-2 text-xs sm:text-sm bg-transparent border-0 text-[#171717] focus:outline-none placeholder:text-[#8c8c8c]"
              maxLength={300}
              disabled={canvasLoading || submittingFeedback}
              value={canvasRevision}
              onChange={(e) => setCanvasRevision(e.target.value)}
              placeholder={
                harnessFeedbackMode
                  ? 'Kirim catatan revisi ke antrean Harness…'
                  : 'Minta revisi desain…'
              }
              aria-label="Instruksi revisi desain"
            />

            <button
              type="submit"
              className="w-10 h-10 shrink-0 rounded-full bg-[#4338ca] text-white flex items-center justify-center hover:bg-[#3730a3] transition disabled:opacity-50"
              disabled={canvasLoading || submittingFeedback}
              aria-label={
                harnessFeedbackMode
                  ? 'Kirim catatan revisi ke Harness'
                  : 'Kirim instruksi desain'
              }
            >
              <Send size={14} aria-hidden="true" />
            </button>
          </div>

          {/* Desktop Inline Zoom & Fit Controls */}
          {viewMode === 'canvas' ? (
            <div className="hidden md:flex items-center gap-1 shrink-0" role="group" aria-label="Kontrol zoom canvas desktop">
              <div className="h-5 w-[1px] bg-[#e5e5e5] mx-0.5 shrink-0" aria-hidden="true" />
              <button
                type="button"
                className="w-10 h-10 rounded-full hover:bg-[#f3f0e8] flex items-center justify-center text-xs text-[#171717] disabled:opacity-35 transition"
                disabled={camera.zoom <= MIN_CANVAS_ZOOM}
                onClick={() => zoomAtCenter(camera.zoom - 0.15)}
                aria-label="Perkecil zoom"
              >
                <Minus size={13} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="font-mono tabular-nums text-[0.7rem] h-10 min-w-[3.25rem] px-1.5 rounded-full hover:bg-[#f3f0e8] text-[#525252] hover:text-[#4338ca] transition"
                onClick={() => zoomAtCenter(1)}
                title="Reset zoom 100%"
              >
                {zoomPct}%
              </button>
              <button
                type="button"
                className="w-10 h-10 rounded-full hover:bg-[#f3f0e8] flex items-center justify-center text-xs text-[#171717] disabled:opacity-35 transition"
                disabled={camera.zoom >= MAX_CANVAS_ZOOM}
                onClick={() => zoomAtCenter(camera.zoom + 0.15)}
                aria-label="Perbesar zoom"
              >
                <Plus size={13} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="inline-flex items-center gap-1 h-10 px-3 rounded-full bg-[#f7f5ef] border border-[#e5e5e5] hover:border-[#171717] text-xs font-medium text-[#171717] transition whitespace-nowrap"
                onClick={() => fitCanvas()}
                title="Paskan semua frame ke layar"
              >
                <Maximize2 size={12} aria-hidden="true" />
                <span>Fit</span>
              </button>
            </div>
          ) : null}
        </form>
      </div>

      {/* Bidirectional Revision Feedback Drawer / Modal */}
      {feedbackPanelOpen && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="fixed inset-0 z-[120] flex items-end md:items-center justify-center bg-black/45 backdrop-blur-[2px] md:p-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="canvas-feedback-title"
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  setFeedbackPanelOpen(false);
                }
              }}
            >
              <div className="w-full md:max-w-lg max-h-[88dvh] flex flex-col bg-[#fcfbf9] text-[#171717] border border-[#e5e5e5] rounded-t-3xl md:rounded-3xl shadow-[0_24px_60px_rgba(23,23,23,0.18)] overflow-hidden">
                <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4 border-b border-[#e5e5e5] bg-white">
                  <div className="min-w-0">
                    <span className="font-mono text-[0.6875rem] font-medium tracking-[0.06em] text-[#4338ca] uppercase">
                      ANTREAN REVISI HARNESS
                    </span>
                    <h2
                      id="canvas-feedback-title"
                      className="font-serif text-xl font-normal text-[#171717] mt-1 leading-tight"
                    >
                      Catatan Revisi Kanvas
                    </h2>
                    <p className="font-sans text-xs text-[#666666] mt-0.5">
                      {openFeedbackCount > 0
                        ? `${openFeedbackCount} revisi menunggu dibaca oleh agent.`
                        : 'Catatan yang Anda kirim dapat dibaca langsung oleh OpenCode / Claude Code.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFeedbackPanelOpen(false)}
                    aria-label="Tutup panel catatan revisi"
                    className="w-11 h-11 shrink-0 rounded-full border border-[#e5e5e5] bg-[#fcfbf9] hover:border-[#171717] flex items-center justify-center text-[#171717] transition"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
                  <form
                    className="bg-white border border-[#e5e5e5] rounded-2xl p-3.5 space-y-2.5"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const ok = await handleCreateFeedback(
                        feedbackDraft,
                        feedbackTargetFrame?.frameId ?? null
                      );
                      if (ok) {
                        setFeedbackDraft('');
                        setFeedbackTargetFrame(null);
                      }
                    }}
                  >
                    {feedbackTargetFrame ? (
                      <div className="flex items-center justify-between gap-2 bg-[#eef2ff] border border-[#c7d2fe] rounded-xl px-3 py-1.5">
                        <span className="font-mono text-[0.6875rem] text-[#3730a3] truncate">
                          Target frame: {feedbackTargetFrame.label} ({feedbackTargetFrame.frameId})
                        </span>
                        <button
                          type="button"
                          onClick={() => setFeedbackTargetFrame(null)}
                          className="text-xs text-[#4338ca] hover:underline shrink-0"
                        >
                          Semua frame
                        </button>
                      </div>
                    ) : null}

                    <textarea
                      rows={3}
                      maxLength={1500}
                      value={feedbackDraft}
                      onChange={(e) => setFeedbackDraft(e.target.value)}
                      disabled={submittingFeedback}
                      placeholder="Contoh: Perbesar kontras tombol CTA utama dan rapikan jarak kartu di layar mobile."
                      className="w-full px-3 py-2.5 rounded-xl border border-[#e5e5e5] bg-[#fcfbf9] text-sm text-[#171717] placeholder:text-[#8c8c8c] focus:outline-none focus:border-[#4338ca] resize-y"
                    />

                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[0.65rem] text-[#737373]">
                        {feedbackDraft.length}/1500
                      </span>
                      <button
                        type="submit"
                        disabled={submittingFeedback || !feedbackDraft.trim()}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full bg-[#4338ca] text-white text-xs font-medium hover:bg-[#312e81] transition disabled:opacity-50"
                      >
                        <Send size={12} aria-hidden="true" />
                        <span>{submittingFeedback ? 'Mengirim…' : 'Kirim ke Agent'}</span>
                      </button>
                    </div>
                  </form>

                  <div className="space-y-2">
                    {canvasFeedback.length === 0 ? (
                      <p className="text-xs text-[#666666] text-center py-4 bg-white border border-[#e5e5e5] rounded-2xl">
                        Belum ada catatan revisi. Tulis catatan di atas atau dari tombol Catatan Revisi pada frame.
                      </p>
                    ) : (
                      canvasFeedback.map((item) => {
                        const isResolved = item.status === 'resolved';
                        const isBusy = busyFeedbackId === item.id;
                        return (
                          <div
                            key={item.id}
                            className={`rounded-2xl border p-3.5 space-y-2 ${
                              isResolved
                                ? 'bg-[#f7f5ef] border-[#e5e5e5] opacity-80'
                                : 'bg-white border-[#e5e5e5]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className={`font-mono text-[0.625rem] px-2 py-0.5 rounded-full border shrink-0 ${
                                    isResolved
                                      ? 'bg-[#ecfdf5] text-[#15803d] border-[#bbf7d0]'
                                      : 'bg-[#fffbeb] text-[#92400e] border-[#fde68a]'
                                  }`}
                                >
                                  {isResolved ? 'Selesai' : 'Menunggu'}
                                </span>
                                {item.frameId ? (
                                  <code className="font-mono text-[0.65rem] text-[#4338ca] bg-[#eef2ff] px-1.5 py-0.5 rounded truncate">
                                    {item.frameId}
                                  </code>
                                ) : null}
                              </div>
                              <span className="font-mono text-[0.625rem] text-[#737373] shrink-0">
                                {formatDateTime(item.createdAt)}
                              </span>
                            </div>

                            <p className="font-sans text-xs sm:text-sm text-[#171717] leading-relaxed select-text">
                              {item.message}
                            </p>

                            <div className="flex items-center justify-end gap-2 pt-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleToggleFeedbackStatus(item)}
                                className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-full border border-[#e5e5e5] bg-white text-xs font-medium text-[#171717] hover:border-[#4338ca] transition disabled:opacity-50"
                              >
                                {isResolved ? (
                                  <RotateCcw size={12} aria-hidden="true" />
                                ) : (
                                  <Check size={12} aria-hidden="true" />
                                )}
                                <span>{isResolved ? 'Buka lagi' : 'Selesai'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDeleteFeedback(item.id)}
                                className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-full border border-[#fecaca] bg-white text-xs font-medium text-[#b91c1c] hover:bg-[#fef2f2] transition disabled:opacity-50"
                              >
                                <Trash2 size={12} aria-hidden="true" />
                                <span>Hapus</span>
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

      <HarnessBridgeDialog
        open={harnessDialogOpen}
        onClose={() => setHarnessDialogOpen(false)}
        user={user}
        prdId={activePrdId}
        prdTitle={dummyPrd.title}
        hasRealPrd={hasRealPrd}
        liveFramesCount={harnessFrames.length}
        onOpenAuth={() => setAuthDialogOpen(true)}
      />

      <AuthDialog open={authDialogOpen} onClose={() => setAuthDialogOpen(false)} />

      <Dialog
        open={syncResetOpen}
        onClose={() => setSyncResetOpen(false)}
        narrow
        eyebrow="RESET DARI PRD"
        title="Timpa DESIGN.md saat ini?"
      >
        <div className="dialog__body space-y-4">
          <p className="text-sm leading-relaxed text-[#525252]">
            Tindakan ini akan menyusun ulang dan menimpa isi <code className="font-mono text-[#171717]">DESIGN.md</code> dengan
            versi otomatis dari PRD <strong className="text-[#171717]">{dummyPrd.title}</strong>. Suntingan manual sebelumnya akan diganti.
          </p>
          <SlideCommit
            key={syncResetOpen ? 'reset-open' : 'reset-closed'}
            variant="danger"
            label="Geser untuk reset desain"
            committedLabel="Direset dari PRD"
            onCommit={() => {
              handleSyncFromPrd();
              window.setTimeout(() => setSyncResetOpen(false), 420);
            }}
          />
          <div className="flex justify-end">
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={() => setSyncResetOpen(false)}
            >
              Batal
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
