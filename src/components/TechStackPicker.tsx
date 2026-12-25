import {
  Check,
  ChevronDown,
  Clock,
  Info,
  Layers,
  Lock,
  Plus,
  SlidersHorizontal,
  X
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  TECH_STACK_PRESETS,
  TECH_STACK_PRESET_CATEGORIES,
  applyCustomTechSuggestion,
  findTechStackPresetByValue,
  getCustomTechSuggestions,
  type TechStackPreset,
  type TechStackPresetCategory,
  type TechStackPresetId
} from '../lib/tech-stack-presets';
import { ProUpgradeModal } from './ProUpgradeModal';
import {
  TECH_STACK_ICONS,
  TechStackIconRow,
  TechStackStackedIcons
} from './ui/TechStackIcons';

interface TechStackPickerProps {
  value: string;
  onChange: (next: string) => void;
  canUsePro?: boolean;
}

function truncatePillLabel(raw: string, maxLen = 22): string {
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trim()}…`;
}

export function TechStackPicker({
  value,
  onChange,
  canUsePro = false
}: TechStackPickerProps) {
  const [open, setOpen] = useState(false);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<TechStackPresetCategory>('all');
  const [expandedPresetId, setExpandedPresetId] = useState<Exclude<TechStackPresetId, 'custom'> | null>(null);
  const [customExpanded, setCustomExpanded] = useState(false);
  const [customDraft, setCustomDraft] = useState('');
  const [highlightedIdx, setHighlightedIdx] = useState(-1);
  const [showSuggestions, setShowSuggestions] = useState(true);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const customInputRef = useRef<HTMLInputElement | null>(null);

  const matchedPreset = findTechStackPresetByValue(value);
  const hasCustomValue = Boolean(value.trim()) && !matchedPreset;

  const suggestions = useMemo(() => {
    const trailing = customDraft.split(',').pop()?.trim() ?? '';
    return getCustomTechSuggestions(customDraft, trailing ? 8 : 6);
  }, [customDraft]);

  const pillLabel = matchedPreset
    ? `Stack: ${matchedPreset.shortName}`
    : hasCustomValue
      ? `Stack: ${truncatePillLabel(value)}`
      : 'Pilih Tech Stack';

  const categoryCounts = useMemo(() => {
    const counts: Record<TechStackPresetCategory, number> = {
      all: TECH_STACK_PRESETS.length,
      web: 0,
      backend: 0,
      'mobile-desktop': 0,
      'ai-data': 0
    };
    for (const preset of TECH_STACK_PRESETS) {
      counts[preset.category] += 1;
    }
    return counts;
  }, []);

  const visiblePresets = useMemo(
    () =>
      activeCategory === 'all'
        ? TECH_STACK_PRESETS
        : TECH_STACK_PRESETS.filter((preset) => preset.category === activeCategory),
    [activeCategory]
  );

  const openSheet = () => {
    setActiveCategory('all');
    setCustomDraft(value);
    setCustomExpanded(hasCustomValue);
    setShowSuggestions(true);
    setHighlightedIdx(-1);
    setOpen(true);
  };

  const closeSheet = () => {
    setOpen(false);
    setHighlightedIdx(-1);
    window.requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  };

  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    window.requestAnimationFrame(() => {
      if (hasCustomValue) {
        customInputRef.current?.focus();
      } else {
        closeBtnRef.current?.focus();
      }
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !upgradeModalOpen) {
        event.preventDefault();
        closeSheet();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, hasCustomValue, upgradeModalOpen]);

  const handleSelectPreset = (preset: TechStackPreset) => {
    if (preset.tier === 'pro' && !canUsePro) {
      setUpgradeModalOpen(true);
      return;
    }
    if (matchedPreset?.value === preset.value) {
      onChange('');
    } else {
      onChange(preset.value);
    }
    setCustomExpanded(false);
    closeSheet();
  };

  const handleTogglePresetInfo = (presetId: Exclude<TechStackPresetId, 'custom'>) => {
    setExpandedPresetId((curr) => (curr === presetId ? null : presetId));
  };

  const handleOpenCustom = () => {
    setCustomExpanded(true);
    setShowSuggestions(true);
    setHighlightedIdx(-1);
    setCustomDraft((curr) => (curr.trim() ? curr : value));
    window.requestAnimationFrame(() => {
      customInputRef.current?.focus();
    });
  };

  const handlePickSuggestion = (label: string) => {
    setCustomDraft((curr) => applyCustomTechSuggestion(curr, label));
    setHighlightedIdx(-1);
    setShowSuggestions(true);
    window.requestAnimationFrame(() => {
      customInputRef.current?.focus();
    });
  };

  const handleApplyCustom = () => {
    const cleaned = customDraft
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .join(', ')
      .slice(0, 240);
    onChange(cleaned);
    closeSheet();
  };

  const handleClear = () => {
    onChange('');
    setCustomDraft('');
    setCustomExpanded(false);
    setHighlightedIdx(-1);
    closeSheet();
  };

  return (
    <div className="flex items-center justify-between gap-2 min-w-0">
      <button
        ref={triggerRef}
        type="button"
        id="studio-tech-stack-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={pillLabel}
        onClick={() => (open ? closeSheet() : openSheet())}
        className={`inline-flex items-center gap-2 min-h-[42px] max-w-full rounded-full border px-3 text-left transition min-w-0 ${
          matchedPreset || hasCustomValue
            ? 'border-[#4338ca]/45 bg-indigo-50/45 text-[#312e81] hover:border-[#4338ca]'
            : 'border-black/10 bg-white text-[#171717] hover:border-black/25'
        }`}
      >
        {matchedPreset ? (
          <TechStackStackedIcons icons={matchedPreset.icons} max={5} />
        ) : hasCustomValue ? (
          <span
            aria-hidden="true"
            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#4338ca] text-white"
          >
            <SlidersHorizontal size={11} />
          </span>
        ) : (
          <span
            aria-hidden="true"
            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-neutral-500 border border-black/5"
          >
            <Layers size={11} />
          </span>
        )}

        <span className="truncate text-[0.8rem] font-medium leading-none min-w-0">
          {pillLabel}
        </span>

        <ChevronDown
          size={14}
          aria-hidden="true"
          className={`shrink-0 text-neutral-500 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {value.trim() ? (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Hapus pilihan Tech Stack"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-black/10 bg-white text-neutral-500 hover:border-black/25 hover:text-[#171717] transition"
          title="Hapus pilihan Tech Stack"
        >
          <X size={13} aria-hidden="true" />
        </button>
      ) : null}

      {open && typeof document !== 'undefined'
        ? createPortal(
            <div className="fixed inset-0 z-[90] flex items-end sm:items-center sm:justify-center">
              {/* Backdrop */}
              <div
                aria-hidden="true"
                onClick={closeSheet}
                className="absolute inset-0 bg-black/30 backdrop-blur-[1px]"
              />

              {/* Bottom sheet (mobile) / centered popover modal (desktop) */}
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="tech-stack-sheet-title"
                className="relative z-[100] flex w-full max-h-[85dvh] sm:max-w-[520px] sm:max-h-[84vh] flex-col rounded-t-2xl sm:rounded-2xl border-t sm:border border-black/10 bg-[#fcfbf9] shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom,0px)] sm:pb-0"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-3 border-b border-black/8 bg-white px-4 py-3.5 shrink-0">
                  <div className="min-w-0">
                    <span className="block font-mono text-[10px] font-medium tracking-[0.14em] text-[#4338ca] uppercase">
                      TECH STACK
                    </span>
                    <h2
                      id="tech-stack-sheet-title"
                      className="text-base font-semibold text-[#171717] leading-snug"
                    >
                      Pilih paket kombinasi stack
                    </h2>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {value.trim() ? (
                      <button
                        type="button"
                        onClick={handleClear}
                        className="inline-flex min-h-[36px] items-center rounded-full border border-black/10 bg-white px-3 text-xs font-medium text-neutral-600 hover:border-black/25 hover:text-[#171717] transition whitespace-nowrap"
                      >
                        Reset
                      </button>
                    ) : null}
                    <button
                      ref={closeBtnRef}
                      type="button"
                      onClick={closeSheet}
                      aria-label="Tutup pilihan Tech Stack"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-black/10 bg-white text-neutral-600 hover:border-black/25 hover:text-[#171717] transition shrink-0"
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Category filter bar */}
                <div
                  role="tablist"
                  aria-label="Filter kategori tech stack"
                  className="flex items-center gap-1.5 overflow-x-auto border-b border-black/6 bg-[#fcfbf9] px-3 py-2 sm:px-4 shrink-0"
                >
                  {TECH_STACK_PRESET_CATEGORIES.map((cat) => {
                    const isSelected = activeCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => setActiveCategory(cat.id)}
                        className={`inline-flex shrink-0 items-center gap-1.5 min-h-[32px] rounded-full border px-2.5 text-xs font-medium whitespace-nowrap transition ${
                          isSelected
                            ? 'border-[#4338ca] bg-[#4338ca] text-white'
                            : 'border-black/10 bg-white text-neutral-600 hover:border-black/25 hover:text-[#171717]'
                        }`}
                      >
                        <span>{cat.label}</span>
                        <span
                          className={`font-mono text-[10px] tabular-nums ${
                            isSelected ? 'text-white/80' : 'text-neutral-400'
                          }`}
                        >
                          {categoryCounts[cat.id]}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Options list */}
                <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2">
                  {visiblePresets.map((preset) => {
                    const isActive = matchedPreset?.id === preset.id;
                    const isExpanded = expandedPresetId === preset.id;
                    const isLocked = preset.tier === 'pro' && !canUsePro;
                    const drawerId = `tech-preset-info-${preset.id}`;

                    return (
                      <div
                        key={preset.id}
                        className={`rounded-xl border transition overflow-hidden min-w-0 ${
                          isActive
                            ? 'border-[#4338ca] bg-indigo-50/40 ring-1 ring-[#4338ca]/20'
                            : 'border-black/10 bg-white hover:border-black/25'
                        }`}
                      >
                        <div className="flex items-stretch min-w-0">
                          <button
                            type="button"
                            aria-pressed={isActive}
                            data-preset-tier={preset.tier}
                            data-locked={isLocked ? 'true' : 'false'}
                            onClick={() => handleSelectPreset(preset)}
                            className="group flex flex-1 flex-col items-start gap-1.5 p-3 text-left min-w-0 min-h-[44px]"
                          >
                            <div className="flex w-full items-center justify-between gap-2 min-w-0">
                              <TechStackIconRow icons={preset.icons} />
                              {isLocked ? (
                                <span
                                  aria-label="Khusus paket Pro"
                                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#4338ca]/25 bg-[#eef2ff] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.04em] text-[#4338ca]"
                                >
                                  <Lock size={10} strokeWidth={2.2} aria-hidden="true" />
                                  <span>Pro</span>
                                </span>
                              ) : (
                                <span
                                  aria-hidden="true"
                                  className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition ${
                                    isActive
                                      ? 'border-[#4338ca] bg-[#4338ca] text-white'
                                      : 'border-black/15 bg-white text-transparent group-hover:border-black/30'
                                  }`}
                                >
                                  <Check size={10} strokeWidth={2.6} />
                                </span>
                              )}
                            </div>
                            <span
                              className={`text-sm font-semibold leading-snug break-words w-full ${
                                isActive ? 'text-[#312e81]' : 'text-[#171717]'
                              }`}
                            >
                              {preset.name}
                            </span>
                            <span className="text-xs leading-snug text-neutral-500 break-words w-full">
                              {preset.bestFor}
                            </span>
                          </button>

                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            aria-controls={drawerId}
                            aria-label={`Detail estimasi ${preset.name}`}
                            title={`Estimasi: ${preset.estimatedBuildTime} · Kompleksitas ${preset.complexityScore}/5`}
                            onClick={() => handleTogglePresetInfo(preset.id)}
                            className={`flex w-11 shrink-0 flex-col items-center justify-center gap-0.5 border-l border-black/8 px-1 transition ${
                              isExpanded
                                ? 'bg-indigo-50/70 text-[#4338ca]'
                                : 'bg-transparent text-neutral-400 hover:bg-neutral-50 hover:text-[#171717]'
                            }`}
                          >
                            <Info size={14} aria-hidden="true" />
                            <span className="font-mono text-[9px] font-medium tabular-nums">
                              {preset.complexityScore}/5
                            </span>
                          </button>
                        </div>

                        {isExpanded ? (
                          <div
                            id={drawerId}
                            className="border-t border-black/8 bg-[#fcfbf9] px-3 py-2.5 text-xs text-neutral-600 space-y-2"
                          >
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                              <span className="inline-flex items-center gap-1.5 font-medium text-[#171717]">
                                <Clock size={12} className="text-[#4338ca] shrink-0" aria-hidden="true" />
                                <span>Estimasi: {preset.estimatedBuildTime}</span>
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <span className="font-medium text-[#171717]">Kompleksitas:</span>
                                <span
                                  className="inline-flex items-center gap-0.5"
                                  aria-label={`Skor kompleksitas ${preset.complexityScore} dari 5`}
                                >
                                  {[1, 2, 3, 4, 5].map((dot) => (
                                    <span
                                      key={dot}
                                      className={`h-1.5 w-3 rounded-full ${
                                        dot <= preset.complexityScore
                                          ? 'bg-[#4338ca]'
                                          : 'bg-neutral-200'
                                      }`}
                                    />
                                  ))}
                                </span>
                                <span className="font-mono text-[11px] text-neutral-500 tabular-nums">
                                  {preset.complexityScore}/5 · {preset.complexityLabel}
                                </span>
                              </span>
                            </div>
                            <p className="leading-snug text-neutral-600">{preset.complexityNote}</p>
                            <p className="font-mono text-[10.5px] text-neutral-500 break-words">
                              {preset.stackLabel}
                            </p>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}

                  {/* Kustom / Tulis Sendiri + Tag Autocomplete */}
                  <div
                    className={`rounded-xl border border-dashed p-3 transition min-w-0 ${
                      customExpanded || hasCustomValue
                        ? 'border-[#4338ca] bg-indigo-50/40 ring-1 ring-[#4338ca]/20'
                        : 'border-black/15 bg-white/90 hover:border-black/30'
                    }`}
                  >
                    <button
                      type="button"
                      aria-expanded={customExpanded}
                      onClick={handleOpenCustom}
                      className="flex w-full items-center justify-between gap-3 text-left min-w-0 min-h-[36px]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          aria-hidden="true"
                          className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border p-1 transition ${
                            customExpanded || hasCustomValue
                              ? 'border-[#4338ca] bg-[#4338ca] text-white'
                              : 'border-black/5 bg-neutral-50 text-neutral-600'
                          }`}
                        >
                          <SlidersHorizontal size={14} />
                        </span>
                        <div className="min-w-0">
                          <span
                            className={`block text-sm font-semibold leading-snug ${
                              customExpanded || hasCustomValue ? 'text-[#312e81]' : 'text-[#171717]'
                            }`}
                          >
                            Kustom / Tulis Sendiri
                          </span>
                          <span className="block text-xs leading-snug text-neutral-500">
                            Ketik stack bebas dengan saran otomatis framework populer.
                          </span>
                        </div>
                      </div>
                      {hasCustomValue ? (
                        <span
                          aria-hidden="true"
                          className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-[#4338ca] bg-[#4338ca] text-white"
                        >
                          <Check size={10} strokeWidth={2.6} />
                        </span>
                      ) : null}
                    </button>

                    {customExpanded ? (
                      <div className="mt-2.5 space-y-2 min-w-0">
                        <div className="flex flex-col sm:flex-row gap-2 min-w-0">
                          <label className="sr-only" htmlFor="studio-tech-stack">
                            Stack kustom
                          </label>
                          <input
                            ref={customInputRef}
                            id="studio-tech-stack"
                            type="text"
                            role="combobox"
                            aria-autocomplete="list"
                            aria-expanded={showSuggestions && suggestions.length > 0}
                            aria-controls="studio-tech-suggestions"
                            maxLength={240}
                            value={customDraft}
                            onFocus={() => setShowSuggestions(true)}
                            onChange={(event) => {
                              setCustomDraft(event.target.value.slice(0, 240));
                              setShowSuggestions(true);
                              setHighlightedIdx(-1);
                            }}
                            onKeyDown={(event) => {
                              if (event.key === 'ArrowDown' && suggestions.length > 0) {
                                event.preventDefault();
                                setShowSuggestions(true);
                                setHighlightedIdx((prev) => (prev + 1) % suggestions.length);
                                return;
                              }
                              if (event.key === 'ArrowUp' && suggestions.length > 0) {
                                event.preventDefault();
                                setHighlightedIdx((prev) =>
                                  prev <= 0 ? suggestions.length - 1 : prev - 1
                                );
                                return;
                              }
                              if (event.key === 'Escape' && showSuggestions && suggestions.length > 0) {
                                event.stopPropagation();
                                setShowSuggestions(false);
                                setHighlightedIdx(-1);
                                return;
                              }
                              if (event.key === 'Enter') {
                                event.preventDefault();
                                if (highlightedIdx >= 0 && suggestions[highlightedIdx]) {
                                  handlePickSuggestion(suggestions[highlightedIdx].label);
                                } else {
                                  handleApplyCustom();
                                }
                              }
                            }}
                            placeholder="mis. React, Express, PostgreSQL, Redis"
                            className="input w-full flex-1 min-w-0 min-h-[42px] bg-white font-mono text-xs px-3"
                          />
                          <button
                            type="button"
                            onClick={handleApplyCustom}
                            className="inline-flex min-h-[42px] shrink-0 items-center justify-center rounded-xl bg-[#4338ca] px-4 text-xs font-semibold text-white hover:bg-[#3730a3] transition whitespace-nowrap"
                          >
                            Terapkan
                          </button>
                        </div>

                        {showSuggestions && suggestions.length > 0 ? (
                          <div className="space-y-1 min-w-0">
                            <span className="block font-mono text-[10px] tracking-[0.1em] text-neutral-500 uppercase">
                              Saran cepat (pisahkan dengan koma)
                            </span>
                            <div
                              id="studio-tech-suggestions"
                              role="listbox"
                              aria-label="Saran tech stack"
                              className="studio-tech-chips flex flex-wrap gap-1.5 min-w-0"
                            >
                              {suggestions.map((item, idx) => {
                                const icon = item.iconId ? TECH_STACK_ICONS[item.iconId] : null;
                                const isHighlighted = idx === highlightedIdx;
                                return (
                                  <button
                                    key={item.label}
                                    type="button"
                                    role="option"
                                    aria-selected={isHighlighted}
                                    onMouseDown={(event) => event.preventDefault()}
                                    onClick={() => handlePickSuggestion(item.label)}
                                    className={`inline-flex items-center gap-1.5 min-h-[30px] rounded-full border px-2.5 text-xs font-medium transition whitespace-nowrap ${
                                      isHighlighted
                                        ? 'border-[#4338ca] bg-[#eef2ff] text-[#312e81]'
                                        : 'border-black/10 bg-white text-[#171717] hover:border-[#4338ca]/60 hover:bg-indigo-50/40'
                                    }`}
                                  >
                                    {icon ? (
                                      <svg
                                        viewBox="0 0 24 24"
                                        className="h-3 w-3 shrink-0"
                                        fill={`#${icon.hex}`}
                                        aria-hidden="true"
                                        focusable="false"
                                      >
                                        <path d={icon.path} />
                                      </svg>
                                    ) : (
                                      <Plus size={11} className="text-neutral-400 shrink-0" aria-hidden="true" />
                                    )}
                                    <span>{item.label}</span>
                                    <span className="font-mono text-[9.5px] text-neutral-400">
                                      {item.category}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

      <ProUpgradeModal
        open={upgradeModalOpen}
        onClose={() => setUpgradeModalOpen(false)}
        title="Akses Tech Stack Pro"
        description="8 paket kombinasi lanjutan (T3, Expo, Flutter, FastAPI, NestJS, Go, Tauri, dan AI/RAG) tersedia untuk pengguna Pro dan Admin."
        features={[
          'Semua 18 paket kombinasi Tech Stack terbuka penuh',
          'Akses model Arsitek & Frontier untuk perancangan PRD mendalam',
          'Kuota generasi Live Canvas & ekspor dokumen lengkap'
        ]}
      />
    </div>
  );
}
