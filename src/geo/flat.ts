import { geoEqualEarthRaw, geoProjection, type GeoProjection } from 'd3';
import { CENTRAL_MERIDIAN } from '../config';
import type { Size } from './types';

type Raw = (lambda: number, phi: number) => [number, number];

/** The world map projection (Equal Earth). */
export const flatRaw = geoEqualEarthRaw as Raw;

const PAD = 28;
/** Raw x per radian of longitude along the equator. */
const EQUATOR_X_PER_RAD = flatRaw(1e-3, 0)[0] / 1e-3;

/** Scale that fits the whole sphere into the viewport (the map is centred). */
export function fitFlat(size: Size): number {
  return geoProjection(flatRaw)
    .fitExtent(
      [
        [PAD, PAD],
        [size.w - PAD, size.h - PAD],
      ],
      { type: 'Sphere' },
    )
    .scale();
}

/** d3-zoom transform: k = zoom, x = horizontal drag (turns the map), y = vertical pan. */
export interface ZoomState {
  k: number;
  x: number;
  y: number;
}

export const isIdentity = (z: ZoomState) => z.k < 1.001 && Math.abs(z.x) < 0.5 && Math.abs(z.y) < 0.5;

/**
 * The settled world map. Horizontal dragging does not slide the map off screen:
 * it turns the globe underneath, so the map wraps around endlessly.
 */
export function flatProjection(size: Size, z: ZoomState): GeoProjection {
  const s = fitFlat(size);
  const degPerPx = (180 / Math.PI) / (s * z.k * EQUATOR_X_PER_RAD);
  const centralMeridian = CENTRAL_MERIDIAN - z.x * degPerPx;
  return geoProjection(flatRaw)
    .rotate([-centralMeridian, 0])
    .scale(s * z.k)
    .translate([(size.w / 2) * z.k, (size.h / 2) * z.k + z.y])
    .clipExtent([
      [0, 0],
      [size.w, size.h],
    ])
    .precision(0.3);
}
