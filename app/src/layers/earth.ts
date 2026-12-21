import type { GeoPath, GeoPermissibleObjects, GeoProjection } from 'd3';
import type { Size } from '../lib';
import type { Feature, FeatureCollection, MultiLineString, MultiPoint, MultiPolygon, Point } from 'geojson';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import index from '../data/earth/index.json';
import landforms from '../data/landforms.json';
import { LANDFORM_START } from '../data/landforms';
import { drawRegionLabels, labelLayout, labelStyle, type LabelItem } from './labels';
import type { Palette, SkinId } from '../skins';
import { underData } from './order';
import { kaOf, mosaicNow, PALEO_STEPS, registerProtocol, tileUrl, warm } from '../paleo';
import { loading } from '../loading';
import { reproject } from '../skins/satellite';
import { fitFlat, type ZoomState } from '../geo';

/** The changing Earth under the Physical features layer (scripts/build_earth.py): a blank skin of sea, land, vegetation and ice for each era.
 *  The modern coast is always loaded; every era is its own small file, fetched when the timeline reaches it. */
interface Slice { from: number; to: number; ka: number; level: number; land: number; ice: number }
type FC = FeatureCollection<MultiPolygon | MultiLineString | MultiPoint, { kind: 'land' | 'ice' | 'veg' | 'lake' | 'wave' | 'flood'; cls?: number }>;

