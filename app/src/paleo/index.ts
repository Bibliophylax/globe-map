import * as maplibregl from 'maplibre-gl';
import { loading } from '../loading';
import { kaOf, quantKa } from './render';

/** Paleo Earth on the page: tiles are composed by a pool of Web Workers (paleo/worker.ts, paleo/render.ts), so the globe and the
 *  map stay smooth while they draw. */
export { kaOf, quantKa, seaLevel } from './render';

const T = 256;
type Job = { resolve(d: Uint8ClampedArray): void; reject(e: Error): void };
let pool: Worker[] | null = null;
const jobs = new Map<number, Job>();
let nextId = 1;

function workers(): Worker[] {
  if (pool) return pool;
  const n = Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
  pool = Array.from({ length: n }, () => {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ id: number; buf?: ArrayBuffer; error?: string; stage?: string }>) => {
      if (e.data.stage) return loading.done('paleo', e.data.stage);
      const j = jobs.get(e.data.id);
      if (!j) return;
      jobs.delete(e.data.id);
      if (e.data.buf) j.resolve(new Uint8ClampedArray(e.data.buf)); else j.reject(new Error(e.data.error ?? 'paleo tile failed'));
    };
    return w;
  });
  return pool;
}

/** One tile's RGBA pixels. Tiles from the same stored photo tile go to the same worker, which then has it cached. */
export function tilePixels(ka: number, z: number, x: number, y: number): Promise<Uint8ClampedArray> {
  const ws = workers(), s = Math.max(0, z - 6), k = ((x >> s) * 31 + (y >> s)) % ws.length;
  return new Promise((resolve, reject) => {
    const id = nextId++;
    jobs.set(id, { resolve, reject });
    ws[k].postMessage({ id, ka: quantKa(ka), z, x, y });
  });
}

/** Starts the downloads (index, textures, the year's grids) in every worker before the first tile is asked for. */
/** The loading screen's steps the first time Paleo Earth is shown ('light' is ticked once its first tiles are on screen). */
export const PALEO_STEPS: [string, string][] = [['sea', 'Adding sea level'], ['ice', 'Adding ice sheets'], ['biomes', 'Adding biomes'], ['light', 'Lighting the relief']];
export function warm(years: number[]) {
  const kas = [...new Set(years.map((y) => quantKa(kaOf(y))))];
  for (const w of workers()) w.postMessage({ warm: kas });
}

// ---- MapLibre: paleo://<ka>/{z}/{x}/{y} --------------------------------------------------------------------------------------------
let registered = false;
export function registerProtocol() {
  if (registered) return;
  registered = true;
  maplibregl.addProtocol('paleo', async (params) => {
    const [ka, z, x, y] = params.url.replace('paleo://', '').split('/').map(Number);
    const px = await tilePixels(ka, z, x, y);
    return { data: await createImageBitmap(new ImageData(px as Uint8ClampedArray<ArrayBuffer>, T, T)) };
  });
}
export const tileUrl = (ka: number) => `paleo://${quantKa(ka)}/{z}/{x}/{y}`;

// ---- flat map: one stitched Mercator mosaic per year (the satellite skin's reprojection draws it) ---------------------------------
export interface Mosaic { z: number; size: number; data: Uint8ClampedArray }
const mosaics = new Map<string, Promise<Mosaic>>();
export function mosaic(ka: number, z: number): Promise<Mosaic> {
  const key = `${quantKa(ka)}/${z}`;
  if (!mosaics.has(key)) {
    if (mosaics.size > 3) mosaics.delete(mosaics.keys().next().value!);
    mosaics.set(key, (async () => {
      const n = 2 ** z, size = T * n, data = new Uint8ClampedArray(size * size * 4);
      await Promise.all(Array.from({ length: n * n }, async (_, i) => {
        const tx = i % n, ty = Math.floor(i / n), px = await tilePixels(ka, z, tx, ty);
        for (let r = 0; r < T; r++) data.set(px.subarray(r * T * 4, (r + 1) * T * 4), ((ty * T + r) * size + tx * T) * 4);
      }));
      return { z, size, data };
    })());
  }
  return mosaics.get(key)!;
}
/** The newest finished mosaic for a year, if any (so the map can draw while the next one builds). */
const ready = new Map<string, Mosaic>();
export function mosaicNow(ka: number, z: number, onReady: () => void): Mosaic | null {
  const key = `${quantKa(ka)}/${z}`;
  const m = ready.get(key);
  if (m) return m;
  mosaic(ka, z).then((mm) => { ready.set(key, mm); if (ready.size > 4) ready.delete(ready.keys().next().value!); onReady(); }).catch(() => {});
  return [...ready.values()].pop() ?? null;
}
