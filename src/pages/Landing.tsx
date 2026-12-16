import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { Footer } from '../components/Footer';
import { useReveal } from '../hooks/useReveal';

export function Landing() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  useReveal(rootRef, []);

  return (
    <div className="landing" ref={rootRef}>
      <section className="hero" id="beranda" aria-labelledby="hero-title">
        <div className="hero__mesh" aria-hidden="true">
          <span className="mesh--a" />
          <span className="mesh--b" />
          <span className="mesh--c" />
        </div>
        <div className="hero__inner container">
          <div className="hero__meta" data-reveal>
            <span className="mono">PROMPTIN.AJA · PROVIDER AI AKTIF</span>
          </div>
          <h1
            className="hero__title"
            id="hero-title"
            data-reveal
            style={{ '--reveal-delay': '80ms' } as React.CSSProperties}
          >
            <span className="hero__line">Tulis ide,</span>
            <span className="hero__line">
              jadi <em>PRD.</em>
            </span>
          </h1>
          <p
            className="hero__lede"
            data-reveal
            style={{ '--reveal-delay': '160ms' } as React.CSSProperties}
          >
            Ubah ide mentah menjadi PRD terstruktur dan urutan task prompt untuk vibe coding.{' '}
            <em>Promptin aja.</em>
          </p>
        </div>
        <div className="hero__wave" aria-hidden="true">
          <div className="wave-curve" />
        </div>
        <div className="hero__cta">
          <Link className="btn btn--primary btn--pulse hero__button" to="/buat">
            Mulai Promptin
          </Link>
        </div>
      </section>

      <Footer />
    </div>
  );
}
