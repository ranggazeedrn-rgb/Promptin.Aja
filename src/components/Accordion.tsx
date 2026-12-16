import { useState } from 'react';
import type { AccordionItemData } from '../types';

interface AccordionProps {
  items: AccordionItemData[];
  defaultOpenId?: string;
}

export function Accordion({ items, defaultOpenId }: AccordionProps) {
  const [openId, setOpenId] = useState<string | null>(defaultOpenId ?? items[0]?.id ?? null);

  return (
    <div
      className="accordion"
      data-accordion
      data-reveal
      style={{ '--reveal-delay': '80ms' } as React.CSSProperties}
    >
      {items.map((item) => {
        const isOpen = openId === item.id;
        const panelId = `${item.id}-panel`;
        const triggerId = `${item.id}-trigger`;

        return (
          <div key={item.id} className={`accordion__item${isOpen ? ' is-open' : ''}`}>
            <button
              className="accordion__trigger"
              type="button"
              id={triggerId}
              aria-expanded={isOpen ? 'true' : 'false'}
              aria-controls={panelId}
              onClick={() => setOpenId(isOpen ? null : item.id)}
            >
              <span className="mono accordion__num">{item.num}</span>
              <span className="accordion__title">{item.title}</span>
              <span className="accordion__icon" aria-hidden="true" />
            </button>
            <div
              className="accordion__panel"
              id={panelId}
              role="region"
              aria-labelledby={triggerId}
              aria-hidden={isOpen ? undefined : 'true'}
              inert={!isOpen || undefined}
            >
              <div className="accordion__panel-inner">
                <div className="accordion__content">
                  <span className="mono accordion__tag">{item.tag}</span>
                  {item.paragraphs.map((paragraph, index) => (
                    <p key={index}>{paragraph}</p>
                  ))}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
