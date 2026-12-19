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
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode
} from 'react';
import type { PublicAiSlotDto } from '../../types';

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

export interface PromptSparkProfile {
  tierKey: 'ringkas' | 'cepat' | 'standar' | 'arsitek' | 'frontier';
  sparkBoost: number;
  accentColor: string;
  gradient: string;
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

export function computePromptSpark(
  slot: PublicAiSlotDto | null | undefined,
  thinkingElevated = false
): PromptSparkProfile {
  const tierKey = resolveSlotTierKey(slot);
  const canThink = Boolean(slot?.supportsThinking);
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
        sparkBoost: 0.85,
        accentColor: '#4338ca',
        gradient: 'linear-gradient(125deg, #312e81 0%, #4338ca 58%, #6366f1 100%)'
      };
    case 'standar':
      return {
        tierKey: 'standar',
        sparkBoost: canThink && thinkingElevated ? 0.75 : 0.45,
        accentColor: '#4338ca',
        gradient:
          canThink && thinkingElevated
            ? 'linear-gradient(125deg, #4338ca 0%, #6366f1 100%)'
            : 'linear-gradient(125deg, rgba(67, 56, 202, 0.72) 0%, rgba(129, 140, 248, 0.78) 100%)'
      };
    case 'cepat':
      return {
        tierKey: 'cepat',
        sparkBoost: 0,
        accentColor: '#171717',
        gradient: 'none'
      };
    case 'ringkas':
    default:
      return {
        tierKey: 'ringkas',
        sparkBoost: 0,
        accentColor: '#171717',
        gradient: 'none'
      };
  }
}

export interface PromptBarProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit: (value: string) => void;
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
  onDictate?: () => void;
  isAdmin?: boolean;
  headerLeft?: ReactNode;
  background?: string;
  color?: string;
  menuBackground?: string;
  sparkColor?: string;
  className?: string;
}

