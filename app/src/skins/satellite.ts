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

/** All tiles of zoom z stitched into one image (z=3: 2048 px, ~2 MB of tiles; z=4: 4096 px). */
function loadMosaic(z: number): Promise<Mosaic> {
  if (!cache.has(z)) {
    cache.set(z, (async () => {
      const n = 2 ** z, size = 256 * n;
      const cv = document.createElement('canvas');
      cv.width = cv.height = size;
      const g = cv.getContext('2d', { willReadFrequently: true })!;
      await Promise.all(Array.from({ length: n * n }, (_, i) => new Promise<void>((done) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => (g.drawImage(img, (i % n) * 256, Math.floor(i / n) * 256), done());
        img.onerror = () => done();
        img.src = tileUrl(z, i % n, Math.floor(i / n));
      })));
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
const mosaics: { lo?: Mosaic; hi?: Mosaic; wantHi?: boolean } = {};
let tmp: HTMLCanvasElement | null = null;
let loading: Promise<void> | null = null;

export const satellite: Skin = {
  id: 'satellite',
  label: 'Satellite',
  attribution: 'Land: Natural Earth · Imagery: Esri',
  palette: PALETTE,
  flatOutlines: true,
  dim: { sea: '#0a1f36', land: '#46563a' },
  style: {
    sources: { imagery: { type: 'raster', tileSize: 256, maxzoom: 19, tiles: [TILES], attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' } },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': PALETTE.sea } },
      { id: 'imagery', type: 'raster', source: 'imagery' },
    ] as LayerSpecification[],
  },
  /** The globe streams its own tiles; the map needs one stitched mosaic first. */
  load: () => (loading ??= loadMosaic(3).then((m) => { mosaics.lo = m; }).catch(() => {})),
  addToGlobe: (_map, onReady) => onReady(),
  setGlobe(map, { palette: p }) {
    map.setPaintProperty('satellite-bg', 'background-color', p.sea);
    map.setPaintProperty('satellite-imagery', 'raster-saturation', GRADE.saturation);
    map.setPaintProperty('satellite-imagery', 'raster-brightness-max', GRADE.brightness);
    map.setPaintProperty('satellite-imagery', 'raster-contrast', GRADE.contrast);
  },
  /** Imagery reprojected pixel by pixel; while morphing (or before the mosaic arrives) the generic vector colours stand in. */
  drawFlatBase({ ctx, size, zoom: zt, settled, fast, timed, redraw }) {
    if (timed) return false;
    if (zt.k > 2.5 && !mosaics.wantHi) {
      mosaics.wantHi = true;
      loadMosaic(4).then((hi) => { mosaics.hi = hi; redraw(); }).catch(() => {});
    }
    const m = zt.k > 2.5 && mosaics.hi ? mosaics.hi : mosaics.lo;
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
