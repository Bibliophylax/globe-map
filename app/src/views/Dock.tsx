import { useEffect } from 'react';
import type { Info } from '../layers';
import { Bars } from './Bars';

/** Dock with the details of the clicked feature (facts, d3 bar chart, examples, link). */
export function Dock({ info, onClose }: { info: Info; onClose(): void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [onClose]);

  return (
    <aside className="dock" aria-label={info.title}>
      <header>
        <i style={{ background: info.color }} />
        <h2>{info.title}</h2>
        <button type="button" onClick={onClose} aria-label="Close">×</button>
      </header>
      <dl>{info.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {info.bars && <section><h3>{info.bars.title}</h3><Bars rows={info.bars.rows} color={info.color} title={info.bars.title} /></section>}
      {info.chips && <section><h3>{info.chips.title}</h3><ul className="chips">{info.chips.items.map((c) => <li key={c}>{c}</li>)}</ul></section>}
      {info.link && <p className="note"><a href={info.link.href} target="_blank" rel="noreferrer">{info.link.label} ↗</a></p>}
      {info.note && <p className="note">{info.note}</p>}
    </aside>
  );
}
