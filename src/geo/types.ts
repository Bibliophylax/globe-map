export interface Size {
  w: number;
  h: number;
}

/** MapLibre globe camera (north-up, no pitch). */
export interface GlobeCamera {
  center: [number, number]; // [lon, lat] in degrees
  zoom: number;
  fov: number; // vertical field of view, degrees
}
