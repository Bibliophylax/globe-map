import * as maplibregl from 'maplibre-gl';

/** Paleo Earth: a realistic Earth for any year of the last 120,000 years, composed tile by tile in the browser from
 *  - today's satellite photo (NASA Blue Marble; today's sea already replaced by shaded sea floor) and a detailed elevation band,
 *  - the sea level of that year (Spratt & Lisiecki 2016), plus the ICE-6G land uplift/sinking pattern for the last 26 ka,
 *  - the ice sheets (ICE-6G to 26 ka, Beyer et al. 2020 before) and the vegetation (Beyer et al. 2020 biomes, 0.5 deg).
 *  Where the vegetation differed from today, the land is drawn with real satellite texture of the same biome, borrowed from the
 *  nearest present-day region where it grows (paleo/tex, scripts/build_paleo_textures.py), with wavy natural edges and the
 *  photo's own relief shading kept on top. So the coarse data never shows as pixel blocks.
 *  Data: scripts/build_paleo.py and scripts/build_paleo_textures.py -> public/paleo/. */

interface Index { sea: [number, number][]; ice6g: number[]; biome: number[]; elev: [number, number]; zmax: number }
interface Field { w: number; h: number; d: Uint8ClampedArray }
/** Everything a tile needs for one year, on the 0.5 deg grid: land offset (m), ice (0-1), the biome of the two eras around it
 *  (blended by t) and today's biome. */
interface YearGrid { ka: number; offset: Float32Array; ice: Float32Array; ca: Uint8Array; cb: Uint8Array; t: number; now: Uint8Array }
interface Atlas { size: number; cols: number; analogs: Record<string, [number, number, number][]>; fallback: Record<string, number> }
/** One texture window per analog region, with its mip levels (level L: size >> L, RGB). */
interface Tex { atlas: Atlas; mips: Uint8Array[][] /* slot -> level */; cls: Int16Array /* biome -> texture class or -1 */ }

const BASE = `${import.meta.env.BASE_URL}paleo`;
const GW = 720, GH = 360, T = 256;

const ICE: [number, number, number] = [236, 241, 246];
const STEPPE = 20;   // texture for land the biome data leaves empty (a newly exposed shore)

let index: Promise<Index> | null = null;
export const loadIndex = (): Promise<Index> => (index ??= fetch(`${BASE}/index.json`).then((r) => { if (!r.ok) throw new Error("paleo data missing"); return r.json() as Promise<Index>; }));

// ---- image decoding --------------------------------------------------------------------------------------------------------------
async function decode(url: string, signal?: AbortSignal): Promise<Field | null> {
  const r = await fetch(url, { signal });
  if (!r.ok || !r.headers.get('content-type')?.startsWith('image/')) return null;   // missing file (a dev server answers with its page)
  const bmp = await createImageBitmap(await r.blob());
  const cv = new OffscreenCanvas(bmp.width, bmp.height);
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(bmp, 0, 0);
  return { w: bmp.width, h: bmp.height, d: g.getImageData(0, 0, bmp.width, bmp.height).data };
}
const fields = new Map<string, Promise<Field | null>>();
const field = (kind: 'ice6g' | 'biome', ka: number) => {
  const k = `${kind}/${ka}`;
  if (!fields.has(k)) fields.set(k, decode(`${BASE}/${k}.png`));
  return fields.get(k)!;
};

// ---- the year's grid -------------------------------------------------------------------------------------------------------------
const interp = (xs: number[], ys: number[], x: number) => {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) if (x <= xs[i]) { const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]); return ys[i - 1] + (ys[i] - ys[i - 1]) * t; }
  return ys[ys.length - 1];
};
const bracket = (ks: number[], ka: number): [number, number, number] => {
  if (ka <= ks[0]) return [ks[0], ks[0], 0];
  for (let i = 1; i < ks.length; i++) if (ka <= ks[i]) return [ks[i - 1], ks[i], (ka - ks[i - 1]) / (ks[i] - ks[i - 1])];
  const l = ks[ks.length - 1]; return [l, l, 0];
};

export const kaOf = (year: number) => Math.max(0, (1950 - year) / 1000);
export async function seaLevel(ka: number) { const ix = await loadIndex(); return interp(ix.sea.map((s) => s[0]), ix.sea.map((s) => s[1]), ka); }

const grids = new Map<number, Promise<YearGrid>>();
/** ka rounded so scrubbing reuses grids: 100 years in the last 26 ka, 500 years before. */
export const quantKa = (ka: number) => (ka <= 26 ? Math.round(ka * 10) / 10 : Math.round(ka * 2) / 2);

