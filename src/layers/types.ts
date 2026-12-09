import type { GeoPath, GeoPermissibleObjects, GeoProjection } from 'd3';
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { Size } from '../geo/types';

export interface FlatDrawContext {
  ctx: CanvasRenderingContext2D;
  /** d3 path bound to ctx and the current projection. */
  path: GeoPath<unknown, GeoPermissibleObjects>;
  projection: GeoProjection;
  size: Size;
  /** False while the globe is morphing into the map (skip labels and detail). */
  settled: boolean;
  /** Map zoom factor (1 = whole world in view). */
  k: number;
}

/**
 * A data layer is drawn twice, once per mode, from the same data:
 *  - globe: native MapLibre layers (pixel-exact on the tiles, GPU, automatic label collision)
 *  - map:   d3 on the canvas (it also follows the globe -> map morph)
 */
export interface DataLayer {
  id: string;
  label: string;
  /** Four colours for the switch icon. */
  swatch: [string, string, string, string];
  attribution: string;
  /** Fetch the data (idempotent). */
  load(): Promise<void>;
  addToGlobe(map: MapLibreMap): void;
  setGlobeVisible(map: MapLibreMap, visible: boolean): void;
  drawFlat(c: FlatDrawContext): void;
}
