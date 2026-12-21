import { geoEqualEarthRaw } from 'd3';
import type { LayerSpecification } from 'maplibre-gl';
import { fitFlat } from '../geo';
import { C, type Size } from '../lib';
import type { Palette, Skin } from './types';

/** Satellite skin: Esri World Imagery as raster tiles on the globe, and the same tiles reprojected into Equal Earth so the world map wears it too. */
export interface Mosaic { z: number; size: number; data: Uint8ClampedArray }

const TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const tileUrl = (z: number, x: number, y: number) => TILES.replace('{z}', String(z)).replace('{y}', String(y)).replace('{x}', String(x));
const cache = new Map<number, Promise<Mosaic>>();
/** Today's Earth from this site (NASA Blue Marble, scripts/build_paleo_textures.py): shown at once, under the Esri imagery while it loads. */
const TODAY = `${location.origin}${import.meta.env.BASE_URL}paleo/today`;

function loadToday(): Promise<Mosaic> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = img.width;
      const g = cv.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(img, 0, 0);
      resolve({ z: 3, size: img.width, data: g.getImageData(0, 0, img.width, img.width).data });
    };
    img.onerror = () => reject(new Error('no world picture'));
    img.src = `${TODAY}/world3.jpg`;
  });
}

/** All tiles of zoom z stitched into one image (z=3: 2048 px, ~2 MB of tiles; z=4: 4096 px). */
function loadMosaic(z: number): Promise<Mosaic> {
  if (!cache.has(z)) {
    cache.set(z, (async () => {
      const n = 2 ** z, size = 256 * n;
      const cv = document.createElement('canvas');
      cv.width = cv.height = size;
      const g = cv.getContext('2d', { willReadFrequently: true })!;
      let failed = 0;
      await Promise.all(Array.from({ length: n * n }, (_, i) => new Promise<void>((done) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => (g.drawImage(img, (i % n) * 256, Math.floor(i / n) * 256), done());
        img.onerror = () => (failed++, done());
        img.src = tileUrl(z, i % n, Math.floor(i / n));
      })));
      if (failed) throw new Error(`${failed} imagery tiles missing`);   // a mosaic with holes would replace a complete one
      return { z, size, data: g.getImageData(0, 0, size, size).data };
    })());
  }
  return cache.get(z)!;
}

const invert = geoEqualEarthRaw.invert!;
const HALF_PI = Math.PI / 2, MAX_MERC = 1.4844; // 85.05 deg
const Y_MAX = geoEqualEarthRaw(0, HALF_PI)[1];   // the map's top and bottom edge (the inverse does not reject points beyond the poles)

/** For each output pixel (every `step` px): invert Equal Earth -> lon/lat -> sample the Mercator mosaic bilinearly.
 *  S, tx, ty: pixels per raw unit and translation of the Equal Earth projection on screen. */
export function reproject(m: Mosaic, size: Size, S: number, tx: number, ty: number, step: number, saturation = 1, brightness = 1) {
  const w = Math.ceil(size.w / step), h = Math.ceil(size.h / step), N = m.size, d = m.data;
  const out = new Uint8ClampedArray(w * h * 4);
  const shift = (C.meridian * Math.PI) / 180;
  for (let j = 0; j < h; j++) {
    const Y = (ty - (j + 0.5) * step) / S;
    if (Math.abs(Y) > Y_MAX) continue;
    for (let i = 0; i < w; i++) {
      const [lam0, phi] = invert(((i + 0.5) * step - tx) / S, Y);
      if (!(Math.abs(lam0) <= Math.PI && Math.abs(phi) <= HALF_PI)) continue; // outside the sphere
      const lam = lam0 + shift;
      const u = (lam / (2 * Math.PI) + 0.5) * N - 0.5;
      const s = Math.sin(Math.max(-MAX_MERC, Math.min(MAX_MERC, phi)));
      const v = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * N - 0.5;
      const x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0;
      const xa = ((x0 % N) + N) % N, xb = (xa + 1) % N;
      const ya = Math.max(0, Math.min(N - 1, y0)), yb = Math.min(N - 1, ya + 1);
      const o = (j * w + i) * 4;
      const px = [0, 0, 0];
      for (let c = 0; c < 3; c++) {
        const top = d[(ya * N + xa) * 4 + c] * (1 - fx) + d[(ya * N + xb) * 4 + c] * fx;
        const bot = d[(yb * N + xa) * 4 + c] * (1 - fx) + d[(yb * N + xb) * 4 + c] * fx;
        px[c] = top * (1 - fy) + bot * fy;
      }
      const gray = 0.299 * px[0] + 0.587 * px[1] + 0.114 * px[2]; // same grade as the globe's raster-saturation / -brightness-max
      for (let c = 0; c < 3; c++) out[o + c] = (gray + (px[c] - gray) * saturation) * brightness;
      out[o + 3] = 255;
    }
  }
  return { w, h, data: out };
}