export function yearGrid(ka: number): Promise<YearGrid> {
  ka = quantKa(ka);
  if (!grids.has(ka)) {
    if (grids.size > 6) grids.delete(grids.keys().next().value!);
    grids.set(ka, build(ka));
  }
  return grids.get(ka)!;
}

async function build(ka: number): Promise<YearGrid> {
  const ix = await loadIndex();
  const N = GW * GH, offset = new Float32Array(N), ice = new Float32Array(N);
  const sl = interp(ix.sea.map((s) => s[0]), ix.sea.map((s) => s[1]), ka);
  const iceMax = ix.ice6g[ix.ice6g.length - 1];
  if (ka <= iceMax) {   // ICE-6G: relative topography change (sea level + land rising/sinking under the ice) and its ice
    const [a, b, t] = bracket(ix.ice6g, ka);
    const [fa, fb] = await Promise.all([field('ice6g', a), field('ice6g', b)]);
    for (let i = 0; i < N; i++) {
      const o = i * 4, va = fa ? fa.d[o] * 256 + fa.d[o + 2] - 32768 : -sl, vb = fb ? fb.d[o] * 256 + fb.d[o + 2] - 32768 : -sl;   // R*256+B (opaque pixels: no premultiplied alpha)
      offset[i] = va + (vb - va) * t;
      ice[i] = ((fa?.d[o + 1] ?? 0) * (1 - t) + (fb?.d[o + 1] ?? 0) * t) / 255;
    }
  } else offset.fill(-sl);   // older: the global sea level alone
  const [a, b, t] = bracket(ix.biome, ka);
  const [ba, bb, b0] = await Promise.all([field('biome', a), field('biome', b), field('biome', ix.biome[0])]);
  const ca = new Uint8Array(N), cb = new Uint8Array(N), now = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const o = i * 4;
    ca[i] = ba?.d[o] ?? 0; cb[i] = bb?.d[o] ?? 0; now[i] = b0?.d[o] ?? 0;
    if (ka > iceMax) ice[i] = ((ba?.d[o + 1] ?? 0) * (1 - t) + (bb?.d[o + 1] ?? 0) * t) / 255;
  }
  return { ka, offset, ice, ca, cb, t, now };
}

/** Bilinear lookup in a 0.5 deg grid (cell-centred, rows 90N..90S), wrapping east-west. */
function gridAt(a: Float32Array, lon: number, lat: number, stride: number, ch: number) {
  const u = ((lon + 180) / 360) * GW - 0.5, v = Math.min(GH - 1, Math.max(0, ((90 - lat) / 180) * GH - 0.5));
  const x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0;
  const xa = ((x0 % GW) + GW) % GW, xb = (xa + 1) % GW, ya = y0, yb = Math.min(GH - 1, y0 + 1);
  const p = (x: number, y: number) => a[(y * GW + x) * stride + ch];
  return (p(xa, ya) * (1 - fx) + p(xb, ya) * fx) * (1 - fy) + (p(xa, yb) * (1 - fx) + p(xb, yb) * fx) * fy;
}

// ---- biome textures (paleo/tex) --------------------------------------------------------------------------------------------------
let texP: Promise<Tex | null> | null = null;
export function loadTex(): Promise<Tex | null> {
  return (texP ??= (async () => {
    const r = await fetch(`${BASE}/tex/atlas.json`);
    if (!r.ok || !r.headers.get('content-type')?.includes('json')) return null;
    const atlas = (await r.json()) as Atlas, img = await decode(`${BASE}/tex/atlas.jpg`);
    if (!img) return null;
    const S = atlas.size, slots = Object.values(atlas.analogs).reduce((n, l) => n + l.length, 0), mips: Uint8Array[][] = [];
    for (let k = 0; k < slots; k++) {
      const x0 = (k % atlas.cols) * S, y0 = Math.floor(k / atlas.cols) * S, l0 = new Uint8Array(S * S * 3);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const a = ((y0 + y) * img.w + x0 + x) * 4, b = (y * S + x) * 3;
        l0[b] = img.d[a]; l0[b + 1] = img.d[a + 1]; l0[b + 2] = img.d[a + 2];
      }
      const lv = [l0];
      for (let s = S >> 1; s >= 1; s >>= 1) {   // 2x2 averages
        const up = lv[lv.length - 1], u = s * 2, m = new Uint8Array(s * s * 3);
        for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) for (let c = 0; c < 3; c++) {
          const q = (i: number, j: number) => up[((2 * y + j) * u + 2 * x + i) * 3 + c];
          m[(y * s + x) * 3 + c] = (q(0, 0) + q(1, 0) + q(0, 1) + q(1, 1)) >> 2;
        }
        lv.push(m);
      }
      mips.push(lv);
    }
    const cls = new Int16Array(29).fill(-1);
    for (let c = 1; c <= 28; c++) {
      const f = atlas.fallback[c], use = atlas.analogs[c] ? c : f && atlas.analogs[f] ? f : atlas.analogs[STEPPE] ? STEPPE : -1;
      cls[c] = use;
    }
    cls[0] = atlas.analogs[STEPPE] ? STEPPE : -1;
    return { atlas, mips, cls };
  })().catch(() => null));
}

