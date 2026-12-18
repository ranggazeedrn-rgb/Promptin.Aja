import {
  ArrowLeft,
  ChevronDown,
  Copy,
  Download,
  Hand,
  Maximize2,
  Minus,
  MousePointerClick,
  Palette,
  Plus,
  Send,
  Sparkles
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
import { useNavigate, useParams } from 'react-router-dom';
import { ModelSelector } from '../components/ModelSelector';
import { usePrdStore } from '../hooks/usePrdStore';
import { useToast } from '../hooks/useToast';
import { copyText } from '../lib/clipboard';
import {
  DESIGN_STYLE_PRESETS,
  buildDesignMarkdown,
  type DesignPresetMeta
} from '../lib/export-builders';
import {
  ARTBOARD_SPECS,
  clampCanvasZoom,
  computeFitCamera,
  extractTokensFromCanvas,
  extractUxSummaryFromPrd,
  getDefaultArtboardPositions,
  MAX_CANVAS_ZOOM,
  MIN_CANVAS_ZOOM,
  type ArtboardId,
  type ArtboardPositions,
  type CameraState
} from '../lib/spatial-canvas';
import { requestCanvasDesign } from '../services/api';
import type { DesignStylePreset, PrdDocument } from '../types';

interface SavedDesignState {
  designMd: string;
  canvasHtml: string;
  presetId: DesignStylePreset;
  canvasRevision: string;
  updatedAt: string;
}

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
      return {
        designMd: typeof parsed.designMd === 'string' ? parsed.designMd : '',
        canvasHtml: typeof parsed.canvasHtml === 'string' ? parsed.canvasHtml : '',
        presetId: (parsed.presetId as DesignStylePreset) || 'editorial',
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
  const navigate = useNavigate();
  const { prds, findPrd } = usePrdStore();
  const { showToast } = useToast();

  const currentPrd: PrdDocument | null = useMemo(() => {
    if (prdId && prdId !== 'sample') {
      const found = findPrd(prdId);
      if (found) return found;
    }
    if (prds.length > 0) {
      return prds.slice().sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime())[0];
    }
    return null;
  }, [prdId, prds, findPrd]);

  const activePrdId = currentPrd?.id || prdId || 'general';

  // View mode: 'canvas' or 'markdown'
  const [viewMode, setViewMode] = useState<'canvas' | 'markdown'>('canvas');

  // Design state loaded from localStorage or computed
  const [designMd, setDesignMd] = useState('');
  const [canvasHtml, setCanvasHtml] = useState('');
  const [presetId, setPresetId] = useState<DesignStylePreset>('editorial');
  const [canvasRevision, setCanvasRevision] = useState('');
  const [canvasLoading, setCanvasLoading] = useState(false);
  const [canvasError, setCanvasError] = useState<string | null>(null);

  // Connection selector popup state
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [styleMenuOpen, setStyleMenuOpen] = useState(false);

  // Canvas interaction states
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [positions, setPositions] = useState<ArtboardPositions>(getDefaultArtboardPositions);
  const [camera, setCamera] = useState<CameraState>({ x: 40, y: 90, zoom: 0.5 });
  const [topArtboardId, setTopArtboardId] = useState<ArtboardId>('desktop');
  const [isPanning, setIsPanning] = useState(false);
  const [draggingId, setDraggingId] = useState<ArtboardId | null>(null);
  const [interactiveFrames, setInteractiveFrames] = useState<Record<'desktop' | 'mobile', boolean>>({
    desktop: false,
    mobile: false
  });

  const [stageIdx, setStageIdx] = useState(0);
  const [revealedCount, setRevealedCount] = useState(4);
  const prevLoadingRef = useRef(false);

  const panStartRef = useRef<{ pointerId: number; clientX: number; clientY: number; camX: number; camY: number } | null>(null);
  const dragStartRef = useRef<{
    id: ArtboardId;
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
  const cameraRef = useRef(camera);
  cameraRef.current = camera;

  // Load design state whenever activePrdId changes
  useEffect(() => {
    const saved = loadDesignStateFromStorage(activePrdId);
    if (saved) {
      setDesignMd(saved.designMd);
      setCanvasHtml(saved.canvasHtml);
      setPresetId(saved.presetId);
      setCanvasRevision(saved.canvasRevision);
    } else if (currentPrd) {
      const generatedMd = buildDesignMarkdown(currentPrd, currentPrd.sections, currentPrd.currentVersion || 1, presetId, '');
      setDesignMd(generatedMd);
      setCanvasHtml('');
      setCanvasRevision('');
    } else {
      setDesignMd('# DESIGN.md\n\n> Pilih PRD atau mulai buat ide produk baru.\n');
    }
  }, [activePrdId, currentPrd, presetId]);

  const activePresetMeta: DesignPresetMeta = useMemo(
    () => DESIGN_STYLE_PRESETS.find((item) => item.id === presetId) ?? DESIGN_STYLE_PRESETS[2],
    [presetId]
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

  const fitCanvas = useCallback(
    (customPositions?: ArtboardPositions) => {
      const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
      const h = typeof window !== 'undefined' ? window.innerHeight : 800;
      setCamera(computeFitCamera(customPositions ?? positions, w, h));
    },
    [positions]
  );

  useEffect(() => {
    const defaults = getDefaultArtboardPositions();
    setPositions(defaults);
    fitCanvas(defaults);
  }, [activePrdId, fitCanvas]);

  // Lock body scroll
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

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

  // Mouse wheel zoom
  useEffect(() => {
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

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
    };
  }, []);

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

    if (event.button !== 0 && event.button !== 1) return;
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
    if (pinchRef.current) return;

    if (dragStartRef.current && dragStartRef.current.pointerId === event.pointerId) {
      const drag = dragStartRef.current;
      const dx = (event.clientX - drag.clientX) / cameraRef.current.zoom;
      const dy = (event.clientY - drag.clientY) / cameraRef.current.zoom;
      setPositions((prev) => ({
        ...prev,
        [drag.id]: {
          x: Math.round(drag.origX + dx),
          y: Math.round(drag.origY + dy)
        }
      }));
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
    id: ArtboardId,
    event: ReactPointerEvent<HTMLDivElement>
  ) => {
    const target = event.target as HTMLElement | null;
    if (target && target.closest('button')) return;
    if (pinchRef.current) return;

    event.stopPropagation();
    setTopArtboardId(id);
    setExportMenuOpen(false);
    setStyleMenuOpen(false);
    setSelectorOpen(false);

    const pos = positions[id];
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

  const handleCopyDesignMd = () => {
    copyText(designMd)
      .then(() => showToast('DESIGN.md disalin ke papan klip.'))
      .catch(() => showToast('Gagal menyalin DESIGN.md.'));
  };

  const handleDownloadDesignMd = () => {
    const blob = new Blob([designMd], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'DESIGN.md';
    a.click();
    URL.revokeObjectURL(url);
    showToast('DESIGN.md diunduh.');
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

  const zoomPct = Math.round(camera.zoom * 100);
  const gridSpacing = 24 * camera.zoom;
  const isInteracting = isPanning || draggingId !== null;
  const frameVisibility = (idx: number) => idx < revealedCount;

  return (
    <div className="fixed inset-0 z-50 design-workspace-root flex flex-col bg-[#fcfbf9] text-[#171717] overflow-hidden select-none">
      {/* Top Header Bar */}
      <header className="design-toolbar design-toolbar--top flex items-center justify-between px-4 sm:px-6 h-16 border-b border-[#e5e5e5] bg-[#fcfbf9]/95 backdrop-blur z-30">
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="spatial-float-btn"
            onClick={() => {
              if (currentPrd && currentPrd.id !== 'sample') {
                navigate(`/editor?id=${currentPrd.id}`);
              } else {
                navigate('/buat');
              }
            }}
            aria-label="Kembali ke PRD"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            <span>Kembali ke PRD</span>
          </button>

          <div className="relative">
            <button
              type="button"
              className="flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#e5e5e5] bg-white text-xs font-medium hover:border-[#4338ca] transition"
              onClick={() => {
                setSelectorOpen((prev) => !prev);
                setExportMenuOpen(false);
                setStyleMenuOpen(false);
              }}
            >
              <span className="w-2 h-2 rounded-full bg-[#4338ca]" />
              <span className="truncate max-w-[180px] sm:max-w-[260px]">
                {currentPrd ? `Terhubung: ${currentPrd.title}` : 'Hubungkan ke PRD'}
              </span>
              <ChevronDown size={13} aria-hidden="true" />
            </button>

            {selectorOpen ? (
              <div className="absolute left-0 mt-2 w-80 max-h-96 overflow-y-auto bg-white border border-[#e5e5e5] rounded-xl shadow-xl p-2 z-50">
                <div className="px-3 py-2 border-b border-[#e5e5e5] flex items-center justify-between">
                  <span className="mono text-[0.65rem] text-[#666666]">PILIH PRD TERHUBUNG</span>
                  <button
                    type="button"
                    className="text-xs text-[#4338ca] hover:underline"
                    onClick={handleSyncFromPrd}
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
                        className={`w-full text-left px-3 py-2 rounded-lg text-xs hover:bg-[#fef2f2] transition flex flex-col gap-0.5 ${p.id === activePrdId ? 'bg-[#eef2ff] font-medium text-[#4338ca]' : ''}`}
                        onClick={() => {
                          navigate(`/desain/${p.id}`);
                          setSelectorOpen(false);
                        }}
                      >
                        <span className="truncate">{p.title}</span>
                        <span className="mono text-[0.58rem] text-[#666666]">{p.projectType} · Versi {p.currentVersion || 1}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {/* Center View Mode Switcher */}
        <div className="hidden md:flex items-center bg-[#f0ede6] p-1 rounded-full border border-[#e5e5e5]">
          <button
            type="button"
            className={`px-4 py-1.5 rounded-full text-xs font-medium transition ${viewMode === 'canvas' ? 'bg-white text-[#171717] shadow-sm' : 'text-[#666666] hover:text-[#171717]'}`}
            onClick={() => setViewMode('canvas')}
          >
            Live Canvas
          </button>
          <button
            type="button"
            className={`px-4 py-1.5 rounded-full text-xs font-medium transition ${viewMode === 'markdown' ? 'bg-white text-[#171717] shadow-sm' : 'text-[#666666] hover:text-[#171717]'}`}
            onClick={() => setViewMode('markdown')}
          >
            DESIGN.md
          </button>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          <ModelSelector compact align="right" />

          {!canvasHtml ? (
            <button
              type="button"
              className="btn btn--primary btn--xs flex items-center gap-1.5"
              disabled={canvasLoading}
              onClick={() => handleGenerateDesign()}
            >
              <Sparkles size={13} aria-hidden="true" />
              <span>Bangun Desain dari PRD</span>
            </button>
          ) : null}

          <div className="relative">
            <button
              type="button"
              className="spatial-float-btn flex items-center gap-1.5"
              onClick={() => {
                setExportMenuOpen((prev) => !prev);
                setStyleMenuOpen(false);
                setSelectorOpen(false);
              }}
            >
              <span>Ekspor</span>
              <ChevronDown size={14} aria-hidden="true" />
            </button>

            {exportMenuOpen ? (
              <div className="absolute right-0 mt-2 w-56 bg-white border border-[#e5e5e5] rounded-xl shadow-xl p-1 z-50">
                <button
                  type="button"
                  className="w-full text-left px-3 py-2 text-xs rounded-lg hover:bg-[#f8fafc] flex items-center gap-2"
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
                  className="w-full text-left px-3 py-2 text-xs rounded-lg hover:bg-[#f8fafc] flex items-center gap-2"
                  onClick={() => {
                    handleDownloadDesignMd();
                    setExportMenuOpen(false);
                  }}
                >
                  <Download size={14} aria-hidden="true" />
                  <span>Unduh DESIGN.md</span>
                </button>
                <div className="my-1 border-t border-[#e5e5e5]" />
                <button
                  type="button"
                  className="w-full text-left px-3 py-2 text-xs rounded-lg hover:bg-[#f8fafc] flex items-center gap-2 disabled:opacity-50"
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
                  className="w-full text-left px-3 py-2 text-xs rounded-lg hover:bg-[#f8fafc] flex items-center gap-2 disabled:opacity-50"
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
            ) : null}
          </div>
        </div>
      </header>

      {/* Mobile Mode Switcher Bar */}
      <div className="md:hidden flex items-center justify-center bg-[#f0ede6] px-4 py-2 border-b border-[#e5e5e5]">
        <div className="flex items-center bg-white p-1 rounded-full border border-[#e5e5e5] w-full max-w-xs">
          <button
            type="button"
            className={`flex-1 py-1 rounded-full text-xs font-medium transition ${viewMode === 'canvas' ? 'bg-[#4338ca] text-white shadow-sm' : 'text-[#666666]'}`}
            onClick={() => setViewMode('canvas')}
          >
            Live Canvas
          </button>
          <button
            type="button"
            className={`flex-1 py-1 rounded-full text-xs font-medium transition ${viewMode === 'markdown' ? 'bg-[#4338ca] text-white shadow-sm' : 'text-[#666666]'}`}
            onClick={() => setViewMode('markdown')}
          >
            DESIGN.md
          </button>
        </div>
      </div>

      {/* Main Content Area: Canvas vs Markdown View */}
      {viewMode === 'markdown' ? (
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 max-w-4xl mx-auto w-full design-markdown-panel">
          <div className="bg-white border border-[#e5e5e5] rounded-2xl p-6 sm:p-10 shadow-sm">
            <div className="flex items-center justify-between pb-6 mb-6 border-b border-[#e5e5e5]">
              <div>
                <span className="mono text-[0.65rem] text-[#4338ca]">DESIGN.md · PRESET {activePresetMeta.label.toUpperCase()}</span>
                <h1 className="text-2xl sm:text-3xl font-serif mt-1 italic">{dummyPrd.title}</h1>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="btn btn--outline btn--xs"
                  onClick={handleCopyDesignMd}
                >
                  <Copy size={13} aria-hidden="true" />
                  Salin
                </button>
                <button
                  type="button"
                  className="btn btn--primary btn--xs"
                  onClick={handleDownloadDesignMd}
                >
                  <Download size={13} aria-hidden="true" />
                  Unduh
                </button>
              </div>
            </div>

            <article className="prose prose-neutral max-w-none text-sm sm:text-base whitespace-pre-wrap font-sans leading-relaxed">
              {designMd || 'Belum ada konten DESIGN.md yang dihasilkan.'}
            </article>
          </div>
        </div>
      ) : (
        /* Infinite Spatial Canvas View */
        <div
          ref={viewportRef}
          className={`flex-1 relative overflow-hidden spatial-viewport${isPanning ? ' is-panning' : ''}${isInteracting ? ' is-interacting' : ''}`}
          style={{
            backgroundPosition: `${camera.x}px ${camera.y}px`,
            backgroundSize: `${gridSpacing}px ${gridSpacing}px`
          }}
          onPointerDown={handleViewportPointerDown}
          onPointerMove={handleViewportPointerMove}
          onPointerUp={handleViewportPointerUp}
          onPointerCancel={handleViewportPointerUp}
        >
          <div
            className="spatial-stage absolute top-0 left-0"
            style={{
              transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.zoom})`,
              transformOrigin: '0 0'
            }}
          >
            {/* FRAME 01: Design Tokens */}
            <article
              className={`spatial-frame absolute top-0 left-0 bg-white border border-[#e5e5e5] rounded-2xl shadow-xl overflow-hidden${topArtboardId === 'tokens' ? ' is-top' : ''}${frameVisibility(0) ? ' is-revealed' : ' is-pending'}`}
              style={{
                width: ARTBOARD_SPECS[0].width,
                transform: `translate3d(${positions.tokens.x}px, ${positions.tokens.y}px, 0)`
              }}
            >
              <div
                className="spatial-frame__head flex items-center justify-between px-4 py-3 bg-[#f9fafb] border-b border-[#e5e5e5] cursor-grab active:cursor-grabbing"
                onPointerDown={(e) => handleArtboardHeaderPointerDown('tokens', e)}
              >
                <span className="mono text-[0.65rem] text-[#4338ca]">{ARTBOARD_SPECS[0].code}</span>
                <span className="text-xs font-semibold">{ARTBOARD_SPECS[0].title}</span>
                <span className="mono text-[0.6rem] text-[#666666]">{ARTBOARD_SPECS[0].dimensions}</span>
              </div>

              <div className="spatial-frame__body p-6 space-y-5">
                <div>
                  <span className="mono text-[0.65rem] text-[#666666]">PALET WARNA</span>
                  <div className="grid grid-cols-3 gap-2 mt-2">
                    {[
                      { name: 'Latar', hex: tokens.bg },
                      { name: 'Permukaan', hex: tokens.surface },
                      { name: 'Teks', hex: tokens.ink },
                      { name: 'Sekunder', hex: tokens.muted },
                      { name: 'Garis', hex: tokens.border },
                      { name: 'Aksen', hex: tokens.accent }
                    ].map((sw) => (
                      <div key={sw.name} className="flex items-center gap-2 p-2 rounded-lg border border-[#e5e5e5] bg-[#fcfbf9]">
                        <span className="w-4 h-4 rounded-full border border-black/10 shrink-0" style={{ backgroundColor: sw.hex }} />
                        <div className="min-w-0">
                          <p className="text-[0.65rem] font-medium truncate">{sw.name}</p>
                          <code className="mono text-[0.55rem] text-[#666666]">{sw.hex}</code>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="mono text-[0.65rem] text-[#666666]">TIPOGRAFI</span>
                  <div className="mt-2 p-3 rounded-xl border border-[#e5e5e5] bg-[#fcfbf9] space-y-1">
                    <p className="font-serif italic text-sm">Heading: {tokens.headingFont}</p>
                    <p className="text-xs text-[#666666]">Body: {tokens.bodyFont} · Radius: {tokens.radius}</p>
                  </div>
                </div>
              </div>
            </article>

            {/* FRAME 02: Desktop Screen */}
            <article
              className={`spatial-frame absolute top-0 left-0 bg-white border border-[#e5e5e5] rounded-2xl shadow-xl overflow-hidden${topArtboardId === 'desktop' ? ' is-top' : ''}${frameVisibility(1) ? ' is-revealed' : ' is-pending'}`}
              style={{
                width: ARTBOARD_SPECS[1].width,
                transform: `translate3d(${positions.desktop.x}px, ${positions.desktop.y}px, 0)`
              }}
            >
              <div
                className="spatial-frame__head flex items-center justify-between px-4 py-3 bg-[#f9fafb] border-b border-[#e5e5e5] cursor-grab active:cursor-grabbing"
                onPointerDown={(e) => handleArtboardHeaderPointerDown('desktop', e)}
              >
                <span className="mono text-[0.65rem] text-[#4338ca]">{ARTBOARD_SPECS[1].code}</span>
                <span className="text-xs font-semibold">{ARTBOARD_SPECS[1].title}</span>
                <div className="flex items-center gap-2">
                  <span className="mono text-[0.6rem] text-[#666666]">{ARTBOARD_SPECS[1].dimensions}</span>
                  {canvasHtml ? (
                    <button
                      type="button"
                      className={`px-2 py-0.5 rounded text-[0.65rem] font-medium flex items-center gap-1 border ${interactiveFrames.desktop ? 'bg-[#4338ca] text-white border-[#4338ca]' : 'bg-white text-[#666666] border-[#e5e5e5]'}`}
                      onClick={() => setInteractiveFrames((prev) => ({ ...prev, desktop: !prev.desktop }))}
                    >
                      {interactiveFrames.desktop ? <MousePointerClick size={11} /> : <Hand size={11} />}
                      <span>{interactiveFrames.desktop ? 'Interaktif' : 'Pan'}</span>
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="spatial-frame__body relative" style={{ width: ARTBOARD_SPECS[1].width, height: ARTBOARD_SPECS[1].height }}>
                {canvasHtml ? (
                  <iframe
                    className={`w-full h-full border-0 ${interactiveFrames.desktop && !isInteracting ? 'pointer-events-auto' : 'pointer-events-none'}`}
                    srcDoc={canvasHtml}
                    sandbox="allow-scripts"
                    title="Desktop Preview"
                  />
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center bg-[#fcfbf9]">
                    <span className="mono text-[0.65rem] text-[#4338ca] mb-2">LIVE CANVAS BELUM DIRENDER</span>
                    <h3 className="font-serif text-xl italic mb-3">{dummyPrd.title}</h3>
                    <p className="text-xs text-[#666666] max-w-sm mb-6">
                      Klik tombol di bawah untuk meminta AI merender prototipe interaktif lengkap dengan komponen UI nyata dari PRD.
                    </p>
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      disabled={canvasLoading}
                      onClick={() => handleGenerateDesign()}
                    >
                      <Sparkles size={14} aria-hidden="true" />
                      <span>{canvasLoading ? 'Merancang Desain…' : 'Bangun Desain dari PRD'}</span>
                    </button>
                  </div>
                )}
              </div>
            </article>

            {/* FRAME 03: Mobile Screen */}
            <article
              className={`spatial-frame absolute top-0 left-0 bg-white border border-[#e5e5e5] rounded-2xl shadow-xl overflow-hidden${topArtboardId === 'mobile' ? ' is-top' : ''}${frameVisibility(2) ? ' is-revealed' : ' is-pending'}`}
              style={{
                width: ARTBOARD_SPECS[2].width,
                transform: `translate3d(${positions.mobile.x}px, ${positions.mobile.y}px, 0)`
              }}
            >
              <div
                className="spatial-frame__head flex items-center justify-between px-4 py-3 bg-[#f9fafb] border-b border-[#e5e5e5] cursor-grab active:cursor-grabbing"
                onPointerDown={(e) => handleArtboardHeaderPointerDown('mobile', e)}
              >
                <span className="mono text-[0.65rem] text-[#4338ca]">{ARTBOARD_SPECS[2].code}</span>
                <span className="text-xs font-semibold">{ARTBOARD_SPECS[2].title}</span>
                <span className="mono text-[0.6rem] text-[#666666]">{ARTBOARD_SPECS[2].dimensions}</span>
              </div>

              <div className="spatial-frame__body relative" style={{ width: ARTBOARD_SPECS[2].width, height: ARTBOARD_SPECS[2].height }}>
                {canvasHtml ? (
                  <iframe
                    className={`w-full h-full border-0 ${interactiveFrames.mobile && !isInteracting ? 'pointer-events-auto' : 'pointer-events-none'}`}
                    srcDoc={canvasHtml}
                    sandbox="allow-scripts"
                    title="Mobile Preview"
                  />
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#fcfbf9]">
                    <span className="mono text-[0.65rem] text-[#4338ca] mb-1">MOBILE 390x844</span>
                    <p className="text-xs text-[#666666]">Pratinjau seluler mengikuti hasil generate canvas.</p>
                  </div>
                )}
              </div>
            </article>

            {/* FRAME 04: UX Flow & Notes */}
            <article
              className={`spatial-frame absolute top-0 left-0 bg-white border border-[#e5e5e5] rounded-2xl shadow-xl overflow-hidden${topArtboardId === 'flow' ? ' is-top' : ''}${frameVisibility(3) ? ' is-revealed' : ' is-pending'}`}
              style={{
                width: ARTBOARD_SPECS[3].width,
                transform: `translate3d(${positions.flow.x}px, ${positions.flow.y}px, 0)`
              }}
            >
              <div
                className="spatial-frame__head flex items-center justify-between px-4 py-3 bg-[#f9fafb] border-b border-[#e5e5e5] cursor-grab active:cursor-grabbing"
                onPointerDown={(e) => handleArtboardHeaderPointerDown('flow', e)}
              >
                <span className="mono text-[0.65rem] text-[#4338ca]">{ARTBOARD_SPECS[3].code}</span>
                <span className="text-xs font-semibold">{ARTBOARD_SPECS[3].title}</span>
                <span className="mono text-[0.6rem] text-[#666666]">{ARTBOARD_SPECS[3].dimensions}</span>
              </div>

              <div className="spatial-frame__body p-6 space-y-4">
                <span className="mono text-[0.65rem] text-[#666666]">ALUR UTAMA &amp; CATATAN UX</span>
                <h4 className="font-serif italic text-lg">{uxSummary.personaTitle}</h4>
                <ol className="space-y-2">
                  {uxSummary.flowSteps.map((step, idx) => (
                    <li key={step} className="flex items-start gap-2 text-xs">
                      <span className="mono text-[#4338ca] font-medium">0{idx + 1}.</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </article>
          </div>
        </div>
      )}

      {/* Loading / Error Status Overlay */}
      {canvasLoading ? (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-40 bg-white border border-[#e5e5e5] px-4 py-2 rounded-full shadow-lg flex items-center gap-3">
          <div className="w-4 h-4 rounded-full border-2 border-[#4338ca] border-t-transparent animate-spin" />
          <span className="text-xs font-medium">{LIVE_STAGES[stageIdx]}</span>
        </div>
      ) : canvasError ? (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-40 bg-[#fef2f2] border border-[#b91c1c] text-[#b91c1c] px-4 py-2 rounded-full shadow-lg text-xs font-medium">
          {canvasError}
        </div>
      ) : null}

      {/* Floating Revision Input & Zoom Bar at Bottom */}
      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-40 w-full max-w-xl px-4">
        <form
          className="bg-white border border-[#e5e5e5] rounded-full shadow-2xl p-1.5 flex items-center gap-2"
          onSubmit={handleGenerateDesign}
          noValidate
        >
          {/* Preset Selector */}
          <div className="relative">
            <button
              type="button"
              className="flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#f9fafb] border border-[#e5e5e5] text-xs font-medium hover:bg-[#f0ede6] transition"
              disabled={canvasLoading}
              onClick={() => {
                setStyleMenuOpen((prev) => !prev);
                setExportMenuOpen(false);
                setSelectorOpen(false);
              }}
            >
              <Palette size={13} aria-hidden="true" />
              <span className="hidden sm:inline">{activePresetMeta.label}</span>
            </button>

            {styleMenuOpen ? (
              <div className="absolute bottom-full left-0 mb-2 w-52 bg-white border border-[#e5e5e5] rounded-xl shadow-xl p-1 z-50">
                {DESIGN_STYLE_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center gap-2 hover:bg-[#f8fafc] ${p.id === presetId ? 'bg-[#eef2ff] font-medium text-[#4338ca]' : ''}`}
                    onClick={() => {
                      setPresetId(p.id);
                      setStyleMenuOpen(false);
                    }}
                  >
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: p.palette.accent }} />
                    <span>{p.label}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <input
            type="text"
            className="flex-1 px-3 py-2 text-xs bg-transparent border-0 focus:outline-none placeholder:text-[#9ca3af]"
            maxLength={300}
            disabled={canvasLoading}
            value={canvasRevision}
            onChange={(e) => setCanvasRevision(e.target.value)}
            placeholder="Minta revisi desain (mis. tambah mode gelap, tombol besar)…"
          />

          <button
            type="submit"
            className="w-8 h-8 rounded-full bg-[#4338ca] text-white flex items-center justify-center hover:bg-[#3730a3] transition disabled:opacity-50"
            disabled={canvasLoading}
            aria-label="Kirim instruksi desain"
          >
            <Send size={13} aria-hidden="true" />
          </button>

          <div className="h-5 w-[1px] bg-[#e5e5e5] mx-1" />

          {/* Zoom Controls */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="w-7 h-7 rounded-lg hover:bg-[#f0ede6] flex items-center justify-center text-xs"
              disabled={camera.zoom <= MIN_CANVAS_ZOOM}
              onClick={() => zoomAtCenter(camera.zoom - 0.15)}
              aria-label="Zoom out"
            >
              <Minus size={12} />
            </button>
            <button
              type="button"
              className="mono text-[0.65rem] px-1 hover:text-[#4338ca]"
              onClick={() => zoomAtCenter(1)}
              title="Reset zoom 100%"
            >
              {zoomPct}%
            </button>
            <button
              type="button"
              className="w-7 h-7 rounded-lg hover:bg-[#f0ede6] flex items-center justify-center text-xs"
              disabled={camera.zoom >= MAX_CANVAS_ZOOM}
              onClick={() => zoomAtCenter(camera.zoom + 0.15)}
              aria-label="Zoom in"
            >
              <Plus size={12} />
            </button>
            <button
              type="button"
              className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[#f0ede6] text-xs font-medium"
              onClick={() => fitCanvas()}
              title="Fit to view"
            >
              <Maximize2 size={11} />
              <span>Fit</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