const urls = import.meta.glob('../data/earth/*.json', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const slices = (index as { slices: Slice[] }).slices;
const idxOf = (y: number) => { const i = slices.findIndex((s) => y <= s.to); return i < 0 ? slices.length - 1 : i; };
const IDS = ['earth-sea', 'earth-base', 'earth-land', 'earth-veg', 'earth-flood', 'earth-lake', 'earth-wave', 'earth-coast', 'earth-ice', 'earth-lf'];
// vegetation classes (Beyer et al. 2020 biomes): forest, woodland/savanna, grass/steppe, shrubland, desert, tundra
const VEG = ['#5f9358', '#b2b867', '#c8cf86', '#c6a566', '#e6cf98', '#a99a72'];
const ICE = '#f3f7fb';
// Main landform titles (data/landforms.json, scripts/build_landforms.py): named like the territories of the other layers, placed on the landform
interface LF { n: string; k: 'm' | 'd' | 'f' | 'g' | 't'; lon: number; lat: number; w: number; h: number; area: number }
const lf = (landforms as LF[]).slice().sort((a, b) => b.area - a.area);
const lfLabels = { type: 'FeatureCollection', features: lf.flatMap((l) => { const st = labelStyle(l.n, l.w, l.h, l.lat); return st ? [{ type: 'Feature', properties: { k: l.k, area: l.area, ...st }, geometry: { type: 'Point', coordinates: [l.lon, l.lat] } } as Feature<Point>] : []; }) };
const lfShown = (year: number) => lf.filter((l) => l.k === 'm' || year >= LANDFORM_START);   // fixed (modern) data: mountains always, the rest from the mid-Holocene
const kind = (k: string) => ['==', ['get', 'kind'], k] as never;

const cache = new Map<string, Promise<FC>>();
const get = (name: string) => {
  let p = cache.get(name);
  if (!p) cache.set(name, (p = fetch(urls[`../data/earth/${name}.json`]).then((r) => r.json()).then((fc: FC) => {
    for (const f of fc.features) if (f.geometry.type === 'MultiPoint')   // wave strokes are stored as points
      (f as { geometry: unknown }).geometry = { type: 'MultiLineString', coordinates: f.geometry.coordinates.map(([x, y]) => [[x - 0.9, y], [x - 0.45, y + 0.22], [x, y], [x + 0.45, y + 0.22], [x + 0.9, y]]) };
    return fc;
  })));
  return p;
};
const done = new Map<string, FC>();
let paleoTimer = 0, paleoBusy = false, paleoWant = '';
/** A slightly toned-down photo, the same on the globe (raster paint) and the map (reprojection), so data drawn on top still reads. */
const PALEO_GRADE = { saturation: -0.15, brightness: 0.88 };
let tmp: HTMLCanvasElement | null = null;
let base: FC | null = null;
let warmed = false;
const PALEO_START = -18050;   // the Physical features timeline's start year (layers/physicalFeatures.ts)

/** The drawn (Parchment) earth's first era: the loading screen lists it until the era file is in. */
const eraLoading = (ready: boolean) => {
  if (ready) { loading.done('era', 'coast'); loading.done('era', 'ice'); return; }
  loading.show('era', [['coast', 'Adding sea level and coastlines'], ['ice', 'Adding ice sheets and vegetation']]);
};

export const earth = {
  /** set by the flat map: redraw when a new era arrives */
  onReady: null as (() => void) | null,
  load: () => {
    if (!warmed) { warmed = true; setTimeout(() => warm([PALEO_START, 2024]), 1500); }   // Paleo Earth's data, decoded in its workers before it is switched on
    return get('base').then((b) => { base = b; });
  },

  /** Fetches the era for a year (and its neighbours, so scrubbing stays smooth). */
  ensure(year: number) {
    const i = idxOf(year);
    for (const j of [i, i - 1, i + 1]) {
      if (j < 0 || j >= slices.length || done.has(`s${j}`)) continue;
      get(`s${j}`).then((fc) => { done.set(`s${j}`, fc); if (j === i) earth.onReady?.(); });
    }
    for (const k of [...cache.keys()]) if (k !== 'base' && Math.abs(+k.slice(1) - i) > 3) { cache.delete(k); done.delete(k); }   // keep only the neighbourhood in memory
  },

  addToGlobe(map: MapLibreMap) {
    if (!base || map.getSource('earth')) return;
    const empty: FC = { type: 'FeatureCollection', features: [] };
    map.addSource('earth-base', { type: 'geojson', data: base });
    map.addSource('earth', { type: 'geojson', data: empty });
    // under the data layers, above the basemap
    const before = underData(map);
    const hide = { visibility: 'none' } as const;
    const add = (l: object) => map.addLayer({ layout: hide, ...l } as never, before);
    // blank skin: an opaque sea, then the era's land, vegetation and ice (no outlines: an outline would also trace the old coast inland); the basemap underneath stays hidden
    add({ id: 'earth-sea', type: 'background', paint: { 'background-color': '#b3c7bb' } });
    add({ id: 'earth-base', type: 'fill', source: 'earth-base', filter: kind('land'), paint: { 'fill-color': '#e9d9b2' } });   // today's land, shared by every era
    add({ id: 'earth-land', type: 'fill', source: 'earth', filter: kind('land'), paint: { 'fill-color': '#e9d9b2' } });
    add({ id: 'earth-veg', type: 'fill', source: 'earth', filter: kind('veg'), paint: { 'fill-opacity': 1, 'fill-color': ['match', ['get', 'cls'], 1, VEG[0], 2, VEG[1], 3, VEG[2], 4, VEG[3], 5, VEG[4], VEG[5]] } });
    add({ id: 'earth-flood', type: 'fill', source: 'earth', filter: kind('flood'), paint: { 'fill-color': '#b3c7bb' } });   // today's land this era's sea covers
    add({ id: 'earth-lake', type: 'fill', source: 'earth-base', filter: kind('lake'), paint: { 'fill-color': '#b3c7bb' } });   // today's lakes stay water (under the ice)
    add({ id: 'earth-wave', type: 'line', source: 'earth', filter: kind('wave'), paint: { 'line-color': '#6f8f86', 'line-width': 0.9, 'line-opacity': 0.6 } });
    add({ id: 'earth-coast', type: 'line', source: 'earth-base', paint: { 'line-color': '#4b3219', 'line-width': 0.8, 'line-opacity': 0.7 } });   // today's coast and lakes as reference lines
    add({ id: 'earth-ice', type: 'fill', source: 'earth', filter: kind('ice'), paint: { 'fill-color': ICE, 'fill-opacity': 1 } });
    // realistic skin (Satellite): the whole era's Earth as raster tiles composed in the browser (paleo/)
    registerProtocol();
    map.addSource('paleo', { type: 'raster', tiles: [tileUrl(0)], tileSize: 256, maxzoom: 12, attribution: 'Paleo Earth: NASA Blue Marble, ETOPO 2022, Spratt & Lisiecki 2016, ICE-6G_C, Beyer et al. 2020' });
    map.addLayer({ id: 'paleo', type: 'raster', source: 'paleo', layout: hide, paint: { 'raster-fade-duration': 0, 'raster-saturation': PALEO_GRADE.saturation, 'raster-brightness-max': PALEO_GRADE.brightness } } as never, before);
    map.addSource('earth-lf', { type: 'geojson', data: lfLabels as never });
    map.addLayer({ id: 'earth-lf', type: 'symbol', source: 'earth-lf', layout: { ...hide, ...labelLayout() }, paint: { 'text-color': '#000', 'text-halo-width': 0 } } as never, before);
  },

  setGlobe(map: MapLibreMap, s: { on: boolean; palette: Palette; year: number; skin: SkinId }) {
    if (!map.getLayer('earth-sea')) return;
    const real = s.skin === 'satellite';
    for (const id of IDS) map.setLayoutProperty(id, 'visibility', s.on && (!real || id === 'earth-lf') ? 'visible' : 'none');
    map.setLayoutProperty('paleo', 'visibility', s.on && real ? 'visible' : 'none');
    if (s.on && real) {   // new year: point the tiles at it (debounced while the timeline is scrubbed)
      const url = tileUrl(kaOf(s.year)), src = map.getSource('paleo') as unknown as { setTiles(t: string[]): void; _url?: string };
      loading.show('paleo', PALEO_STEPS, 20000);
      // one year's tiles at a time: while they draw, a newer year only waits (the timeline playing would otherwise pile up work)
      paleoWant = url;
      const next = () => {
        if (src._url === paleoWant) { paleoBusy = false; return; }
        paleoBusy = true;
        src._url = paleoWant; src.setTiles([paleoWant]);
        const guard = window.setTimeout(() => { map.off('sourcedata', loaded); paleoBusy = false; next(); }, 4000);   // never wait forever (e.g. hidden layer)
        const loaded = (e: { sourceId?: string }) => {
          if (e.sourceId !== 'paleo' || !map.isSourceLoaded('paleo')) return;
          map.off('sourcedata', loaded); clearTimeout(guard);
          loading.done('paleo', 'light');
          paleoTimer = window.setTimeout(next, 60);
        };
        map.on('sourcedata', loaded);
      };
      clearTimeout(paleoTimer);
      if (!paleoBusy) paleoTimer = window.setTimeout(next, src._url ? 120 : 0);
      map.setFilter('earth-lf', (s.year >= LANDFORM_START ? null : ['==', ['get', 'k'], 'm']) as never);
      map.setPaintProperty('earth-lf', 'text-color', s.palette.text);
      return;
    }
    if (!s.on) return;
    const i = idxOf(s.year), fc = done.get(`s${i}`);
    if (!fc) eraLoading(false); else if (!loading.isFinished('era')) map.once('idle', () => eraLoading(true));   // ticked once the era is drawn
    earth.ensure(s.year);
    const src = map.getSource('earth') as GeoJSONSource;
    if (fc && (src as unknown as { _era?: number })._era !== i) { src.setData(fc); (src as unknown as { _era?: number })._era = i; }
    else if (!fc) get(`s${i}`).then(() => earth.setGlobe(map, { ...s, on: map.getLayoutProperty('earth-sea', 'visibility') === 'visible' }));
    map.setPaintProperty('earth-sea', 'background-color', s.palette.sea);
    for (const id of ['earth-base', 'earth-land']) map.setPaintProperty(id, 'fill-color', s.palette.land);
    for (const id of ['earth-lake', 'earth-flood']) map.setPaintProperty(id, 'fill-color', s.palette.sea);
    map.setPaintProperty('earth-coast', 'line-color', s.palette.ink);
    map.setFilter('earth-lf', (s.year >= LANDFORM_START ? null : ['==', ['get', 'k'], 'm']) as never);
    map.setPaintProperty('earth-lf', 'text-color', s.palette.text);
  },

  drawFlat(ctx: CanvasRenderingContext2D, path: GeoPath<unknown, GeoPermissibleObjects>, p: Palette, year: number, projection: GeoProjection, size: Size, boxes: number[][], titles: boolean,
    real?: { zoom: ZoomState; fast: boolean; redraw(): void }) {
    if (real && titles) {   // Satellite: the realistic era Earth, reprojected from a Mercator mosaic (a finer one once zoomed in)
      loading.show('paleo', PALEO_STEPS, 20000);
      const zt = real.zoom, m = mosaicNow(kaOf(year), zt.k > 2.5 ? 4 : 3, real.redraw);
      if (m) {
        loading.done('paleo', 'light');
        const img = reproject(m, size, fitFlat(size) * zt.k, (size.w / 2) * zt.k + zt.x, (size.h / 2) * zt.k + zt.y, real.fast ? 3 : 1, 1 + PALEO_GRADE.saturation, PALEO_GRADE.brightness);
        const t = (tmp ??= document.createElement('canvas'));
        t.width = img.w; t.height = img.h;
        t.getContext('2d')!.putImageData(new ImageData(img.data, img.w, img.h), 0, 0);
        ctx.drawImage(t, 0, 0, size.w, size.h);
        drawRegionLabels(ctx, lfShown(year).map((l): LabelItem => ({ name: l.n, lon: l.lon, lat: l.lat, w: l.w, h: l.h })), projection, size, p, boxes);
        return;
      }
    }
    earth.ensure(year);
    const fc = done.get(`s${idxOf(year)}`);
    eraLoading(!!fc);
    const paint = (fs: FC['features'], fill: string, alpha: number) => {
      for (const f of fs) {
        ctx.beginPath(); path(f);
        ctx.globalAlpha = alpha; ctx.fillStyle = fill; ctx.fill();
      }
      ctx.globalAlpha = 1;
    };
    const of = (k: string) => fc?.features.filter((f) => f.properties.kind === k) ?? [];
    const bk = (k: string) => base?.features.filter((f) => f.properties.kind === k) ?? [];
    paint(bk('land'), p.land, 1);
    paint(of('land'), p.land, 1);
    for (let c = 1; c <= 6; c++) paint(of('veg').filter((f) => f.properties.cls === c), VEG[c - 1], 1);
    paint(of('flood'), p.sea, 1);
    paint(bk('lake'), p.sea, 1);
    ctx.strokeStyle = '#6f8f86'; ctx.lineWidth = 0.9; ctx.globalAlpha = 0.6;
    for (const f of of('wave')) { ctx.beginPath(); path(f); ctx.stroke(); }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = p.ink; ctx.lineWidth = 0.8; ctx.globalAlpha = 0.7;
    for (const f of base?.features ?? []) { ctx.beginPath(); path(f); ctx.stroke(); }
    ctx.globalAlpha = 1;
    paint(of('ice'), ICE, 1);   // ice over the reference lines
    if (titles) drawRegionLabels(ctx, lfShown(year).map((l): LabelItem => ({ name: l.n, lon: l.lon, lat: l.lat, w: l.w, h: l.h })), projection, size, p, boxes);
  },

  /** Sea level (m below today), ice and exposed land (million km²) for the year. */
  summary: (year: number) => slices[idxOf(year)],
};
