import {
  Check,
  Copy,
  Download,
  Layers,
  Lock,
  Monitor,
  Palette,
  Plug,
  RefreshCw,
  Smartphone,
  Sparkles,
  Workflow,
  X,
  Zap
} from 'lucide-react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { DESIGN_STYLE_PRESETS } from '../../lib/export-builders';
import {
  DESIGN_ACCENT_SWATCHES,
  DESIGN_FONT_PAIRS,
  DESIGN_RADIUS_OPTIONS,
  type DesignTokenOverrides
} from '../../lib/spatial-canvas';
import { useAiSlot } from '../../hooks/useAiSlot';
import type { DesignStylePreset } from '../../types';
import { SlideCommit } from '../ui/SlideCommit';

export interface SwitcherFrameItem {
  key: string;
  label: string;
  code: string;
  dimensions: string;
  width: number;
  height: number;
  kind: 'desktop' | 'mobile' | 'tokens' | 'flow';
  hasHtml: boolean;
  isHarness?: boolean;
  isDuplicate?: boolean;
  accentHex?: string;
}

function useEscapeClose(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);
}

interface CanvasFrameSwitcherSheetProps {
  open: boolean;
  onClose: () => void;
  frames: ReadonlyArray<SwitcherFrameItem>;
  selectedKey: string | null;
  onSelectFrame: (key: string) => void;
  canRefresh: boolean;
  refreshing: boolean;
  onRefresh: () => void;
}

