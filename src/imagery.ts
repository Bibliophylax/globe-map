import { geoEqualEarthRaw } from 'd3';
import { C, type Size } from './lib';

/** Esri World Imagery (Web Mercator tiles) reprojected into Equal Earth, so the world map can wear the satellite skin too. */
export interface Mosaic { z: number; size: number; data: Uint8ClampedArray }

const tileUrl = (z: number, x: number, y: number) =>
  `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
const cache = new Map<number, Promise<Mosaic>>();

/** All tiles of zoom z stitched into one image (z=3: 2048 px, ~2 MB of tiles; z=4: 4096 px). */
export function loadMosaic(z: number): Promise<Mosaic> {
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

/** For each output pixel (every `step` px): invert Equal Earth -> lon/lat -> sample the Mercator mosaic bilinearly.
 *  S, tx, ty: pixels per raw unit and translation of the Equal Earth projection on screen. */
export function reproject(m: Mosaic, size: Size, S: number, tx: number, ty: number, step: number, saturation = 1, brightness = 1) {
  const w = Math.ceil(size.w / step), h = Math.ceil(size.h / step), N = m.size, d = m.data;
  const out = new Uint8ClampedArray(w * h * 4);
  const shift = (C.meridian * Math.PI) / 180;
  for (let j = 0; j < h; j++) {
    const Y = (ty - (j + 0.5) * step) / S;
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
