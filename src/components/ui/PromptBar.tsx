import {
  AtSign,
  Check,
  ChevronDown,
  FileText,
  Lock,
  Mic,
  Send,
  Slash,
  Sparkles,
  Square,
  X
} from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode
} from 'react';
import {
  analyzePastedText,
  extractBulkInsertedPaste,
  formatAttachmentShortMeta,
  makePastedAttachment,
  MAX_PASTED_ATTACHMENTS
} from '../../lib/pasted-text';
import type { PastedTextAttachment, PublicAiSlotDto } from '../../types';
import { PastedTextPreviewModal } from './PastedTextPreviewModal';

export type { PastedTextAttachment };

export interface PromptBarSource {
  id: string;
  label: string;
  description?: string;
  token: string;
}

export interface PromptBarCommand {
  id: string;
  command: string;
  label: string;
  description: string;
  template: string;
}

export interface PromptBarEffort {
  id: string;
  label: string;
  elevated?: boolean;
}

export type PromptThinkingMode = 'default' | 'plan' | 'max';

export interface PromptSparkProfile {
  tierKey: 'ringkas' | 'cepat' | 'standar' | 'arsitek' | 'frontier';
  sparkBoost: number;
  accentColor: string;
  gradient: string;
}

const THINKING_STAGES: ReadonlyArray<{
  mode: PromptThinkingMode;
  index: number;
  label: string;
  upperLabel: string;
  description: string;
}> = [
  {
    mode: 'default',
    index: 0,
    label: 'Cepat',
    upperLabel: 'CEPAT',
    description: 'Respon cepat untuk diskusi harian.'
  },
  {
    mode: 'plan',
    index: 1,
    label: 'Rencana',
    upperLabel: 'RENCANA',
    description: 'Susun alur dan poin penting terlebih dahulu.'
  },
  {
    mode: 'max',
    index: 2,
    label: 'Maks',
    upperLabel: 'MAKS',
    description: 'Analisis lebih dalam untuk hasil paling matang.'
  }
];

const SHORT_TIER_LABELS: Record<'ringkas' | 'cepat' | 'standar' | 'arsitek' | 'frontier', string> = {
  ringkas: 'Ringkas',
  cepat: 'Cepat',
  standar: 'Standar',
  arsitek: 'Arsitek',
  frontier: 'Frontier'
};

