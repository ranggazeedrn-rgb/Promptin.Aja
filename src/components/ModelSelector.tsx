import { useEffect, useRef, useState } from 'react';
import { useAiSlot } from '../hooks/useAiSlot';
import type { PublicAiSlotDto } from '../types';
import { Dialog } from './Dialog';

interface ModelSelectorProps {
  value?: string;
  onChange?: (slotId: string) => void;
  className?: string;
  compact?: boolean;
  align?: 'left' | 'right';
}

export function ModelSelector({
  value,
  onChange,
  className = '',
  compact = false,
  align = 'left'
}: ModelSelectorProps) {
  const { slots, activeSlot: hookActiveSlot, selectedSlotId, setSelectedSlotId } = useAiSlot();
  const [isOpen, setIsOpen] = useState(false);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [attemptedSlot, setAttemptedSlot] = useState<PublicAiSlotDto | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const currentSlotId = value ?? selectedSlotId;
  const currentSlot = slots.find((s) => s.id === currentSlotId) ?? hookActiveSlot;

  // Group slots
  const freeSlots = slots.filter((s) => s.tier === 'free');
  const proSlots = slots.filter((s) => s.tier === 'pro');

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleSelectSlot = (slot: PublicAiSlotDto) => {
    if (slot.locked) {
      setAttemptedSlot(slot);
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

  return (
    <div ref={containerRef} className={`relative inline-block text-left ${className}`}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`inline-flex items-center gap-1.5 rounded-lg border border-[#e5e5e5] bg-white text-[#171717] transition-all hover:border-[#4338ca] hover:bg-[#fafaf9] focus:outline-none focus:ring-2 focus:ring-[#4338ca]/30 ${
          compact
            ? 'px-2 py-1 text-xs'
            : 'px-2.5 py-1.5 text-xs sm:text-sm font-medium shadow-xs'
        }`}
        aria-haspopup="true"
        aria-expanded={isOpen}
        title={`Model saat ini: ${currentSlot.label} (${currentSlot.tier === 'pro' ? 'Pro' : 'Gratis'})`}
      >
        <span className="font-mono text-[10px] uppercase tracking-wider text-[#666666]">
          Model:
        </span>
        <span className="font-semibold text-[#171717]">{currentSlot.label}</span>
        {currentSlot.tier === 'pro' && (
          <span className="rounded bg-[#e0e7ff] px-1 py-0.2 font-mono text-[9px] font-bold text-[#4338ca]">
            PRO
          </span>
        )}
        <svg
          className={`h-3.5 w-3.5 text-[#666666] transition-transform duration-150 ${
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

      {/* Popover Menu */}
      {isOpen && (
        <div
          className={`absolute z-50 mt-1.5 w-76 sm:w-84 max-w-[90vw] rounded-xl border border-[#e5e5e5] bg-[#ffffff] p-2 shadow-xl ring-1 ring-black/5 animate-in fade-in zoom-in-95 duration-150 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
          role="menu"
          aria-orientation="vertical"
        >
          <div className="border-b border-[#f0f0f0] px-3 py-2">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[#666666]">
              Pemilih Model AI
            </p>
            <p className="text-xs text-[#888888]">
              Pilih kecerdasan sesuai kebutuhan alur kerja Anda.
            </p>
          </div>

          <div className="max-h-80 overflow-y-auto py-1">
            {/* Free Slots Group */}
            <div className="px-3 pt-2 pb-1">
              <span className="font-mono text-[9px] font-semibold tracking-wider text-[#888888] uppercase">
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
                    className={`flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#eef2ff] text-[#171717]'
                        : 'hover:bg-[#fafaf9] text-[#333333]'
                    }`}
                    role="menuitem"
                  >
                    <div className="pt-0.5">
                      <div
                        className={`h-3.5 w-3.5 rounded-full border flex items-center justify-center transition-colors ${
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
                        <span className="text-xs font-semibold text-[#171717]">{slot.label}</span>
                      </div>
                      <p className="text-[11px] leading-snug text-[#666666]">{slot.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Pro Slots Group */}
            <div className="mt-2 border-t border-[#f0f0f0] px-3 pt-2.5 pb-1 flex items-center justify-between">
              <span className="font-mono text-[9px] font-semibold tracking-wider text-[#4338ca] uppercase">
                Model Pro & Frontier
              </span>
              <span className="font-mono text-[9px] text-[#666666]">Upgrade</span>
            </div>
            <div className="space-y-1">
              {proSlots.map((slot) => {
                const isSelected = slot.id === currentSlotId;
                const isLocked = slot.locked;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => handleSelectSlot(slot)}
                    className={`flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#eef2ff] text-[#171717]'
                        : 'hover:bg-[#fafaf9] text-[#333333]'
                    } ${isLocked ? 'cursor-pointer' : ''}`}
                    role="menuitem"
                  >
                    <div className="pt-0.5">
                      {isLocked ? (
                        <svg
                          className="h-3.5 w-3.5 text-[#999999]"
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
                          className={`h-3.5 w-3.5 rounded-full border flex items-center justify-center transition-colors ${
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
                        <span className="text-xs font-semibold text-[#171717]">{slot.label}</span>
                        <span className="rounded bg-[#e0e7ff] px-1 py-0.2 font-mono text-[9px] font-bold text-[#4338ca]">
                          PRO
                        </span>
                        {isLocked && (
                          <span className="ml-auto font-mono text-[9px] text-[#999999]">
                            Terkunci
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] leading-snug text-[#666666]">{slot.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Upgrade Invitation Dialog */}
      <Dialog
        open={upgradeModalOpen}
        onClose={() => setUpgradeModalOpen(false)}
        eyebrow="AKSES MODEL PRO"
        title="Buka Potensi Penuh dengan Paket Pro"
        narrow
      >
        <div className="space-y-4 py-2 text-sm text-[#333333]">
          <p className="leading-relaxed">
            Model <strong className="text-[#171717]">{attemptedSlot?.label || 'Pro'}</strong> dirancang khusus untuk kedalaman arsitektur tingkat lanjut, visual Live Spatial Canvas multi-artboard, dan ekspor presisi tinggi tanpa batasan.
          </p>

          <div className="rounded-xl border border-[#e5e5e5] bg-[#fafaf9] p-3.5 space-y-2">
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#e0e7ff] text-[#4338ca] text-xs font-bold">
                ✓
              </span>
              <span className="text-xs font-medium text-[#171717]">
                Model Arsitek & Frontier tercanggih
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#e0e7ff] text-[#4338ca] text-xs font-bold">
                ✓
              </span>
              <span className="text-xs font-medium text-[#171717]">
                Live Spatial Canvas tanpa batas generasi
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#e0e7ff] text-[#4338ca] text-xs font-bold">
                ✓
              </span>
              <span className="text-xs font-medium text-[#171717]">
                Ekspor lengkap: PRD, DESIGN.md, AGENTS.md & CLAUDE.md
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-2 pt-2">
            <a
              href="#/harga"
              onClick={() => setUpgradeModalOpen(false)}
              className="inline-flex w-full sm:w-auto flex-1 items-center justify-center rounded-lg bg-[#4338ca] px-4 py-2.5 text-center text-xs sm:text-sm font-semibold text-white shadow-xs transition hover:bg-[#3730a3]"
            >
              Lihat Paket Pro & Upgrade →
            </a>
            <button
              type="button"
              onClick={() => setUpgradeModalOpen(false)}
              className="inline-flex w-full sm:w-auto items-center justify-center rounded-lg border border-[#e5e5e5] bg-white px-4 py-2.5 text-xs sm:text-sm font-medium text-[#666666] transition hover:bg-[#fafaf9]"
            >
              Nanti Saja
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
