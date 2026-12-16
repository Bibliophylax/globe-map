import type { LayerSpecification, Map as MapLibreMap, StyleSpecification } from 'maplibre-gl';

/** Skins: the globe toggles style layers tagged with `metadata.skin`; the world map uses the same palette. */
export type SkinId = 'parchment' | 'satellite';
export interface Palette { sea: string; land: string; ink: string; border: string; graticule: string; text: string; halo: string; seaLabel: string }

export const SKINS: Record<SkinId, { label: string; palette: Palette }> = {
  parchment: {
    label: 'Parchment',
    palette: { sea: '#b3c7bb', land: '#e9d9b2', ink: '#4b3219', border: '#8a6a3f', graticule: 'rgba(75,50,25,.16)', text: '#000000', halo: 'rgba(236,222,184,.92)', seaLabel: '#4f6f67' },
  },
  satellite: {
    label: 'Satellite',
    palette: { sea: '#0e2a47', land: '#5d7249', ink: 'rgba(255,255,255,.55)', border: 'rgba(255,255,255,.4)', graticule: 'rgba(255,255,255,.1)', text: '#ffffff', halo: 'rgba(6,12,22,.85)', seaLabel: '#9fc4e8' },
  },
};
/** The one lighting of the basemap (the dimmed variant, with or without a data layer): the basemap steps back so the data pops. */
const DIM: Record<SkinId, Partial<Palette>> = {
  parchment: { sea: '#93aaa0', land: '#d3c49c' },
  satellite: { sea: '#0a1f36', land: '#46563a' },
};
export const paletteFor = (skin: SkinId): Palette => ({ ...SKINS[skin].palette, ...DIM[skin] });
export const SAT_GRADE = { dim: { saturation: -0.5, brightness: 0.62, contrast: 0.12 }, normal: { saturation: 0, brightness: 1, contrast: 0 } };
const MODERN = ['borders', 'country-names', 'city-names']; // hidden while a data layer is on (keeps seas, continents, geography)
const DEFAULT: SkinId = 'parchment';

const NAME = ['coalesce', ['get', 'name_en'], ['get', 'name']] as never;
const zoomInterp = (...stops: (number)[]) => ['interpolate', ['linear'], ['zoom'], ...stops] as never;

/** Labels + borders, coloured per skin. */
function overlay(skin: SkinId): LayerSpecification[] {
  const p = SKINS[skin].palette;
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
  ({ ...l, id: `${skin}-${l.id}`, metadata: { skin }, layout: { ...(l as { layout?: object }).layout, visibility: skin === DEFAULT ? 'visible' : 'none' } }) as LayerSpecification;

const P = SKINS.parchment.palette;
const parchmentBase = [
  { id: 'land', type: 'background', paint: { 'background-color': P.land } },
  { id: 'ice', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'ice'], paint: { 'fill-color': '#f5edd8' } },
  { id: 'woods', type: 'fill', source: 'omt', 'source-layer': 'landcover', minzoom: 4, filter: ['==', ['get', 'class'], 'wood'], paint: { 'fill-color': '#d6c78d', 'fill-opacity': 0.45 } },
  { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': P.sea } },
  { id: 'rivers', type: 'line', source: 'omt', 'source-layer': 'waterway', minzoom: 4, paint: { 'line-color': '#86a094', 'line-width': zoomInterp(4, 0.4, 10, 1.6) } },
  { id: 'coast', type: 'line', source: 'omt', 'source-layer': 'water', paint: { 'line-color': P.ink, 'line-opacity': 0.85, 'line-width': zoomInterp(0, 0.5, 6, 1, 12, 1.7) } },
] as LayerSpecification[];

const satelliteBase = [
  { id: 'bg', type: 'background', paint: { 'background-color': SKINS.satellite.palette.sea } },
  { id: 'imagery', type: 'raster', source: 'imagery' },
] as LayerSpecification[];

export const STYLE: StyleSpecification = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
    imagery: {
      type: 'raster', tileSize: 256, maxzoom: 19,
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
    },
  },
  layers: [
    ...parchmentBase.map((l) => tag('parchment', l)),
    ...satelliteBase.map((l) => tag('satellite', l)),
    ...(['parchment', 'satellite'] as SkinId[]).flatMap((s) => overlay(s).map((l) => tag(s, l))),
  ],
};

/** `dim` = a data layer is on (modern borders and names step aside); the lighting is the same either way. */
export function applySkin(map: MapLibreMap, skin: SkinId, dim: boolean) {
  for (const l of map.getStyle().layers) {
    const s = (l.metadata as { skin?: SkinId } | undefined)?.skin;
    if (!s) continue;
    const modern = MODERN.some((m) => l.id === `${s}-${m}`);
    map.setLayoutProperty(l.id, 'visibility', s === skin && !(dim && modern) ? 'visible' : 'none');
  }
  const g = SAT_GRADE.dim;
  map.setPaintProperty('parchment-land', 'background-color', paletteFor('parchment').land);
  map.setPaintProperty('parchment-water', 'fill-color', paletteFor('parchment').sea);
  map.setPaintProperty('satellite-bg', 'background-color', paletteFor('satellite').sea);
  map.setPaintProperty('satellite-imagery', 'raster-saturation', g.saturation);
  map.setPaintProperty('satellite-imagery', 'raster-brightness-max', g.brightness);
  map.setPaintProperty('satellite-imagery', 'raster-contrast', g.contrast);
}
