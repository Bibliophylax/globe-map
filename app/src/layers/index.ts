import type { GeoPath, GeoPermissibleObjects, GeoProjection } from 'd3';
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { Size } from '../lib';
import type { Palette, SkinId } from '../skins';
import { languageFamilies } from './languageFamilies';
import { physicalFeatures } from './physicalFeatures';
import { politicalPowers } from './politicalPowers';

export interface FlatDraw {
  ctx: CanvasRenderingContext2D;
  path: GeoPath<unknown, GeoPermissibleObjects>;
  projection: GeoProjection;
  size: Size;
  settled: boolean; // false while morphing: skip labels
  k: number; // map zoom factor
  palette: Palette;
  selected: string | null;
  year: number;
  boxes: number[][]; // label collision boxes shared with the basemap labels
}
export interface GlobeState { on: boolean; palette: Palette; selected: string | null; year: number }

export type BarRow = [label: string, value: number, color?: string];
/** What the dock shows for a clicked feature. */
export interface Info {
  title: string;
  color: string;
  facts: [string, string][];
  bars?: { title: string; rows: BarRow[] };
  chips?: { title: string; items: string[] };
  link?: { label: string; href: string };
  note?: string;
}
/** Per-year summary for time layers (shown in the time dock). */
export interface TimeSummary { count: number; label: string; bars: { title: string; rows: BarRow[] } }

/** A layer is drawn twice from the same data: native MapLibre layers (globe) and d3 canvas (map, incl. the morph). */
export interface DataLayer {
  id: string;
  label: string;
  swatch: [string, string, string, string];
  attribution: string;
  /** The layer draws the Earth itself (sea, land, ice) instead of the skin's base; skins only add their top decoration. */
  ownsEarth?: boolean;
  /** Skins this layer can be shown on (default: all). Turning the layer on switches to the first one if needed. */
  skins?: SkinId[];
  /** Present for layers that change over time: shows the timeline. */
  time?: { min: number; max: number; start: number; stops?: [number, number][] }; // stops: [year, 0..1 position] for a non-linear axis
  load(): Promise<void>;
  addToGlobe(map: MapLibreMap, pick: (name: string | null) => void): void;
  setGlobe(map: MapLibreMap, s: GlobeState): void;
  drawFlat(c: FlatDraw): void;
  pick(lon: number, lat: number, year: number): string | null;
  info(name: string, year: number): Info | null;
  summary?(year: number): TimeSummary;
}

/** Register new layers here. Only one layer is shown at a time. */
export const LAYERS: DataLayer[] = [languageFamilies, politicalPowers, physicalFeatures];
export type LayerFlags = Record<string, boolean>;
export const activeLayer = (flags: LayerFlags) => LAYERS.find((l) => flags[l.id]) ?? null;
export const ownsEarth = (flags: LayerFlags) => !!activeLayer(flags)?.ownsEarth;
export type Selection = { layer: string; name: string } | null;
