import { ArrowRight, Check, Code2, FileText, Layers, Palette } from 'lucide-react';
import { useRef, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { Footer } from '../components/Footer';
import { AgentRelay } from '../components/ui/AgentRelay';
import { PixelCard } from '../components/ui/PixelCard';
import { useReveal } from '../hooks/useReveal';

interface BlueprintDeliverable {
  num: string;
  tag: string;
  title: string;
  emphasis: string;
  desc: string;
  to: string;
  actionLabel: string;
  tone: 'tone-1' | 'tone-2' | 'tone-3' | 'tone-4';
  staggered?: boolean;
}

const BLUEPRINT_DELIVERABLES: BlueprintDeliverable[] = [
  {
    num: '01',
    tag: 'SPESIFIKASI PRODUK',
    title: 'PRD.',
    emphasis: 'md',
    desc: 'Sepuluh bagian spesifikasi terstruktur berisi masalah inti, persona, alur utama, prioritas MoSCoW, struktur data, dan pagar Out of scope.',
    to: '/buat',
    actionLabel: 'Susun PRD baru',
    tone: 'tone-1'
  },
  {
    num: '02',
    tag: 'SISTEM VISUAL & PREVIEW',
    title: 'DESIGN.',
    emphasis: 'md',
    desc: 'Token warna HEX pasti, pasangan tipografi, aturan responsif, empat state UI wajib, dan pratinjau Live Design Canvas sebelum menulis kode.',
    to: '/editor?sample=1',
    actionLabel: 'Lihat contoh desain',
    tone: 'tone-2',
    staggered: true
  },
  {
    num: '03',
    tag: 'KONTEKS CODING AGENT',
    title: 'AGENTS.md & ',
    emphasis: 'CLAUDE.md',
    desc: 'Instruksi kontekstual siap tempel di repositori agar asisten pemrograman selalu patuh pada stack, konvensi kode, dan ruang lingkup MVP.',
    to: '/editor?sample=1',
    actionLabel: 'Buka cetak biru',
    tone: 'tone-3'
  },
  {
    num: '04',
    tag: 'EKSEKUSI BERTAHAP',
    title: 'Task ',
    emphasis: 'Prompts',
    desc: 'Rangkaian prompt kecil berurutan lengkap dengan lingkup, batasan tegas, dan sub-task yang dapat dicentang tahap demi tahap.',
    to: '/task-prompt?sample=1',
    actionLabel: 'Lihat urutan task',
    tone: 'tone-4',
    staggered: true
  }
];

export function Landing() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  useReveal(rootRef, []);

  return (
    <div className="landing" ref={rootRef}>
      <section
        className="hero flex flex-col justify-between min-h-[100dvh]"
        id="beranda"
        aria-labelledby="hero-title"
      >
        <div className="hero__mesh" aria-hidden="true">
          <span className="mesh--a" />
          <span className="mesh--b" />
          <span className="mesh--c" />
        </div>
        <div className="hero__prism-streaks" aria-hidden="true">
          <span className="hero__prism-streak hero__prism-streak--1" />
          <span className="hero__prism-streak hero__prism-streak--2" />
          <span className="hero__prism-streak hero__prism-streak--3" />
          <span className="hero__prism-streak hero__prism-streak--4" />
          <span className="hero__prism-streak hero__prism-streak--5" />
        </div>
        <div className="landing-arch-grid hero__arch-grid" aria-hidden="true" />
        <div className="hero__grain" aria-hidden="true" />
        <div className="hero__inner container">
          <h1 className="hero__title font-serif" id="hero-title" data-reveal>
            <span className="hero__line">Tulis ide,</span>
            <span className="hero__line">
              jadi <em className="font-serif italic">blueprint.</em>
            </span>
          </h1>
          <p
            className="hero__lede font-sans"
            data-reveal
            style={{ '--reveal-delay': '80ms' } as CSSProperties}
          >
            Ubah ide mentah menjadi dokumen siap vibe coding.
          </p>
          <ul
            className="hero__tags"
            aria-label="Cakupan dokumen yang dihasilkan"
            data-reveal
            style={{ '--reveal-delay': '140ms' } as CSSProperties}
          >
            {['PRD.MD', 'DESIGN.MD', 'AGENTS.MD', 'CLAUDE.MD', 'PROMPTS'].map((tag, idx) => (
              <li key={tag} className="hero__tags-item">
                {idx > 0 ? (
                  <span className="hero__tag-sep font-mono" aria-hidden="true">
                    ·
                  </span>
                ) : null}
                <span className="hero__tag font-mono tracking-[0.06em]">{tag}</span>
              </li>
            ))}
          </ul>
        </div>

        <div
          className="hero__cta"
          data-reveal
          style={{ '--reveal-delay': '190ms' } as CSSProperties}
        >
          <Link className="btn btn--primary hero__button font-sans" to="/buat">
            Mulai Promptin
          </Link>
        </div>

        <div className="hero__wave" aria-hidden="true">
          <div className="wave-curve" />
        </div>
      </section>

      <section
        className="landing-blueprint"
        id="cetak-biru"
        aria-labelledby="blueprint-section-title"
      >
        <div className="landing-editorial-bg" aria-hidden="true">
          <div className="landing-arch-grid" />
          <div className="landing-ambient-glow landing-ambient-glow--a" />
          <div className="landing-ambient-glow landing-ambient-glow--b" />
        </div>

        <div className="container landing-blueprint__inner">
          <header className="section-head" data-reveal>
            <div>
              <span className="eyebrow mono">PAKET CETAK BIRU</span>
              <h2 className="section-title serif" id="blueprint-section-title">
                Satu ide, paket <em>lengkap</em> siap bangun.
              </h2>
            </div>
            <p className="section-copy">
              Daripada mengetik instruksi berulang dari nol, dapatkan seluruh dokumen spesifikasi,
              sistem desain, panduan agen, dan task bertahap dalam satu alur kerja yang rapi.
            </p>
          </header>

          <div className="blueprint-grid">
            {BLUEPRINT_DELIVERABLES.map((item, idx) => (
              <article
                key={item.num}
                className={`blueprint-card ${item.staggered ? 'blueprint-card--staggered' : ''}`}
                data-reveal
                style={{ '--reveal-delay': `${idx * 80}ms` } as CSSProperties}
              >
                <div className={`blueprint-card__canvas ${item.tone}`} aria-hidden="true">
                  <div className="blueprint-card__orb" />
                  <span className="blueprint-card__index mono">{item.num}</span>
                  <span className="blueprint-card__pill mono">Lihat</span>
                </div>
                <div className="blueprint-card__meta">
                  <span className="blueprint-card__tag mono">{item.tag}</span>
                  <h3 className="blueprint-card__title serif">
                    {item.title}
                    <em>{item.emphasis}</em>
                  </h3>
                </div>
                <div className="line-draw blueprint-card__rule" aria-hidden="true" />
                <p className="blueprint-card__desc">{item.desc}</p>
                <Link className="blueprint-card__link mono" to={item.to}>
                  <span>{item.actionLabel}</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </article>
            ))}
          </div>

          <div
            className="mode-compare"
            data-reveal
            style={{ '--reveal-delay': '100ms' } as CSSProperties}
          >
            <div className="mode-compare__grid">
              <PixelCard
                variant="default"
                theme="light"
                origin="pointer"
                intro={true}
                introDelay={0}
                clickPulse={true}
                trigger="hover"
                radius={24}
                className="h-full"
              >
                <div className="mode-compare__card">
                  <span className="mono mode-compare__eyebrow">SIMPLE MODE</span>
                  <h3 className="mode-compare__title">
                    Fokus pada <em>ide produk.</em>
                  </h3>
                  <p className="mode-compare__desc">
                    Tampilan bersih tanpa jargon teknis untuk pemula yang ingin langsung
                    menyusun spesifikasi rapi dari bahasa sehari-hari.
                  </p>
                  <ul className="mode-compare__list">
                    <li>
                      <Check size={14} className="text-[#4338ca] shrink-0" aria-hidden="true" />
                      <span>Alur ringkas: Ide → PRD.md → DESIGN.md</span>
                    </li>
                    <li>
                      <Check size={14} className="text-[#4338ca] shrink-0" aria-hidden="true" />
                      <span>Prompt siap pakai tanpa pengaturan rumit</span>
                    </li>
                  </ul>
                </div>
              </PixelCard>

              <PixelCard
                variant="highlight"
                theme="light"
                colors={['#312e81', '#4338ca', '#6366f1', '#a5b4fc']}
                glowColor="#6366f1"
                origin="pointer"
                intro={true}
                introDelay={120}
                clickPulse={true}
                trigger="hover"
                radius={24}
                className="h-full"
              >
                <div className="mode-compare__card">
                  <span className="mono mode-compare__eyebrow">DEVELOPER MODE</span>
                  <h3 className="mode-compare__title">
                    Kontrol penuh <em>siap eksekusi.</em>
                  </h3>
                  <p className="mode-compare__desc">
                    Buka pengaturan tech stack, dokumen arsitektur, selector model, dan
                    jembatan dua arah ke coding agent pilihanmu.
                  </p>
                  <ul className="mode-compare__list">
                    <li>
                      <Check size={14} className="text-[#4338ca] shrink-0" aria-hidden="true" />
                      <span>Tech stack, Template &amp; Model AI di satu bar</span>
                    </li>
                    <li>
                      <Check size={14} className="text-[#4338ca] shrink-0" aria-hidden="true" />
                      <span>Harness Bridge (REST &amp; MCP) ke Live Canvas</span>
                    </li>
                  </ul>
                </div>
              </PixelCard>
            </div>

            <AgentRelay
              hubLabel="Promptin.Aja"
              hubSubtitle="Developer Flow"
              ariaLabel="Alur dokumen Promptin.Aja menuju coding agent"
              nodes={[
                {
                  id: 'prd',
                  label: 'PRD.md',
                  subtitle: 'Spesifikasi Inti',
                  icon: <FileText size={14} />,
                  detail:
                    'Menjadi sumber kebenaran berisi ruang lingkup, alur pengguna, prioritas MoSCoW, dan batas Out of scope.'
                },
                {
                  id: 'design',
                  label: 'DESIGN.md',
                  subtitle: 'Sistem Visual',
                  icon: <Palette size={14} />,
                  detail:
                    'Token warna, tipografi, komponen, dan tata letak responsif yang tersinkron dua arah dengan Live Canvas.'
                },
                {
                  id: 'tasks',
                  label: 'TASKS.md',
                  subtitle: 'Rencana Bertahap',
                  icon: <Layers size={14} />,
                  detail:
                    'Pecahan langkah implementasi siap pakai agar agen tidak melompat atau kehilangan konteks proyek.'
                },
                {
                  id: 'agent',
                  label: 'Coding Agent',
                  subtitle: 'OpenCode · Claude · Codex',
                  icon: <Code2 size={14} />,
                  detail:
                    'Agen eksternal membaca blueprint, mengirim frame UI ke canvas, dan menyelesaikan catatan revisi.'
                }
              ]}
            />
          </div>

          <div
            className="landing-blueprint__foot"
            data-reveal
            style={{ '--reveal-delay': '140ms' } as CSSProperties}
          >
            <div className="line-draw" aria-hidden="true" />
            <div className="landing-blueprint__foot-row">
              <p className="landing-blueprint__foot-copy">
                Butuh titik awal cepat? Jelajahi contoh proyek siap pakai atau pelajari alur
                kerjanya terlebih dahulu.
              </p>
              <div className="landing-blueprint__foot-actions">
                <Link className="btn btn--ghost" to="/template">
                  Lihat Template
                </Link>
                <Link className="btn btn--ghost" to="/cara-kerja">
                  Pelajari Cara Kerja
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