type OpenMenu = 'none' | 'sources' | 'commands' | 'models' | 'efforts';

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
  onDictate,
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
  const [openMenu, setOpenMenu] = useState<OpenMenu>('none');
  const [isTyping, setIsTyping] = useState(false);

  const activeModel = useMemo(
    () => models.find((slot) => slot.id === activeModelId) ?? models[0] ?? null,
    [activeModelId, models]
  );

  // Show thinking/effort selector ONLY when the active slot actually supports thinking/reasoning
  const canShowThinking = Boolean(efforts.length > 0 && activeModel?.supportsThinking);

  const activeEffort = useMemo(
    () => efforts.find((e) => e.id === activeEffortId) ?? efforts[0] ?? null,
    [activeEffortId, efforts]
  );

  const thinkingElevated = Boolean(canShowThinking && activeEffort?.elevated);

  const spark = useMemo(
    () => computePromptSpark(activeModel, thinkingElevated),
    [activeModel, thinkingElevated]
  );

  const effectiveAccent = spark.sparkBoost > 0 ? spark.accentColor : sparkColor || '#171717';
  const showSparkGlow = spark.sparkBoost > 0;
  const isFrontier = spark.tierKey === 'frontier';

  // Auto-grow textarea height smoothly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [value]);

  // Clear typing pulse timer on unmount
  useEffect(() => {
    return () => {
      if (typingTimerRef.current !== null) {
        window.clearTimeout(typingTimerRef.current);
      }
    };
  }, []);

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

  // Close thinking popover if switching to a slot that doesn't support thinking
  useEffect(() => {
    if (openMenu === 'efforts' && !canShowThinking) {
      setOpenMenu('none');
    }
  }, [canShowThinking, openMenu]);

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

  const handleTextareaChange = (nextVal: string) => {
    onChange(nextVal);
    if (spark.sparkBoost >= 0.45) {
      setIsTyping(true);
      if (typingTimerRef.current !== null) {
        window.clearTimeout(typingTimerRef.current);
      }
      typingTimerRef.current = window.setTimeout(() => {
        setIsTyping(false);
      }, 420);
    }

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

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (busy) return;
      if (value.trim()) {
        setOpenMenu('none');
        onSubmit(value);
      }
    }
  };

  const handlePrimaryClick = () => {
    if (busy) {
      onStop?.();
      return;
    }
    if (!value.trim()) return;
    setOpenMenu('none');
    onSubmit(value);
  };

  const promptBarStyle = {
    backgroundColor: background,
    color,
    '--prompt-spark-boost': String(spark.sparkBoost),
    '--prompt-spark-accent': effectiveAccent,
    '--prompt-spark-gradient': spark.gradient
  } as CSSProperties;

  return (
    <div
      ref={rootRef}
      data-spark-tier={spark.tierKey}
      data-spark-boost={spark.sparkBoost}
      className={`prompt-bar prompt-bar--tier-${spark.tierKey}${
        showSparkGlow ? ' has-spark' : ' is-calm'
      }${isTyping && showSparkGlow ? ' is-typing' : ''}${
        isFrontier ? ' is-frontier' : ''
      }${className ? ` ${className}` : ''}`}
      style={promptBarStyle}
    >
      {/* Subtle tier-reactive spark aura */}
      {showSparkGlow ? <span className="prompt-bar__spark-aura" aria-hidden="true" /> : null}

      {/* Top context row */}
      <div className="prompt-bar__top">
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
              className={`prompt-bar__chip${
                openMenu === 'efforts' || thinkingElevated ? ' is-open' : ''
              }`}
              aria-expanded={openMenu === 'efforts'}
              aria-haspopup="listbox"
              onClick={() => setOpenMenu((prev) => (prev === 'efforts' ? 'none' : 'efforts'))}
              title="Atur tingkat thinking / penalaran"
            >
              <Sparkles size={12} aria-hidden="true" />
              <span>{activeEffort?.label || 'Standar'}</span>
              <ChevronDown size={12} aria-hidden="true" />
            </button>
          ) : null}

          {models.length > 0 && activeModel ? (
            <button
              type="button"
              className={`prompt-bar__model-btn${openMenu === 'models' ? ' is-open' : ''}`}
              aria-expanded={openMenu === 'models'}
              aria-haspopup="listbox"
              onClick={() => setOpenMenu((prev) => (prev === 'models' ? 'none' : 'models'))}
              title={`Model aktif: ${activeModel.label} (${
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
              <span className="truncate">{activeModel.label}</span>
              <ChevronDown size={12} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Popovers opening upward to stay clear of mobile keyboards */}
      {openMenu !== 'none' ? (
        <div
          className="prompt-bar__popover"
          style={{ backgroundColor: menuBackground }}
          role="listbox"
          aria-label={
            openMenu === 'sources'
              ? 'Referensi dokumen proyek'
              : openMenu === 'commands'
                ? 'Perintah cepat'
                : openMenu === 'efforts'
                  ? 'Tingkat penalaran'
                  : 'Pilih model AI'
          }
        >
          <div className="prompt-bar__popover-head">
            <span className="mono">
              {openMenu === 'sources'
                ? 'REFERENSI DOKUMEN (@)'
                : openMenu === 'commands'
                  ? 'PERINTAH CEPAT (/)'
                  : openMenu === 'efforts'
                    ? 'TINGKAT THINKING'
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

            {openMenu === 'efforts'
              ? efforts.map((effort) => {
                  const selected = effort.id === activeEffort?.id;
                  return (
                    <button
                      key={effort.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`prompt-bar__popover-item${selected ? ' is-selected' : ''}`}
                      onClick={() => {
                        onSelectEffort?.(effort.id);
                        setOpenMenu('none');
                      }}
                    >
                      <span className="prompt-bar__popover-copy">
                        <strong>{effort.label}</strong>
                      </span>
                      {selected ? (
                        <Check size={14} style={{ color: effectiveAccent }} aria-hidden="true" />
                      ) : null}
                    </button>
                  );
                })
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
                          <strong>{slot.label}</strong>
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

      {/* Input Row */}
      <div className="prompt-bar__row">
        <label className="sr-only" htmlFor="chat-input-textarea">
          Tulis pesan untuk asisten AI
        </label>
        <textarea
          ref={textareaRef}
          id="chat-input-textarea"
          className="chat-input-textarea prompt-bar__textarea"
          rows={1}
          maxLength={maxLength}
          value={value}
          disabled={busy}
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
          className={`chat-send-btn prompt-bar__submit${busy ? ' is-busy' : ''}`}
          style={{
            background: busy
              ? '#171717'
              : isFrontier
                ? spark.gradient
                : effectiveAccent
          }}
          disabled={!busy && !value.trim()}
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
    </div>
  );
}
