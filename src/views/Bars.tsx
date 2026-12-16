import { max, scaleLinear } from 'd3';
import type { BarRow } from '../layers';

const W = 316, LABEL = 118, ROW = 22;

/** Horizontal d3 bar chart (rows: label, value, optional colour). */
export function Bars({ rows, color, title }: { rows: BarRow[]; color: string; title: string }) {
  const x = scaleLinear().domain([0, max(rows, (r) => r[1]) ?? 1]).range([0, W - LABEL - 44]);
  return (
    <svg width={W} height={rows.length * ROW} role="img" aria-label={title}>
      {rows.map(([name, n, c]) => (
        <g key={name} transform={`translate(0,${rows.findIndex((r) => r[0] === name) * ROW})`}>
          <text x={LABEL - 6} y={15} textAnchor="end">{name.length > 17 ? name.slice(0, 16) + '…' : name}<title>{name}</title></text>
          <rect x={LABEL} y={4} width={Math.max(2, x(n))} height={14} rx={2} fill={c ?? color} />
          <text x={LABEL + x(n) + 5} y={15} className="n">{n}</text>
        </g>
      ))}
    </svg>
  );
}
