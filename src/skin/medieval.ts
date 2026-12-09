import type { StyleSpecification } from 'maplibre-gl';

/**
 * The one visual skin, shared by the globe (MapLibre vector style) and the world map (D3 canvas).
 * To re-skin the whole site, change PALETTE and MEDIEVAL_STYLE here.
 */
export interface Palette {
  sea: string;
  land: string;
  ink: string; // coastlines, outlines, label text
  border: string;
  graticule: string;
  halo: string; // label halo
  seaLabel: string;
}

export const PALETTE: Palette = {
  sea: '#b3c7bb', // faded verdigris wash
  land: '#e9d9b2', // parchment
  ink: '#4b3219', // iron-gall ink
  border: '#8a6a3f',
  graticule: 'rgba(75, 50, 25, 0.16)',
  halo: 'rgba(236, 222, 184, 0.92)',
  seaLabel: '#4f6f67',
};

const NAME = ['coalesce', ['get', 'name_en'], ['get', 'name']];

export const MEDIEVAL_STYLE: StyleSpecification = {
  version: 8,
  name: 'Parchment',
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
  },
  layers: [
    { id: 'land', type: 'background', paint: { 'background-color': PALETTE.land } },
    {
      id: 'ice',
      type: 'fill',
      source: 'omt',
      'source-layer': 'landcover',
      filter: ['==', ['get', 'class'], 'ice'],
      paint: { 'fill-color': '#f5edd8' },
    },
    {
      id: 'woods',
      type: 'fill',
      source: 'omt',
      'source-layer': 'landcover',
      minzoom: 4,
      filter: ['==', ['get', 'class'], 'wood'],
      paint: { 'fill-color': '#d6c78d', 'fill-opacity': 0.45 },
    },
    {
      id: 'water',
      type: 'fill',
      source: 'omt',
      'source-layer': 'water',
      paint: { 'fill-color': PALETTE.sea },
    },
    {
      id: 'rivers',
      type: 'line',
      source: 'omt',
      'source-layer': 'waterway',
      minzoom: 4,
      paint: {
        'line-color': '#86a094',
        'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.4, 10, 1.6],
      },
    },
    {
      id: 'coast',
      type: 'line',
      source: 'omt',
      'source-layer': 'water',
      paint: {
        'line-color': PALETTE.ink,
        'line-opacity': 0.85,
        'line-width': ['interpolate', ['linear'], ['zoom'], 0, 0.5, 6, 1, 12, 1.7],
      },
    },
    {
      id: 'borders',
      type: 'line',
      source: 'omt',
      'source-layer': 'boundary',
      filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
      paint: {
        'line-color': PALETTE.border,
        'line-dasharray': [3, 2],
        'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.5, 8, 1.4],
      },
    },
    {
      id: 'sea-names',
      type: 'symbol',
      source: 'omt',
      'source-layer': 'water_name',
      filter: ['in', ['get', 'class'], ['literal', ['ocean', 'sea']]],
      layout: {
        'text-field': NAME as never,
        'text-font': ['Noto Sans Italic'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 0, 12, 6, 20],
        'text-letter-spacing': 0.18,
        'text-max-width': 8,
      },
      paint: { 'text-color': PALETTE.seaLabel, 'text-opacity': 0.9 },
    },
    {
      id: 'continent-names',
      type: 'symbol',
      source: 'omt',
      'source-layer': 'place',
      maxzoom: 3,
      filter: ['==', ['get', 'class'], 'continent'],
      layout: {
        'text-field': NAME as never,
        'text-font': ['Noto Sans Italic'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 0, 14, 3, 24],
        'text-letter-spacing': 0.3,
      },
      paint: { 'text-color': '#6b4a2a', 'text-opacity': 0.75, 'text-halo-color': PALETTE.halo, 'text-halo-width': 1.5 },
    },
    {
      id: 'country-names',
      type: 'symbol',
      source: 'omt',
      'source-layer': 'place',
      minzoom: 3,
      maxzoom: 8,
      filter: ['==', ['get', 'class'], 'country'],
      layout: {
        'text-field': NAME as never,
        'text-font': ['Noto Sans Italic'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 3, 11, 7, 17],
        'text-letter-spacing': 0.08,
        'text-max-width': 7,
        'symbol-sort-key': ['get', 'rank'],
      },
      paint: { 'text-color': PALETTE.ink, 'text-halo-color': PALETTE.halo, 'text-halo-width': 1.6 },
    },
    {
      id: 'city-names',
      type: 'symbol',
      source: 'omt',
      'source-layer': 'place',
      minzoom: 4.5,
      filter: ['all', ['==', ['get', 'class'], 'city'], ['<=', ['get', 'rank'], 8]],
      layout: {
        'text-field': NAME as never,
        'text-font': ['Noto Sans Italic'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 4.5, 11, 10, 15],
        'symbol-sort-key': ['get', 'rank'],
      },
      paint: { 'text-color': PALETTE.ink, 'text-halo-color': PALETTE.halo, 'text-halo-width': 1.5 },
    },
  ],
};
