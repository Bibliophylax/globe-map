import type { GeoPermissibleObjects } from 'd3';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import type { LayerSpecification, Map as MapLibreMap } from 'maplibre-gl';
import dataUrl from '../data/decor.json?url';
import { underBorders, underData } from '../layers/order';
import type { Palette, Skin } from './types';

/** Parchment skin: the hand-drawn look (scripts/build_decor.py): softened Natural Earth land and lakes, brown mountain hats and wave strokes, over the vector
 *  basemap (so no streets or towns ever show). Mountains are peaks sized by altitude, joined when neighbouring (^ to ^^^^,
 *  non-linear in altitude); the lattice gets finer as you zoom in. */
type V = [lon: number, lat: number, altitudes: string];   // first peak of a row of neighbouring peaks, one altitude digit 0-9 each
interface Decor { land: number[][][][]; lakes: number[][][][]; a: V[]; b: V[]; c: V[]; d: V[]; waves: [number, number][] }
const BROWN = '#6b4a2a';
const TIERS = { a: { cell: 5, z: [-99, 1] }, b: { cell: 2.5, z: [1, 2] }, c: { cell: 1.333, z: [2, 3] }, d: { cell: 0.667, z: [3, 24] } } as const;
type Tier = keyof typeof TIERS;
const NAMES = Object.keys(TIERS) as Tier[];
let data: Decor | null = null;
let loading: Promise<void> | null = null;
const hats = {} as Record<Tier, number[][][]>;

const fc = (features: Feature[]): FeatureCollection => ({ type: 'FeatureCollection', features });
const mp = (coordinates: number[][][][]): Feature => ({ type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates } });
const ls = (coordinates: number[][]): Feature => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } });
const waveLine = ([x, y]: [number, number]) => [[x - 0.9, y], [x - 0.45, y + 0.22], [x, y], [x + 0.45, y + 0.22], [x + 0.9, y]];
const rand = (a: number, b: number, c: number) => { const v = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return v - Math.floor(v); };

/** A row of neighbouring peaks as hats joined end to end (^^^: one peak's foot is the next one's foot); each hat's size follows its altitude.
 *  Hats stay small (at most a third of a lattice cell, about 5 px wide at the end of their zoom range) and the row is centred on its cells. */
function chain(x: number, y: number, alts: string, cell: number): number[][][] {
  const ws = [...alts].map((ch) => cell * (0.14 + 0.2 * (+ch / 9)));
  let cx = x - cell / 2 + (alts.length * cell - ws.reduce((a, b) => a + b, 0)) / 2;
  const pts: number[][] = [[cx, y]];
  ws.forEach((w, i) => {
    const h = w * 0.9 * (0.85 + 0.15 * rand(x, y, i));
    pts.push([cx + w / 2, y + h], [cx + w, y]); cx += w;
  });
  return [pts];
}

const tiled = new WeakSet<MapLibreMap>();
const faded = new WeakSet<MapLibreMap>();
const FADE: Record<string, [key: string, opacity: number]> = {};
const SPHERE: GeoPermissibleObjects = { type: 'Sphere' };

const PALETTE: Palette = { sea: '#a2b5a9', land: '#d6c69f', ink: '#4b3219', border: '#8a6a3f', graticule: 'rgba(75,50,25,.16)', text: '#000000', halo: 'rgba(214,198,159,.92)', seaLabel: '#4f6f67' };
const zoomInterp = (...stops: number[]) => ['interpolate', ['linear'], ['zoom'], ...stops] as never;

/** Vector fallback from the OpenFreeMap tiles, shown until the hand-drawn land is loaded. */
const baseLayers = [
  { id: 'land', type: 'background', paint: { 'background-color': PALETTE.land } },
  { id: 'ice', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'ice'], paint: { 'fill-color': '#f5edd8' } },
  { id: 'woods', type: 'fill', source: 'omt', 'source-layer': 'landcover', minzoom: 4, filter: ['==', ['get', 'class'], 'wood'], paint: { 'fill-color': '#d6c78d', 'fill-opacity': 0.45 } },
  { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': PALETTE.sea } },
  { id: 'rivers', type: 'line', source: 'omt', 'source-layer': 'waterway', minzoom: 4, paint: { 'line-color': '#86a094', 'line-width': zoomInterp(4, 0.4, 10, 1.6) } },
  { id: 'coast', type: 'line', source: 'omt', 'source-layer': 'water', paint: { 'line-color': PALETTE.ink, 'line-opacity': 0.85, 'line-width': zoomInterp(0, 0.5, 6, 1, 12, 1.7) } },
] as LayerSpecification[];