const PALETTE: Palette = { sea: '#0e2a47', land: '#5d7249', ink: 'rgba(255,255,255,.55)', border: 'rgba(255,255,255,.4)', graticule: 'rgba(255,255,255,.1)', text: '#ffffff', halo: 'rgba(6,12,22,.85)', seaLabel: '#9fc4e8' };
/** Imagery grade (the dimmed basemap): the same numbers on the globe (raster paint) and the map (reproject). */
const GRADE = { saturation: -0.5, brightness: 0.62, contrast: 0.12 };
const PALEO_SEA = '#0c233d';   // Paleo Earth's deep sea (paleo/render.ts) as graded on the globe: shown where era tiles are still loading
const mosaics: { today?: Mosaic; lo?: Mosaic; hi?: Mosaic; wantHi?: boolean } = {};
let tmp: HTMLCanvasElement | null = null;
let loading: Promise<void> | null = null;
let onLo: (() => void) | null = null;   // the map waiting for Esri's mosaic to replace the first picture

export const satellite: Skin = {
  id: 'satellite',
  label: 'Satellite',
  attribution: 'Land: Natural Earth · Imagery: Esri',
  palette: PALETTE,
  flatOutlines: true,
  dim: { sea: '#0a1f36', land: '#46563a' },
  style: {
    sources: {
      imagery: { type: 'raster', tileSize: 256, maxzoom: 19, tiles: [TILES], attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' },
      today: { type: 'raster', tileSize: 256, maxzoom: 4, tiles: [`${TODAY}/{z}/{x}/{y}.jpg`], attribution: 'NASA Blue Marble' },
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': PALETTE.sea } },
      { id: 'today', type: 'raster', source: 'today', paint: { 'raster-fade-duration': 0 } },
      { id: 'imagery', type: 'raster', source: 'imagery' },
    ] as LayerSpecification[],
  },
  /** The globe streams its own tiles; the map needs a stitched mosaic first: this site's one-file world picture at once, then Esri's. */
  load: () => (loading ??= Promise.any([
    loadToday().then((m) => { mosaics.today = m; }),
    loadMosaic(3).then((m) => { mosaics.lo = m; onLo?.(); }),
  ]).catch(() => {})),
  addToGlobe: (_map, onReady) => onReady(),
  /** Under Paleo Earth (timed) today's photos are hidden: no download, and no modern land showing through while era tiles load. */
  setGlobe(map, { on, timed, palette: p }) {
    map.setPaintProperty('satellite-bg', 'background-color', timed ? PALEO_SEA : p.sea);
    if (on) for (const id of ['satellite-today', 'satellite-imagery']) map.setLayoutProperty(id, 'visibility', timed ? 'none' : 'visible');
    for (const id of ['satellite-today', 'satellite-imagery']) {
      map.setPaintProperty(id, 'raster-saturation', GRADE.saturation);
      map.setPaintProperty(id, 'raster-brightness-max', GRADE.brightness);
      map.setPaintProperty(id, 'raster-contrast', GRADE.contrast);
    }
  },
  /** Imagery reprojected pixel by pixel; while morphing (or before the mosaic arrives) the generic vector colours stand in. */
  drawFlatBase({ ctx, size, zoom: zt, settled, fast, timed, redraw }) {
    if (timed) return false;
    if (zt.k > 2.5 && !mosaics.wantHi) {
      mosaics.wantHi = true;
      loadMosaic(4).then((hi) => { mosaics.hi = hi; redraw(); }).catch(() => {});
    }
    if (!mosaics.lo) onLo = redraw;
    const m = zt.k > 2.5 && mosaics.hi ? mosaics.hi : mosaics.lo ?? mosaics.today;
    if (!settled || !m) return false;
    const { w, h } = size;
    const img = reproject(m, size, fitFlat(size) * zt.k, (w / 2) * zt.k + zt.x, (h / 2) * zt.k + zt.y, fast ? 3 : 1, 1 + GRADE.saturation, GRADE.brightness);
    const t = (tmp ??= document.createElement('canvas'));
    t.width = img.w; t.height = img.h;
    t.getContext('2d')!.putImageData(new ImageData(img.data, img.w, img.h), 0, 0);
    ctx.drawImage(t, 0, 0, w, h);
    return true;
  },
};