export function dedupeSlotLabel(rawLabel: string | undefined | null): string {
  const cleaned = String(rawLabel || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const words = cleaned.split(' ');
  const out: string[] = [];
  for (const word of words) {
    const prev = out[out.length - 1];
    if (prev && prev.toLowerCase() === word.toLowerCase()) continue;
    out.push(word);
  }
  return out.join(' ');
}

export function getShortSlotLabel(slot: PublicAiSlotDto | null | undefined): string {
  if (!slot) return 'Ringkas';
  const id = slot.id?.toLowerCase() ?? '';
  if (id === 'ringkas' || id === 'cepat' || id === 'standar' || id === 'arsitek' || id === 'frontier') {
    return SHORT_TIER_LABELS[id];
  }
  return dedupeSlotLabel(slot.label) || SHORT_TIER_LABELS[resolveSlotTierKey(slot)];
}

export function resolveSlotTierKey(
  slot: PublicAiSlotDto | null | undefined
): 'ringkas' | 'cepat' | 'standar' | 'arsitek' | 'frontier' {
  const id = slot?.id?.toLowerCase() ?? '';
  if (id === 'frontier' || slot?.order === 5) return 'frontier';
  if (id === 'arsitek' || slot?.order === 4) return 'arsitek';
  if (id === 'standar' || slot?.order === 3) return 'standar';
  if (id === 'cepat' || slot?.order === 2) return 'cepat';
  return 'ringkas';
}

export function slotSupportsThinking(slot: PublicAiSlotDto | null | undefined): boolean {
  if (!slot) return false;
  if (typeof slot.supportsThinking === 'boolean') {
    return slot.supportsThinking;
  }
  const tierKey = resolveSlotTierKey(slot);
  return tierKey === 'standar' || tierKey === 'arsitek' || tierKey === 'frontier';
}

export function computePromptSpark(
  slot: PublicAiSlotDto | null | undefined,
  thinkingElevated = false
): PromptSparkProfile {
  const tierKey = resolveSlotTierKey(slot);
  const canThink = slotSupportsThinking(slot);
  const elevated = canThink && thinkingElevated;
  switch (tierKey) {
    case 'frontier':
      return {
        tierKey: 'frontier',
        sparkBoost: 1,
        accentColor: '#7c3aed',
        gradient: 'linear-gradient(125deg, #4338ca 0%, #6366f1 48%, #7c3aed 100%)'
      };
    case 'arsitek':
      return {
        tierKey: 'arsitek',
        sparkBoost: elevated ? 1 : 0.78,
        accentColor: elevated ? '#6d28d9' : '#4338ca',
        gradient: elevated
          ? 'linear-gradient(125deg, #4338ca 0%, #6366f1 45%, #7c3aed 100%)'
          : 'linear-gradient(125deg, #312e81 0%, #4338ca 58%, #6366f1 100%)'
      };
    case 'standar':
      return {
        tierKey: 'standar',
        sparkBoost: elevated ? 0.78 : 0.34,
        accentColor: '#4338ca',
        gradient: elevated
          ? 'linear-gradient(125deg, #3730a3 0%, #4338ca 55%, #6366f1 100%)'
          : 'linear-gradient(125deg, rgba(67, 56, 202, 0.72) 0%, rgba(129, 140, 248, 0.78) 100%)'
      };
    case 'cepat':
      return {
        tierKey: 'cepat',
        sparkBoost: elevated ? 0.68 : 0,
        accentColor: elevated ? '#4338ca' : '#171717',
        gradient: elevated
          ? 'linear-gradient(125deg, #4338ca 0%, #6366f1 100%)'
          : 'none'
      };
    case 'ringkas':
    default:
      return {
        tierKey: 'ringkas',
        sparkBoost: elevated ? 0.68 : 0,
        accentColor: elevated ? '#4338ca' : '#171717',
        gradient: elevated
          ? 'linear-gradient(125deg, #4338ca 0%, #6366f1 100%)'
          : 'none'
      };
  }
}

export interface PromptBarProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit: (value: string, attachments?: PastedTextAttachment[]) => void;
  busy?: boolean;
  onStop?: () => void;
  placeholder?: string;
  maxLength?: number;
  sources?: ReadonlyArray<PromptBarSource>;
  onSelectSource?: (source: PromptBarSource) => void;
  commands?: ReadonlyArray<PromptBarCommand>;
  onSelectCommand?: (command: PromptBarCommand) => void;
  models?: ReadonlyArray<PublicAiSlotDto>;
  activeModelId?: string;
  onSelectModel?: (slot: PublicAiSlotDto) => void;
  efforts?: ReadonlyArray<PromptBarEffort>;
  activeEffortId?: string;
  onSelectEffort?: (effortId: string) => void;
  thinkingEnabled?: boolean;
  onToggleThinking?: (next: boolean) => void;
  thinkingMode?: PromptThinkingMode;
  onChangeThinkingMode?: (mode: PromptThinkingMode) => void;
  onDictate?: () => void;
  attachments?: ReadonlyArray<PastedTextAttachment>;
  onChangeAttachments?: (next: PastedTextAttachment[]) => void;
  enablePasteAttachments?: boolean;
  onNotify?: (message: string) => void;
  isAdmin?: boolean;
  headerLeft?: ReactNode;
  background?: string;
  color?: string;
  menuBackground?: string;
  sparkColor?: string;
  className?: string;
}

type OpenMenu = 'none' | 'sources' | 'commands' | 'models' | 'thinking';

