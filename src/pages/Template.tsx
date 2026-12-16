import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { AppFooter } from '../components/AppFooter';
import { AppTopline } from '../components/AppTopline';
import { useReveal } from '../hooks/useReveal';
import { PROJECT_TYPE_ORDER, PROJECT_TYPES } from '../lib/project-data';

export function Template() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  useReveal(rootRef, []);

  const types = PROJECT_TYPE_ORDER.map((id) => PROJECT_TYPES[id]);

  return (
    <div className="app-main" ref={rootRef}>
      <div className="app-wrap">
        <AppTopline label="TEMPLATE" meta={`${types.length} JENIS PROYEK`} />
        <div className="section-head" data-reveal>
          <div>
            <span className="mono eyebrow">TEMPLATE</span>
            <h2 className="h-display section-title">
              Mulai dari <em>titik</em> yang paling dekat.
            </h2>
          </div>
          <p className="section-copy">
            Pilih jenis proyek untuk mengisi pertanyaan klarifikasi dan struktur awal PRD. Setiap
            template punya bahasa, fitur wajib, dan tech stack yang disesuaikan.
          </p>
        </div>

        <div className="template-grid">
          {types.map((type, index) => {
            const num = `0${index + 1}`;
            return (
              <Link
                key={type.id}
                className={`template-card tone-${type.tone}`}
                to={`/buat?template=${type.id}`}
                data-reveal
                style={{ '--reveal-delay': `${index * 70}ms` } as React.CSSProperties}
              >
                <span className="template-card__media">
                  <span className="template-card__bg" aria-hidden="true" />
                  <span className="template-card__ring" aria-hidden="true" />
                  <span className="mono template-card__num">{num}</span>
                  <span className="template-card__word" aria-hidden="true">
                    {type.word}
                  </span>
                  <span className="template-card__pill" aria-hidden="true">
                    Pakai Template
                  </span>
                </span>
                <span className="template-card__line line-draw" aria-hidden="true" />
                <span className="template-card__meta">
                  <span className="mono">{type.category}</span>
                  <span className="mono">{num} / 04</span>
                </span>
                <span className="template-card__title">{type.label}</span>
                <span className="template-card__desc">{type.desc}</span>
              </Link>
            );
          })}
        </div>

        <AppFooter />
      </div>
    </div>
  );
}
