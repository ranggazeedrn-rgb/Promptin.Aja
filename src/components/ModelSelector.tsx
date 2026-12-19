import { Check, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAiSlot } from '../hooks/useAiSlot';
import type { PublicAiSlotDto } from '../types';
import { PixelCard } from './ui/PixelCard';
import { dedupeSlotLabel, getShortSlotLabel } from './ui/PromptBar';

interface ModelSelectorProps {
  value?: string;
  onChange?: (slotId: string) => void;
  className?: string;
  compact?: boolean;
  align?: 'left' | 'right';
}

interface PopoverCoords {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
}

export function ModelSelector({
  value,
  onChange,
  className = '',
  compact = false,
  align = 'left'
}: ModelSelectorProps) {
  const {
    slots,
    activeSlot: hookActiveSlot,
    selectedSlotId,
    setSelectedSlotId,
    isAdmin
  } = useAiSlot();
  const [isOpen, setIsOpen] = useState(false);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 639px)').matches
      : false
  );
  const [coords, setCoords] = useState<PopoverCoords>({});

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const currentSlotId = value ?? selectedSlotId;
  const currentSlot = slots.find((s) => s.id === currentSlotId) ?? hookActiveSlot;

  // Group slots
  const freeSlots = slots.filter((s) => s.tier === 'free');
  const proSlots = slots.filter((s) => s.tier === 'pro');

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const onChangeMedia = () => setIsMobile(mq.matches);
    onChangeMedia();
    mq.addEventListener('change', onChangeMedia);
    return () => mq.removeEventListener('change', onChangeMedia);
  }, []);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger || isMobile) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const menuWidth = Math.min(340, vw - 16);
    const spaceBelow = vh - rect.bottom;
    const spaceAbove = rect.top;

    const next: PopoverCoords = {};
    if (spaceBelow < 320 && spaceAbove > spaceBelow) {
      next.bottom = Math.max(8, vh - rect.top + 8);
    } else {
      next.top = Math.min(vh - 48, rect.bottom + 8);
    }

    if (align === 'right') {
      const rightEdge = Math.max(8, vw - rect.right);
      const maxLeft = vw - rightEdge - menuWidth;
      if (maxLeft < 8) {
        next.left = 8;
      } else {
        next.right = rightEdge;
      }
    } else {
      next.left = Math.max(8, Math.min(rect.left, vw - menuWidth - 8));
    }

    setCoords(next);
  }, [align, isMobile]);

  useLayoutEffect(() => {
    if (!isOpen || isMobile) return;
    updatePosition();
  }, [isOpen, isMobile, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setIsOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleReposition = () => {
      updatePosition();
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!upgradeModalOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setUpgradeModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [upgradeModalOpen]);

  const handleSelectSlot = (slot: PublicAiSlotDto) => {
    const isLocked = isAdmin ? false : slot.locked;
    if (isLocked) {
      setUpgradeModalOpen(true);
      setIsOpen(false);
      return;
    }

    setSelectedSlotId(slot.id);
    if (onChange) {
      onChange(slot.id);
    }
    setIsOpen(false);
  };

  const popoverPortal =
    isOpen && typeof document !== 'undefined'
      ? createPortal(
          <>
            <div
              className={`fixed inset-0 z-[90] ${
                isMobile ? 'bg-[#171717]/42 backdrop-blur-[4px]' : 'bg-transparent'
              }`}
              aria-hidden="true"
              onClick={() => setIsOpen(false)}
            />
            <div
              ref={menuRef}
              style={
                isMobile
                  ? undefined
                  : {
                      top: coords.top !== undefined ? `${coords.top}px` : undefined,
                      bottom: coords.bottom !== undefined ? `${coords.bottom}px` : undefined,
                      left: coords.left !== undefined ? `${coords.left}px` : undefined,
                      right: coords.right !== undefined ? `${coords.right}px` : undefined
                    }
              }
              className={
                isMobile
                  ? 'fixed inset-x-0 bottom-0 z-[100] flex max-h-[80dvh] flex-col rounded-t-2xl border border-b-0 border-[#e5e5e5] bg-[#ffffff] p-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] shadow-2xl'
                  : 'fixed z-[100] w-[340px] max-w-[calc(100vw-16px)] rounded-xl border border-[#e5e5e5] bg-[#ffffff] p-2 shadow-xl ring-1 ring-black/5'
              }
              role="menu"
              aria-orientation="vertical"
              aria-label="Pemilih Model AI"
            >
              <div className="flex items-start justify-between gap-3 border-b border-[#f0f0f0] px-3 py-2.5">
                <div className="min-w-0">
                  <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.06em] text-[#4338ca]">
                    Pemilih Model AI
                  </p>
                  <p className="mt-0.5 text-xs text-[#666666]">
                    {isAdmin
                      ? 'Admin · Tanpa batas — semua 5 slot model aktif.'
                      : 'Pilih kecerdasan sesuai kebutuhan alur kerja Anda.'}
                  </p>
                </div>
                {isMobile ? (
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    aria-label="Tutup pemilih model"
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e5e5e5] bg-[#fcfbf9] text-[#171717]"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                ) : null}
              </div>

              <div className="flex-1 overflow-y-auto overscroll-contain py-1.5">
                {/* Free Slots Group */}
                <div className="px-3 pt-2 pb-1">
                  <span className="font-sans text-[10px] font-semibold uppercase tracking-[0.06em] text-[#666666]">
                    Paket Gratis
                  </span>
                </div>
                <div className="space-y-1">
                  {freeSlots.map((slot) => {
                    const isSelected = slot.id === currentSlotId;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => handleSelectSlot(slot)}
                        className={`flex min-h-[44px] w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors ${
                          isSelected
                            ? 'bg-[#eef2ff] text-[#171717]'
                            : 'hover:bg-[#fafaf9] text-[#333333]'
                        }`}
                        role="menuitem"
                      >
                        <div className="pt-0.5">
                          <div
                            className={`flex h-4 w-4 items-center justify-center rounded-full border transition-colors ${
                              isSelected
                                ? 'border-[#4338ca] bg-[#4338ca]'
                                : 'border-[#cccccc] bg-white'
                            }`}
                          >
                            {isSelected && <div className="h-1.5 w-1.5 rounded-full bg-white" />}
                          </div>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[13px] font-semibold text-[#171717]">
                              {dedupeSlotLabel(slot.label) || getShortSlotLabel(slot)}
                            </span>
                            <span className="rounded bg-[#f3f2ef] px-1.5 py-0.5 font-sans text-[10px] font-semibold tracking-[0.04em] text-[#525252]">
                              {isAdmin ? 'Admin' : 'Gratis'}
                            </span>
                          </div>
                          <p className="text-xs leading-snug text-[#666666]">{slot.description}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Pro Slots Group */}
                <div className="mt-2 flex items-center justify-between border-t border-[#f0f0f0] px-3 pt-2.5 pb-1">
                  <span className="font-sans text-[10px] font-semibold uppercase tracking-[0.06em] text-[#4338ca]">
                    Model Pro &amp; Frontier
                  </span>
                  <span className="font-sans text-[10px] font-semibold tracking-[0.05em] text-[#666666]">
                    {isAdmin ? 'Admin · Terbuka' : 'Upgrade'}
                  </span>
                </div>
                <div className="space-y-1">
                  {proSlots.map((slot) => {
                    const isSelected = slot.id === currentSlotId;
                    const isLocked = isAdmin ? false : slot.locked;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => handleSelectSlot(slot)}
                        className={`flex min-h-[44px] w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors ${
                          isSelected
                            ? 'bg-[#eef2ff] text-[#171717]'
                            : 'hover:bg-[#fafaf9] text-[#333333]'
                        } ${isLocked ? 'cursor-pointer' : ''}`}
                        role="menuitem"
                      >
                        <div className="pt-0.5">
                          {isLocked ? (
                            <svg
                              className="h-4 w-4 text-[#999999]"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={2}
                              aria-label="Terkunci"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                              />
                            </svg>
                          ) : (
                            <div
                              className={`flex h-4 w-4 items-center justify-center rounded-full border transition-colors ${
                                isSelected
                                  ? 'border-[#4338ca] bg-[#4338ca]'
                                  : 'border-[#cccccc] bg-white'
                              }`}
                            >
                              {isSelected && <div className="h-1.5 w-1.5 rounded-full bg-white" />}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[13px] font-semibold text-[#171717]">
                              {dedupeSlotLabel(slot.label) || getShortSlotLabel(slot)}
                            </span>
                            <span className="rounded bg-[#e0e7ff] px-1.5 py-0.5 font-sans text-[10px] font-bold tracking-[0.05em] text-[#4338ca]">
                              {isAdmin ? 'Admin' : 'Pro'}
                            </span>
                            {isLocked && (
                              <span className="ml-auto font-sans text-[10px] font-medium tracking-[0.04em] text-[#888888]">
                                Terkunci
                              </span>
                            )}
                          </div>
                          <p className="text-xs leading-snug text-[#666666]">{slot.description}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </>,
          document.body
        )
      : null;

  return (
    <div className={`relative inline-block max-w-full text-left ${className}`}>
      {/* Trigger Button */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`inline-flex min-h-[40px] max-w-full items-center gap-1.5 rounded-full border border-[#d4d4d4] bg-[#fcfbf9] text-[#171717] transition-all hover:border-[#4338ca] hover:bg-[#eef2ff] focus:outline-none focus:ring-2 focus:ring-[#4338ca]/30 ${
          compact
            ? 'px-3 py-1.5 text-xs font-medium'
            : 'px-3.5 py-2 text-xs sm:text-sm font-medium shadow-xs'
        }`}
        aria-haspopup="true"
        aria-expanded={isOpen}
        title={`Model saat ini: ${getShortSlotLabel(currentSlot)} (${
          isAdmin ? 'Admin' : currentSlot.tier === 'pro' ? 'Pro' : 'Gratis'
        })`}
      >
        <span className="hidden sm:inline font-sans text-[11px] font-medium uppercase tracking-[0.05em] text-[#666666]">
          Model:
        </span>
        <span className="truncate font-semibold text-[#171717]">{getShortSlotLabel(currentSlot)}</span>
        {isAdmin ? (
          <span className="rounded bg-[#eef2ff] px-1.5 py-0.5 font-sans text-[10px] font-semibold tracking-[0.04em] text-[#4338ca]">
            Admin
          </span>
        ) : currentSlot.tier === 'pro' ? (
          <span className="rounded bg-[#e0e7ff] px-1.5 py-0.5 font-sans text-[10px] font-bold tracking-[0.05em] text-[#4338ca]">
            Pro
          </span>
        ) : null}
        <svg
          className={`h-3.5 w-3.5 shrink-0 text-[#666666] transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {popoverPortal}

      {/* Upgrade Invitation Modal / Bottom Sheet */}
      {upgradeModalOpen && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="pro-access-title"
            >
              <div
                className="fixed inset-0 z-[90] bg-[#171717]/45 backdrop-blur-[4px]"
                aria-hidden="true"
                onClick={() => setUpgradeModalOpen(false)}
              />

              <div className="relative z-[100] h-auto max-h-[90dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl border border-b-0 border-[#e5e5e5] bg-[#fcfbf9] p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] shadow-2xl sm:max-w-md sm:rounded-3xl sm:border sm:p-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-sans text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-[#4338ca]">
                      PAKET PRO
                    </p>
                    <h2
                      id="pro-access-title"
                      className="mt-1 font-serif text-2xl font-normal leading-tight text-[#171717]"
                    >
                      Akses model Pro
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUpgradeModalOpen(false)}
                    aria-label="Tutup modal akses model Pro"
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e5e5e5] bg-white text-[#666666] transition hover:border-[#171717] hover:text-[#171717]"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-[#4b5563]">
                  Model Arsitek &amp; Frontier tersedia di paket Pro untuk perancangan PRD,
                  DESIGN.md, dan Live Canvas yang lebih mendalam.
                </p>

                <PixelCard
                  variant="indigo"
                  theme="light"
                  colors={['#312e81', '#4338ca', '#6366f1', '#a5b4fc']}
                  glowColor="#6366f1"
                  origin="pointer"
                  clickPulse={true}
                  trigger="hover"
                  radius={16}
                  className="mt-4"
                >
                  <ul className="space-y-2.5 p-4">
                    <li className="flex items-start gap-2.5 text-xs font-medium text-[#171717] sm:text-[13px]">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#eef2ff] text-[#4338ca]">
                        <Check size={12} strokeWidth={2.5} aria-hidden="true" />
                      </span>
                      <span>Akses model Arsitek &amp; Frontier</span>
                    </li>
                    <li className="flex items-start gap-2.5 text-xs font-medium text-[#171717] sm:text-[13px]">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#eef2ff] text-[#4338ca]">
                        <Check size={12} strokeWidth={2.5} aria-hidden="true" />
                      </span>
                      <span>Kuota generasi Live Canvas lebih besar</span>
                    </li>
                    <li className="flex items-start gap-2.5 text-xs font-medium text-[#171717] sm:text-[13px]">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#eef2ff] text-[#4338ca]">
                        <Check size={12} strokeWidth={2.5} aria-hidden="true" />
                      </span>
                      <span>Ekspor lengkap: PRD.md, DESIGN.md, AGENTS.md, CLAUDE.md</span>
                    </li>
                  </ul>
                </PixelCard>

                <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:items-center">
                  <a
                    href="#/harga"
                    onClick={() => setUpgradeModalOpen(false)}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-[#4338ca] px-5 py-2.5 text-center text-sm font-medium text-white shadow-xs transition hover:bg-[#3730a3]"
                  >
                    Lihat Paket Pro →
                  </a>
                  <button
                    type="button"
                    onClick={() => setUpgradeModalOpen(false)}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#e5e5e5] bg-white px-5 py-2.5 text-sm font-medium text-[#171717] transition hover:bg-[#f5f2eb]"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