export function CanvasFrameSwitcherSheet({
  open,
  onClose,
  frames,
  selectedKey,
  onSelectFrame,
  canRefresh,
  refreshing,
  onRefresh
}: CanvasFrameSwitcherSheetProps) {
  useEscapeClose(open, onClose);
  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="canvas-switcher-title"
    >
      <div
        className="fixed inset-0 bg-[#0F172A]/35 backdrop-blur-[2px]"
        aria-hidden="true"
        onClick={onClose}
      />

      <div className="relative z-[120] flex w-full max-h-[82dvh] sm:max-w-md flex-col rounded-t-3xl sm:rounded-3xl border border-b-0 sm:border-b border-black/10 bg-[#FFFFFF] shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom,0px)] sm:pb-0">
        <div className="flex items-center justify-between gap-2 px-4 py-3.5 border-b border-[#ECEEF2] bg-white shrink-0">
          <div className="min-w-0">
            <span className="block font-mono text-[10px] font-medium tracking-[0.12em] text-[#4F46E5] uppercase">
              NAVIGASI ARTBOARD
            </span>
            <h2
              id="canvas-switcher-title"
              className="font-serif text-lg font-normal text-[#171717] leading-tight"
            >
              Daftar Frame ({frames.length})
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {canRefresh ? (
              <button
                type="button"
                disabled={refreshing}
                onClick={onRefresh}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-full border border-[#E2E5EB] bg-[#F8F9FB] text-xs font-medium text-[#171717] hover:border-[#4F46E5] transition disabled:opacity-55 whitespace-nowrap"
              >
                <RefreshCw
                  size={13}
                  className={`text-[#4F46E5] shrink-0${refreshing ? ' animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Refresh Frame</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup daftar frame"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#E2E5EB] bg-white text-[#525252] hover:border-[#171717] hover:text-[#171717] transition shrink-0"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {frames.map((frame) => {
            const isActive = selectedKey === frame.key;
            const kindLabel =
              frame.kind === 'mobile'
                ? 'Mobile'
                : frame.kind === 'desktop'
                  ? 'Desktop'
                  : frame.kind === 'tokens'
                    ? 'Tokens'
                    : 'UX Flow';
            const KindIcon =
              frame.kind === 'mobile'
                ? Smartphone
                : frame.kind === 'desktop'
                  ? Monitor
                  : frame.kind === 'tokens'
                    ? Palette
                    : Workflow;

            return (
              <button
                key={frame.key}
                type="button"
                onClick={() => {
                  onSelectFrame(frame.key);
                  onClose();
                }}
                className={`flex w-full items-center gap-3 min-h-[60px] rounded-2xl border p-2.5 text-left transition ${
                  isActive
                    ? 'border-[#4F46E5] bg-[#EEF2FF]/70 ring-1 ring-[#4F46E5]/20'
                    : 'border-[#E5E7EB] bg-white hover:border-[#CBD5E1] hover:bg-[#F8FAFC]'
                }`}
              >
                {/* Compact schematic thumbnail */}
                <div
                  className="relative flex h-12 w-14 shrink-0 items-center justify-center rounded-xl border border-[#E2E5EB] bg-[#F5F6F8] overflow-hidden"
                  aria-hidden="true"
                >
                  {frame.kind === 'mobile' ? (
                    <div className="h-9 w-5 rounded-[5px] border border-[#CBD5E1] bg-white p-0.5 flex flex-col gap-0.5">
                      <span
                        className="block h-1 w-full rounded-[1px]"
                        style={{ backgroundColor: frame.hasHtml ? frame.accentHex || '#4F46E5' : '#CBD5E1' }}
                      />
                      <span className="block h-2.5 w-full rounded-[1px] bg-[#E2E8F0]" />
                      <span className="block h-1.5 w-3/4 rounded-[1px] bg-[#E2E8F0]" />
                    </div>
                  ) : (
                    <div className="h-8 w-11 rounded-[4px] border border-[#CBD5E1] bg-white p-1 flex flex-col gap-0.5">
                      <span
                        className="block h-1 w-full rounded-[1px]"
                        style={{ backgroundColor: frame.hasHtml ? frame.accentHex || '#4F46E5' : '#CBD5E1' }}
                      />
                      <div className="grid grid-cols-3 gap-0.5 flex-1">
                        <span className="rounded-[1px] bg-[#E2E8F0] col-span-2" />
                        <span className="rounded-[1px] bg-[#F1F5F9]" />
                      </div>
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono text-[10px] font-medium text-[#4F46E5] shrink-0">
                      {frame.code}
                    </span>
                    <span className="truncate text-sm font-medium text-[#171717]">
                      {frame.label}
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#64748B]">
                    <span className="inline-flex items-center gap-1">
                      <KindIcon size={11} aria-hidden="true" />
                      <span>{kindLabel}</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{frame.dimensions}</span>
                    {frame.isHarness ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#15803D] font-medium">Live MCP</span>
                      </>
                    ) : frame.isDuplicate ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Salinan</span>
                      </>
                    ) : null}
                  </div>
                </div>

                {isActive ? (
                  <span
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#4F46E5] text-white"
                    aria-label="Frame aktif"
                  >
                    <Check size={12} strokeWidth={2.5} aria-hidden="true" />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    </div>,
    document.body
  );
}

interface CanvasActionMenuSheetProps {
  open: boolean;
  onClose: () => void;
  isDeveloperMode: boolean;
  hasRealPrd: boolean;
  canRefresh: boolean;
  refreshing: boolean;
  harnessFramesCount: number;
  harnessSyncMode: 'live' | 'rest' | null;
  hasCanvasHtml: boolean;
  onOpenHarness: () => void;
  onRefresh: () => void;
  onGenerate: () => void;
  canvasLoading: boolean;
  onCopyGatePrompt: (mode: 'design' | 'build') => void;
  onCopyDesignMd: () => void;
  onDownloadDesignMd: () => void;
  onCopyHtml: () => void;
  onDownloadHtml: () => void;
  onOpenFrameSwitcher: () => void;
  totalFramesCount: number;
  liteMode?: boolean;
  onToggleLiteMode?: () => void;
  onOpenProUpgrade?: () => void;
}

export function CanvasActionMenuSheet({
  open,
  onClose,
  isDeveloperMode,
  hasRealPrd,
  canRefresh,
  refreshing,
  harnessFramesCount,
  harnessSyncMode,
  hasCanvasHtml,
  onOpenHarness,
  onRefresh,
  onGenerate,
  canvasLoading,
  onCopyGatePrompt,
  onCopyDesignMd,
  onDownloadDesignMd,
  onCopyHtml,
  onDownloadHtml,
  onOpenFrameSwitcher,
  totalFramesCount,
  liteMode = false,
  onToggleLiteMode,
  onOpenProUpgrade
}: CanvasActionMenuSheetProps) {
  useEscapeClose(open, onClose);
  const { slots, activeSlot, selectedSlotId, setSelectedSlotId, isAdmin } = useAiSlot();
  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-end justify-center sm:items-start sm:justify-end sm:p-4 sm:pt-14"
      role="dialog"
      aria-modal="true"
      aria-labelledby="canvas-actions-title"
    >
      <div
        className="fixed inset-0 bg-[#0F172A]/35 backdrop-blur-[2px]"
        aria-hidden="true"
        onClick={onClose}
      />

      <div className="relative z-[120] flex w-full max-h-[85dvh] sm:max-w-[320px] flex-col rounded-t-3xl sm:rounded-2xl border border-b-0 sm:border-b border-black/10 bg-white shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom,0px)] sm:pb-0">
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#ECEEF2] shrink-0">
          <h2 id="canvas-actions-title" className="text-sm font-semibold text-[#171717]">
            Aksi Kanvas
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup menu aksi"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#E2E5EB] bg-[#F8F9FB] text-[#525252] hover:text-[#171717] transition shrink-0"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          <button
            type="button"
            disabled={canvasLoading}
            onClick={() => {
              onClose();
              onGenerate();
            }}
            className="flex w-full items-center gap-2.5 min-h-[46px] px-3.5 rounded-xl bg-[#4F46E5] text-white text-sm font-medium hover:bg-[#4338CA] transition disabled:opacity-50"
          >
            <Sparkles size={15} aria-hidden="true" />
            <span>
              {canvasLoading
                ? 'Merancang Desain…'
                : hasCanvasHtml
                  ? 'Perbarui Desain AI'
                  : 'Bangun Desain dari PRD'}
            </span>
          </button>

          <div className="grid grid-cols-1 gap-1 pt-1">
            {isDeveloperMode ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenHarness();
                }}
                className="flex w-full items-center justify-between gap-2 min-h-[44px] px-3 rounded-xl text-sm font-medium text-[#171717] hover:bg-[#F5F6F8] transition"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Plug size={15} className="text-[#4F46E5]" aria-hidden="true" />
                  <span>Harness / MCP</span>
                </span>
                {harnessFramesCount > 0 ? (
                  <span className="font-mono text-[11px] text-[#15803D]">
                    {harnessFramesCount} {harnessSyncMode === 'rest' ? 'REST' : 'Live'}
                  </span>
                ) : hasRealPrd ? (
                  <span className="text-xs text-[#64748B]">Atur</span>
                ) : null}
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFrameSwitcher();
              }}
              className="flex w-full items-center justify-between gap-2 min-h-[44px] px-3 rounded-xl text-sm font-medium text-[#171717] hover:bg-[#F5F6F8] transition"
            >
              <span className="inline-flex items-center gap-2.5">
                <Layers size={15} className="text-[#4F46E5]" aria-hidden="true" />
                <span>Daftar Frame</span>
              </span>
              <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                {totalFramesCount}
              </span>
            </button>

            {onToggleLiteMode ? (
              <button
                type="button"
                role="switch"
                aria-checked={liteMode}
                onClick={onToggleLiteMode}
                className="flex w-full items-center justify-between gap-2 min-h-[44px] px-3 rounded-xl text-sm font-medium text-[#171717] hover:bg-[#F5F6F8] transition"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Zap
                    size={15}
                    className={liteMode ? 'text-[#4F46E5]' : 'text-[#64748B]'}
                    aria-hidden="true"
                  />
                  <span>Mode Ringan (Pause Efek)</span>
                </span>
                <span
                  className={`font-mono text-[10px] px-2 py-0.5 rounded-full border ${
                    liteMode
                      ? 'bg-[#EEF2FF] border-[#C7D2FE] text-[#4338CA]'
                      : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]'
                  }`}
                >
                  {liteMode ? 'Aktif' : 'Mati'}
                </span>
              </button>
            ) : null}

            {canRefresh ? (
              <button
                type="button"
                disabled={refreshing}
                onClick={() => {
                  onClose();
                  onRefresh();
                }}
                className="flex w-full items-center gap-2.5 min-h-[44px] px-3 rounded-xl text-sm font-medium text-[#171717] hover:bg-[#F5F6F8] transition disabled:opacity-55"
              >
                <RefreshCw
                  size={15}
                  className={`text-[#4F46E5]${refreshing ? ' animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Refresh Frame</span>
              </button>
            ) : null}
          </div>

          {isDeveloperMode ? (
            <div className="border-t border-[#ECEEF2] pt-3 px-1 space-y-2">
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="font-mono text-[10px] font-medium tracking-[0.12em] text-[#64748B] uppercase">
                  Profil Generasi
                </span>
                <span className="font-mono text-[10px] text-[#4F46E5] font-medium">
                  {activeSlot.label}
                </span>
              </div>
              <div
                className="flex flex-wrap gap-1.5"
                role="radiogroup"
                aria-label="Pilih profil generasi"
              >
                {slots.map((slot) => {
                  const isLocked = slot.locked && !isAdmin;
                  const isSelected = selectedSlotId === slot.id;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => {
                        if (isLocked) {
                          onClose();
                          onOpenProUpgrade?.();
                          return;
                        }
                        setSelectedSlotId(slot.id);
                      }}
                      className={`inline-flex items-center justify-center gap-1 min-h-[44px] px-3 rounded-full border text-xs font-medium transition whitespace-nowrap ${
                        isSelected
                          ? 'bg-[#EEF2FF] border-[#4F46E5] text-[#3730A3] shadow-xs'
                          : isLocked
                            ? 'bg-[#F8F9FB] border-[#E2E5EB] text-[#64748B] hover:border-[#C7D2FE]'
                            : 'bg-white border-[#E2E5EB] text-[#171717] hover:border-[#94A3B8]'
                      }`}
                    >
                      <span>{slot.label}</span>
                      {slot.tier === 'pro' ? (
                        isLocked ? (
                          <Lock size={11} className="text-[#64748B] shrink-0" aria-hidden="true" />
                        ) : (
                          <span className="font-mono text-[9px] uppercase tracking-wider px-1 py-0.5 rounded bg-[#4F46E5]/10 text-[#4F46E5]">
                            Pro
                          </span>
                        )
                      ) : null}
                    </button>
                  );
                })}
              </div>
              <p className="px-1 text-[11px] leading-snug text-[#64748B]">
                {activeSlot.description}
              </p>
            </div>
          ) : null}

          <div className="border-t border-[#ECEEF2] pt-2.5 space-y-0.5">
            <span className="block px-3 pb-1 font-mono text-[10px] font-medium tracking-[0.12em] text-[#64748B] uppercase">
              Ekspor &amp; Prompt
            </span>
            <button
              type="button"
              onClick={() => {
                onCopyGatePrompt('design');
                onClose();
              }}
              className="flex w-full items-center gap-2.5 min-h-[44px] px-3 rounded-xl text-xs font-medium text-[#171717] hover:bg-[#F5F6F8] transition"
            >
              <Sparkles size={14} className="text-[#4F46E5]" aria-hidden="true" />
              <span>Salin Prompt Desain → OpenCode</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onCopyGatePrompt('build');
                onClose();
              }}
              className="flex w-full items-center gap-2.5 min-h-[44px] px-3 rounded-xl text-xs font-medium text-[#171717] hover:bg-[#F5F6F8] transition"
            >
              <Check size={14} className="text-[#4F46E5]" aria-hidden="true" />
              <span>Salin Prompt Build (Setelah ACC)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onCopyDesignMd();
                onClose();
              }}
              className="flex w-full items-center gap-2.5 min-h-[44px] px-3 rounded-xl text-xs font-medium text-[#171717] hover:bg-[#F5F6F8] transition"
            >
              <Copy size={14} className="text-[#64748B]" aria-hidden="true" />
              <span>Salin DESIGN.md</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onDownloadDesignMd();
                onClose();
              }}
              className="flex w-full items-center gap-2.5 min-h-[44px] px-3 rounded-xl text-xs font-medium text-[#171717] hover:bg-[#F5F6F8] transition"
            >
              <Download size={14} className="text-[#64748B]" aria-hidden="true" />
              <span>Unduh DESIGN.md</span>
            </button>
            <button
              type="button"
              disabled={!hasCanvasHtml}
              onClick={() => {
                onCopyHtml();
                onClose();
              }}
              className="flex w-full items-center gap-2.5 min-h-[44px] px-3 rounded-xl text-xs font-medium text-[#171717] hover:bg-[#F5F6F8] transition disabled:opacity-40"
            >
              <Copy size={14} className="text-[#64748B]" aria-hidden="true" />
              <span>Salin HTML Canvas</span>
            </button>
            <button
              type="button"
              disabled={!hasCanvasHtml}
              onClick={() => {
                onDownloadHtml();
                onClose();
              }}
              className="flex w-full items-center gap-2.5 min-h-[44px] px-3 rounded-xl text-xs font-medium text-[#171717] hover:bg-[#F5F6F8] transition disabled:opacity-40"
            >
              <Download size={14} className="text-[#64748B]" aria-hidden="true" />
              <span>Unduh HTML Canvas</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

