import type { Map as MapLibreMap } from 'maplibre-gl';

/** Tag on every MapLibre layer a data layer adds, so the basemap pieces (era earth, skin decoration) can slot in under all of them
 *  without knowing which data layers exist. */
export const DATA = { data: true };
/** The id to insert basemap pieces before: the first data layer, else the first label layer. */
export const underData = (map: MapLibreMap) =>
  map.getStyle().layers.find((l) => (l.metadata as { data?: boolean } | undefined)?.data)?.id ?? map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
/** The id to insert a skin's own land and sea before: under the basemap's modern borders, so they stay visible on top of it. */
export const underBorders = (map: MapLibreMap) =>
  map.getStyle().layers.find((l) => l.id.endsWith('-borders'))?.id ?? underData(map);
/** The id a data layer inserts before: the basemap's own labels (sea, continent and place names), so data layers stack the same
 *  whenever they load (the era earth's landform titles stay under them). */
export const underLabels = (map: MapLibreMap) =>
  map.getStyle().layers.find((l) => l.type === 'symbol' && (l.metadata as { skin?: string } | undefined)?.skin)?.id ?? map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
