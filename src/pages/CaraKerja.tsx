import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { Accordion } from '../components/Accordion';
import { AppFooter } from '../components/AppFooter';
import { AppTopline } from '../components/AppTopline';
import { useReveal } from '../hooks/useReveal';
import { HOW_IT_WORKS_ITEMS } from '../lib/project-data';

export function CaraKerja() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  useReveal(rootRef, []);

  return (
    <div className="app-main" ref={rootRef}>
      <div className="app-wrap app-wrap--narrow">
        <AppTopline label="CARA KERJA" meta="4 LANGKAH" />
        <div className="split">
          <div className="split__intro" data-reveal>
            <span className="mono eyebrow">CARA KERJA</span>
            <h2 className="h-display split__title">
              Dari ide mentah ke <em>task prompt.</em>
            </h2>
            <p className="lede">
              Empat langkah singkat. Tidak perlu pengalaman menulis spesifikasi, tidak perlu
              memasang apa pun.
            </p>
            <Link className="text-link" to="/buat">
              Coba alurnya{' '}
              <span className="text-link__arrow" aria-hidden="true">
                →
              </span>
            </Link>
          </div>
          <Accordion items={HOW_IT_WORKS_ITEMS} defaultOpenId="cara-1" />
        </div>
        <AppFooter />
      </div>
    </div>
  );
}
