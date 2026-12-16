import { easeCubicInOut } from 'd3';

export type Mode = 'globe' | 'flat';
export interface Size { w: number; h: number }
export interface GlobeCamera { center: [number, number]; zoom: number; fov: number }

export const C = {
  center: [15, 30] as [number, number], meridian: 0, tile: 512, minZoom: 0.8, maxZoom: 18,
  fov: 36.87, maxLat: 85.051129, morphMs: 1600, fadeMs: 300, flatMaxZoom: 40,
};
/** Last globe camera, so map -> globe returns to it. */
export const camera = { last: { center: C.center, zoom: 1.7, fov: C.fov } as GlobeCamera };

export const fmtYear = (y: number) => (y < 0 ? `${y <= -10000 ? (-y).toLocaleString('en') : -y} BC` : `AD ${Math.max(y, 1)}`);
export const linear = (t: number) => t;
export const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Calls fn(easedProgress) every frame for `ms`. */
export function animate(ms: number, fn: (k: number) => void, ease = easeCubicInOut): Promise<void> {
  if (ms <= 0 || reducedMotion()) return (fn(1), Promise.resolve());
  return new Promise((done) => {
    const t0 = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      fn(ease(k));
      k < 1 ? requestAnimationFrame(tick) : done();
    };
    requestAnimationFrame(tick);
  });
}