/** Edge waviness: [frequency per degree, amplitude in degrees] (the biome and ice grids are 0.5 deg). */
const WARP: [number, number][] = [[2, 0.4], [8, 0.2], [32, 0.07]];
/** Smooth value noise (0-1), for wavy biome edges and to hide the texture's repeat. */
const hash = (x: number, y: number) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
function noise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}
const mirror = (v: number, s: number) => { const p = ((v % (2 * s)) + 2 * s) % (2 * s); return p < s ? p : 2 * s - 1 - p; };

// ---- tiles -----------------------------------------------------------------------------------------------------------------------
const cache = new Map<string, Promise<Field | null>>();
const tileField = (kind: 'photo' | 'elev', z: number, x: number, y: number, ext: string) => {
  const k = `${kind}/${z}/${x}/${y}`;
  let p = cache.get(k);
  if (!p) {
    if (cache.size > 400) cache.delete(cache.keys().next().value!);
    p = decode(`${BASE}/${k}.${ext}`).catch(() => null);
    cache.set(k, p);
  }
  return p;
};

const smooth = (e0: number, e1: number, x: number) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

/** The photo's brightness blurred over ~13 px: photo / blur = the relief shading baked into the photo (kept on borrowed texture). */
const blurs = new WeakMap<Field, Float32Array>();
function blurLum(f: Field) {
  let out = blurs.get(f);
  if (out) return out;
  const R = 6, a = new Float32Array(T * T), tmp = new Float32Array(T * T);
  for (let i = 0; i < T * T; i++) a[i] = 0.3 * f.d[i * 4] + 0.59 * f.d[i * 4 + 1] + 0.11 * f.d[i * 4 + 2];
  const pass = (src: Float32Array, dst: Float32Array, dx: number) => {
    for (let l = 0; l < T; l++) {
      let sum = 0, cnt = 0;
      const at = (m: number) => (dx ? l * T + m : m * T + l);
      for (let m = 0; m < R; m++) { sum += src[at(m)]; cnt++; }
      for (let m = 0; m < T; m++) {
        if (m + R < T) { sum += src[at(m + R)]; cnt++; }
        if (m - R - 1 >= 0) { sum -= src[at(m - R - 1)]; cnt--; }
        dst[at(m)] = sum / cnt;
      }
    }
  };
  pass(a, tmp, 1); out = new Float32Array(T * T); pass(tmp, out, 0);
  blurs.set(f, out);
  return out;
}

