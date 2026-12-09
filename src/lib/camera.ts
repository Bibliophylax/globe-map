import { DEFAULT_CENTER, DEFAULT_FOV_DEG } from '../config';
import type { GlobeCamera } from '../geo/types';

/** Last known globe camera, so flat -> globe can return to it. */
export const cameraStore: { lastGlobe: GlobeCamera } = {
  lastGlobe: { center: DEFAULT_CENTER, zoom: 1.7, fov: DEFAULT_FOV_DEG },
};
