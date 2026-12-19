import type { GeoProjection } from 'd3';
import type { Size } from '../lib';
import type { Palette } from '../skins';

/** Territory titles, kept simple: bold CAPITALS in the skin's text colour (no outline), broken into 1-4 lines so the block
 *  fits inside its territory as large as possible, never bigger than MAX_PX, shown until barely legible (MIN_PX). */
const CAP_EM = 0.74; // average width of a bold capital incl. 0.06em letter spacing
const LINE = 1.1; // line height, em
const MIN_PX = 5, MAX_PX = 26; // legibility floor and size cap (screen px)
const RAD = Math.PI / 180;

/** Split a name into L balanced lines ("OLD KINGDOM / OF NORWAY"). */
export function splitLines(name: string, L: number): string[] {
  const words = name.split(/\s+/);
  if (L <= 1 || words.length < L) return [name];
  let best = [name], bestMax = Infinity;
  const rec = (start: number, left: number, acc: string[]) => {
    if (left === 1) {
      const lines = [...acc, words.slice(start).join(' ')], m = Math.max(...lines.map((l) => l.length));
      if (m < bestMax) { bestMax = m; best = lines; }
      return;
    }
    for (let i = start + 1; i <= words.length - left + 1; i++) rec(i, left - 1, [...acc, words.slice(start, i).join(' ')]);
  };
  rec(0, L, []);
  return best;
}

/** The line count (1-4) whose block fits the W x H box with the biggest letters. `natural(line)` = line width in em. */
export function fitLines(name: string, W: number, H: number, natural: (line: string) => number) {
  let best: { lines: string[]; px: number; nat: number } | null = null;
  for (let L = 1; L <= Math.min(4, name.split(/\s+/).length); L++) {
    const lines = splitLines(name, L), nat = Math.max(...lines.map(natural));
    const px = Math.min((0.92 * W) / nat, (0.8 * H) / (L * LINE));
    if (!best || px > best.px * 1.2) best = { lines, px, nat }; // an extra line must buy clearly bigger letters
  }
  return best!;
}

/** Globe labels from the territory's widest chord (w, h in degrees): text with line breaks and size at zoom 0 (s0, px). */
export function labelStyle(name: string, w: number, h: number, lat: number) {
  const W0 = (w * 512) / 360, H0 = (h * 512) / 360 / Math.cos(Math.min(Math.abs(lat), 80) * RAD);
  const f = fitLines(name.toUpperCase(), W0, H0, (l) => l.length * CAP_EM);
  return f.px > 0 && Math.log2(MIN_PX / f.px) <= 12 ? { text: f.lines.join('\n'), s0: f.px } : null; // null: never legible
}

export function darken(hex: string, f = 0.55) {
  const n = parseInt(hex.slice(1), 16);
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((c) => Math.round(c * f).toString(16).padStart(2, '0')).join('');
}

/** MapLibre symbol layout. Size = min(MAX_PX, s0 * 2^zoom): the title grows with its territory until the cap, and is hidden
 *  below MIN_PX. Overlapping titles are dropped, biggest territory first (symbol-sort-key), and they block the basemap's own names. */
export const labelLayout = () => {
  const size = (z: number) => ['min', MAX_PX, ['*', ['get', 's0'], 2 ** z]];
  return {
    'text-field': ['get', 'text'], 'text-transform': 'uppercase', 'text-font': ['Noto Sans Bold'],
    'text-letter-spacing': 0.06, 'text-max-width': 60, 'text-padding': 2, 'text-line-height': LINE,
    'text-pitch-alignment': 'map', 'text-rotation-alignment': 'map',
    'text-allow-overlap': false, 'text-ignore-placement': false,
    'text-size': ['interpolate', ['exponential', 2], ['zoom'],
      ...Array.from({ length: 13 }, (_, z) => [z, ['case', ['>=', size(z), MIN_PX], size(z), 0]]).flat()],
    'symbol-sort-key': ['*', ['get', 'area'], -1],
  } as unknown as Record<string, never>;
};

export interface LabelItem { name: string; lon: number; lat: number; w: number; h: number }
const FONT = (px: number) => `700 ${px.toFixed(1)}px system-ui, 'Segoe UI', Roboto, Arial, sans-serif`;
const em = new Map<string, number>();

/** Canvas version of the same rule, fitted to the territory's projected box. Items: biggest first (smaller ones end up on top). */
export function drawRegionLabels(ctx: CanvasRenderingContext2D, items: LabelItem[], proj: GeoProjection, size: Size, p: Palette, boxes: number[][]) {
  const natural = (line: string) => {
    let v = em.get(line);
    if (v === undefined) { ctx.font = FONT(100); v = ctx.measureText(line).width / 100 + 0.06 * line.length; em.set(line, v); }
    return v;
  };
  ctx.save(); ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.fillStyle = p.text;
  const placed: number[][] = [], seen = new Set<string>();
  for (const it of items) {
    if (seen.has(it.name)) continue;   // one title per polity, even when several of its borders are live
    const c = proj([it.lon, it.lat]);
    if (!c || c[0] < -60 || c[0] > size.w + 60 || c[1] < -30 || c[1] > size.h + 30) continue;
    const a = proj([it.lon - it.w / 2, it.lat]), b = proj([it.lon + it.w / 2, it.lat]);
    const t = proj([it.lon, it.lat + it.h / 2]), u = proj([it.lon, it.lat - it.h / 2]);
    if (!a || !b || !t || !u) continue;
    const wpx = Math.abs(b[0] - a[0]), hpx = Math.abs(u[1] - t[1]);
    if (wpx < 10) continue;
    const f = fitLines(it.name.toUpperCase(), wpx, hpx, natural), px = Math.min(f.px, MAX_PX);
    if (px < MIN_PX) continue;
    const lineH = px * LINE, h = lineH * f.lines.length, w = px * f.nat;
    const box = [c[0] - w / 2 - 2, c[1] - h / 2, c[0] + w / 2 + 2, c[1] + h / 2];
    if (placed.some((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1])) continue;   // collides with a bigger territory's title
    seen.add(it.name); placed.push(box); boxes.push(box); // basemap names step aside
    ctx.font = FONT(px);
    if ('letterSpacing' in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = `${(0.06 * px).toFixed(2)}px`;
    f.lines.forEach((line, i) => ctx.fillText(line, c[0], c[1] + (i - (f.lines.length - 1) / 2) * lineH));
  }
  ctx.restore();
}