interface CanvasDesignTokensSheetProps {
  open: boolean;
  onClose: () => void;
  presetId: DesignStylePreset | null;
  onSelectPreset: (presetId: DesignStylePreset | null) => void;
  overrides: DesignTokenOverrides;
  activeAccent: string;
  activeRadius: string;
  onChangeOverrides: (next: DesignTokenOverrides) => void;
  onResetOverrides: () => void;
}

export function CanvasDesignTokensSheet({
  open,
  onClose,
  presetId,
  onSelectPreset,
  overrides,
  activeAccent,
  activeRadius,
  onChangeOverrides,
  onResetOverrides
}: CanvasDesignTokensSheetProps) {
  useEscapeClose(open, onClose);
  if (!open || typeof document === 'undefined') return null;

  const hasOverrides = Boolean(overrides.accent || overrides.fontPairId || overrides.radius);

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="canvas-tokens-sheet-title"
    >
      <div
        className="fixed inset-0 bg-[#0F172A]/35 backdrop-blur-[2px]"
        aria-hidden="true"
        onClick={onClose}
      />

      <div className="relative z-[120] flex w-full max-h-[85dvh] sm:max-w-md flex-col rounded-t-3xl sm:rounded-3xl border border-b-0 sm:border-b border-black/10 bg-white shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom,0px)] sm:pb-0">
        <div className="flex items-start justify-between gap-2 px-4 py-3.5 border-b border-[#ECEEF2] shrink-0">
          <div className="min-w-0">
            <span className="block font-mono text-[10px] font-medium tracking-[0.12em] text-[#4F46E5] uppercase">
              TOKEN DESAIN
            </span>
            <h2
              id="canvas-tokens-sheet-title"
              className="font-serif text-lg font-normal text-[#171717] leading-tight"
            >
              Design Tokens
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {hasOverrides ? (
              <button
                type="button"
                onClick={onResetOverrides}
                className="inline-flex min-h-[44px] items-center px-3 rounded-full border border-[#E2E5EB] bg-[#F8F9FB] text-xs font-medium text-[#525252] hover:text-[#171717] transition whitespace-nowrap"
              >
                Reset
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup Design Tokens"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#E2E5EB] bg-white text-[#525252] hover:border-[#171717] hover:text-[#171717] transition shrink-0"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Style preset chips */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[#171717]">Preset Gaya Visual</span>
            <div className="flex flex-wrap gap-1.5">
              {DESIGN_STYLE_PRESETS.map((p) => {
                const isSelected = p.id === presetId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectPreset(isSelected ? null : p.id)}
                    className={`inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-full border text-xs font-medium transition ${
                      isSelected
                        ? 'border-[#4F46E5] bg-[#EEF2FF] text-[#3730A3]'
                        : 'border-[#E2E5EB] bg-[#F8F9FB] text-[#171717] hover:border-[#CBD5E1]'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0 border border-black/10"
                      style={{ backgroundColor: p.palette.accent }}
                      aria-hidden="true"
                    />
                    <span>{p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Accent color */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#171717]">Warna Aksen Utama</span>
              <code className="font-mono text-[11px] text-[#64748B] tabular-nums">
                {activeAccent.toUpperCase()}
              </code>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {DESIGN_ACCENT_SWATCHES.map((swatch) => {
                const isSelected = activeAccent.toUpperCase() === swatch.hex.toUpperCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    aria-label={`Pilih warna aksen ${swatch.label}`}
                    onClick={() => onChangeOverrides({ ...overrides, accent: swatch.hex })}
                    className={`inline-flex h-11 w-11 items-center justify-center rounded-full border transition ${
                      isSelected ? 'border-[#171717] ring-2 ring-[#4F46E5]/30 scale-105' : 'border-black/10'
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                    title={swatch.label}
                  >
                    {isSelected ? <Check size={15} className="text-white" strokeWidth={2.5} aria-hidden="true" /> : null}
                  </button>
                );
              })}
              <label className="relative inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-dashed border-[#CBD5E1] bg-[#F8F9FB] text-[#475569] hover:border-[#4F46E5] transition" title="Pilih warna kustom">
                <Palette size={15} aria-hidden="true" />
                <input
                  type="color"
                  aria-label="Warna aksen kustom"
                  value={/^#[0-9a-f]{6}$/i.test(activeAccent) ? activeAccent : '#4F46E5'}
                  onChange={(e) => onChangeOverrides({ ...overrides, accent: e.target.value })}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {/* Font pairing */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[#171717]">Pasangan Font</span>
            <div className="grid grid-cols-1 gap-1.5">
              {DESIGN_FONT_PAIRS.map((pair) => {
                const isSelected = overrides.fontPairId === pair.id;
                return (
                  <button
                    key={pair.id}
                    type="button"
                    onClick={() => onChangeOverrides({ ...overrides, fontPairId: pair.id })}
                    className={`flex items-center justify-between gap-3 min-h-[46px] px-3.5 rounded-xl border text-left transition ${
                      isSelected
                        ? 'border-[#4F46E5] bg-[#EEF2FF]/70 text-[#312E81]'
                        : 'border-[#E2E5EB] bg-white text-[#171717] hover:border-[#CBD5E1]'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="block text-sm font-medium truncate">{pair.heading}</span>
                      <span className="block text-[11px] text-[#64748B] truncate">
                        Body: {pair.body} · Mono: {pair.mono}
                      </span>
                    </div>
                    {isSelected ? (
                      <Check size={15} className="text-[#4F46E5] shrink-0" aria-hidden="true" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Border radius */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#171717]">Radius Sudut</span>
              <code className="font-mono text-[11px] text-[#64748B] tabular-nums">{activeRadius}</code>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {DESIGN_RADIUS_OPTIONS.map((opt) => {
                const isSelected = activeRadius === opt.value || overrides.radius === opt.value;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeOverrides({ ...overrides, radius: opt.value })}
                    className={`flex flex-col items-center justify-center gap-1.5 min-h-[56px] rounded-xl border px-2 py-2 text-xs font-medium transition ${
                      isSelected
                        ? 'border-[#4F46E5] bg-[#EEF2FF]/70 text-[#312E81]'
                        : 'border-[#E2E5EB] bg-white text-[#475569] hover:border-[#CBD5E1]'
                    }`}
                  >
                    <span
                      className="block h-5 w-8 border-2"
                      style={{
                        borderColor: isSelected ? '#4F46E5' : '#94A3B8',
                        borderRadius: `${opt.px}px`
                      }}
                      aria-hidden="true"
                    />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-[#64748B]">
            Perubahan langsung memperbarui pratinjau token di kanvas dan tersinkron ke <code className="font-mono text-[#171717]">DESIGN.md</code>.
          </p>
        </div>
      </div>
    </div>,
    document.body
  );
}

interface CanvasDeleteFrameSheetProps {
  open: boolean;
  frameLabel: string;
  isHarness: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function CanvasDeleteFrameSheet({
  open,
  frameLabel,
  isHarness,
  onClose,
  onConfirm
}: CanvasDeleteFrameSheetProps) {
  useEscapeClose(open, onClose);
  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="canvas-delete-frame-title"
    >
      <div
        className="fixed inset-0 bg-[#0F172A]/40 backdrop-blur-[2px]"
        aria-hidden="true"
        onClick={onClose}
      />
      <div className="relative z-[130] w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl border border-b-0 sm:border-b border-black/10 bg-[#FFFFFF] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="block font-mono text-[10px] font-medium tracking-[0.12em] text-[#B91C1C] uppercase">
              HAPUS FRAME
            </span>
            <h2
              id="canvas-delete-frame-title"
              className="mt-0.5 font-serif text-xl font-normal text-[#171717] leading-tight"
            >
              Hapus “{frameLabel}”?
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup konfirmasi hapus frame"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#E2E5EB] bg-white text-[#525252] shrink-0"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-[#64748B]">
          {isHarness
            ? 'Frame live dari Harness/MCP akan dihapus dari proyek ini.'
            : 'Salinan frame lokal ini akan dihapus dari kanvas.'}
        </p>

        <SlideCommit
          key={open ? `del-${frameLabel}` : 'del-closed'}
          variant="danger"
          label="Geser untuk hapus frame"
          committedLabel="Frame dihapus"
          onCommit={() => {
            onConfirm();
            window.setTimeout(onClose, 380);
          }}
        />

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center px-5 rounded-full border border-[#E2E5EB] bg-white text-xs font-medium text-[#171717] hover:bg-[#F5F6F8] transition"
          >
            Batal
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
