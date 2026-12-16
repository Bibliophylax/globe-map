import type { LayerSpecification, Map as MapLibreMap, StyleSpecification } from 'maplibre-gl';
import { parchment } from './parchment';
import { satellite } from './satellite';
import type { Palette, Skin, SkinGlobeState, SkinId } from './types';

export type { Palette, Skin, SkinFlatDraw, SkinId } from './types';

/** Register skins here: each one appears in the Skin switch and is loaded, added to the globe and drawn on the map the same way. */
export const SKINS: Skin[] = [parchment, satellite];
export const DEFAULT_SKIN: SkinId = 'parchment';
export const skinById = (id: SkinId) => SKINS.find((s) => s.id === id)!;
export const paletteFor = (id: SkinId): Palette => { const s = skinById(id); return { ...s.palette, ...s.dim }; };

const MODERN = ['borders', 'country-names', 'city-names']; // hidden while a data layer is on (keeps seas, continents, geography)
const NAME = ['coalesce', ['get', 'name_en'], ['get', 'name']] as never;
const zoomInterp = (...stops: number[]) => ['interpolate', ['linear'], ['zoom'], ...stops] as never;

/** Labels + borders from the OpenFreeMap vector tiles, coloured from each skin's palette. */
function overlay(p: Palette): LayerSpecification[] {
  const font = ['Noto Sans Italic'];
  const halo = { 'text-halo-color': p.halo, 'text-halo-width': 1.6 };
  const place = (id: string, extra: object, layout: object, paint: object): LayerSpecification =>
    ({ id, type: 'symbol', source: 'omt', 'source-layer': 'place', layout: { 'text-field': NAME, 'text-font': font, ...layout }, paint, ...extra }) as LayerSpecification;
  return [
    { id: 'borders', type: 'line', source: 'omt', 'source-layer': 'boundary',
      filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
      paint: { 'line-color': p.border, 'line-dasharray': [3, 2], 'line-width': zoomInterp(1, 0.5, 8, 1.4) } },
    { id: 'sea-names', type: 'symbol', source: 'omt', 'source-layer': 'water_name',
      filter: ['in', ['get', 'class'], ['literal', ['ocean', 'sea']]],
      layout: { 'text-field': NAME, 'text-font': font, 'text-size': zoomInterp(0, 12, 6, 20), 'text-letter-spacing': 0.18, 'text-max-width': 8 },
      paint: { 'text-color': p.seaLabel } },
    place('continent-names', { maxzoom: 3, filter: ['==', ['get', 'class'], 'continent'] },
      { 'text-size': zoomInterp(0, 14, 3, 24), 'text-letter-spacing': 0.3 }, { 'text-color': p.text, 'text-opacity': 0.75, ...halo }),
    place('country-names', { minzoom: 3, maxzoom: 8, filter: ['==', ['get', 'class'], 'country'] },
      { 'text-size': zoomInterp(3, 11, 7, 17), 'text-letter-spacing': 0.08, 'text-max-width': 7, 'symbol-sort-key': ['get', 'rank'] }, { 'text-color': p.text, ...halo }),
    place('city-names', { minzoom: 4.5, filter: ['all', ['==', ['get', 'class'], 'city'], ['<=', ['get', 'rank'], 8]] },
      { 'text-size': zoomInterp(4.5, 11, 10, 15), 'symbol-sort-key': ['get', 'rank'] }, { 'text-color': p.text, ...halo }),
  ] as LayerSpecification[];
}

const tag = (skin: SkinId, l: LayerSpecification): LayerSpecification =>
  ({ ...l, id: `${skin}-${l.id}`, metadata: { skin }, layout: { ...(l as { layout?: object }).layout, visibility: skin === DEFAULT_SKIN ? 'visible' : 'none' } }) as LayerSpecification;

/** One style for the globe: every skin's base layers, then every skin's labels; only the active skin's are visible. */
export const STYLE: StyleSpecification = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
    ...Object.assign({}, ...SKINS.map((s) => s.style.sources)),
  },
  layers: [
    ...SKINS.flatMap((s) => s.style.layers.map((l) => tag(s.id, l))),
    ...SKINS.flatMap((s) => overlay(s.palette).map((l) => tag(s.id, l))),
  ],
};

/** Shows the active skin's tagged style layers (minus modern borders and names under a data layer), then lets every skin update its own layers. */
export function applySkin(map: MapLibreMap, active: SkinId, s: Omit<SkinGlobeState, 'on' | 'palette'>) {
  for (const l of map.getStyle().layers) {
    const id = (l.metadata as { skin?: SkinId } | undefined)?.skin;
    if (!id) continue;
    const modern = MODERN.some((m) => l.id === `${id}-${m}`);
    map.setLayoutProperty(l.id, 'visibility', id === active && !(s.dim && modern) ? 'visible' : 'none');
  }
  for (const skin of SKINS) skin.setGlobe(map, { ...s, on: skin.id === active, palette: paletteFor(skin.id) });
}