export const parchment: Skin = {
  id: 'parchment',
  label: 'Parchment',
  attribution: 'Land: Natural Earth',
  palette: PALETTE,
  flatOutlines: false,
  dim: { sea: '#84998f', land: '#bfb08a' },
  style: { sources: {}, layers: baseLayers },
  load: () => (loading ??= fetch(dataUrl, { priority: 'high' } as RequestInit).then((r) => r.json()).then((d: Decor) => {
    data = d;
    for (const t of NAMES) hats[t] = d[t].flatMap(([x, y, al]) => chain(x, y, al, TIERS[t].cell));
  })),

  addToGlobe(map: MapLibreMap, onReady: () => void) {
    if (!data || map.getSource('parch-land')) return;
    const check = () => { if (!tiled.has(map) && map.isSourceLoaded('parch-land')) { tiled.add(map); map.off('sourcedata', check); onReady(); } };   // the parchment sea waits for its land tiles: no blue, empty map in between
    map.on('sourcedata', check); map.once('idle', check);
    map.addSource('parch-land', { type: 'geojson', data: fc([mp(data.land)]) });
    map.addSource('parch-lakes', { type: 'geojson', data: fc([mp(data.lakes)]) });
    const ring = (lat: number) => ls(Array.from({ length: 73 }, (_, i) => [-180 + i * 5, lat]));   // the circle where the map tiles end at each pole, kept as a drawn line
    map.addSource('parch-poles', { type: 'geojson', data: fc([ring(85.05), ring(-85.05)]) });
    map.addSource('parch-waves', { type: 'geojson', data: fc(data.waves.map((w) => ls(waveLine(w)))) });
    for (const t of NAMES) map.addSource(`parch-${t}`, { type: 'geojson', data: fc(hats[t].map(ls)) });
    const hide = { visibility: 'none' } as const, P = '#000';
    const baseBefore = underBorders(map);   // land and sea under the modern borders (and under the era earth)
    const topBefore = map.getLayer('earth-ice') ? 'earth-ice' : underData(map);
    const add = (l: { id: string; type: string; paint: Record<string, unknown>; [k: string]: unknown }, before = baseBefore) => {
      const key = `${l.type === 'background' ? 'background' : l.type}-opacity`;
      FADE[l.id] = [key, (l.paint[key] as number | undefined) ?? 1];
      map.addLayer({ layout: hide, ...l, paint: { ...l.paint, [key]: 0, [`${key}-transition`]: { duration: 500, delay: 0 } } } as never, before);
    };
    add({ id: 'parch-sea', type: 'background', paint: { 'background-color': P } });
    add({ id: 'parch-land', type: 'fill', source: 'parch-land', paint: { 'fill-color': P } });
    add({ id: 'parch-lake', type: 'fill', source: 'parch-lakes', paint: { 'fill-color': P } });
    add({ id: 'parch-lake-line', type: 'line', source: 'parch-lakes', paint: { 'line-color': P, 'line-width': 0.7, 'line-opacity': 0.7 } });
    add({ id: 'parch-coast', type: 'line', source: 'parch-land', paint: { 'line-color': P, 'line-width': ['interpolate', ['linear'], ['zoom'], 0, 0.9, 6, 1.6], 'line-opacity': 0.9 } });
    add({ id: 'parch-pole', type: 'line', source: 'parch-poles', paint: { 'line-color': P, 'line-width': ['interpolate', ['linear'], ['zoom'], 0, 0.9, 6, 1.6], 'line-opacity': 0.85 } });
    add({ id: 'parch-wave', type: 'line', source: 'parch-waves', paint: { 'line-color': '#6f8f86', 'line-width': 0.9, 'line-opacity': 0.6 } }, topBefore);
    for (const t of NAMES) add({ id: `parch-hat-${t}`, type: 'line', source: `parch-${t}`, minzoom: Math.max(0, TIERS[t].z[0]), maxzoom: TIERS[t].z[1], layout: { ...hide, 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': BROWN, 'line-width': ['interpolate', ['linear'], ['zoom'], 0, 0.8, 6, 1.5], 'line-opacity': 0.9 } }, topBefore);
  },

  /** The modern coast is shown unless a layer draws its own earth (timed), whose land and coasts come from the era data; the hats stay. */
  setGlobe(map, { on, timed, palette: p }) {
    map.setPaintProperty('parchment-land', 'background-color', p.land);
    map.setPaintProperty('parchment-water', 'fill-color', p.sea);
    if (!map.getLayer('parch-sea')) return;
    const skin = on, sea = !timed;
    const vis = (ids: string[], v: boolean) => ids.forEach((id) => map.setLayoutProperty(id, 'visibility', v ? 'visible' : 'none'));
    vis(['parch-sea', 'parch-land', 'parch-lake', 'parch-lake-line', 'parch-coast', 'parch-pole', 'parch-wave'], skin && sea && tiled.has(map));
    vis(NAMES.map((t) => `parch-hat-${t}`), skin);
    if (skin && tiled.has(map) && !faded.has(map)) { faded.add(map); for (const [id, [key, v]] of Object.entries(FADE)) map.setPaintProperty(id, key as "fill-opacity", v); }   // fade in over the vector fallback
    if (!(skin && sea && tiled.has(map))) return;
    map.setPaintProperty('parch-sea', 'background-color', p.sea);
    map.setPaintProperty('parch-land', 'fill-color', p.land);
    map.setPaintProperty('parch-lake', 'fill-color', p.sea);
    for (const id of ['parch-coast', 'parch-pole', 'parch-lake-line']) map.setPaintProperty(id, 'line-color', p.ink);
  },

  /** Flat map: sea, land, lakes, coast on paper (not on the changing earth). */
  drawFlatBase({ ctx, path, palette: p, timed }) {
    if (!data || timed) return false;
    const land: Geometry = { type: 'MultiPolygon', coordinates: data.land }, lakes: Geometry = { type: 'MultiPolygon', coordinates: data.lakes };
    const fill = (g: GeoPermissibleObjects, color: string) => { ctx.beginPath(); path(g); ctx.fillStyle = color; ctx.fill(); };
    fill(SPHERE, p.sea); fill(land, p.land); fill(lakes, p.sea);
    for (const [g, w] of [[lakes, 0.7], [land, 1.1]] as const) { ctx.beginPath(); path(g); ctx.lineWidth = w; ctx.strokeStyle = p.ink; ctx.globalAlpha = 0.85; ctx.stroke(); ctx.globalAlpha = 1; }
    return true;
  },

  /** Flat map: waves and mountain hats (hats also on the changing earth). */
  drawFlatTop({ ctx, path, projection, settled, timed }) {
    if (!data || !settled) return;
    const sea = !timed;
    const a = projection([0, 0]), b = projection([1, 0]);
    const z = a && b ? Math.log2(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.42) : 0;      // MapLibre-equivalent zoom (1.42 px/deg at zoom 0)
    const line = (g: Geometry, color: string, w: number, alpha: number) => {
      ctx.beginPath(); path(g); Object.assign(ctx, { strokeStyle: color, lineWidth: w, globalAlpha: alpha, lineCap: 'round', lineJoin: 'round' }); ctx.stroke(); ctx.globalAlpha = 1;
    };
    if (sea) line({ type: 'MultiLineString', coordinates: data.waves.map(waveLine) }, '#6f8f86', 0.9, 0.6);
    const t = NAMES.find((t) => z >= TIERS[t].z[0] && z < TIERS[t].z[1]);
    if (t) line({ type: 'MultiLineString', coordinates: hats[t] }, BROWN, Math.min(0.8 + z * 0.12, 1.5), 0.9);
  },
};
