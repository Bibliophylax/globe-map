export type Mode = 'globe' | 'flat';

export const DEFAULT_MODE: Mode = 'globe';

/** Initial globe camera centre [lon, lat]. */
export const DEFAULT_CENTER: [number, number] = [15, 30];
/** Meridian placed at the middle of the flat world map. */
export const CENTRAL_MERIDIAN = 0;

/** MapLibre's world is 512 px wide at zoom 0. */
export const TILE_SIZE = 512;
export const GLOBE_MIN_ZOOM = 0.8;
export const GLOBE_MAX_ZOOM = 18;
/** Fallback if map.getVerticalFieldOfView() is unavailable (MapLibre default). */
export const DEFAULT_FOV_DEG = 36.87;
/** MapLibre clamps the latitude used for globe scaling at this value. */
export const MAX_GLOBE_LAT = 85.051129;

export const MORPH_MS = 1600;
export const FADE_MS = 300;
export const FLAT_MAX_ZOOM = 40;
