import { useEffect, useRef, useState } from 'react';
import { fmtYear } from '../lib';

const N = 4000; // slider resolution

interface Props { year: number; min: number; max: number; stops?: [number, number][]; onChange(y: number): void }

/** One line: drag the slider (or scroll the wheel over it; Shift = faster). Play on the left, year below.
 *  `stops` ([year, 0..1] pairs) give a non-linear axis, so deep time is compressed and recent millennia stay fine. */
export function Timeline({ year, min, max, stops, onChange }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const pts = stops ?? [[min, 0], [max, 1]];
  const toPos = (y: number) => {
    for (let i = 1; i < pts.length; i++) if (y <= pts[i][0] || i === pts.length - 1) return Math.max(0, Math.min(1, pts[i - 1][1] + ((y - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0])) * (pts[i][1] - pts[i - 1][1])));
    return 0;
  };
  const toYear = (f: number) => {
    for (let i = 1; i < pts.length; i++) if (f <= pts[i][1] || i === pts.length - 1) return Math.round(pts[i - 1][0] + ((f - pts[i - 1][1]) / (pts[i][1] - pts[i - 1][1])) * (pts[i][0] - pts[i - 1][0]));
    return min;
  };
  const pos = Math.round(toPos(year) * N);
  const posRef = useRef(pos), setPos = useRef<(v: number) => void>(() => {});
  posRef.current = pos;
  setPos.current = (v: number) => onChange(Math.max(min, Math.min(max, toYear(Math.max(0, Math.min(N, v)) / N))));

  useEffect(() => { // wheel needs a non-passive listener
    const el = track.current!;
    const wheel = (e: WheelEvent) => { e.preventDefault(); setPos.current(posRef.current + Math.sign(e.deltaY + e.deltaX) * (e.shiftKey ? 25 : 3)); setPlaying(false); };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      if (posRef.current >= N) return setPlaying(false);
      setPos.current(posRef.current + 8);
    }, 120);
    return () => clearInterval(id);
  }, [playing]);

  return (
    <div className="timeline panel" role="group" aria-label="Timeline">
      <button type="button" className="play" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause' : 'Play'}>{playing ? '❚❚' : '▶'}</button>
      <div className="tl-main">
        <div ref={track} className="tl-track">
          <input type="range" min={0} max={N} step={1} value={pos} aria-label="Year" onChange={(e) => { setPlaying(false); setPos.current(+e.target.value); }} />
          {min < 0 && max > 0 && <span className="tl-zero" style={{ left: `calc(8px + (100% - 16px) * ${toPos(0)})` }} title="BC | AD" />}
        </div>
        <strong className="tl-year">{fmtYear(year)}</strong>
      </div>
    </div>
  );
}
