import { geoClipAntimeridian, geoClipCircle, geoProjection, type GeoProjection } from 'd3';
import { CENTRAL_MERIDIAN } from '../config';
import { fitFlat, flatRaw } from './flat';
import { globeModel, globeRaw } from './globeModel';
import type { GlobeCamera, Size } from './types';

export interface MorphParams {
  /** 0 = globe (matches MapLibre), 1 = flat world map. */
  t: number;
  size: Size;
  camera: GlobeCamera;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/**
 * A single d3 projection that blends the globe view into a flat map:
 *  - pixel positions are interpolated between the two raw projections,
 *  - the rotation eases from "centred on the camera" to the central meridian,
 *  - the clip circle grows from the horizon to the whole sphere, so the far
 *    side unrolls from the edge of the disc,
 *  - an antimeridian cut keeps the flat map from smearing across the seam.
 */
export function morphProjection({ t, size, camera }: MorphParams): GeoProjection {
  const g = globeModel(camera, size.h);
  const rawG = globeRaw(g.P);
  const rawF = flatRaw;
  const s1 = fitFlat(size);
  const a = 1 - t;

  const raw = (lambda: number, phi: number): [number, number] => {
    const gp = rawG(lambda, phi);
    if (t <= 0) return [g.R * gp[0], g.R * gp[1]];
    const fp = rawF(lambda, phi);
    return [a * g.R * gp[0] + t * s1 * fp[0], a * g.R * gp[1] + t * s1 * fp[1]];
  };

  // Rotation: shortest path in longitude.
  const lon0 = -camera.center[0];
  const lon1 = -CENTRAL_MERIDIAN;
  const dLon = ((((lon1 - lon0) % 360) + 540) % 360) - 180;
  const rot: [number, number] = [lon0 + dLon * t, -camera.center[1] * a];

  const angle = g.horizon + (Math.PI - 1e-3 - g.horizon) * clamp01(t / 0.55);

  return geoProjection(raw)
    .scale(1)
    .translate([size.w / 2, size.h / 2])
    .rotate(rot)
    .preclip((s) => geoClipAntimeridian(geoClipCircle(angle)(s)))
    .precision(0.3);
}
