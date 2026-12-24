import { Check, X } from 'lucide-react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { PixelCard } from './ui/PixelCard';

interface ProUpgradeModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  features?: ReadonlyArray<string>;
}

const DEFAULT_TITLE = 'Akses model Pro';
const DEFAULT_DESCRIPTION =
  'Model Arsitek & Frontier tersedia di paket Pro untuk perancangan PRD, DESIGN.md, dan Live Canvas yang lebih mendalam.';
const DEFAULT_FEATURES: ReadonlyArray<string> = [
  'Akses model Arsitek & Frontier',
  'Kuota generasi Live Canvas lebih besar',
  'Ekspor lengkap: PRD.md, DESIGN.md, AGENTS.md, CLAUDE.md'
];

export function ProUpgradeModal({
  open,
  onClose,
  title = DEFAULT_TITLE,
  description = DEFAULT_DESCRIPTION,
  features = DEFAULT_FEATURES
}: ProUpgradeModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pro-access-title"
    >
      <div
        className="fixed inset-0 z-[110] bg-[#171717]/45 backdrop-blur-[4px]"
        aria-hidden="true"
        onClick={onClose}
      />

      <div className="relative z-[120] h-auto max-h-[90dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl border border-b-0 border-[#e5e5e5] bg-[#fcfbf9] p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] shadow-2xl sm:max-w-md sm:rounded-3xl sm:border sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-sans text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-[#4338ca]">
              PAKET PRO
            </p>
            <h2
              id="pro-access-title"
              className="mt-1 font-serif text-2xl font-normal leading-tight text-[#171717]"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Tutup modal ${title}`}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e5e5e5] bg-white text-[#666666] transition hover:border-[#171717] hover:text-[#171717]"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[#4b5563]">{description}</p>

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
            {features.map((feature) => (
              <li
                key={feature}
                className="flex items-start gap-2.5 text-xs font-medium text-[#171717] sm:text-[13px]"
              >
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#eef2ff] text-[#4338ca]">
                  <Check size={12} strokeWidth={2.5} aria-hidden="true" />
                </span>
                <span>{feature}</span>
              </li>
            ))}
          </ul>
        </PixelCard>

        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <a
            href="#/harga"
            onClick={onClose}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-[#4338ca] px-5 py-2.5 text-center text-sm font-medium text-white shadow-xs transition hover:bg-[#3730a3]"
          >
            Lihat Paket Pro →
          </a>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#e5e5e5] bg-white px-5 py-2.5 text-sm font-medium text-[#171717] transition hover:bg-[#f5f2eb]"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
