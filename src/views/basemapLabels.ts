import { geoArea, geoCentroid, type GeoProjection } from 'd3';
import type { World } from '../geo';
import type { Size } from '../lib';
import type { Palette } from '../skins';

const SEAS: [string, number, number][] = [['Pacific Ocean', -150, 5], ['Atlantic Ocean', -35, 10], ['Indian Ocean', 80, -20], ['Arctic Ocean', 0, 84], ['Southern Ocean', 20, -63], ['Mediterranean Sea', 18, 34.5], ['Caribbean Sea', -75, 15]];
const CONTINENTS: [string, number, number][] = [['Africa', 20, 5], ['Europe', 15, 52], ['Asia', 90, 48], ['North America', -102, 46], ['South America', -60, -14], ['Oceania', 135, -25], ['Antarctica', 0, -80]];
let countries: { name: string; c: [number, number]; a: number }[] | null = null;

/** Names like the globe's basemap: seas and continents always; countries only when no data layer is on. */
export function drawBasemapLabels(ctx: CanvasRenderingContext2D, proj: GeoProjection, size: Size, k: number, p: Palette, world: World, countriesToo: boolean, boxes: number[][]) {
  countries ??= world.countries.features
    .map((f) => ({ name: f.properties.name, c: geoCentroid(f) as [number, number], a: geoArea(f) }))
    .sort((a, b) => b.a - a.a);
  const items: [string, [number, number], number, string, number][] = [
    ...SEAS.map(([n, x, y]): [string, [number, number], number, string, number] => [n, [x, y], 12, p.seaLabel, 1]),
    ...CONTINENTS.map(([n, x, y]): [string, [number, number], number, string, number] => [n, [x, y], 19, p.text, 0.6]),
    ...(countriesToo ? countries.filter((c) => c.a * k * k > 0.012).map((c): [string, [number, number], number, string, number] => [c.name, c.c, Math.min(17, 9 + 3 * Math.log10(c.a / 0.002)), p.text, 1]) : []),
  ];
  const scale = 0.85 + 0.17 * Math.log2(k);
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  for (const [name, ll, base, color, alpha] of items) {
    const xy = proj(ll);
    if (!xy || xy[0] < -40 || xy[1] < -20 || xy[0] > size.w + 40 || xy[1] > size.h + 20) continue;
    const px = base * scale;
    ctx.font = `italic ${px.toFixed(1)}px system-ui, 'Segoe UI', sans-serif`;
    const w = ctx.measureText(name).width / 2 + 3, b = [xy[0] - w, xy[1] - px / 2 - 2, xy[0] + w, xy[1] + px / 2 + 2];
    if (boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue;
    boxes.push(b);
    ctx.globalAlpha = alpha; ctx.lineWidth = 3; ctx.strokeStyle = p.halo; ctx.strokeText(name, xy[0], xy[1]);
    ctx.fillStyle = color; ctx.fillText(name, xy[0], xy[1]);
  }
  ctx.restore();
}
