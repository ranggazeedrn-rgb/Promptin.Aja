import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  CopyPlus,
  Crosshair,
  Download,
  Hand,
  Layers,
  Link2,
  Maximize2,
  MessageSquarePlus,
  Minus,
  MoreVertical,
  MousePointerClick,
  Palette,
  Plug,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  X,
  Zap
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
import {
  CanvasActionMenuSheet,
  CanvasDeleteFrameSheet,
  CanvasDesignTokensSheet,
  CanvasFrameSwitcherSheet,
  type SwitcherFrameItem
} from '../components/canvas/CanvasSheets';
import {
  CanvasPreviewIframe,
  FrameTokensBoard,
  FrameUxFlowBoard
} from '../components/canvas/MemoizedCanvasFrame';
import { Dialog } from '../components/Dialog';
import { HarnessBridgeDialog } from '../components/HarnessBridgeDialog';
import { MarkdownView } from '../components/MarkdownView';
import { ModelSelector } from '../components/ModelSelector';
import { ProUpgradeModal } from '../components/ProUpgradeModal';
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
  DESIGN_FONT_PAIRS,
  applyTokenOverridesToDesignMd,
  clampCanvasZoom,
  computeCenteredEmptyCamera,
  computeFitCamera,
  computeFocusFrameCamera,
  computeFrameLabelMetrics,
  computeHarnessFramePositions,
  extractTokensFromCanvas,
  extractUxSummaryFromPrd,
  clearPreparedSrcDocCache,
  computeVisibleIframeKeys,
  formatFrameLiveStatus,
  getCanvasRenderableFrames,
  getDefaultArtboardPositions,
  MAX_CANVAS_ZOOM,
  MIN_CANVAS_ZOOM,
  stepCanvasZoom,
  type ArtboardId,
  type ArtboardPosition,
  type ArtboardPositions,
  type CameraState,
  type CanvasBoundingBox,
  type DesignTokenOverrides,
  type IframeCullingCandidate
} from '../lib/spatial-canvas';
import {
  createUserCanvasFeedback,
  deleteUserBridgeFrame,
  deleteUserCanvasFeedback,
  fetchUserBridgeFrames,
  fetchUserCanvasFeedback,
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

type CanvasArtboardKey = ArtboardId | `harness:${string}` | `dup:${string}`;

interface DuplicatedFrame {
  id: string;
  sourceKey: CanvasArtboardKey;
  label: string;
  kind: 'desktop' | 'mobile';
  width: number;
  height: number;
  html: string;
  x: number;
  y: number;
}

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
  const [proUpgradeOpen, setProUpgradeOpen] = useState(false);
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
  const [revisionTargetMode, setRevisionTargetMode] = useState<'internal' | 'mcp'>('internal');
  const [mcpQueuedNotice, setMcpQueuedNotice] = useState<{
    prdId: string;
    targetLabel: string;
  } | null>(null);
  const [revertingFrameId, setRevertingFrameId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Connection selector popup state & mobile bottom sheets
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [actionMenuOpen, setActionMenuOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [tokensSheetOpen, setTokensSheetOpen] = useState(false);
  const [tokenOverrides, setTokenOverrides] = useState<DesignTokenOverrides>({});
  const [duplicatedFrames, setDuplicatedFrames] = useState<DuplicatedFrame[]>([]);
  const [selectedFrameKey, setSelectedFrameKey] = useState<CanvasArtboardKey | null>(null);
  const [pendingDeleteFrame, setPendingDeleteFrame] = useState<{
    key: CanvasArtboardKey;
    label: string;
    isHarness: boolean;
    harnessFrameId?: string;
  } | null>(null);
  const [isCameraAnimating, setIsCameraAnimating] = useState(false);
  const cameraAnimTimerRef = useRef<number | null>(null);
  const [selectorPos, setSelectorPos] = useState<{ top: number; left: number }>({ top: 68, left: 16 });
  const [exportPos, setExportPos] = useState<{ top: number; right: number }>({ top: 68, right: 16 });

  const topBarRef = useRef<HTMLElement | null>(null);
  const bottomDockRef = useRef<HTMLDivElement | null>(null);
  const selectorBtnRef = useRef<HTMLButtonElement | null>(null);
  const exportBtnRef = useRef<HTMLButtonElement | null>(null);

  // Canvas interaction states
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const frameNodeRefs = useRef<Map<CanvasArtboardKey, HTMLElement>>(new Map());
  const setFrameNodeRef = useCallback((key: CanvasArtboardKey, el: HTMLElement | null) => {
    if (el) {
      frameNodeRefs.current.set(key, el);
    } else {
      frameNodeRefs.current.delete(key);
    }
  }, []);
  const [liteMode, setLiteMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const saved = window.localStorage.getItem('canvas-lite-mode');
      if (saved === '1' || saved === 'true') return true;
      if (saved === '0' || saved === 'false') return false;
    } catch {
      // Ignore storage access errors
    }
    return window.innerWidth <= 640;
  });
  const handleToggleLiteMode = useCallback(() => {
    setLiteMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('canvas-lite-mode', next ? '1' : '0');
      } catch {
        // Ignore storage access errors
      }
      return next;
    });
  }, []);
  const viewportSizeRef = useRef<{ width: number; height: number }>({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800
  });
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>(
    () => viewportSizeRef.current
  );
  const [positions, setPositions] = useState<ArtboardPositions>(getDefaultArtboardPositions);
  const [camera, setCamera] = useState<CameraState>(() => {
    if (typeof window === 'undefined') return { x: 640, y: 320, zoom: 1 };
    return computeCenteredEmptyCamera(window.innerWidth, Math.max(400, window.innerHeight - 104));
  });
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
  const camRafRef = useRef<number | null>(null);
  const pendingCamRef = useRef<CameraState | null>(null);
  const wheelCommitTimerRef = useRef<number | null>(null);
  const dragRafRef = useRef<number | null>(null);
  const liveDragPosRef = useRef<{ id: CanvasArtboardKey; x: number; y: number } | null>(null);
  const isInteractingDomRef = useRef(false);

  useEffect(() => {
    if (!isInteractingDomRef.current && wheelCommitTimerRef.current === null) {
      cameraRef.current = camera;
    }
  }, [camera]);

  const applyCameraToDom = useCallback((cam: CameraState) => {
    const stageEl = stageRef.current;
    if (stageEl) {
      stageEl.style.transform = `translate3d(${cam.x}px, ${cam.y}px, 0) scale(${cam.zoom})`;
      const selRing = Math.min(40, Math.max(1.5, 2 / Math.max(cam.zoom, MIN_CANVAS_ZOOM)));
      stageEl.style.setProperty('--sel-ring', `${selRing}px`);
    }
    const vpEl = viewportRef.current;
    if (vpEl) {
      const g = Math.max(10, 22 * cam.zoom);
      vpEl.style.backgroundPosition = `${cam.x}px ${cam.y}px`;
      vpEl.style.backgroundSize = `${g}px ${g}px`;
    }
  }, []);

  const cancelCameraAnimation = useCallback(() => {
    if (cameraAnimTimerRef.current !== null) {
      window.clearTimeout(cameraAnimTimerRef.current);
      cameraAnimTimerRef.current = null;
    }
    const stageEl = stageRef.current;
    if (stageEl) {
      stageEl.classList.remove('is-animating');
    }
    setIsCameraAnimating((prev) => (prev ? false : prev));
  }, []);

  const setInteractingDom = useCallback((active: boolean) => {
    isInteractingDomRef.current = active;
    const vpEl = viewportRef.current;
    if (!vpEl) return;
    if (active) {
      vpEl.classList.add('is-interacting');
    } else {
      vpEl.classList.remove('is-interacting');
    }
  }, []);

  const scheduleCameraFrame = useCallback(
    (nextCam: CameraState) => {
      cameraRef.current = nextCam;
      pendingCamRef.current = nextCam;
      if (camRafRef.current !== null) return;
      camRafRef.current = window.requestAnimationFrame(() => {
        camRafRef.current = null;
        const cam = pendingCamRef.current;
        if (cam) {
          applyCameraToDom(cam);
        }
      });
    },
    [applyCameraToDom]
  );

  const commitCamera = useCallback(
    (nextCam?: CameraState) => {
      if (camRafRef.current !== null) {
        window.cancelAnimationFrame(camRafRef.current);
        camRafRef.current = null;
      }
      const cam = nextCam ?? pendingCamRef.current ?? cameraRef.current;
      pendingCamRef.current = null;
      cameraRef.current = cam;
      applyCameraToDom(cam);
      setCamera(cam);
    },
    [applyCameraToDom]
  );

  const commitDraggedPosition = useCallback(() => {
    if (dragRafRef.current !== null) {
      window.cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
    }
    const pending = liveDragPosRef.current;
    if (!pending) return;
    liveDragPosRef.current = null;
    const node = frameNodeRefs.current.get(pending.id);
    if (node) {
      node.style.transform = `translate3d(${pending.x}px, ${pending.y}px, 0)`;
    }
    if (pending.id.startsWith('harness:')) {
      const frameId = pending.id.slice('harness:'.length);
      manualHarnessPositionsRef.current.add(frameId);
      setHarnessPositions((prev) => ({
        ...prev,
        [frameId]: { x: pending.x, y: pending.y }
      }));
    } else if (pending.id.startsWith('dup:')) {
      const dupId = pending.id.slice('dup:'.length);
      setDuplicatedFrames((prev) =>
        prev.map((item) =>
          item.id === dupId ? { ...item, x: pending.x, y: pending.y } : item
        )
      );
    } else {
      const baseId = pending.id as ArtboardId;
      setPositions((prev) => ({
        ...prev,
        [baseId]: { x: pending.x, y: pending.y }
      }));
    }
  }, []);

  useEffect(() => {
    const el = viewportRef.current;
    const updateSize = () => {
      const w = el?.clientWidth || window.innerWidth;
      const h = el?.clientHeight || window.innerHeight;
      if (
        w > 0 &&
        h > 0 &&
        (w !== viewportSizeRef.current.width || h !== viewportSizeRef.current.height)
      ) {
        viewportSizeRef.current = { width: w, height: h };
        setViewportSize({ width: w, height: h });
      }
    };
    updateSize();
    let ro: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateSize);
      ro.observe(el);
    }
    window.addEventListener('resize', updateSize);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [viewMode]);

  const mountedIframeKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    clearPreparedSrcDocCache();
    mountedIframeKeysRef.current = new Set();
    return () => {
      clearPreparedSrcDocCache();
    };
  }, [activePrdId]);

  useEffect(() => {
    return () => {
      if (camRafRef.current !== null) window.cancelAnimationFrame(camRafRef.current);
      if (dragRafRef.current !== null) window.cancelAnimationFrame(dragRafRef.current);
      if (wheelCommitTimerRef.current !== null) window.clearTimeout(wheelCommitTimerRef.current);
    };
  }, []);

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

  const rawTokens = useMemo(
    () => extractTokensFromCanvas(canvasHtml, activePresetMeta, designMd),
    [canvasHtml, activePresetMeta, designMd]
  );

  const tokens = useMemo(() => {
    const pair = tokenOverrides.fontPairId
      ? DESIGN_FONT_PAIRS.find((item) => item.id === tokenOverrides.fontPairId)
      : undefined;
    return {
      ...rawTokens,
      accent: tokenOverrides.accent || rawTokens.accent,
      headingFont: pair?.heading || rawTokens.headingFont,
      bodyFont: pair?.body || rawTokens.bodyFont,
      monoFont: pair?.mono || rawTokens.monoFont,
      radius: tokenOverrides.radius || rawTokens.radius
    };
  }, [rawTokens, tokenOverrides]);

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

  const getViewportMetrics = useCallback(() => {
    const vpRect = viewportRef.current?.getBoundingClientRect();
    const w = vpRect && vpRect.width > 0 ? vpRect.width : (typeof window !== 'undefined' ? window.innerWidth : 1280);
    const h = vpRect && vpRect.height > 0 ? vpRect.height : (typeof window !== 'undefined' ? Math.max(400, window.innerHeight - 104) : 700);
    const dockHeight = bottomDockRef.current?.getBoundingClientRect().height ?? (w < 640 ? 116 : 86);
    return {
      width: w,
      height: h,
      insets: {
        top: w < 640 ? 28 : 42,
        bottom: Math.min(h * 0.42, dockHeight + 24),
        left: w < 640 ? 18 : 48,
        right: w < 640 ? 18 : 48
      }
    };
  }, []);

  const triggerSmoothCamera = useCallback((nextCam: CameraState) => {
    setIsCameraAnimating(true);
    setCamera(nextCam);
    if (cameraAnimTimerRef.current !== null) {
      window.clearTimeout(cameraAnimTimerRef.current);
    }
    cameraAnimTimerRef.current = window.setTimeout(() => {
      setIsCameraAnimating(false);
      cameraAnimTimerRef.current = null;
    }, 390);
  }, []);

  const duplicatedFramesRef = useRef(duplicatedFrames);
  duplicatedFramesRef.current = duplicatedFrames;

  const prevTotalFramesRef = useRef(0);

  const fitCanvas = useCallback(
    (customPositions?: ArtboardPositions, animate = false) => {
      const includeBase = Boolean(canvasHtmlRef.current);
      const extraBoxes: CanvasBoundingBox[] = [];
      let cursorX = 0;
      for (const frame of harnessFramesRef.current) {
        const pos = harnessPositionsRef.current[frame.frameId] ?? { x: cursorX, y: includeBase ? 920 : 0 };
        extraBoxes.push({ x: pos.x, y: pos.y, width: frame.width, height: frame.height });
        cursorX = Math.max(cursorX, pos.x + frame.width + 70);
      }
      for (const dup of duplicatedFramesRef.current) {
        extraBoxes.push({ x: dup.x, y: dup.y, width: dup.width, height: dup.height });
      }
      const { width, height, insets } = getViewportMetrics();
      if (!includeBase && extraBoxes.length === 0) {
        const emptyCam = computeCenteredEmptyCamera(width, height, insets);
        if (animate) {
          triggerSmoothCamera(emptyCam);
        } else {
          setCamera(emptyCam);
        }
        return;
      }
      const nextCam = computeFitCamera(
        customPositions ?? positionsRef.current,
        width,
        height,
        extraBoxes,
        insets,
        includeBase
      );
      if (animate) {
        triggerSmoothCamera(nextCam);
      } else {
        setCamera(nextCam);
      }
    },
    [getViewportMetrics, triggerSmoothCamera]
  );

  useEffect(() => {
    const defaults = getDefaultArtboardPositions();
    setPositions(defaults);
    setHarnessPositions({});
    setDuplicatedFrames([]);
    setSelectedFrameKey(null);
    setTokenOverrides({});
    manualHarnessPositionsRef.current.clear();
    lastSyncedDesignMdRef.current = '';
    prevTotalFramesRef.current = 0;
    const raf = window.requestAnimationFrame(() => {
      fitCanvas(defaults, false);
    });
    const onResize = () => fitCanvas(positionsRef.current, false);
    window.addEventListener('resize', onResize);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
  }, [activePrdId, fitCanvas]);

  const hasGeneratedCanvas = Boolean(canvasHtml);
  const renderableFrames = useMemo(
    () =>
      getCanvasRenderableFrames({
        hasGeneratedCanvas,
        harnessFrameIds: harnessFrames.map((f) => f.frameId),
        duplicatedFrameIds: duplicatedFrames.map((d) => d.id)
      }),
    [duplicatedFrames, harnessFrames, hasGeneratedCanvas]
  );

  // Auto-fit smoothly right when the first frame appears (AI internal or MCP push_canvas_frame)
  useEffect(() => {
    const prevCount = prevTotalFramesRef.current;
    const nextCount = renderableFrames.length;
    prevTotalFramesRef.current = nextCount;
    if (prevCount === 0 && nextCount > 0) {
      const raf = window.requestAnimationFrame(() => {
        fitCanvas(positionsRef.current, true);
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [fitCanvas, renderableFrames.length]);

  useEffect(() => {
    return () => {
      if (cameraAnimTimerRef.current !== null) {
        window.clearTimeout(cameraAnimTimerRef.current);
      }
    };
  }, []);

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
    const prevList = harnessFramesRef.current;
    const prevById = new Map(prevList.map((f) => [f.frameId, f]));
    const prevSigs = prevHarnessSigRef.current;
    const nextSigs = new Map<string, string>();
    const changed: Array<{ frameId: string; mode: 'entering' | 'updating' }> = [];
    let anyStructureOrContentChanged = frames.length !== prevList.length;

    const stabilizedFrames: HarnessCanvasFrame[] = frames.map((frame, idx) => {
      const prevFrame = prevById.get(frame.frameId);
      const isIdentical =
        prevFrame !== undefined &&
        prevFrame.version === frame.version &&
        prevFrame.html === frame.html &&
        prevFrame.label === frame.label &&
        prevFrame.kind === frame.kind &&
        prevFrame.width === frame.width &&
        prevFrame.height === frame.height &&
        prevFrame.hasPreviousVersion === frame.hasPreviousVersion;

      const sig = `${frame.version ?? 0}|${frame.width}x${frame.height}|${frame.html.length}|${frame.html.slice(0, 32)}|${frame.html.slice(-32)}`;
      nextSigs.set(frame.frameId, sig);
      const prevSig = prevSigs.get(frame.frameId);
      if (prevSig === undefined) {
        changed.push({ frameId: frame.frameId, mode: 'entering' });
      } else if (!isIdentical && prevFrame && (prevFrame.version !== frame.version || prevFrame.html !== frame.html)) {
        changed.push({ frameId: frame.frameId, mode: 'updating' });
      }

      if (isIdentical) {
        if (prevList[idx]?.frameId !== frame.frameId) {
          anyStructureOrContentChanged = true;
        }
        return prevFrame;
      }
      anyStructureOrContentChanged = true;
      return frame;
    });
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

    if (!anyStructureOrContentChanged) {
      return;
    }

    setHarnessFrames(stabilizedFrames);
    setHarnessPositions((prev) =>
      computeHarnessFramePositions(stabilizedFrames, prev, manualHarnessPositionsRef.current)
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
      const [framesRes, feedbackRes] = await Promise.allSettled([
        fetchUserBridgeFrames(targetPrdId),
        fetchUserCanvasFeedback(targetPrdId, 'all')
      ]);
      if (activeLivePrdIdRef.current !== targetPrdId) return;

      if (feedbackRes.status === 'fulfilled') {
        setCanvasFeedback(feedbackRes.value.feedback);
      }

      if (framesRes.status === 'fulfilled') {
        const data = framesRes.value;
        applyHarnessFrames(data.frames);
        setHarnessSyncMode('rest');
        setHarnessSyncError(null);
        showToast(
          data.frames.length > 0
            ? `${data.frames.length} frame live diperbarui.`
            : 'Belum ada frame live untuk proyek ini.'
        );
      } else {
        throw framesRes.reason;
      }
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

    const loadFeedbackViaRestFallback = async () => {
      try {
        const fbRes = await fetchUserCanvasFeedback(prdKey, 'all');
        if (cancelled || activeLivePrdIdRef.current !== prdKey) return;
        setCanvasFeedback(fbRes.feedback);
      } catch (fbErr) {
        console.warn('[Harness Feedback REST Fallback]', fbErr instanceof Error ? fbErr.message : 'unknown');
      }
    };

    const unsubFeedback = subscribeCanvasFeedback(
      prdKey,
      (items) => {
        if (cancelled || activeLivePrdIdRef.current !== prdKey) return;
        setCanvasFeedback(items);
      },
      (err) => {
        console.warn('[Harness Feedback Sync]', err.message);
        void loadFeedbackViaRestFallback();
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
    if (!selectorOpen && !exportMenuOpen) return;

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
    };

    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setSelectorOpen(false);
        setExportMenuOpen(false);
      }
    };

    syncPopoverPositions();
    window.addEventListener('resize', syncPopoverPositions);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('resize', syncPopoverPositions);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [selectorOpen, exportMenuOpen]);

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

      cancelCameraAnimation();
      setInteractingDom(true);
      const prev = cameraRef.current;
      const delta = -event.deltaY;
      const factor = Math.exp(delta * 0.0016);
      const nextZoom = clampCanvasZoom(prev.zoom * factor);
      const scale = nextZoom / prev.zoom;
      scheduleCameraFrame({
        x: anchorX - (anchorX - prev.x) * scale,
        y: anchorY - (anchorY - prev.y) * scale,
        zoom: nextZoom
      });

      if (wheelCommitTimerRef.current !== null) {
        window.clearTimeout(wheelCommitTimerRef.current);
      }
      wheelCommitTimerRef.current = window.setTimeout(() => {
        wheelCommitTimerRef.current = null;
        commitCamera(cameraRef.current);
        if (!panStartRef.current && !dragStartRef.current && !pinchRef.current) {
          setInteractingDom(false);
        }
      }, 120);
    };

    const startPinch = (t0: Touch, t1: Touch) => {
      cancelCameraAnimation();
      const rect = el.getBoundingClientRect();
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY) || 1;
      const midX = (t0.clientX + t1.clientX) / 2 - rect.left;
      const midY = (t0.clientY + t1.clientY) / 2 - rect.top;

      panStartRef.current = null;
      dragStartRef.current = null;
      liveDragPosRef.current = null;
      setIsPanning(false);
      setDraggingId(null);
      setInteractingDom(true);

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

        scheduleCameraFrame({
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
        commitCamera(cameraRef.current);
        setIsPanning(false);
        if (!dragStartRef.current && wheelCommitTimerRef.current === null) {
          setInteractingDom(false);
        }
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
  }, [cancelCameraAnimation, commitCamera, scheduleCameraFrame, setInteractingDom, viewMode]);

  const zoomAtCenter = (targetZoom: number) => {
    cancelCameraAnimation();
    const el = viewportRef.current;
    const rect = el?.getBoundingClientRect();
    const cx = rect ? rect.width / 2 : 640;
    const cy = rect ? rect.height / 2 : 400;

    const prev = cameraRef.current;
    const nextZoom = clampCanvasZoom(targetZoom);
    const scale = nextZoom / prev.zoom;
    commitCamera({
      x: cx - (cx - prev.x) * scale,
      y: cy - (cy - prev.y) * scale,
      zoom: nextZoom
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
      target.closest(
        '.design-toolbar, .spatial-popover, .spatial-frame__head, .spatial-frame__actions, .spatial-frame, button, input, a'
      )
    ) {
      return;
    }

    setExportMenuOpen(false);
    setSelectorOpen(false);
    setActionMenuOpen(false);
    setSelectedFrameKey(null);

    if (event.pointerType === 'mouse' && event.button !== 0 && event.button !== 1) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    panStartRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      camX: cameraRef.current.x,
      camY: cameraRef.current.y
    };
    cancelCameraAnimation();
    setInteractingDom(true);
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
      const nextX = Math.round(drag.origX + dx);
      const nextY = Math.round(drag.origY + dy);
      liveDragPosRef.current = { id: drag.id, x: nextX, y: nextY };
      if (dragRafRef.current === null) {
        dragRafRef.current = window.requestAnimationFrame(() => {
          dragRafRef.current = null;
          const pending = liveDragPosRef.current;
          if (!pending) return;
          const node = frameNodeRefs.current.get(pending.id);
          if (node) {
            node.style.transform = `translate3d(${pending.x}px, ${pending.y}px, 0)`;
          }
        });
      }
      return;
    }

    if (panStartRef.current && panStartRef.current.pointerId === event.pointerId) {
      const pan = panStartRef.current;
      const dx = event.clientX - pan.clientX;
      const dy = event.clientY - pan.clientY;
      scheduleCameraFrame({
        x: pan.camX + dx,
        y: pan.camY + dy,
        zoom: cameraRef.current.zoom
      });
    }
  };

  const handleViewportPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') {
      activeTouchIdsRef.current.delete(event.pointerId);
    }
    if (dragStartRef.current && dragStartRef.current.pointerId === event.pointerId) {
      dragStartRef.current = null;
      commitDraggedPosition();
      setDraggingId(null);
    }
    if (panStartRef.current && panStartRef.current.pointerId === event.pointerId) {
      panStartRef.current = null;
      commitCamera(cameraRef.current);
      setIsPanning(false);
    }
    if (
      !dragStartRef.current &&
      !panStartRef.current &&
      !pinchRef.current &&
      wheelCommitTimerRef.current === null
    ) {
      setInteractingDom(false);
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
    setSelectedFrameKey(id);
    setExportMenuOpen(false);
    setSelectorOpen(false);

    let pos: ArtboardPosition = { x: 0, y: 0 };
    if (id.startsWith('harness:')) {
      pos = harnessPositionsRef.current[id.slice('harness:'.length)] ?? { x: 0, y: 920 };
    } else if (id.startsWith('dup:')) {
      const dup = duplicatedFramesRef.current.find((item) => item.id === id.slice('dup:'.length));
      pos = dup ? { x: dup.x, y: dup.y } : { x: 0, y: 920 };
    } else {
      pos = positionsRef.current[id as ArtboardId];
    }

    dragStartRef.current = {
      id,
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      origX: pos.x,
      origY: pos.y
    };
    cancelCameraAnimation();
    setInteractingDom(true);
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

  const buildMcpAgentPrompt = useCallback(
    (prdId: string) =>
      `Cek antrean revisi desain di Promptin.Aja pakai tool list_canvas_feedback untuk proyek ${prdId}, terapkan revisi ke frame terkait dengan push_canvas_frame, lalu tandai selesai memakai resolve_canvas_feedback.`,
    []
  );

  const handleCopyMcpAgentPrompt = useCallback(
    (prdId?: string | null) => {
      const targetId = prdId || livePrdId;
      if (!targetId) {
        showToast('Pilih atau simpan proyek PRD terlebih dahulu.');
        return;
      }
      copyText(buildMcpAgentPrompt(targetId))
        .then(() => showToast('Perintah untuk agen disalin ke papan klip.'))
        .catch(() => showToast('Gagal menyalin perintah otomatis.'));
    },
    [buildMcpAgentPrompt, livePrdId, showToast]
  );

  const handleCreateFeedback = async (
    message: string,
    target?: { frameId: string | null; label: string | null }
  ) => {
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
      showToast('Simpan atau pilih PRD terlebih dahulu untuk mengirim revisi ke Agen MCP.');
      return false;
    }
    const targetFrameId = target?.frameId ? target.frameId.trim() : null;
    const targetScope: 'frame' | 'all' = targetFrameId ? 'frame' : 'all';
    const targetFrameName =
      targetScope === 'frame' ? (target?.label?.trim() || targetFrameId) : null;
    setSubmittingFeedback(true);
    try {
      const res = await createUserCanvasFeedback(livePrdId, {
        message: cleanMsg,
        targetScope,
        targetFrameId,
        targetFrameName
      });
      setCanvasFeedback((prev) => {
        const deduped = prev.filter((item) => item.id !== res.feedback.id);
        return [res.feedback, ...deduped];
      });
      setMcpQueuedNotice({
        prdId: livePrdId,
        targetLabel: targetFrameName || 'Semua Frame'
      });
      showToast('Revisi masuk ke antrean Agen MCP.');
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
    const nextStatus = item.status === 'resolved' ? 'pending' : 'resolved';
    setBusyFeedbackId(item.id);
    try {
      const res = await updateUserCanvasFeedback(livePrdId, item.id, nextStatus);
      setCanvasFeedback((prev) =>
        prev.map((curr) => (curr.id === item.id ? res.feedback : curr))
      );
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
      setCanvasFeedback((prev) => prev.filter((curr) => curr.id !== feedbackId));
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

  const mcpModeActive = revisionTargetMode === 'mcp';
  const pendingFeedbackItems = useMemo(
    () => canvasFeedback.filter((item) => item.status === 'pending'),
    [canvasFeedback]
  );
  const resolvedFeedbackItems = useMemo(
    () => canvasFeedback.filter((item) => item.status === 'resolved'),
    [canvasFeedback]
  );
  const openFeedbackCount = pendingFeedbackItems.length;

  const allSwitcherFrames = useMemo<SwitcherFrameItem[]>(() => {
    const baseItems: SwitcherFrameItem[] = hasGeneratedCanvas
      ? ARTBOARD_SPECS.map((spec) => ({
          key: spec.id,
          label: spec.title,
          code: spec.code,
          dimensions: spec.dimensions,
          width: spec.width,
          height: spec.height,
          kind: spec.id,
          hasHtml: spec.id === 'desktop' || spec.id === 'mobile' ? hasGeneratedCanvas : true,
          accentHex: tokens.accent
        }))
      : [];
    const liveItems: SwitcherFrameItem[] = harnessFrames.map((frame, idx) => ({
      key: `harness:${frame.frameId}`,
      label: frame.label,
      code: `L${String(idx + 1).padStart(2, '0')}`,
      dimensions: `${frame.width} × ${frame.height}`,
      width: frame.width,
      height: frame.height,
      kind: frame.kind === 'mobile' ? 'mobile' : 'desktop',
      hasHtml: Boolean(frame.html),
      isHarness: true,
      accentHex: tokens.accent
    }));
    const dupItems: SwitcherFrameItem[] = duplicatedFrames.map((dup, idx) => ({
      key: `dup:${dup.id}`,
      label: dup.label,
      code: `C${String(idx + 1).padStart(2, '0')}`,
      dimensions: `${dup.width} × ${dup.height}`,
      width: dup.width,
      height: dup.height,
      kind: dup.kind,
      hasHtml: Boolean(dup.html),
      isDuplicate: true,
      accentHex: tokens.accent
    }));
    return [...baseItems, ...liveItems, ...dupItems];
  }, [duplicatedFrames, harnessFrames, hasGeneratedCanvas, tokens.accent]);

  const selectedFrameIndex = useMemo(() => {
    if (!selectedFrameKey) return 0;
    const idx = allSwitcherFrames.findIndex((item) => item.key === selectedFrameKey);
    return idx >= 0 ? idx + 1 : 0;
  }, [allSwitcherFrames, selectedFrameKey]);

  const selectedFrameInfo = useMemo(
    () => (selectedFrameKey ? allSwitcherFrames.find((item) => item.key === selectedFrameKey) ?? null : null),
    [allSwitcherFrames, selectedFrameKey]
  );

  const selectedHarnessFrameId = useMemo(() => {
    if (!selectedFrameKey) return null;
    if (selectedFrameKey.startsWith('harness:')) return selectedFrameKey.slice('harness:'.length);
    if (selectedFrameKey.startsWith('dup:')) {
      const cleaned = selectedFrameKey.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64);
      return cleaned || null;
    }
    return selectedFrameKey;
  }, [selectedFrameKey]);

  const getFrameBox = useCallback((key: CanvasArtboardKey): CanvasBoundingBox | null => {
    const spec = ARTBOARD_SPECS.find((s) => s.id === key);
    if (spec) {
      const pos = positionsRef.current[spec.id];
      return { x: pos.x, y: pos.y, width: spec.width, height: spec.height };
    }
    if (key.startsWith('harness:')) {
      const frameId = key.slice('harness:'.length);
      const idx = harnessFramesRef.current.findIndex((f) => f.frameId === frameId);
      if (idx < 0) return null;
      const frame = harnessFramesRef.current[idx];
      const pos = harnessPositionsRef.current[frameId] ?? { x: idx * (frame.width + 70), y: 920 };
      return { x: pos.x, y: pos.y, width: frame.width, height: frame.height };
    }
    if (key.startsWith('dup:')) {
      const dupId = key.slice('dup:'.length);
      const dup = duplicatedFramesRef.current.find((d) => d.id === dupId);
      if (!dup) return null;
      return { x: dup.x, y: dup.y, width: dup.width, height: dup.height };
    }
    return null;
  }, []);

  const handleFocusFrame = useCallback(
    (key: CanvasArtboardKey) => {
      const box = getFrameBox(key);
      if (!box) return;
      setSelectedFrameKey(key);
      setTopArtboardId(key);
      const { width, height, insets } = getViewportMetrics();
      const nextCam = computeFocusFrameCamera(box, width, height, insets);
      triggerSmoothCamera(nextCam);
    },
    [getFrameBox, getViewportMetrics, triggerSmoothCamera]
  );

  const handleDuplicateFrame = useCallback(
    (sourceKey: CanvasArtboardKey) => {
      const box = getFrameBox(sourceKey);
      if (!box) return;
      let label = 'Salinan Frame';
      let kind: 'desktop' | 'mobile' = 'desktop';
      let html = canvasHtmlRef.current;

      if (sourceKey.startsWith('harness:')) {
        const frame = harnessFramesRef.current.find(
          (f) => f.frameId === sourceKey.slice('harness:'.length)
        );
        if (!frame) return;
        label = `${frame.label} (Salinan)`;
        kind = frame.kind === 'mobile' ? 'mobile' : 'desktop';
        html = frame.html;
      } else if (sourceKey.startsWith('dup:')) {
        const dup = duplicatedFramesRef.current.find((d) => d.id === sourceKey.slice('dup:'.length));
        if (!dup) return;
        label = `${dup.label.replace(/\s*\(Salinan\)$/i, '')} (Salinan)`;
        kind = dup.kind;
        html = dup.html;
      } else {
        const spec = ARTBOARD_SPECS.find((s) => s.id === sourceKey);
        if (!spec) return;
        label = `${spec.title} (Salinan)`;
        kind = spec.id === 'mobile' ? 'mobile' : 'desktop';
        html = canvasHtmlRef.current;
      }

      const newId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const nextDup: DuplicatedFrame = {
        id: newId,
        sourceKey,
        label,
        kind,
        width: box.width,
        height: box.height,
        html,
        x: box.x + box.width + 64,
        y: box.y + 24
      };
      setDuplicatedFrames((prev) => [...prev, nextDup]);
      const nextKey: CanvasArtboardKey = `dup:${newId}`;
      setSelectedFrameKey(nextKey);
      setTopArtboardId(nextKey);
      showToast(`Duplikat "${label}" ditambahkan.`);
    },
    [getFrameBox, showToast]
  );

  const handleConfirmDeleteFrame = useCallback(() => {
    if (!pendingDeleteFrame) return;
    if (pendingDeleteFrame.isHarness && pendingDeleteFrame.harnessFrameId && livePrdId) {
      const targetId = pendingDeleteFrame.harnessFrameId;
      const targetLabel = pendingDeleteFrame.label;
      void deleteUserBridgeFrame(livePrdId, targetId)
        .then(() => {
          showToast(`Frame "${targetLabel}" dihapus.`);
          setSelectedFrameKey((prev) => (prev === `harness:${targetId}` ? null : prev));
          if (harnessSyncMode === 'rest') {
            void handleRefreshHarnessFrames();
          }
        })
        .catch((err) =>
          showToast(err instanceof Error ? err.message : 'Gagal menghapus frame.')
        );
    } else if (pendingDeleteFrame.key.startsWith('dup:')) {
      const dupId = pendingDeleteFrame.key.slice('dup:'.length);
      setDuplicatedFrames((prev) => prev.filter((item) => item.id !== dupId));
      setSelectedFrameKey((prev) => (prev === pendingDeleteFrame.key ? null : prev));
      showToast(`Salinan "${pendingDeleteFrame.label}" dihapus.`);
    }
  }, [harnessSyncMode, livePrdId, pendingDeleteFrame, showToast]);

  const handleTokenOverridesChange = useCallback(
    (next: DesignTokenOverrides) => {
      setTokenOverrides(next);
      const updatedMd = applyTokenOverridesToDesignMd(designMdRef.current, next);
      setDesignMd(updatedMd);
      saveDesignStateToStorage(activePrdId, {
        designMd: updatedMd,
        canvasHtml: canvasHtmlRef.current,
        presetId: presetIdRef.current,
        canvasRevision: canvasRevisionRef.current,
        updatedAt: new Date().toISOString()
      });
    },
    [activePrdId]
  );

  const handleResetTokenOverrides = useCallback(() => {
    handleTokenOverridesChange({});
    showToast('Token desain dikembalikan ke bawaan.');
  }, [handleTokenOverridesChange, showToast]);

  const handleBottomFormSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (mcpModeActive) {
      if (submittingFeedback) return;
      const ok = await handleCreateFeedback(
        canvasRevision,
        selectedFrameInfo && selectedHarnessFrameId
          ? { frameId: selectedHarnessFrameId, label: selectedFrameInfo.label }
          : { frameId: null, label: null }
      );
      if (ok) {
        setCanvasRevision('');
      }
      return;
    }
    await handleGenerateDesign(e);
  };

  const zoomPct = Math.round(camera.zoom * 100);
  const gridSpacing = Math.max(10, 22 * camera.zoom);
  const selectionRingPx = Math.min(40, Math.max(1.5, 2 / Math.max(camera.zoom, MIN_CANVAS_ZOOM)));
  const isInteracting = isPanning || draggingId !== null;
  const isCanvasEmpty = renderableFrames.length === 0;
  const frameVisibility = (idx: number) => idx < revealedCount;

  const iframeCulling = useMemo(() => {
    const prevMounted = mountedIframeKeysRef.current;
    const candidates: IframeCullingCandidate[] = [];

    if (canvasHtml) {
      candidates.push({
        key: 'desktop',
        box: {
          x: positions.desktop.x,
          y: positions.desktop.y,
          width: ARTBOARD_SPECS[1].width,
          height: ARTBOARD_SPECS[1].height
        },
        selected: selectedFrameKey === 'desktop',
        interactive: interactiveFrames.desktop,
        wasMounted: prevMounted.has('desktop')
      });
      candidates.push({
        key: 'mobile',
        box: {
          x: positions.mobile.x,
          y: positions.mobile.y,
          width: ARTBOARD_SPECS[2].width,
          height: ARTBOARD_SPECS[2].height
        },
        selected: selectedFrameKey === 'mobile',
        interactive: interactiveFrames.mobile,
        wasMounted: prevMounted.has('mobile')
      });
    }

    for (let i = 0; i < harnessFrames.length; i += 1) {
      const frame = harnessFrames[i];
      const key: CanvasArtboardKey = `harness:${frame.frameId}`;
      const pos = harnessPositions[frame.frameId] ?? {
        x: i * (frame.width + 70),
        y: 920
      };
      candidates.push({
        key,
        box: { x: pos.x, y: pos.y, width: frame.width, height: frame.height },
        selected: selectedFrameKey === key,
        interactive: Boolean(harnessInteractive[frame.frameId]),
        wasMounted: prevMounted.has(key)
      });
    }

    for (const dup of duplicatedFrames) {
      if (!dup.html) continue;
      const key: CanvasArtboardKey = `dup:${dup.id}`;
      candidates.push({
        key,
        box: { x: dup.x, y: dup.y, width: dup.width, height: dup.height },
        selected: selectedFrameKey === key,
        interactive: false,
        wasMounted: prevMounted.has(key)
      });
    }

    const visibleKeys = computeVisibleIframeKeys(
      candidates,
      camera,
      viewportSize.width,
      viewportSize.height,
      { liteMode }
    );

    return {
      visibleKeys,
      totalCount: candidates.length,
      culledCount: Math.max(0, candidates.length - visibleKeys.size)
    };
  }, [
    camera,
    canvasHtml,
    duplicatedFrames,
    harnessFrames,
    harnessInteractive,
    harnessPositions,
    interactiveFrames.desktop,
    interactiveFrames.mobile,
    liteMode,
    positions.desktop.x,
    positions.desktop.y,
    positions.mobile.x,
    positions.mobile.y,
    selectedFrameKey,
    viewportSize.height,
    viewportSize.width
  ]);

  useEffect(() => {
    mountedIframeKeysRef.current = iframeCulling.visibleKeys;
  }, [iframeCulling.visibleKeys]);

  const connectionStatus = harnessSyncMode === 'rest'
    ? { dot: 'bg-[#d97706]', label: 'REST Fallback', text: 'text-[#92400e]' }
    : hasRealPrd && isAuthenticatedUser && harnessFrames.length > 0
      ? { dot: 'bg-[#16a34a]', label: 'Sinkron', text: 'text-[#15803d]' }
      : hasRealPrd && isAuthenticatedUser
        ? { dot: 'bg-[#16a34a]', label: 'Terhubung', text: 'text-[#15803d]' }
        : { dot: 'bg-[#94a3b8]', label: 'Belum terhubung', text: 'text-[#64748b]' };

  const renderArtboardChrome = ({
    artboardKey,
    code,
    title,
    dimensions,
    width,
    liveBadge,
    isInteractive,
    onToggleInteractive,
    canDuplicate = true,
    canComment = false,
    onComment,
    canRevert = false,
    reverting = false,
    onRevert,
    canDelete = false,
    onDelete
  }: {
    artboardKey: CanvasArtboardKey;
    code: string;
    title: string;
    dimensions: string;
    width: number;
    liveBadge?: string;
    isInteractive?: boolean;
    onToggleInteractive?: () => void;
    canDuplicate?: boolean;
    canComment?: boolean;
    onComment?: () => void;
    canRevert?: boolean;
    reverting?: boolean;
    onRevert?: () => void;
    canDelete?: boolean;
    onDelete?: () => void;
  }) => {
    const isSelected = selectedFrameKey === artboardKey;
    const labelMetrics = computeFrameLabelMetrics(camera.zoom, width, isSelected);
    return (
      <div
        className={`spatial-frame__chrome${labelMetrics.stackChrome ? ' flex-col-reverse items-start gap-1.5' : ''}`}
        style={{
          bottom: `calc(100% + ${Math.round(9 * labelMetrics.invScale)}px)`,
          width: `${labelMetrics.chromeUnscaledWidth}px`,
          maxWidth: `${labelMetrics.chromeUnscaledWidth}px`,
          transform: `scale(${labelMetrics.invScale})`
        }}
      >
        <div
          className="spatial-frame__head w-full min-w-0 overflow-hidden"
          onPointerDown={(e) => handleArtboardHeaderPointerDown(artboardKey, e)}
          title={title}
        >
          {labelMetrics.showCompactLabel ? (
            <span className="mono spatial-frame__code leading-none truncate">
              {code.match(/\d+/)?.[0] ?? title.slice(0, 2).toUpperCase()}
            </span>
          ) : (
            <>
              {labelMetrics.showCode ? <span className="mono spatial-frame__code shrink-0">{code}</span> : null}
              <span className="spatial-frame__title min-w-0 truncate">{title}</span>
              {labelMetrics.showDimensions ? (
                <span className="mono spatial-frame__dim tabular-nums shrink-0">{dimensions}</span>
              ) : null}
              {liveBadge && labelMetrics.showLiveBadge ? (
                <span className="inline-flex items-center gap-1 font-mono text-[0.62rem] px-1.5 py-0.5 rounded-full bg-[#ecfdf5] text-[#15803d] border border-[#bbf7d0] shrink-0 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#15803d]" />
                  <span>{liveBadge}</span>
                </span>
              ) : null}
            </>
          )}
        </div>

        {isSelected ? (
          <div
            className="spatial-frame__actions"
            role="toolbar"
            aria-label={`Aksi cepat untuk ${title}`}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="spatial-frame__action-btn"
              onClick={() => handleFocusFrame(artboardKey)}
              title="Fokus ke frame ini"
            >
              <Crosshair size={12} aria-hidden="true" />
              <span>Fokus</span>
            </button>
            {canDuplicate ? (
              <button
                type="button"
                className="spatial-frame__action-btn"
                onClick={() => handleDuplicateFrame(artboardKey)}
                title="Duplikat frame"
              >
                <CopyPlus size={12} aria-hidden="true" />
                <span>Duplikat</span>
              </button>
            ) : null}
            {canComment && onComment ? (
              <button
                type="button"
                className="spatial-frame__action-btn"
                onClick={onComment}
                title="Tambah komentar / catatan revisi"
              >
                <MessageSquarePlus size={12} aria-hidden="true" />
                <span>Komentar</span>
              </button>
            ) : null}
            {onToggleInteractive ? (
              <button
                type="button"
                className={`spatial-frame__action-btn${isInteractive ? ' is-active' : ''}`}
                onClick={onToggleInteractive}
                title="Ubah mode klik di dalam preview"
              >
                {isInteractive ? <MousePointerClick size={12} /> : <Hand size={12} />}
                <span>{isInteractive ? 'Interaktif' : 'Pan'}</span>
              </button>
            ) : null}
            {canRevert && onRevert ? (
              <button
                type="button"
                disabled={reverting}
                className="spatial-frame__action-btn"
                onClick={onRevert}
                title="Kembalikan ke versi sebelumnya"
              >
                <RotateCcw size={12} aria-hidden="true" />
                <span>{reverting ? 'Memulihkan…' : 'Urungkan'}</span>
              </button>
            ) : null}
            {canDelete && onDelete ? (
              <button
                type="button"
                className="spatial-frame__action-btn is-danger"
                onClick={onDelete}
                title={`Hapus ${title}`}
                aria-label={`Hapus ${title}`}
              >
                <Trash2 size={12} aria-hidden="true" />
                <span>Hapus</span>
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[60] h-[100dvh] design-workspace-root flex flex-col bg-[#f5f6f8] text-[#171717] overflow-hidden overflow-x-clip overscroll-none select-none">
      {/* Compact 2-Row Top Header Bar (mobile-first >= 44px tap targets) */}
      <header
        ref={topBarRef}
        className="design-toolbar design-toolbar--top flex flex-col border-b border-[#e5e7eb] bg-white/95 backdrop-blur-md z-30 shrink-0"
      >
        {/* Row 1: Back (<-) | PRD Switcher (truncate) | Menu (...) on mobile, Inline Actions on desktop */}
        <div className="flex items-center justify-between gap-2 px-2.5 sm:px-4 md:px-5 py-1.5 min-h-[52px]">
          <button
            type="button"
            className="canvas-interactive inline-flex items-center justify-center w-11 h-11 md:w-auto md:px-3.5 md:gap-1.5 rounded-full border border-[#e5e7eb] bg-white text-xs font-medium text-[#171717] hover:border-[#171717] hover:shadow-sm shrink-0 whitespace-nowrap"
            onClick={() => {
              if (currentPrd && currentPrd.id !== 'sample') {
                navigate(`/editor?id=${currentPrd.id}`);
              } else {
                navigate('/buat');
              }
            }}
            aria-label="Kembali ke PRD"
          >
            <ArrowLeft size={16} className="md:w-[14px] md:h-[14px]" aria-hidden="true" />
            <span className="hidden lg:inline">Kembali ke PRD</span>
            <span className="hidden md:inline lg:hidden">Kembali</span>
          </button>

          {/* Center PRD connect / switcher dropdown */}
          <div className="relative min-w-0 flex-1 md:max-w-[300px] md:mr-auto md:ml-1">
            <button
              ref={selectorBtnRef}
              type="button"
              className="canvas-interactive flex w-full items-center justify-between gap-1.5 px-3 min-h-[44px] rounded-full border border-[#e5e7eb] bg-[#f8f9fb] text-xs font-medium text-[#171717] hover:border-[#4f46e5] hover:bg-white hover:shadow-sm min-w-0"
              onClick={() => {
                setSelectorOpen((prev) => !prev);
                setExportMenuOpen(false);
                setActionMenuOpen(false);
              }}
              aria-label={currentPrd ? `PRD aktif: ${currentPrd.title}` : 'Hubungkan PRD'}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <Link2 size={14} className="text-[#4f46e5] shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {currentPrd ? currentPrd.title : 'Hubungkan PRD'}
                </span>
              </span>
              <ChevronDown size={14} className="shrink-0 text-[#64748b]" aria-hidden="true" />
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
                      className="spatial-popover sm:w-80 max-h-96 overflow-y-auto bg-white border border-[#e5e7eb] rounded-2xl shadow-xl p-2"
                      style={{ top: `${selectorPos.top}px`, left: `${selectorPos.left}px` }}
                    >
                      <div className="px-3 py-2 border-b border-[#eceef2] flex items-center justify-between gap-2">
                        <span className="font-sans text-[0.6875rem] font-semibold tracking-[0.06em] text-[#64748b] uppercase">
                          PRD Terhubung
                        </span>
                        <button
                          type="button"
                          className="min-h-[36px] px-2 text-xs font-medium text-[#4f46e5] hover:underline"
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
                          <div className="px-3 py-4 text-xs text-center text-[#64748b]">
                            Belum ada PRD tersimpan. Buat PRD baru di tab Buat PRD.
                          </div>
                        ) : (
                          prds.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              className={`w-full text-left min-h-[44px] px-3 py-2 rounded-xl text-xs hover:bg-[#f5f3ff] transition flex flex-col justify-center gap-0.5 ${
                                p.id === activePrdId ? 'bg-[#eef2ff] font-medium text-[#4f46e5]' : ''
                              }`}
                              onClick={() => {
                                navigate(`/desain/${p.id}`);
                                setSelectorOpen(false);
                              }}
                            >
                              <span className="truncate">{p.title}</span>
                              <span className="font-mono text-[0.65rem] text-[#64748b]">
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

          {/* Mobile Menu Trigger (opens bottom sheet via createPortal) */}
          <button
            type="button"
            className="canvas-interactive md:hidden inline-flex items-center justify-center w-11 h-11 rounded-full border border-[#e5e7eb] bg-white text-[#171717] hover:border-[#4f46e5] hover:shadow-sm shrink-0"
            onClick={() => {
              setSelectorOpen(false);
              setExportMenuOpen(false);
              setActionMenuOpen(true);
            }}
            aria-label="Menu aksi kanvas"
            aria-haspopup="dialog"
          >
            <MoreVertical size={17} aria-hidden="true" />
          </button>

          {/* Desktop Inline Actions */}
          <div className="hidden md:flex items-center gap-2 shrink-0">
            {!canvasHtml ? (
              <button
                type="button"
                className="canvas-cta-primary inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full bg-[#171717] text-white text-xs font-medium hover:bg-[#4f46e5] disabled:opacity-50 whitespace-nowrap shrink-0"
                disabled={canvasLoading}
                onClick={() => handleGenerateDesign()}
              >
                <Sparkles size={13} className="shrink-0" aria-hidden="true" />
                <span className="hidden xl:inline">Bangun Desain dari PRD</span>
                <span className="xl:hidden">Bangun Desain</span>
              </button>
            ) : null}

            {isAuthenticatedUser && livePrdId ? (
              <button
                type="button"
                className="canvas-interactive inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-full border border-[#e5e7eb] bg-white text-xs font-medium text-[#171717] hover:border-[#4f46e5] hover:shadow-sm whitespace-nowrap shrink-0 disabled:opacity-55"
                disabled={refreshingFrames}
                onClick={() => void handleRefreshHarnessFrames()}
                title="Refresh Frame"
                aria-label="Refresh Frame"
              >
                <RefreshCw
                  size={13}
                  className={`text-[#4f46e5] shrink-0${refreshingFrames ? ' animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span className="hidden lg:inline">Refresh Frame</span>
              </button>
            ) : null}

            {isDeveloperMode ? (
              <button
                type="button"
                className="canvas-interactive inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full border border-[#e5e7eb] bg-white text-xs font-medium text-[#171717] hover:border-[#4f46e5] hover:shadow-sm whitespace-nowrap shrink-0 mode-inline-reveal"
                onClick={() => {
                  setExportMenuOpen(false);
                  setSelectorOpen(false);
                  setHarnessDialogOpen(true);
                }}
                aria-label="Hubungkan Harness"
              >
                <Plug size={13} className="text-[#4f46e5] shrink-0" aria-hidden="true" />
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

            {isDeveloperMode ? (
              <div className="shrink-0 mode-inline-reveal">
                <ModelSelector compact align="right" />
              </div>
            ) : null}

            <div className="relative shrink-0">
              <button
                ref={exportBtnRef}
                type="button"
                className="canvas-interactive inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full border border-[#e5e7eb] bg-white text-xs font-medium text-[#171717] hover:border-[#171717] hover:shadow-sm whitespace-nowrap shrink-0"
                onClick={() => {
                  setExportMenuOpen((prev) => !prev);
                  setSelectorOpen(false);
                }}
              >
                <span>Ekspor</span>
                <ChevronDown size={13} className="text-[#64748b]" aria-hidden="true" />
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

        {/* Row 2: Segmented Pill (Live Canvas | DESIGN.md) + Subtle Connection Status */}
        <div className="flex items-center justify-between gap-2 px-2.5 sm:px-4 md:px-5 py-1.5 border-t border-[#f0f1f4] bg-[#fafbfc]">
          <div className="flex items-center bg-[#eef0f4] p-0.5 rounded-full border border-[#e5e7eb] shrink-0">
            <button
              type="button"
              className={`min-h-[38px] px-3 sm:px-4 rounded-full text-xs font-medium transition whitespace-nowrap ${
                viewMode === 'canvas'
                  ? 'bg-white text-[#171717] shadow-xs'
                  : 'text-[#64748b] hover:text-[#171717]'
              }`}
              onClick={() => setViewMode('canvas')}
            >
              Live Canvas
            </button>
            <button
              type="button"
              className={`min-h-[38px] px-3 sm:px-4 rounded-full text-xs font-medium transition whitespace-nowrap ${
                viewMode === 'markdown'
                  ? 'bg-white text-[#171717] shadow-xs'
                  : 'text-[#64748b] hover:text-[#171717]'
              }`}
              onClick={() => setViewMode('markdown')}
            >
              DESIGN.md
            </button>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              role="switch"
              aria-checked={liteMode}
              onClick={handleToggleLiteMode}
              title="Mode Ringan: jeda animasi & sederhanakan efek blur pada frame"
              className={`hidden md:inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-full border text-[11px] font-medium transition whitespace-nowrap shrink-0 ${
                liteMode
                  ? 'bg-[#eef2ff] border-[#c7d2fe] text-[#4338ca]'
                  : 'bg-white border-[#e5e7eb] text-[#64748b] hover:border-[#4f46e5] hover:text-[#171717]'
              }`}
            >
              <Zap size={12} className="shrink-0" aria-hidden="true" />
              <span>Mode Ringan</span>
            </button>

            <div
              className="inline-flex items-center gap-1.5 text-[11px] font-medium min-w-0"
              aria-live="polite"
            >
              <span className={`w-2 h-2 rounded-full shrink-0 ${connectionStatus.dot}`} aria-hidden="true" />
              <span className={`truncate ${connectionStatus.text}`}>{connectionStatus.label}</span>
            </div>
          </div>
        </div>
      </header>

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
          data-live-iframes={iframeCulling.visibleKeys.size}
          data-culled-iframes={iframeCulling.culledCount}
          className={`flex-1 relative overflow-hidden touch-none select-none overscroll-none spatial-viewport${isPanning ? ' is-panning' : ''}${isInteracting ? ' is-interacting' : ''}${liteMode ? ' is-lite-mode' : ''}`}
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
            ref={stageRef}
            className={`spatial-stage absolute top-0 left-0${isCameraAnimating ? ' is-animating' : ''}`}
            style={{
              transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.zoom})`,
              transformOrigin: '0 0',
              ['--sel-ring' as string]: `${selectionRingPx}px`
            }}
          >
            {isCanvasEmpty ? (
              <div
                data-testid="canvas-empty-state"
                className="w-[min(calc(100vw-2rem),32rem)]"
                style={{ transform: 'translate(-50%, -50%)' }}
              >
                <div className="canvas-empty-card__inner rounded-3xl border border-[#e5e7eb] bg-white/95 backdrop-blur-md p-6 sm:p-8 text-center shadow-[0_18px_48px_rgba(15,23,42,0.08)]">
                  <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eef2ff] border border-[#c7d2fe] text-[#4338ca]">
                    <Layers size={22} aria-hidden="true" />
                  </div>
                  <h2 className="font-serif text-2xl sm:text-[1.75rem] font-normal text-[#171717] tracking-[-0.015em] leading-tight">
                    Kanvas masih kosong
                  </h2>
                  <p className="mt-2 text-sm text-[#525252] leading-relaxed">
                    Buat desain otomatis dari PRD atau dorong frame langsung dari agen MCP.
                  </p>

                  {canvasLoading ? (
                    <div className="mt-5 flex justify-center">
                      <LatticeLoader
                        grid={4}
                        pattern="sweep"
                        autoCycle
                        cyclePatterns={['sweep', 'pulse']}
                        shape="round"
                        color="#4338ca"
                        cellSize={5}
                        gap={3}
                        fontSize={12}
                        label={LIVE_STAGES[stageIdx]}
                      />
                    </div>
                  ) : (
                    <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
                      <button
                        type="button"
                        className="canvas-cta-primary inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-full bg-[#171717] text-white text-sm font-medium hover:bg-[#4f46e5] whitespace-nowrap shrink-0"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => void handleGenerateDesign()}
                      >
                        <Sparkles size={15} className="shrink-0" aria-hidden="true" />
                        <span>Bangun Desain dari PRD</span>
                      </button>
                      <button
                        type="button"
                        className="canvas-cta-secondary inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-full border border-[#e5e7eb] bg-white text-sm font-medium text-[#171717] hover:border-[#4f46e5] hover:text-[#4338ca] whitespace-nowrap shrink-0"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => {
                          setExportMenuOpen(false);
                          setSelectorOpen(false);
                          setHarnessDialogOpen(true);
                        }}
                      >
                        <Plug size={15} className="text-[#4f46e5] shrink-0" aria-hidden="true" />
                        <span>Hubungkan Agen MCP</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            {hasGeneratedCanvas ? (
              <>
            {/* FRAME 01: Design Tokens & Components */}
            <article
              ref={(el) => setFrameNodeRef('tokens', el)}
              className={`spatial-frame${topArtboardId === 'tokens' ? ' is-top' : ''}${selectedFrameKey === 'tokens' ? ' is-selected' : ''}${frameVisibility(0) ? ' is-revealed' : ' is-pending'}`}
              style={{
                width: ARTBOARD_SPECS[0].width,
                transform: `translate3d(${positions.tokens.x}px, ${positions.tokens.y}px, 0)`
              }}
              onClick={() => {
                setSelectedFrameKey('tokens');
                setTopArtboardId('tokens');
              }}
            >
              {renderArtboardChrome({
                artboardKey: 'tokens',
                code: ARTBOARD_SPECS[0].code,
                title: ARTBOARD_SPECS[0].title,
                dimensions: ARTBOARD_SPECS[0].dimensions,
                width: ARTBOARD_SPECS[0].width,
                canDuplicate: false
              })}

              <FrameTokensBoard
                sourceLabel={tokens.sourceLabel}
                prdTitle={dummyPrd.title}
                bg={tokens.bg}
                surface={tokens.surface}
                ink={tokens.ink}
                muted={tokens.muted}
                border={tokens.border}
                accent={tokens.accent}
                headingFont={tokens.headingFont}
                bodyFont={tokens.bodyFont}
                monoFont={tokens.monoFont}
                radius={tokens.radius}
                primaryFeature={uxSummary.mustFeatures[0] || 'Alur utama produk'}
              />
            </article>

            {/* FRAME 02: Desktop Screen (1280x800) */}
            <article
              ref={(el) => setFrameNodeRef('desktop', el)}
              className={`spatial-frame${topArtboardId === 'desktop' ? ' is-top' : ''}${selectedFrameKey === 'desktop' ? ' is-selected' : ''}${frameVisibility(1) ? ' is-revealed' : ' is-pending'}${canvasPulse ? ` is-${canvasPulse}` : ''}`}
              style={{
                width: ARTBOARD_SPECS[1].width,
                transform: `translate3d(${positions.desktop.x}px, ${positions.desktop.y}px, 0)`
              }}
              onClick={() => {
                setSelectedFrameKey('desktop');
                setTopArtboardId('desktop');
              }}
            >
              {renderArtboardChrome({
                artboardKey: 'desktop',
                code: ARTBOARD_SPECS[1].code,
                title: ARTBOARD_SPECS[1].title,
                dimensions: ARTBOARD_SPECS[1].dimensions,
                width: ARTBOARD_SPECS[1].width,
                isInteractive: interactiveFrames.desktop,
                onToggleInteractive: canvasHtml
                  ? () => setInteractiveFrames((prev) => ({ ...prev, desktop: !prev.desktop }))
                  : undefined,
                canDuplicate: true,
                canComment: isAuthenticatedUser && hasRealPrd,
                onComment: () => openFeedbackModalForFrame('desktop', ARTBOARD_SPECS[1].title)
              })}

              <div
                className="spatial-frame__body spatial-frame__device"
                style={{ width: ARTBOARD_SPECS[1].width, height: ARTBOARD_SPECS[1].height }}
              >
                {canvasHtml ? (
                  <CanvasPreviewIframe
                    frameId="desktop"
                    version={1}
                    html={canvasHtml}
                    title="Desktop Preview"
                    interactive={
                      selectedFrameKey === 'desktop' &&
                      interactiveFrames.desktop &&
                      !isInteracting
                    }
                    culled={!iframeCulling.visibleKeys.has('desktop')}
                    pauseAnimations={
                      isInteracting ||
                      liteMode ||
                      selectedFrameKey !== 'desktop' ||
                      !interactiveFrames.desktop
                    }
                    simplifyEffects={isInteracting || liteMode}
                    width={ARTBOARD_SPECS[1].width}
                    height={ARTBOARD_SPECS[1].height}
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

                    {/* Faint proportional wireframe skeleton */}
                    <div className="spatial-wireframe__skeleton" aria-hidden="true">
                      <div className="spatial-wireframe__skel-hero">
                        <div className="spatial-wireframe__skel-lines">
                          <span className="spatial-wireframe__skel-bar" style={{ width: '36%' }} />
                          <span className="spatial-wireframe__skel-bar" style={{ width: '78%', height: 18 }} />
                          <span className="spatial-wireframe__skel-bar" style={{ width: '62%', height: 18 }} />
                          <span className="spatial-wireframe__skel-bar" style={{ width: '54%' }} />
                        </div>
                        <div className="spatial-wireframe__skel-block" />
                      </div>
                      <div className="spatial-wireframe__skel-cards">
                        <div className="spatial-wireframe__skel-block" />
                        <div className="spatial-wireframe__skel-block" />
                        <div className="spatial-wireframe__skel-block" />
                      </div>
                    </div>

                    <div className="spatial-wireframe__center">
                      {canvasLoading ? (
                        <div className="py-2">
                          <LatticeLoader
                            grid={4}
                            pattern="sweep"
                            autoCycle
                            cyclePatterns={['sweep', 'pulse']}
                            shape="round"
                            color={tokens.accent}
                            cellSize={5}
                            gap={3}
                            fontSize={13}
                            label={LIVE_STAGES[stageIdx]}
                          />
                        </div>
                      ) : (
                        <>
                          <span className="mono spatial-wireframe__eyebrow" style={{ color: tokens.accent }}>
                            PROTOTIPE DESKTOP SIAP DIRANCANG
                          </span>
                          <h4 className="spatial-wireframe__title [text-wrap:balance]">{dummyPrd.title}</h4>
                          <p className="spatial-wireframe__desc" style={{ color: tokens.muted }}>
                            Klik tombol di bawah untuk merender prototipe UI desktop &amp; mobile lengkap dari{' '}
                            <strong>DESIGN.md</strong> dan PRD.
                          </p>
                        </>
                      )}
                      <button
                        type="button"
                        className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-[#171717] text-white text-sm font-medium hover:bg-[#4f46e5] transition disabled:opacity-50"
                        disabled={canvasLoading}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleGenerateDesign();
                        }}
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
              ref={(el) => setFrameNodeRef('mobile', el)}
              className={`spatial-frame${topArtboardId === 'mobile' ? ' is-top' : ''}${selectedFrameKey === 'mobile' ? ' is-selected' : ''}${frameVisibility(2) ? ' is-revealed' : ' is-pending'}${canvasPulse ? ` is-${canvasPulse}` : ''}`}
              style={{
                width: ARTBOARD_SPECS[2].width,
                transform: `translate3d(${positions.mobile.x}px, ${positions.mobile.y}px, 0)`
              }}
              onClick={() => {
                setSelectedFrameKey('mobile');
                setTopArtboardId('mobile');
              }}
            >
              {renderArtboardChrome({
                artboardKey: 'mobile',
                code: ARTBOARD_SPECS[2].code,
                title: ARTBOARD_SPECS[2].title,
                dimensions: ARTBOARD_SPECS[2].dimensions,
                width: ARTBOARD_SPECS[2].width,
                isInteractive: interactiveFrames.mobile,
                onToggleInteractive: canvasHtml
                  ? () => setInteractiveFrames((prev) => ({ ...prev, mobile: !prev.mobile }))
                  : undefined,
                canDuplicate: true,
                canComment: isAuthenticatedUser && hasRealPrd,
                onComment: () => openFeedbackModalForFrame('mobile', ARTBOARD_SPECS[2].title)
              })}

              <div
                className="spatial-frame__body spatial-frame__device spatial-frame__device--mobile"
                style={{ width: ARTBOARD_SPECS[2].width, height: ARTBOARD_SPECS[2].height }}
              >
                {canvasHtml ? (
                  <CanvasPreviewIframe
                    frameId="mobile"
                    version={1}
                    html={canvasHtml}
                    title="Mobile Preview"
                    interactive={
                      selectedFrameKey === 'mobile' &&
                      interactiveFrames.mobile &&
                      !isInteracting
                    }
                    culled={!iframeCulling.visibleKeys.has('mobile')}
                    pauseAnimations={
                      isInteracting ||
                      liteMode ||
                      selectedFrameKey !== 'mobile' ||
                      !interactiveFrames.mobile
                    }
                    simplifyEffects={isInteracting || liteMode}
                    width={ARTBOARD_SPECS[2].width}
                    height={ARTBOARD_SPECS[2].height}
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
                      {canvasLoading ? (
                        <div className="flex flex-col items-center justify-center gap-3 py-14 rounded-2xl border border-dashed border-black/10 bg-white/75">
                          <LatticeLoader
                            grid={3}
                            pattern="pulse"
                            shape="round"
                            color={tokens.accent}
                            cellSize={5}
                            gap={3}
                            fontSize={12}
                            label="Menyelaraskan mobile…"
                          />
                        </div>
                      ) : (
                        <>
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
                          <div className="spatial-wireframe__skel-lines mt-2 opacity-60" aria-hidden="true">
                            <span className="spatial-wireframe__skel-bar" style={{ width: '48%' }} />
                            <span className="spatial-wireframe__skel-bar" style={{ width: '88%' }} />
                            <span className="spatial-wireframe__skel-bar" style={{ width: '68%' }} />
                          </div>
                        </>
                      )}
                    </div>
                    <div className="spatial-wireframe__mobile-skel-bar" aria-hidden="true">
                      <span />
                      <span />
                      <span />
                      <span />
                    </div>
                  </div>
                )}
              </div>
            </article>

            {/* FRAME 04: UX Flow & Notes */}
            <article
              ref={(el) => setFrameNodeRef('flow', el)}
              className={`spatial-frame${topArtboardId === 'flow' ? ' is-top' : ''}${selectedFrameKey === 'flow' ? ' is-selected' : ''}${frameVisibility(3) ? ' is-revealed' : ' is-pending'}`}
              style={{
                width: ARTBOARD_SPECS[3].width,
                transform: `translate3d(${positions.flow.x}px, ${positions.flow.y}px, 0)`
              }}
              onClick={() => {
                setSelectedFrameKey('flow');
                setTopArtboardId('flow');
              }}
            >
              {renderArtboardChrome({
                artboardKey: 'flow',
                code: ARTBOARD_SPECS[3].code,
                title: ARTBOARD_SPECS[3].title,
                dimensions: ARTBOARD_SPECS[3].dimensions,
                width: ARTBOARD_SPECS[3].width,
                canDuplicate: false
              })}

              <FrameUxFlowBoard
                personaTitle={uxSummary.personaTitle}
                personaDetail={uxSummary.personaDetail}
                flowSteps={uxSummary.flowSteps}
                uxNotes={uxSummary.uxNotes}
              />
            </article>
              </>
            ) : null}

            {/* DYNAMIC HARNESS LIVE FRAMES */}
            {harnessFrames.map((frame, index) => {
              const artboardKey: CanvasArtboardKey = `harness:${frame.frameId}`;
              const pos = harnessPositions[frame.frameId] ?? {
                x: index * (frame.width + 70),
                y: 920
              };
              const isSelected = selectedFrameKey === artboardKey;
              const isInteractive = Boolean(harnessInteractive[frame.frameId]);
              const isVisible = iframeCulling.visibleKeys.has(artboardKey);
              const animState = harnessAnimMap[frame.frameId];
              return (
                <article
                  key={frame.frameId}
                  ref={(el) => setFrameNodeRef(artboardKey, el)}
                  className={`spatial-frame is-revealed${animState ? ` is-${animState}` : ''}${topArtboardId === artboardKey ? ' is-top' : ''}${isSelected ? ' is-selected' : ''}`}
                  style={{
                    width: frame.width,
                    transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`
                  }}
                  onClick={() => {
                    setSelectedFrameKey(artboardKey);
                    setTopArtboardId(artboardKey);
                  }}
                >
                  {renderArtboardChrome({
                    artboardKey,
                    code: `L${String(index + 1).padStart(2, '0')}`,
                    title: frame.label,
                    dimensions: `${frame.width} × ${frame.height}`,
                    width: frame.width,
                    liveBadge: formatFrameLiveStatus(frame.updatedAt, nowMs),
                    isInteractive,
                    onToggleInteractive: () =>
                      setHarnessInteractive((prev) => ({
                        ...prev,
                        [frame.frameId]: !prev[frame.frameId]
                      })),
                    canDuplicate: true,
                    canComment: Boolean(livePrdId),
                    onComment: () => openFeedbackModalForFrame(frame.frameId, frame.label),
                    canRevert: Boolean(livePrdId && frame.hasPreviousVersion),
                    reverting: revertingFrameId === frame.frameId,
                    onRevert: () => void handleRevertHarnessFrame(frame),
                    canDelete: Boolean(livePrdId),
                    onDelete: () =>
                      setPendingDeleteFrame({
                        key: artboardKey,
                        label: frame.label,
                        isHarness: true,
                        harnessFrameId: frame.frameId
                      })
                  })}

                  <div
                    className={`spatial-frame__body spatial-frame__device${frame.kind === 'mobile' ? ' spatial-frame__device--mobile' : ''}`}
                    style={{ width: frame.width, height: frame.height }}
                  >
                    <CanvasPreviewIframe
                      frameId={frame.frameId}
                      version={frame.version ?? 1}
                      html={frame.html}
                      title={`${frame.label} · ${frame.width} × ${frame.height} · live`}
                      interactive={isSelected && isInteractive && !isInteracting}
                      culled={!isVisible}
                      pauseAnimations={isInteracting || liteMode || !isSelected || !isInteractive}
                      simplifyEffects={isInteracting || liteMode}
                      width={frame.width}
                      height={frame.height}
                    />
                  </div>
                </article>
              );
            })}

            {/* LOCAL DUPLICATED FRAMES */}
            {duplicatedFrames.map((dup, index) => {
              const artboardKey: CanvasArtboardKey = `dup:${dup.id}`;
              const isSelected = selectedFrameKey === artboardKey;
              const isVisible = iframeCulling.visibleKeys.has(artboardKey);
              return (
                <article
                  key={dup.id}
                  ref={(el) => setFrameNodeRef(artboardKey, el)}
                  className={`spatial-frame is-revealed${topArtboardId === artboardKey ? ' is-top' : ''}${isSelected ? ' is-selected' : ''}`}
                  style={{
                    width: dup.width,
                    transform: `translate3d(${dup.x}px, ${dup.y}px, 0)`
                  }}
                  onClick={() => {
                    setSelectedFrameKey(artboardKey);
                    setTopArtboardId(artboardKey);
                  }}
                >
                  {renderArtboardChrome({
                    artboardKey,
                    code: `C${String(index + 1).padStart(2, '0')}`,
                    title: dup.label,
                    dimensions: `${dup.width} × ${dup.height}`,
                    width: dup.width,
                    canDuplicate: true,
                    canDelete: true,
                    onDelete: () =>
                      setPendingDeleteFrame({
                        key: artboardKey,
                        label: dup.label,
                        isHarness: false
                      })
                  })}

                  <div
                    className={`spatial-frame__body spatial-frame__device${dup.kind === 'mobile' ? ' spatial-frame__device--mobile' : ''}`}
                    style={{ width: dup.width, height: dup.height }}
                  >
                    {dup.html ? (
                      <CanvasPreviewIframe
                        frameId={`dup:${dup.id}`}
                        version={1}
                        html={dup.html}
                        title={dup.label}
                        interactive={false}
                        culled={!isVisible}
                        pauseAnimations
                        simplifyEffects={isInteracting || liteMode}
                        width={dup.width}
                        height={dup.height}
                      />
                    ) : (
                      <div
                        className="spatial-wireframe"
                        style={{ backgroundColor: tokens.bg, color: tokens.ink }}
                      >
                        <div className="spatial-wireframe__center">
                          <span className="mono spatial-wireframe__eyebrow" style={{ color: tokens.accent }}>
                            SALINAN FRAME
                          </span>
                          <p className="text-sm text-[#64748b]">
                            Belum ada HTML untuk frame ini.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom Floating Dock (measured dynamically for true auto-center & auto-fit) */}
      <div
        ref={bottomDockRef}
        className="design-toolbar design-toolbar--bottom absolute bottom-[max(0.75rem,env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-40 w-[calc(100vw-1.5rem)] max-w-md md:max-w-2xl flex flex-col gap-2 pointer-events-none"
      >
        {/* Success notification after queuing revision for MCP Agent */}
        {mcpQueuedNotice ? (
          <div className="pointer-events-auto rounded-2xl border border-[#c7d2fe] bg-[#eef2ff]/95 backdrop-blur-md px-3.5 py-2.5 shadow-[0_8px_24px_rgba(67,56,202,0.14)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#312e81] leading-snug">
                Revisi untuk <span className="font-semibold">{mcpQueuedNotice.targetLabel}</span> masuk ke antrean agen.
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleCopyMcpAgentPrompt(mcpQueuedNotice.prdId)}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-full bg-[#4338ca] text-white text-xs font-medium hover:bg-[#312e81] transition whitespace-nowrap"
              >
                <Copy size={12} aria-hidden="true" />
                <span>Salin Perintah untuk Agen</span>
              </button>
              <button
                type="button"
                onClick={() => setMcpQueuedNotice(null)}
                aria-label="Tutup notifikasi antrean"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#4338ca] hover:bg-[#e0e7ff] transition shrink-0"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}

        {/* Revision queue indicator chip ("Menunggu Agen (N)") */}
        {viewMode === 'canvas' &&
        isAuthenticatedUser &&
        hasRealPrd &&
        (openFeedbackCount > 0 || canvasFeedback.length > 0 || mcpModeActive || harnessFrames.length > 0) ? (
          <div className="flex justify-start md:justify-center pointer-events-auto">
            <button
              type="button"
              onClick={() => {
                setFeedbackTargetFrame(
                  selectedFrameInfo && selectedHarnessFrameId
                    ? { frameId: selectedHarnessFrameId, label: selectedFrameInfo.label }
                    : null
                );
                setFeedbackPanelOpen(true);
              }}
              className={`inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-full border shadow-[0_6px_18px_rgba(15,23,42,0.08)] text-xs font-medium transition whitespace-nowrap ${
                openFeedbackCount > 0
                  ? 'bg-[#eef2ff] border-[#c7d2fe] text-[#3730a3] hover:bg-[#e0e7ff]'
                  : 'bg-white/95 backdrop-blur-md border-[#e5e7eb] text-[#171717] hover:border-[#4f46e5]'
              }`}
            >
              <MessageSquarePlus size={14} className="shrink-0" aria-hidden="true" />
              <span>
                {openFeedbackCount > 0
                  ? `Menunggu Agen (${openFeedbackCount})`
                  : `Antrean Agen (${canvasFeedback.length})`}
              </span>
            </button>
          </div>
        ) : null}

        {/* Mobile Quick Frame Switcher (hidden when empty) + Floating Zoom/Center Pill */}
        {viewMode === 'canvas' ? (
          <div className={`flex md:hidden items-center ${isCanvasEmpty ? 'justify-end' : 'justify-between'} gap-2 pointer-events-auto`}>
            {!isCanvasEmpty ? (
              <button
                type="button"
                onClick={() => setSwitcherOpen(true)}
                className="canvas-interactive canvas-pill-enter inline-flex items-center gap-1 min-h-[44px] px-3 rounded-full bg-white/95 backdrop-blur-md border border-[#e5e7eb] shadow-[0_8px_22px_rgba(15,23,42,0.08)] text-xs font-medium text-[#171717] hover:border-[#4f46e5] hover:shadow-md whitespace-nowrap shrink-0"
                aria-label="Pilih frame kanvas"
              >
                <Layers size={14} className="text-[#4f46e5] shrink-0" aria-hidden="true" />
                <span className="font-mono tabular-nums text-[11px]">
                  {selectedFrameIndex > 0 ? `${selectedFrameIndex}/${allSwitcherFrames.length}` : `${allSwitcherFrames.length} Frame`}
                </span>
                <ChevronDown size={13} className="text-[#64748b] shrink-0" aria-hidden="true" />
              </button>
            ) : null}

            <div
              className="spatial-zoom-pill canvas-pill-enter inline-flex items-center gap-0.5 px-1 rounded-full bg-white/95 backdrop-blur-md border border-[#e5e7eb] shadow-[0_8px_22px_rgba(15,23,42,0.08)] shrink-0"
              role="group"
              aria-label="Kontrol zoom canvas"
            >
              <button
                type="button"
                className="canvas-interactive w-11 h-11 rounded-full hover:bg-[#f1f5f9] flex items-center justify-center text-[#171717] disabled:opacity-35"
                disabled={camera.zoom <= MIN_CANVAS_ZOOM}
                onClick={() => zoomAtCenter(stepCanvasZoom(cameraRef.current.zoom, 'out'))}
                aria-label="Perkecil zoom"
              >
                <Minus size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="canvas-interactive font-mono tabular-nums text-[11px] h-11 min-w-[2.75rem] px-0.5 rounded-full hover:bg-[#f1f5f9] text-[#475569] hover:text-[#4f46e5]"
                onClick={() => zoomAtCenter(1)}
                title="Reset zoom 100%"
              >
                {zoomPct}%
              </button>
              <button
                type="button"
                className="canvas-interactive w-11 h-11 rounded-full hover:bg-[#f1f5f9] flex items-center justify-center text-[#171717] disabled:opacity-35"
                disabled={camera.zoom >= MAX_CANVAS_ZOOM}
                onClick={() => zoomAtCenter(stepCanvasZoom(cameraRef.current.zoom, 'in'))}
                aria-label="Perbesar zoom"
              >
                <Plus size={14} aria-hidden="true" />
              </button>
              <span className="h-4 w-[1px] bg-[#e5e7eb]" aria-hidden="true" />
              <button
                type="button"
                className="canvas-interactive inline-flex items-center gap-1 h-11 px-2.5 rounded-full hover:bg-[#eef2ff] text-xs font-medium text-[#171717] hover:text-[#4338ca] whitespace-nowrap"
                onClick={() => fitCanvas(undefined, true)}
                title={isCanvasEmpty ? 'Pusatkan kanvas ke tengah' : 'Paskan semua frame ke layar'}
              >
                {isCanvasEmpty ? (
                  <>
                    <Crosshair size={12} aria-hidden="true" />
                    <span>Pusatkan</span>
                  </>
                ) : (
                  <>
                    <Maximize2 size={12} aria-hidden="true" />
                    <span>Fit</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ) : null}

        {/* Target Frame Chip + AI Internal / Agen MCP Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 pointer-events-auto">
          {selectedFrameInfo ? (
            <div className="inline-flex items-center gap-1 min-h-[44px] pl-3 pr-1 rounded-full bg-[#eef2ff] border border-[#c7d2fe] text-[#3730a3] text-xs font-medium shadow-xs max-w-full">
              <span className="truncate max-w-[140px] sm:max-w-[220px]">
                Target: {selectedFrameInfo.label}
              </span>
              <button
                type="button"
                onClick={() => setSelectedFrameKey(null)}
                aria-label="Hapus target frame (berlaku untuk semua frame)"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-[#e0e7ff] text-[#3730a3] transition shrink-0"
              >
                <X size={13} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center min-h-[44px] px-3 rounded-full bg-white/95 backdrop-blur-md border border-[#e5e7eb] text-[#475569] text-xs font-medium shadow-xs">
              <span>Semua Frame</span>
            </div>
          )}

          <div
            className="inline-flex items-center rounded-full bg-white/95 backdrop-blur-md border border-[#e5e7eb] p-0.5 shadow-xs shrink-0"
            role="radiogroup"
            aria-label="Tujuan revisi"
          >
            <button
              type="button"
              role="radio"
              aria-checked={!mcpModeActive}
              onClick={() => setRevisionTargetMode('internal')}
              className={`inline-flex items-center min-h-[44px] px-2.5 sm:px-3 rounded-full text-[11px] sm:text-xs font-medium transition whitespace-nowrap ${
                !mcpModeActive
                  ? 'bg-[#4f46e5] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#171717]'
              }`}
            >
              AI Internal
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={mcpModeActive}
              onClick={() => setRevisionTargetMode('mcp')}
              className={`inline-flex items-center min-h-[44px] px-2.5 sm:px-3 rounded-full text-[11px] sm:text-xs font-medium transition whitespace-nowrap ${
                mcpModeActive
                  ? 'bg-[#4f46e5] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#171717]'
              }`}
            >
              Agen MCP
            </button>
          </div>
        </div>

        {/* Bottom Revision Input Pill */}
        <form
          className="pointer-events-auto bg-white/95 backdrop-blur-md border border-[#e5e7eb] rounded-full shadow-[0_12px_32px_rgba(15,23,42,0.10)] p-1 md:p-1.5 flex items-center gap-1 md:gap-1.5"
          onSubmit={handleBottomFormSubmit}
          noValidate
        >
          {/* Design Tokens Button + Revision Input + Send */}
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            <button
              type="button"
              className="flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] md:min-h-[40px] px-2.5 sm:px-3 rounded-full bg-[#f5f6f8] border border-[#e5e7eb] text-xs font-medium text-[#171717] hover:border-[#4f46e5] transition whitespace-nowrap shrink-0"
              disabled={canvasLoading}
              aria-label="Buka Design Tokens"
              onClick={() => {
                setExportMenuOpen(false);
                setSelectorOpen(false);
                setTokensSheetOpen(true);
              }}
            >
              <Palette size={15} className="text-[#4f46e5] shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">
                {selectedPresetMeta ? selectedPresetMeta.label : 'Design Tokens'}
              </span>
            </button>

            <input
              type="text"
              className="flex-1 min-w-0 min-h-[44px] px-2 text-xs sm:text-sm bg-transparent border-0 text-[#171717] focus:outline-none placeholder:text-[#8c8c8c]"
              maxLength={300}
              disabled={canvasLoading || submittingFeedback}
              value={canvasRevision}
              onChange={(e) => setCanvasRevision(e.target.value)}
              placeholder={
                mcpModeActive
                  ? selectedFrameInfo
                    ? `Kirim revisi ${truncate(selectedFrameInfo.label, 18)} ke agen…`
                    : 'Kirim revisi Semua Frame ke agen…'
                  : 'Minta revisi desain…'
              }
              aria-label="Instruksi revisi desain"
            />

            <button
              type="submit"
              className="w-11 h-11 md:w-10 md:h-10 shrink-0 rounded-full bg-[#4f46e5] text-white flex items-center justify-center hover:bg-[#4338ca] transition disabled:opacity-50"
              disabled={canvasLoading || submittingFeedback}
              aria-label={
                mcpModeActive
                  ? 'Kirim catatan revisi ke Agen MCP'
                  : 'Kirim instruksi desain'
              }
            >
              <Send size={15} aria-hidden="true" />
            </button>
          </div>

          {/* Desktop Inline Frame Switcher (hidden when empty) + Zoom & Center/Fit Controls */}
          {viewMode === 'canvas' ? (
            <div className="hidden md:flex items-center gap-1 shrink-0" role="group" aria-label="Kontrol zoom canvas desktop">
              <div className="h-5 w-[1px] bg-[#e5e7eb] mx-0.5 shrink-0" aria-hidden="true" />
              {!isCanvasEmpty ? (
                <button
                  type="button"
                  onClick={() => setSwitcherOpen(true)}
                  className="canvas-interactive inline-flex items-center gap-1 h-11 px-2.5 rounded-full hover:bg-[#f1f5f9] text-xs font-medium text-[#171717] whitespace-nowrap"
                  title="Daftar & navigasi frame"
                >
                  <Layers size={13} className="text-[#4f46e5]" aria-hidden="true" />
                  <span className="font-mono tabular-nums text-[11px]">
                    {selectedFrameIndex > 0 ? `${selectedFrameIndex}/${allSwitcherFrames.length}` : `${allSwitcherFrames.length}`}
                  </span>
                </button>
              ) : null}
              <button
                type="button"
                className="canvas-interactive w-11 h-11 rounded-full hover:bg-[#f1f5f9] flex items-center justify-center text-xs text-[#171717] disabled:opacity-35"
                disabled={camera.zoom <= MIN_CANVAS_ZOOM}
                onClick={() => zoomAtCenter(stepCanvasZoom(cameraRef.current.zoom, 'out'))}
                aria-label="Perkecil zoom"
              >
                <Minus size={13} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="canvas-interactive font-mono tabular-nums text-[11px] h-11 min-w-[3rem] px-1 rounded-full hover:bg-[#f1f5f9] text-[#475569] hover:text-[#4f46e5]"
                onClick={() => zoomAtCenter(1)}
                title="Reset zoom 100%"
              >
                {zoomPct}%
              </button>
              <button
                type="button"
                className="canvas-interactive w-11 h-11 rounded-full hover:bg-[#f1f5f9] flex items-center justify-center text-xs text-[#171717] disabled:opacity-35"
                disabled={camera.zoom >= MAX_CANVAS_ZOOM}
                onClick={() => zoomAtCenter(stepCanvasZoom(cameraRef.current.zoom, 'in'))}
                aria-label="Perbesar zoom"
              >
                <Plus size={13} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="canvas-interactive inline-flex items-center gap-1 h-11 px-3 rounded-full bg-[#f5f6f8] border border-[#e5e7eb] hover:border-[#171717] hover:bg-white hover:shadow-sm text-xs font-medium text-[#171717] whitespace-nowrap"
                onClick={() => fitCanvas(undefined, true)}
                title={isCanvasEmpty ? 'Pusatkan kanvas ke tengah' : 'Paskan semua frame ke layar'}
              >
                {isCanvasEmpty ? (
                  <>
                    <Crosshair size={12} aria-hidden="true" />
                    <span>Pusatkan</span>
                  </>
                ) : (
                  <>
                    <Maximize2 size={12} aria-hidden="true" />
                    <span>Fit</span>
                  </>
                )}
              </button>
            </div>
          ) : null}
        </form>
      </div>

      {/* Bidirectional Revision Feedback Drawer / Bottom Sheet */}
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
                      ANTREAN AGEN MCP
                    </span>
                    <h2
                      id="canvas-feedback-title"
                      className="font-serif text-xl font-normal text-[#171717] mt-1 leading-tight"
                    >
                      Menunggu Agen ({openFeedbackCount})
                    </h2>
                    <p className="font-sans text-xs text-[#666666] mt-0.5">
                      {openFeedbackCount > 0
                        ? `${openFeedbackCount} revisi menunggu diproses agen eksternal.`
                        : 'Kirim revisi di sini agar bisa dibaca agen lewat list_canvas_feedback.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFeedbackPanelOpen(false)}
                    aria-label="Tutup panel antrean agen"
                    className="w-11 h-11 shrink-0 rounded-full border border-[#e5e5e5] bg-[#fcfbf9] hover:border-[#171717] flex items-center justify-center text-[#171717] transition"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
                  {/* 1-tap Copy Agent Instruction */}
                  <button
                    type="button"
                    onClick={() => handleCopyMcpAgentPrompt(livePrdId)}
                    className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-2xl border border-[#c7d2fe] bg-[#eef2ff] text-[#3730a3] text-xs font-medium hover:bg-[#e0e7ff] transition"
                  >
                    <Copy size={14} className="shrink-0" aria-hidden="true" />
                    <span>Salin Perintah untuk Agen</span>
                  </button>

                  <form
                    className="bg-white border border-[#e5e5e5] rounded-2xl p-3.5 space-y-2.5"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const ok = await handleCreateFeedback(
                        feedbackDraft,
                        feedbackTargetFrame
                          ? {
                              frameId: feedbackTargetFrame.frameId,
                              label: feedbackTargetFrame.label
                            }
                          : { frameId: null, label: null }
                      );
                      if (ok) {
                        setFeedbackDraft('');
                        setFeedbackTargetFrame(null);
                      }
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 bg-[#f8fafc] border border-[#e2e8f0] rounded-xl px-3 py-2">
                      <span className="font-mono text-[0.6875rem] text-[#334155] truncate">
                        {feedbackTargetFrame
                          ? `Target: ${feedbackTargetFrame.label}`
                          : 'Target: Semua Frame'}
                      </span>
                      {feedbackTargetFrame ? (
                        <button
                          type="button"
                          onClick={() => setFeedbackTargetFrame(null)}
                          className="min-h-[44px] px-2 text-xs font-medium text-[#4338ca] hover:underline shrink-0"
                        >
                          Semua frame
                        </button>
                      ) : null}
                    </div>

                    <textarea
                      rows={3}
                      maxLength={1500}
                      value={feedbackDraft}
                      aria-label="Catatan revisi desain"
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
                        className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full bg-[#4338ca] text-white text-xs font-medium hover:bg-[#312e81] transition disabled:opacity-50"
                      >
                        <Send size={13} aria-hidden="true" />
                        <span>{submittingFeedback ? 'Mengirim…' : 'Kirim ke Agent'}</span>
                      </button>
                    </div>
                  </form>

                  {/* Pending Revisions */}
                  <div className="space-y-2">
                    <span className="block font-mono text-[0.65rem] font-medium uppercase tracking-[0.08em] text-[#64748b] px-1">
                      Menunggu Agen ({pendingFeedbackItems.length})
                    </span>
                    {pendingFeedbackItems.length === 0 ? (
                      <p className="text-xs text-[#666666] text-center py-4 bg-white border border-[#e5e5e5] rounded-2xl">
                        Tidak ada revisi yang sedang menunggu agen.
                      </p>
                    ) : (
                      pendingFeedbackItems.map((item) => {
                        const isBusy = busyFeedbackId === item.id;
                        const scopeLabel =
                          item.targetScope === 'frame'
                            ? item.targetFrameName || item.targetFrameId || 'Frame'
                            : 'Semua Frame';
                        return (
                          <div
                            key={item.id}
                            className="rounded-2xl border border-[#e5e5e5] bg-white p-3.5 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-mono text-[0.625rem] px-2 py-0.5 rounded-full border shrink-0 bg-[#fffbeb] text-[#92400e] border-[#fde68a]">
                                  Menunggu
                                </span>
                                <code className="font-mono text-[0.65rem] text-[#4338ca] bg-[#eef2ff] px-1.5 py-0.5 rounded truncate">
                                  {scopeLabel}
                                </code>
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
                                className="inline-flex items-center gap-1 min-h-[44px] px-3.5 rounded-full border border-[#e5e5e5] bg-white text-xs font-medium text-[#171717] hover:border-[#4338ca] transition disabled:opacity-50"
                              >
                                <Check size={13} aria-hidden="true" />
                                <span>Selesai</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDeleteFeedback(item.id)}
                                className="inline-flex items-center gap-1 min-h-[44px] px-3.5 rounded-full border border-[#fecaca] bg-white text-xs font-medium text-[#b91c1c] hover:bg-[#fef2f2] transition disabled:opacity-50"
                              >
                                <Trash2 size={13} aria-hidden="true" />
                                <span>Hapus</span>
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Resolved History */}
                  {resolvedFeedbackItems.length > 0 ? (
                    <div className="space-y-2 pt-1">
                      <span className="block font-mono text-[0.65rem] font-medium uppercase tracking-[0.08em] text-[#64748b] px-1">
                        Riwayat Selesai ({resolvedFeedbackItems.length})
                      </span>
                      {resolvedFeedbackItems.map((item) => {
                        const isBusy = busyFeedbackId === item.id;
                        const scopeLabel =
                          item.targetScope === 'frame'
                            ? item.targetFrameName || item.targetFrameId || 'Frame'
                            : 'Semua Frame';
                        return (
                          <div
                            key={item.id}
                            className="rounded-2xl border border-[#e5e5e5] bg-[#f7f5ef] p-3.5 space-y-2 opacity-85"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-mono text-[0.625rem] px-2 py-0.5 rounded-full border shrink-0 bg-[#ecfdf5] text-[#15803d] border-[#bbf7d0]">
                                  Selesai
                                </span>
                                <code className="font-mono text-[0.65rem] text-[#475569] bg-white border border-[#e2e8f0] px-1.5 py-0.5 rounded truncate">
                                  {scopeLabel}
                                </code>
                              </div>
                              <span className="font-mono text-[0.625rem] text-[#737373] shrink-0">
                                {formatDateTime(item.resolvedAt || item.createdAt)}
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
                                className="inline-flex items-center gap-1 min-h-[44px] px-3.5 rounded-full border border-[#e5e5e5] bg-white text-xs font-medium text-[#171717] hover:border-[#4338ca] transition disabled:opacity-50"
                              >
                                <RotateCcw size={13} aria-hidden="true" />
                                <span>Buka lagi</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDeleteFeedback(item.id)}
                                className="inline-flex items-center gap-1 min-h-[44px] px-3.5 rounded-full border border-[#fecaca] bg-white text-xs font-medium text-[#b91c1c] hover:bg-[#fef2f2] transition disabled:opacity-50"
                              >
                                <Trash2 size={13} aria-hidden="true" />
                                <span>Hapus</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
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

      <ProUpgradeModal open={proUpgradeOpen} onClose={() => setProUpgradeOpen(false)} />

      <CanvasActionMenuSheet
        open={actionMenuOpen}
        onClose={() => setActionMenuOpen(false)}
        isDeveloperMode={isDeveloperMode}
        hasRealPrd={hasRealPrd}
        canRefresh={isAuthenticatedUser && Boolean(livePrdId)}
        refreshing={refreshingFrames}
        harnessFramesCount={harnessFrames.length}
        harnessSyncMode={harnessSyncMode}
        hasCanvasHtml={Boolean(canvasHtml)}
        onOpenHarness={() => setHarnessDialogOpen(true)}
        onRefresh={() => void handleRefreshHarnessFrames()}
        onGenerate={() => void handleGenerateDesign()}
        canvasLoading={canvasLoading}
        onCopyGatePrompt={handleCopyGatePrompt}
        onCopyDesignMd={handleCopyDesignMd}
        onDownloadDesignMd={handleDownloadDesignMd}
        onCopyHtml={handleCopyHtml}
        onDownloadHtml={handleDownloadHtml}
        onOpenFrameSwitcher={() => setSwitcherOpen(true)}
        totalFramesCount={allSwitcherFrames.length}
        onOpenProUpgrade={() => setProUpgradeOpen(true)}
        liteMode={liteMode}
        onToggleLiteMode={handleToggleLiteMode}
      />

      <CanvasFrameSwitcherSheet
        open={switcherOpen}
        onClose={() => setSwitcherOpen(false)}
        frames={allSwitcherFrames}
        selectedKey={selectedFrameKey}
        onSelectFrame={(key) => handleFocusFrame(key as CanvasArtboardKey)}
        canRefresh={isAuthenticatedUser && Boolean(livePrdId)}
        refreshing={refreshingFrames}
        onRefresh={() => void handleRefreshHarnessFrames()}
      />

      <CanvasDesignTokensSheet
        open={tokensSheetOpen}
        onClose={() => setTokensSheetOpen(false)}
        presetId={presetId}
        onSelectPreset={setPresetId}
        overrides={tokenOverrides}
        activeAccent={tokens.accent}
        activeRadius={tokens.radius}
        onChangeOverrides={handleTokenOverridesChange}
        onResetOverrides={handleResetTokenOverrides}
      />

      <CanvasDeleteFrameSheet
        open={pendingDeleteFrame !== null}
        frameLabel={pendingDeleteFrame?.label ?? ''}
        isHarness={Boolean(pendingDeleteFrame?.isHarness)}
        onClose={() => setPendingDeleteFrame(null)}
        onConfirm={handleConfirmDeleteFrame}
      />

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
