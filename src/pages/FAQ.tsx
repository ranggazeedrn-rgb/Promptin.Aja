import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { Accordion } from '../components/Accordion';
import { AppFooter } from '../components/AppFooter';
import { AppTopline } from '../components/AppTopline';
import { useReveal } from '../hooks/useReveal';
import { FAQ_ITEMS } from '../lib/project-data';

export function FAQ() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  useReveal(rootRef, []);

  return (
    <div className="app-main" ref={rootRef}>
      <div className="app-wrap app-wrap--narrow">
        <AppTopline label="TANYA JAWAB" meta="6 PERTANYAAN" />
        <div className="split">
          <div className="split__intro" data-reveal>
            <span className="mono eyebrow">TANYA JAWAB</span>
            <h2 className="h-display split__title">
              Pertanyaan yang <em>sering</em> muncul.
            </h2>
            <p className="lede">Enam pertanyaan yang paling sering masuk, dijawab apa adanya.</p>
            <Link className="text-link" to="/editor?sample=1">
              Lihat contoh PRD{' '}
              <span className="text-link__arrow" aria-hidden="true">
                →
              </span>
            </Link>
          </div>
          <Accordion items={FAQ_ITEMS} defaultOpenId="faq-1" />
        </div>
        <AppFooter />
      </div>
    </div>
  );
}
