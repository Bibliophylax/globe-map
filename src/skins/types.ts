import type { GeoPath, GeoPermissibleObjects, GeoProjection } from 'd3';
import type { LayerSpecification, Map as MapLibreMap, SourceSpecification } from 'maplibre-gl';
import type { ZoomState } from '../geo';
import type { Size } from '../lib';

export type SkinId = 'parchment' | 'satellite';
export interface Palette { sea: string; land: string; ink: string; border: string; graticule: string; text: string; halo: string; seaLabel: string }

/** What a skin gets to draw the flat map's base. */
export interface SkinFlatDraw {
  ctx: CanvasRenderingContext2D;
  path: GeoPath<unknown, GeoPermissibleObjects>;
  projection: GeoProjection;
  size: Size;
  zoom: ZoomState;
  palette: Palette;
  settled: boolean; // false while morphing
  fast: boolean;    // the map is moving: draw cheaply
  timed: boolean;   // a layer draws its own earth (Physical features): only the skin's top decoration applies
  redraw(): void;   // call when more skin data arrives
}
export interface SkinGlobeState { on: boolean; dim: boolean; timed: boolean; palette: Palette }

/** A skin is a module like a data layer: the registry (skins/index.ts) loads it, adds it to the globe and draws it on the map.
 *  Every skin goes through the same steps; nothing outside skins/ checks which skin is on. */
export interface Skin {
  id: SkinId;
  label: string;
  attribution: string;
  palette: Palette;
  /** The basemap steps back (always on: the data should pop). */
  dim: Partial<Palette>;
  /** Base layers and sources for the MapLibre style, tagged with this skin and hidden while another skin is on. */
  style: { sources: Record<string, SourceSpecification>; layers: LayerSpecification[] };
  /** Heavy data (vector decoration, imagery mosaic). Called when the skin is first shown; returns the same promise afterwards. */
  load(): Promise<void>;
  /** Extra MapLibre sources/layers once `load` is done. `onReady` once they can be shown. */
  addToGlobe(map: MapLibreMap, onReady: () => void): void;
  setGlobe(map: MapLibreMap, s: SkinGlobeState): void;
  /** Flat map base: sea and land. Returns false when it drew nothing (not loaded yet), so the generic land is drawn instead. */
  drawFlatBase(c: SkinFlatDraw): boolean;
  /** Draw the generic coastline and modern borders over this skin's own base (imagery has none of its own). */
  flatOutlines: boolean;
  /** Flat map decoration drawn above the base and the era's earth, below data layers. */
  drawFlatTop?(c: SkinFlatDraw): void;
}
