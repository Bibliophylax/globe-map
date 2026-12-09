import { MAX_GLOBE_LAT, TILE_SIZE } from '../config';
import type { GlobeCamera, Size } from './types';

const RAD = Math.PI / 180;

export interface GlobeModel {
  /** Globe radius in CSS px (centre-scale matches MapLibre's). */
  R: number;
  /** Camera distance from globe centre, in units of R. */
  P: number;
  /** Angular radius (rad) of the visible cap, from the globe centre. */
  horizon: number;
}

/**
 * Mirrors how MapLibre sizes its globe: radius = worldSize / 2π / cos(lat),
 * seen through a vertical-perspective camera with the given fov.
 */
export function globeModel(cam: GlobeCamera, height: number): GlobeModel {
  const worldSize = TILE_SIZE * 2 ** cam.zoom;
  const lat = Math.min(Math.abs(cam.center[1]), MAX_GLOBE_LAT);
  const R = worldSize / (2 * Math.PI) / Math.cos(lat * RAD);
  const f = (0.5 / Math.tan((cam.fov * RAD) / 2)) * height;
  const P = 1 + f / R;
  return { R, P, horizon: Math.acos(1 / P) };
}

/** Zoom at which the globe fills `fill` of the smaller viewport side. */
export function fitZoom(size: Size, lat: number, fill = 0.36): number {
  const R = fill * Math.min(size.w, size.h);
  const worldSize = R * 2 * Math.PI * Math.cos(Math.min(Math.abs(lat), MAX_GLOBE_LAT) * RAD);
  return Math.log2(worldSize / TILE_SIZE);
}

/**
 * Raw projection of the globe, in units of R.
 * Inside the horizon it is exactly a vertical-perspective ("satellite") view.
 * Beyond the horizon the far side is *unfolded* outward into an annulus
 * (instead of folding back onto the near side), which keeps the mapping
 * one-to-one and orientation-preserving, so it can be blended into a flat map.
 */
export function globeRaw(P: number): (lambda: number, phi: number) => [number, number] {
  const rh = Math.sqrt((P - 1) / (P + 1)); // radius of the horizon circle
  const ch = Math.acos(1 / P);
  return (lambda, phi) => {
    const cosPhi = Math.cos(phi);
    const cosc = Math.max(-1, Math.min(1, cosPhi * Math.cos(lambda)));
    const c = Math.acos(cosc);
    const sinc = Math.sin(c);
    if (sinc < 1e-12) return [0, 0];
    let r = ((P - 1) * sinc) / (P - cosc);
    if (c > ch) r = 2 * rh - r;
    const k = r / sinc;
    return [k * cosPhi * Math.sin(lambda), k * Math.sin(phi)];
  };
}

/** Is a lon/lat point on the visible cap of the globe? */
export function isOnNearSide(
  lon: number,
  lat: number,
  center: [number, number],
  model: GlobeModel,
): boolean {
  const p = lat * RAD;
  const p0 = center[1] * RAD;
  const cosc = Math.sin(p) * Math.sin(p0) + Math.cos(p) * Math.cos(p0) * Math.cos((lon - center[0]) * RAD);
  return cosc > 1 / model.P;
}