/** One 256 px Web Mercator tile of the Earth at `ka`. Above the stored zoom, the parent tile is magnified (smoothly). */
export async function renderTile(ka: number, z: number, x: number, y: number): Promise<ImageData> {
  const ix = await loadIndex();
  const zs = Math.min(z, ix.zmax), k = 2 ** (z - zs), px = Math.floor(x / k), py = Math.floor(y / k);
  const [photo, elev, g, tex] = await Promise.all([tileField('photo', zs, px, py, 'jpg'), tileField('elev', zs, px, py, 'png'), yearGrid(ka), loadTex()]);
  const out = new ImageData(T, T), o = out.data, lo = ix.elev[0];
  const n = 2 ** z, ox = (x % k) * (T / k), oy = (y % k) * (T / k), sc = 1 / k;
  const pick = (f: Field | null, u: number, v: number, c: number) => {   // bilinear in the source tile
    if (!f) return 0;
    const x0 = Math.min(T - 1, Math.max(0, Math.floor(u))), y0 = Math.min(T - 1, Math.max(0, Math.floor(v)));
    const x1 = Math.min(T - 1, x0 + 1), y1 = Math.min(T - 1, y0 + 1), fx = Math.min(1, Math.max(0, u - x0)), fy = Math.min(1, Math.max(0, v - y0));
    const d = f.d, a = (y0 * T + x0) * 4 + c, b = (y0 * T + x1) * 4 + c, cc = (y1 * T + x0) * 4 + c, dd = (y1 * T + x1) * 4 + c;
    return (d[a] * (1 - fx) + d[b] * fx) * (1 - fy) + (d[cc] * (1 - fx) + d[dd] * fx) * fy;
  };
  const blur = photo ? blurLum(photo) : null;
  const pickBlur = (u: number, v: number) => {
    const x0 = Math.min(T - 1, Math.max(0, Math.round(u))), y0 = Math.min(T - 1, Math.max(0, Math.round(v)));
    return blur ? blur[y0 * T + x0] : 128;
  };
  // texture lookup: z6 photo pixels (the texture's own scale), at the mip level of this zoom
  const S = tex?.atlas.size ?? 128, LS = Math.log2(S);
  // below z4 a window would repeat every few pixels: use its average colour there (the photo's relief still gives the detail)
  const L = z < 4 ? LS : Math.max(0, Math.min(LS, 6 - z)), sz = S >> L, scale = 2 ** (6 - z) / 2 ** L;
  const col = [0, 0, 0];
  const sample = (slot: number, X: number, Y: number, w: number) => {
    const m = tex!.mips[slot][L];
    // two differently oriented reads, blended by slow noise, so the window's repeat does not show
    const nb = smooth(0.3, 0.7, noise(X / (sz * 1.7) + slot * 7.1, Y / (sz * 1.7)));
    const ax = mirror(Math.floor(X), sz), ay = mirror(Math.floor(Y), sz);
    const bx = mirror(Math.floor(Y + sz * 0.37), sz), by = mirror(Math.floor(-X + sz * 0.61), sz);
    const pa = (ay * sz + ax) * 3, pb = (by * sz + bx) * 3;
    col[0] += (m[pa] * (1 - nb) + m[pb] * nb) * w; col[1] += (m[pa + 1] * (1 - nb) + m[pb + 1] * nb) * w; col[2] += (m[pa + 2] * (1 - nb) + m[pb + 2] * nb) * w;
  };
  /** Adds biome `c`'s texture with weight w: from the nearest analog region, cross-faded with the next one when about as near. */
  const addTex = (c: number, lon: number, lat: number, X: number, Y: number, w: number) => {
    const list = tex!.atlas.analogs[c];
    let d1 = 1e9, d2 = 1e9, s1 = list[0][2], s2 = -1;
    for (const [alon, alat, slot] of list) {
      let dl = Math.abs(alon - lon) % 360; dl = Math.min(dl, 360 - dl);
      const d = Math.hypot(dl * Math.cos(((alat + lat) * Math.PI) / 360), alat - lat);
      if (d < d1) { d2 = d1; s2 = s1; d1 = d; s1 = slot; } else if (d < d2) { d2 = d; s2 = slot; }
    }
    const w2 = s2 >= 0 ? 0.5 * Math.max(0, 1 - (d2 - d1) / 10) : 0;
    sample(s1, X, Y, w * (1 - w2));
    if (w2 > 0) sample(s2, X, Y, w * w2);
  };
  const N = [0, 0, 0, 0], W = [0, 0, 0, 0];
  const fmax = (256 * 2 ** z) / 360 / 2;   // warp only with waves at least ~2 px long at this zoom (shorter ones would alias into spikes)
  const sharp = z < 4 ? 1 : z < 6 ? 2 : 3; // blend width between biomes: about a grid cell when far out, narrower close up
  for (let j = 0; j < T; j++) {
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + (j + 0.5) / T)) / n))) * 180) / Math.PI;
    const v = oy + (j + 0.5) * sc - 0.5, Y = ((y * T + j + 0.5) * scale);
    for (let i = 0; i < T; i++) {
      const lon = ((x + (i + 0.5) / T) / n) * 360 - 180, u = ox + (i + 0.5) * sc - 0.5, X = (x * T + i + 0.5) * scale;
      const e = pick(elev, u, v, 0) + lo;                              // today's elevation (clamped to the band where coasts move)
      const h = e + gridAt(g.offset, lon, lat, 1, 0);                  // the same ground at that time, relative to that time's sea
      let r = pick(photo, u, v, 0), gg = pick(photo, u, v, 1), b = pick(photo, u, v, 2);
      const rel = Math.min(1.35, Math.max(0.7, (0.3 * r + 0.59 * gg + 0.11 * b) / Math.max(8, pickBlur(u, v))));   // the photo's relief shading
      let wl = lon, wt = lat;   // wavy, natural edges: the coarse grids are read at a noise-shifted position
      for (const [f, amp] of WARP) if (f < fmax) {
        wl += amp * (noise(lon * f + 17.3, lat * f) - 0.5) / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
        wt += amp * (noise(lon * f, lat * f + 41.7) - 0.5);
      }
      if (z < 4) { const hj = hash(x * T + i, y * T + j); wl += (hj - 0.5) * 0.7; wt += (hash(y * T + j, x * T + i) - 0.5) * 0.7; }   // far out: dither the grid instead of showing its cells
      // vegetation: where the era's biome differs from today's, real satellite texture of that biome (wavy edges, photo relief kept)
      if (tex && h > -2) {
        const gu = ((wl + 180) / 360) * GW - 0.5, gv = Math.min(GH - 1, Math.max(0, ((90 - wt) / 180) * GH - 0.5));
        const x0 = Math.floor(gu), y0 = Math.floor(gv), fx = gu - x0, fy = gv - y0, xa = ((x0 % GW) + GW) % GW, xb = (xa + 1) % GW, yb = Math.min(GH - 1, y0 + 1);
        N[0] = y0 * GW + xa; N[1] = y0 * GW + xb; N[2] = yb * GW + xa; N[3] = yb * GW + xb;
        W[0] = (1 - fx) * (1 - fy); W[1] = fx * (1 - fy); W[2] = (1 - fx) * fy; W[3] = fx * fy;
        let ws = 0;
        for (let q = 0; q < 4; q++) { W[q] = W[q] ** sharp; ws += W[q]; }
        col[0] = col[1] = col[2] = 0;
        let tw = 0;
        for (let q = 0; q < 4; q++) {
          const w = W[q] / ws;
          if (w < 0.004) continue;
          for (let era = 0; era < 2; era++) {
            const we = w * (era ? g.t : 1 - g.t);
            if (we < 0.004) continue;
            const c = era ? g.cb[N[q]] : g.ca[N[q]];
            const tc = tex.cls[c === 28 ? 26 : c], nowc = g.now[N[q]];   // under the ice: bare tundra (shows where the ice field is thin)
            if (tc < 0 || (e >= 0 && (c === 0 || c === nowc || tc === tex.cls[nowc]))) continue;   // as today: keep the photo
            addTex(tc, lon, lat, X, Y, we); tw += we;
          }
        }
        if (tw > 0.004) {
          const m = Math.min(1, tw), inv = rel / tw;
          r += (col[0] * inv - r) * m; gg += (col[1] * inv - gg) * m; b += (col[2] * inv - b) * m;
        }
      }
      // sea: by depth, with a soft 1-2 m shore
      const wet = smooth(1, -1, h);
      if (wet > 0) {
        const d = smooth(0, 120, -h);
        r += (14 + (40 - 14) * (1 - d) - r) * wet; gg += (40 + (96 - 40) * (1 - d) - gg) * wet; b += (70 + (120 - 70) * (1 - d) - b) * wet;
      }
      // ice sheets, with the photo's relief kept as shading
      const ic = smooth(0.3, 0.7, gridAt(g.ice, wl, wt, 1, 0)) * (g.ka > ix.ice6g[ix.ice6g.length - 1] ? 1 - wet : 1);   // Beyer's ice (before 26 ka) is land ice only
      if (ic > 0) {
        const sh = Math.min(1.03, Math.max(0.92, 0.98 + 0.12 * (rel - 1)));
        r += (ICE[0] * sh - r) * ic; gg += (ICE[1] * sh - gg) * ic; b += (ICE[2] * sh - b) * ic;
      }
      const q = (j * T + i) * 4;
      o[q] = r; o[q + 1] = gg; o[q + 2] = b; o[q + 3] = 255;
    }
  }
  return out;
}

// ---- MapLibre: paleo://<ka>/{z}/{x}/{y} --------------------------------------------------------------------------------------------
let registered = false;
export function registerProtocol() {
  if (registered) return;
  registered = true;
  maplibregl.addProtocol('paleo', async (params) => {
    const [ka, z, x, y] = params.url.replace('paleo://', '').split('/').map(Number);
    const img = await renderTile(ka, z, x, y);
    return { data: await createImageBitmap(img) };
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
        const tx = i % n, ty = Math.floor(i / n), img = await renderTile(ka, z, tx, ty);
        for (let r = 0; r < T; r++) data.set(img.data.subarray(r * T * 4, (r + 1) * T * 4), ((ty * T + r) * size + tx * T) * 4);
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
