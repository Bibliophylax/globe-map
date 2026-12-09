import { easeCubicInOut } from 'd3';

export const prefersReducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Runs fn(easedProgress) every frame for `ms`; resolves when done. */
export function animate(
  ms: number,
  fn: (k: number) => void,
  ease: (t: number) => number = easeCubicInOut,
): Promise<void> {
  if (ms <= 0 || prefersReducedMotion()) {
    fn(1);
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const t0 = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      fn(ease(k));
      if (k < 1) requestAnimationFrame(tick);
      else resolve();
    };
    requestAnimationFrame(tick);
  });
}

export const linear = (t: number) => t;
export const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
