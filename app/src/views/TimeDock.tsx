import { eventNear } from '../data/events';
import type { TimeSummary } from '../layers';
import { fmtYear } from '../lib';
import { Bars } from './Bars';

const when = (d: number) => (d === 0 ? 'this year' : `${Math.abs(d)} year${Math.abs(d) === 1 ? '' : 's'} ${d > 0 ? 'earlier' : 'later'}`);

/** Data for the selected year plus the single closest milestone. */
export function TimeDock({ year, summary, onClose }: { year: number; summary: TimeSummary | null; onClose(): void }) {
  const { ev, diff } = eventNear(year);
  return (
    <aside className="dock timedock" aria-label={`Year ${fmtYear(year)}`}>
      <header>
        <h2>{fmtYear(year)}</h2>
        {summary && <span className="count">{summary.count} {summary.label}</span>}
        <button type="button" onClick={onClose} aria-label="Close">×</button>
      </header>
      {summary && <section><h3>{summary.bars.title}</h3><Bars rows={summary.bars.rows} color="#c9a24a" title={summary.bars.title} /></section>}
      <section className="event">
        <h3>Milestone · {when(diff)}</h3>
        <p><b>{fmtYear(ev[0])}</b> {ev[1]}</p>
        <p className="sub">{ev[2]}</p>
      </section>
    </aside>
  );
}
