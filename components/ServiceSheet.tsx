import React, { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { findOrder, itemDetail, planDateLine, type ServicePlan } from '../utils/serviceOrders';

// 186 x 250 mm fits inside the margins of both A4 and US/Canadian Letter paper.
const SHEET_CSS = `
.service-sheet { position: absolute; left: -10000px; top: 0; width: 186mm; background: #fff; color: #111; font-family: Georgia, 'Times New Roman', serif; line-height: 1.3; }
.service-sheet header { text-align: center; border-bottom: 1.5pt solid #111; padding-bottom: .6em; margin-bottom: .7em; }
.service-sheet h1 { font-size: 1.7em; font-weight: 700; margin: .15em 0; }
.service-sheet ol { list-style: none; margin: 0; padding: 0; }
.service-sheet li { display: flex; gap: .8em; padding: .17em 0; border-bottom: .5pt dotted #bbb; break-inside: avoid; }
.service-sheet .n { width: 1.7em; text-align: right; color: #555; flex: none; }
.service-sheet .d { margin-left: auto; text-align: right; font-weight: 700; max-width: 60%; }
.service-sheet .notes { margin-top: .8em; white-space: pre-wrap; }
@media print {
  @page { margin: 12mm; }
  html, body { background: #fff !important; }
  body > *:not(.service-sheet) { display: none !important; }
  .service-sheet { position: static; margin: 0 auto; }
}`;

const MAX_HEIGHT_PX = (250 / 25.4) * 96;

const ServiceSheet: React.FC<{ plan: ServicePlan }> = ({ plan }) => {
  const sheet = useRef<HTMLDivElement>(null);

  // Shrink the type until the whole service fits on one page.
  useLayoutEffect(() => {
    const element = sheet.current;
    if (!element) return;
    for (let size = 13; size >= 6.5; size -= 0.25) {
      element.style.fontSize = `${size}pt`;
      if (element.offsetHeight <= MAX_HEIGHT_PX) break;
    }
  }, [plan]);

  return createPortal(
    <div ref={sheet} className="service-sheet" aria-hidden="true">
      <style>{SHEET_CSS}</style>
      <header>
        <div>{plan.church}</div>
        <h1>{plan.occasion || 'Order of Service'}</h1>
        <div>{planDateLine(plan)}</div>
        <div>{[plan.liturgist && `Liturgist: ${plan.liturgist}`, plan.preacher && `Preacher: ${plan.preacher}`].filter(Boolean).join('   ·   ')}</div>
        <div style={{ fontSize: '.8em', color: '#555' }}>
          {findOrder(plan.order_id).name}, Liturgy and Book of Worship, page {findOrder(plan.order_id).page}
        </div>
      </header>
      <ol>
        {plan.items.map((item, index) => (
          <li key={item.id}>
            <span className="n">{index + 1}.</span>
            <span>{item.label}</span>
            <span className="d">{itemDetail(item, plan)}</span>
          </li>
        ))}
      </ol>
      {plan.notes.trim() && <div className="notes">{plan.notes.trim()}</div>}
    </div>,
    document.body,
  );
};

export default ServiceSheet;