export function PromptBar({
  value,
  onChange,
  onSubmit,
  busy = false,
  onStop,
  placeholder = 'Tulis ide, pertanyaan produk, atau instruksi...',
  maxLength = 4000,
  sources = [],
  onSelectSource,
  commands = [],
  onSelectCommand,
  models = [],
  activeModelId,
  onSelectModel,
  efforts = [],
  activeEffortId,
  onSelectEffort,
  thinkingEnabled,
  onToggleThinking,
  thinkingMode,
  onChangeThinkingMode,
  onDictate,
  attachments,
  onChangeAttachments,
  enablePasteAttachments = true,
  onNotify,
  isAdmin = false,
  headerLeft,
  background = '#ffffff',
  color = '#171717',
  menuBackground = '#ffffff',
  sparkColor,
  className = ''
}: PromptBarProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const splashTimerRef = useRef<number | null>(null);
  const planPulseTimerRef = useRef<number | null>(null);
  const energyRafRef = useRef<number | null>(null);
  const energyStartRef = useRef<number>(0);
  const prevValueRef = useRef<string>(value);
  const handledPasteRef = useRef<{ normalized: string; at: number } | null>(null);
  const [openMenu, setOpenMenu] = useState<OpenMenu>('none');
  const [isTyping, setIsTyping] = useState(false);
  const [localThinkingMode, setLocalThinkingMode] = useState<PromptThinkingMode>('default');
  const [localAttachments, setLocalAttachments] = useState<PastedTextAttachment[]>([]);
  const [previewAttachment, setPreviewAttachment] = useState<PastedTextAttachment | null>(null);
  const [splashSeq, setSplashSeq] = useState(0);
  const [planPulseSeq, setPlanPulseSeq] = useState(0);

  const activeModel = useMemo(
    () => models.find((slot) => slot.id === activeModelId) ?? models[0] ?? null,
    [activeModelId, models]
  );

  // Show 3-stage Thinking control for Standar/Arsitek/Frontier unless explicitly false from backend
  const canShowThinking = slotSupportsThinking(activeModel);

  const activeEffort = useMemo(
    () => efforts.find((e) => e.id === activeEffortId) ?? efforts[0] ?? null,
    [activeEffortId, efforts]
  );

  const resolvedThinkingMode: PromptThinkingMode = useMemo(() => {
    if (!canShowThinking) return 'default';
    if (thinkingMode) return thinkingMode;
    if (thinkingEnabled !== undefined) return thinkingEnabled ? 'max' : 'default';
    if (activeEffort?.elevated) return 'max';
    return localThinkingMode;
  }, [activeEffort?.elevated, canShowThinking, localThinkingMode, thinkingEnabled, thinkingMode]);

  const activeStage =
    THINKING_STAGES.find((stage) => stage.mode === resolvedThinkingMode) ?? THINKING_STAGES[0];
  const isThinkingActive = resolvedThinkingMode !== 'default';
  const isMaxThinking = resolvedThinkingMode === 'max';
  const isPlanThinking = resolvedThinkingMode === 'plan';

  const spark = useMemo(
    () => computePromptSpark(activeModel, isMaxThinking),
    [activeModel, isMaxThinking]
  );

  const effectiveSparkBoost = useMemo(() => {
    if (!canShowThinking) return spark.sparkBoost;
    if (isMaxThinking) return 1;
    if (isPlanThinking) return Math.max(spark.sparkBoost, 0.72);
    return spark.sparkBoost;
  }, [canShowThinking, isMaxThinking, isPlanThinking, spark.sparkBoost]);

  const effectiveAccent = isMaxThinking
    ? '#4338ca'
    : effectiveSparkBoost > 0
      ? spark.accentColor
      : sparkColor || '#171717';
  const showSparkGlow = effectiveSparkBoost > 0;
  const isFrontier = spark.tierKey === 'frontier';
  const isFullSpark = isFrontier || isMaxThinking || (spark.tierKey === 'arsitek' && isThinkingActive);
  const resolvedAttachments = useMemo(
    () => (attachments !== undefined ? [...attachments] : localAttachments),
    [attachments, localAttachments]
  );
  const resolvedAttachmentsRef = useRef<PastedTextAttachment[]>(resolvedAttachments);
  resolvedAttachmentsRef.current = resolvedAttachments;
  const hasReadyInput = Boolean(value.trim()) || resolvedAttachments.length > 0;

  useEffect(() => {
    prevValueRef.current = value;
  }, [value]);

  const triggerSparkEnergy = () => {
    if (spark.sparkBoost <= 0) return;

    setIsTyping(true);
    if (typingTimerRef.current !== null) {
      window.clearTimeout(typingTimerRef.current);
    }
    typingTimerRef.current = window.setTimeout(() => {
      setIsTyping(false);
    }, 480);

    energyStartRef.current = performance.now();
    const el = rootRef.current;
    if (el) {
      el.style.setProperty('--spark-energy', '1');
    }

    if (energyRafRef.current !== null) return;
    const durationMs = 460;
    const tick = (now: number) => {
      const targetEl = rootRef.current;
      const elapsed = now - energyStartRef.current;
      const t = Math.min(1, Math.max(0, elapsed / durationMs));
      // Smooth cubic ease-out decay from 1 -> 0
      const energy = (1 - t) * (1 - t);
      if (targetEl) {
        targetEl.style.setProperty('--spark-energy', energy.toFixed(3));
      }
      if (t < 1) {
        energyRafRef.current = window.requestAnimationFrame(tick);
      } else {
        energyRafRef.current = null;
        if (targetEl) {
          targetEl.style.setProperty('--spark-energy', '0');
        }
      }
    };
    energyRafRef.current = window.requestAnimationFrame(tick);
  };

  const selectThinkingMode = (nextMode: PromptThinkingMode) => {
    const prevMode = resolvedThinkingMode;
    setLocalThinkingMode(nextMode);
    if (onChangeThinkingMode) {
      onChangeThinkingMode(nextMode);
    } else if (onToggleThinking) {
      onToggleThinking(nextMode !== 'default');
    } else if (onSelectEffort && efforts.length > 0) {
      const target =
        nextMode === 'max'
          ? efforts.find((e) => e.elevated) ?? efforts[efforts.length - 1]
          : efforts.find((e) => !e.elevated) ?? efforts[0];
      if (target) onSelectEffort(target.id);
    }

    if (nextMode !== prevMode) {
      if (nextMode === 'max') {
        setPlanPulseSeq(0);
        setSplashSeq((prev) => prev + 1);
        if (splashTimerRef.current !== null) {
          window.clearTimeout(splashTimerRef.current);
        }
        splashTimerRef.current = window.setTimeout(() => {
          setSplashSeq(0);
        }, 600);
      } else if (nextMode === 'plan') {
        setSplashSeq(0);
        setPlanPulseSeq((prev) => prev + 1);
        if (planPulseTimerRef.current !== null) {
          window.clearTimeout(planPulseTimerRef.current);
        }
        planPulseTimerRef.current = window.setTimeout(() => {
          setPlanPulseSeq(0);
        }, 520);
      } else {
        setSplashSeq(0);
        setPlanPulseSeq(0);
      }
    }
  };

  // Auto-grow textarea height smoothly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [value]);

  // Clear timers & rAF energy loop on unmount
  useEffect(() => {
    return () => {
      if (typingTimerRef.current !== null) {
        window.clearTimeout(typingTimerRef.current);
      }
      if (splashTimerRef.current !== null) {
        window.clearTimeout(splashTimerRef.current);
      }
      if (planPulseTimerRef.current !== null) {
        window.clearTimeout(planPulseTimerRef.current);
      }
      if (energyRafRef.current !== null) {
        window.cancelAnimationFrame(energyRafRef.current);
      }
    };
  }, []);

  // Reset residual spark energy when spark turns off
  useEffect(() => {
    if (showSparkGlow) return;
    if (energyRafRef.current !== null) {
      window.cancelAnimationFrame(energyRafRef.current);
      energyRafRef.current = null;
    }
    rootRef.current?.style.setProperty('--spark-energy', '0');
    setIsTyping(false);
  }, [showSparkGlow]);

  // Close menus on outside click or Escape
  useEffect(() => {
    if (openMenu === 'none') return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (target && !rootRef.current?.contains(target)) {
        setOpenMenu('none');
      }
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpenMenu('none');
        textareaRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenu]);

  const insertToken = (token: string, replaceTrailingTrigger?: '@' | '/') => {
    let next = value;
    if (replaceTrailingTrigger && next.endsWith(replaceTrailingTrigger)) {
      next = `${next.slice(0, -1)}${token} `;
    } else if (!next.trim()) {
      next = `${token} `;
    } else {
      next = `${next.trimEnd()} ${token} `;
    }
    onChange(next.slice(0, maxLength));
    setOpenMenu('none');
    window.setTimeout(() => textareaRef.current?.focus(), 20);
  };

  const updateAttachments = (next: PastedTextAttachment[]) => {
    resolvedAttachmentsRef.current = next;
    if (onChangeAttachments) {
      onChangeAttachments(next);
    } else {
      setLocalAttachments(next);
    }
  };

  const attachLongPastedText = (rawText: string) => {
    const analysis = analyzePastedText(rawText);
    if (!analysis.isLong) return false;

    const now = Date.now();
    if (
      handledPasteRef.current &&
      now - handledPasteRef.current.at < 120 &&
      handledPasteRef.current.normalized === analysis.normalized
    ) {
      return true;
    }
    handledPasteRef.current = { normalized: analysis.normalized, at: now };

    const currentList = resolvedAttachmentsRef.current;
    if (currentList.length >= MAX_PASTED_ATTACHMENTS) {
      onNotify?.(`Maksimal ${MAX_PASTED_ATTACHMENTS} lampiran TXT dalam satu pesan.`);
      return true;
    }

    const { attachment, wasTruncated } = makePastedAttachment(rawText);
    updateAttachments([...currentList, attachment]);
    triggerSparkEnergy();
    if (wasTruncated) {
      onNotify?.('Teks ditempel terlalu panjang dan diringkas agar tetap aman diproses.');
    }
    return true;
  };

  const handleTextareaChange = (rawNextVal: string) => {
    const prevVal = prevValueRef.current;

    if (enablePasteAttachments && !busy) {
      const bulk = extractBulkInsertedPaste(prevVal, rawNextVal);
      if (bulk) {
        attachLongPastedText(bulk.inserted);
        const restored = bulk.restoredValue.slice(0, maxLength);
        prevValueRef.current = restored;
        if (textareaRef.current) {
          if (textareaRef.current.value !== restored) {
            textareaRef.current.value = restored;
          }
          textareaRef.current.style.height = 'auto';
          textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 168)}px`;
        }
        onChange(restored);
        return;
      }
    }

    const nextVal = rawNextVal.length > maxLength ? rawNextVal.slice(0, maxLength) : rawNextVal;
    prevValueRef.current = nextVal;
    onChange(nextVal);
    triggerSparkEnergy();

    if (sources.length > 0 && /(?:^|\s)@$/.test(nextVal)) {
      setOpenMenu('sources');
    } else if (commands.length > 0 && /^\/$/.test(nextVal)) {
      setOpenMenu('commands');
    } else if (openMenu === 'sources' && !nextVal.includes('@')) {
      setOpenMenu('none');
    } else if (openMenu === 'commands' && !nextVal.startsWith('/')) {
      setOpenMenu('none');
    }
  };

  const handleBeforeInput = (event: FormEvent<HTMLTextAreaElement>) => {
    if (!enablePasteAttachments || busy) return;
    const native = event.nativeEvent as InputEvent | undefined;
    if (!native || native.inputType !== 'insertFromPaste') return;
    const data = native.data || '';
    if (!data) return;
    const analysis = analyzePastedText(data);
    if (!analysis.isLong) return;

    event.preventDefault();
    event.stopPropagation();
    attachLongPastedText(data);
  };

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (!enablePasteAttachments || busy) return;
    const pasted =
      event.clipboardData?.getData('text/plain') ||
      event.clipboardData?.getData('text') ||
      '';
    if (!pasted) return;
    const analysis = analyzePastedText(pasted);
    if (!analysis.isLong) return;

    event.preventDefault();
    event.stopPropagation();
    attachLongPastedText(pasted);
  };

  const submitPrompt = () => {
    if (busy || !hasReadyInput) return;
    const snapshot = resolvedAttachments.length > 0 ? [...resolvedAttachments] : undefined;
    setOpenMenu('none');
    onSubmit(value, snapshot);
    if (attachments === undefined && resolvedAttachments.length > 0) {
      setLocalAttachments([]);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submitPrompt();
      return;
    }

    if (
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      (event.key.length === 1 || event.key === 'Backspace' || event.key === 'Delete')
    ) {
      triggerSparkEnergy();
    }
  };

  const handlePrimaryClick = () => {
    if (busy) {
      onStop?.();
      return;
    }
    submitPrompt();
  };

  const promptBarStyle = {
    backgroundColor: background,
    color,
    '--prompt-spark-boost': String(effectiveSparkBoost),
    '--prompt-spark-accent': effectiveAccent,
    '--prompt-spark-gradient': spark.gradient
  } as CSSProperties;

  return (
    <div
      ref={rootRef}
      data-spark-tier={spark.tierKey}
      data-spark-boost={effectiveSparkBoost}
      data-thinking-mode={resolvedThinkingMode}
      className={`prompt-bar prompt-bar--tier-${spark.tierKey}${
        showSparkGlow ? ' has-spark' : ' is-calm'
      }${isThinkingActive ? ' is-thinking' : ''}${
        isPlanThinking ? ' is-thinking-plan' : ''
      }${isMaxThinking ? ' is-thinking-max' : ''}${
        isTyping && showSparkGlow ? ' is-typing' : ''
      }${isFrontier ? ' is-frontier' : ''}${
        isFullSpark ? ' is-full-spark' : ''
      }${className ? ` ${className}` : ''}`}
      style={promptBarStyle}
    >
      {/* Fluted-glass + moving aurora shader-like layer (masked bottom-to-top) */}
      <span className="prompt-bar__fluted-wrap" aria-hidden="true">
        <span className="prompt-bar__aurora">
          <span className="prompt-bar__orb prompt-bar__orb--a" />
          <span className="prompt-bar__orb prompt-bar__orb--b" />
          <span className="prompt-bar__orb prompt-bar__orb--c" />
        </span>
        <span className="prompt-bar__fluted-ribs" />
      </span>

      {/* One-shot subtle pulse when switching to Rencana */}
      {planPulseSeq > 0 ? (
        <span key={`plan-${planPulseSeq}`} className="prompt-bar__plan-pulse" aria-hidden="true" />
      ) : null}

      {/* One-shot pure prismatic splash wave sweeping inside the bottom edge for Maks */}
      {splashSeq > 0 ? (
        <span key={`splash-${splashSeq}`} className="prompt-bar__splash-layer" aria-hidden="true">
          <span className="prompt-bar__splash-wave" />
        </span>
      ) : null}

      {/* Top context row */}
      <div className="prompt-bar__top relative z-10">
        <div className="prompt-bar__top-left">{headerLeft}</div>
        <div className="prompt-bar__top-right">
          {sources.length > 0 ? (
            <button
              type="button"
              className={`prompt-bar__chip${openMenu === 'sources' ? ' is-open' : ''}`}
              aria-expanded={openMenu === 'sources'}
              aria-haspopup="listbox"
              onClick={() => setOpenMenu((prev) => (prev === 'sources' ? 'none' : 'sources'))}
              title="Rujuk dokumen proyek (@)"
            >
              <AtSign size={13} aria-hidden="true" />
              <span className="hidden sm:inline">Konteks</span>
            </button>
          ) : null}

          {commands.length > 0 ? (
            <button
              type="button"
              className={`prompt-bar__chip${openMenu === 'commands' ? ' is-open' : ''}`}
              aria-expanded={openMenu === 'commands'}
              aria-haspopup="listbox"
              onClick={() => setOpenMenu((prev) => (prev === 'commands' ? 'none' : 'commands'))}
              title="Perintah cepat (/)"
            >
              <Slash size={13} aria-hidden="true" />
              <span className="hidden sm:inline">Perintah</span>
            </button>
          ) : null}

          {canShowThinking ? (
            <button
              type="button"
              className={`prompt-bar__thinking-pill relative z-10${
                isPlanThinking ? ' is-active is-plan' : ''
              }${isMaxThinking ? ' is-active is-max' : ''}${
                openMenu === 'thinking' ? ' is-open' : ''
              }`}
              aria-expanded={openMenu === 'thinking'}
              aria-haspopup="dialog"
              onClick={() => setOpenMenu((prev) => (prev === 'thinking' ? 'none' : 'thinking'))}
              title={`Mode berpikir: ${activeStage.label} — ${activeStage.description}`}
            >
              <Sparkles
                size={13}
                aria-hidden="true"
                className={isMaxThinking ? 'prompt-bar__thinking-icon--max' : undefined}
              />
              <span>{activeStage.label}</span>
              <ChevronDown size={11} aria-hidden="true" />
            </button>
          ) : null}

          {models.length > 0 && activeModel ? (
            <button
              type="button"
              className={`prompt-bar__model-btn${openMenu === 'models' ? ' is-open' : ''}`}
              aria-expanded={openMenu === 'models'}
              aria-haspopup="listbox"
              onClick={() => setOpenMenu((prev) => (prev === 'models' ? 'none' : 'models'))}
              title={`Model aktif: ${getShortSlotLabel(activeModel)} (${
                isAdmin ? 'Admin' : activeModel.tier === 'pro' ? 'Pro' : 'Gratis'
              })`}
            >
              <span
                className="prompt-bar__model-dot"
                style={{
                  background: isFrontier ? spark.gradient : effectiveAccent
                }}
                aria-hidden="true"
              />
              <span className="truncate">{getShortSlotLabel(activeModel)}</span>
              <ChevronDown size={12} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {/* 3-Stage Thinking Popover (Google AI Studio style, opens upward) */}
      {openMenu === 'thinking' && canShowThinking ? (
        <div
          className="prompt-bar__popover prompt-bar__effort-popover"
          style={{ backgroundColor: menuBackground }}
          role="dialog"
          aria-label="Pilih tahap mode berpikir"
        >
          <div className="prompt-bar__effort-labels">
            {THINKING_STAGES.map((stage) => {
              const selected = stage.mode === resolvedThinkingMode;
              return (
                <button
                  key={stage.mode}
                  type="button"
                  className={`prompt-bar__effort-label-btn${
                    selected ? ` is-selected is-${stage.mode}` : ''
                  }`}
                  onClick={() => selectThinkingMode(stage.mode)}
                >
                  {stage.upperLabel}
                </button>
              );
            })}
          </div>

          <div className="prompt-bar__effort-slider">
            <div className="prompt-bar__effort-track">
              <div
                className={`prompt-bar__effort-fill is-${resolvedThinkingMode}`}
                style={{
                  width: `${activeStage.index === 0 ? 0 : activeStage.index === 1 ? 50 : 100}%`
                }}
              />
              <div
                className={`prompt-bar__effort-thumb is-${resolvedThinkingMode}`}
                style={{
                  left: `${activeStage.index === 0 ? 0 : activeStage.index === 1 ? 50 : 100}%`,
                  transform:
                    activeStage.index === 0
                      ? 'translate(0%, -50%)'
                      : activeStage.index === 1
                        ? 'translate(-50%, -50%)'
                        : 'translate(-100%, -50%)'
                }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={2}
              step={1}
              value={activeStage.index}
              aria-label="Slider tahap mode berpikir"
              className="prompt-bar__effort-range"
              onChange={(event) => {
                const idx = Number(event.target.value);
                const next = THINKING_STAGES[idx]?.mode ?? 'default';
                selectThinkingMode(next);
              }}
            />
          </div>

          <p className="prompt-bar__effort-desc">{activeStage.description}</p>
        </div>
      ) : null}

      {/* Popovers opening upward to stay clear of mobile keyboards */}
      {openMenu !== 'none' && openMenu !== 'thinking' ? (
        <div
          className="prompt-bar__popover"
          style={{ backgroundColor: menuBackground }}
          role="listbox"
          aria-label={
            openMenu === 'sources'
              ? 'Referensi dokumen proyek'
              : openMenu === 'commands'
                ? 'Perintah cepat'
                : 'Pilih model AI'
          }
        >
          <div className="prompt-bar__popover-head">
            <span className="mono">
              {openMenu === 'sources'
                ? 'REFERENSI DOKUMEN (@)'
                : openMenu === 'commands'
                  ? 'PERINTAH CEPAT (/)'
                  : isAdmin
                    ? 'PILIH MODEL AI · ADMIN TANPA BATAS'
                    : 'PILIH MODEL AI'}
            </span>
            <button
              type="button"
              className="prompt-bar__popover-close"
              aria-label="Tutup menu"
              onClick={() => setOpenMenu('none')}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>

          <div className="prompt-bar__popover-list">
            {openMenu === 'sources'
              ? sources.map((source) => (
                  <button
                    key={source.id}
                    type="button"
                    role="option"
                    className="prompt-bar__popover-item"
                    onClick={() => {
                      insertToken(source.token, '@');
                      onSelectSource?.(source);
                    }}
                  >
                    <FileText
                      size={14}
                      className="shrink-0"
                      style={{ color: effectiveAccent }}
                      aria-hidden="true"
                    />
                    <span className="prompt-bar__popover-copy">
                      <strong>{source.label}</strong>
                      {source.description ? <small>{source.description}</small> : null}
                    </span>
                    <code className="prompt-bar__popover-code">{source.token}</code>
                  </button>
                ))
              : null}

            {openMenu === 'commands'
              ? commands.map((cmd) => (
                  <button
                    key={cmd.id}
                    type="button"
                    role="option"
                    className="prompt-bar__popover-item"
                    onClick={() => {
                      onChange(cmd.template.slice(0, maxLength));
                      onSelectCommand?.(cmd);
                      setOpenMenu('none');
                      window.setTimeout(() => textareaRef.current?.focus(), 20);
                    }}
                  >
                    <Slash
                      size={14}
                      className="shrink-0"
                      style={{ color: effectiveAccent }}
                      aria-hidden="true"
                    />
                    <span className="prompt-bar__popover-copy">
                      <strong>{cmd.label}</strong>
                      <small>{cmd.description}</small>
                    </span>
                    <code className="prompt-bar__popover-code">{cmd.command}</code>
                  </button>
                ))
              : null}

            {openMenu === 'models'
              ? models.map((slot) => {
                  const selected = slot.id === activeModel?.id;
                  const isLocked = isAdmin ? false : slot.locked;
                  const badgeLabel = isAdmin
                    ? 'Admin'
                    : slot.tier === 'pro'
                      ? 'Pro'
                      : 'Gratis';
                  const badgeTone = isAdmin
                    ? 'is-admin'
                    : slot.tier === 'pro'
                      ? 'is-pro'
                      : 'is-free';
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`prompt-bar__popover-item${selected ? ' is-selected' : ''}`}
                      onClick={() => {
                        onSelectModel?.(slot);
                        setOpenMenu('none');
                      }}
                    >
                      <span className="prompt-bar__popover-copy">
                        <span className="prompt-bar__model-row">
                          <strong>{dedupeSlotLabel(slot.label) || getShortSlotLabel(slot)}</strong>
                          <span className={`prompt-bar__tier-badge ${badgeTone}`}>
                            {badgeLabel}
                          </span>
                        </span>
                        <small>{slot.description}</small>
                      </span>
                      {isLocked ? (
                        <Lock size={14} className="text-[#737373] shrink-0" aria-hidden="true" />
                      ) : selected ? (
                        <Check size={14} style={{ color: effectiveAccent }} aria-hidden="true" />
                      ) : null}
                    </button>
                  );
                })
              : null}
          </div>
        </div>
      ) : null}

      {/* Pasted TXT Attachment Chips */}
      {resolvedAttachments.length > 0 ? (
        <div
          className="relative z-10 flex flex-wrap gap-2 mt-2 mb-1.5"
          role="list"
          aria-label="Lampiran teks ditempel"
        >
          {resolvedAttachments.map((att) => (
            <div
              key={att.id}
              role="listitem"
              className="group inline-flex items-stretch max-w-full sm:max-w-[232px] rounded-xl bg-[#f5f4f0] hover:bg-white border border-neutral-200 transition-colors overflow-hidden shadow-[0_1px_2px_rgba(23,23,23,0.04)]"
            >
              <button
                type="button"
                className="min-w-0 flex items-center gap-2 pl-2.5 pr-1.5 py-1.5 text-left cursor-pointer"
                title={`Pratinjau ${att.title} (${formatAttachmentShortMeta(att)})`}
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
              <button
                type="button"
                className="inline-flex items-center justify-center w-8 min-h-[36px] text-[#737373] hover:text-[#dc2626] hover:bg-neutral-200/60 transition-colors shrink-0 cursor-pointer"
                aria-label="Hapus lampiran"
                disabled={busy}
                onClick={() => {
                  updateAttachments(resolvedAttachments.filter((item) => item.id !== att.id));
                  if (previewAttachment?.id === att.id) {
                    setPreviewAttachment(null);
                  }
                }}
              >
                <X size={13} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {/* Input Row */}
      <div className="prompt-bar__row relative z-10">
        <label className="sr-only" htmlFor="chat-input-textarea">
          Tulis pesan untuk Pomi
        </label>
        <textarea
          ref={textareaRef}
          id="chat-input-textarea"
          className="chat-input-textarea prompt-bar__textarea"
          rows={1}
          value={value}
          disabled={busy}
          onBeforeInput={handleBeforeInput}
          onPaste={handlePaste}
          onKeyDown={handleKeyDown}
          onChange={(event) => handleTextareaChange(event.target.value)}
          placeholder={placeholder}
        />

        {onDictate ? (
          <button
            type="button"
            className="prompt-bar__mic-btn"
            aria-label="Input suara"
            disabled={busy}
            onClick={onDictate}
          >
            <Mic size={16} aria-hidden="true" />
          </button>
        ) : null}

        <button
          type="button"
          id="chat-send-btn"
          className={`chat-send-btn prompt-bar__submit relative z-10${
            busy ? ' is-busy' : !hasReadyInput ? ' is-empty' : ' is-ready'
          }`}
          style={
            !busy && !hasReadyInput
              ? undefined
              : {
                  background: busy
                    ? '#171717'
                    : isFullSpark
                      ? spark.gradient
                      : effectiveAccent
                }
          }
          disabled={!busy && !hasReadyInput}
          aria-label={busy ? 'Hentikan respons' : 'Kirim pesan'}
          onClick={handlePrimaryClick}
        >
          {busy ? (
            <Square size={14} fill="currentColor" aria-hidden="true" />
          ) : (
            <Send size={17} aria-hidden="true" />
          )}
        </button>
      </div>

      <PastedTextPreviewModal
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
        onCopyToast={onNotify}
      />
    </div>
  );
}
