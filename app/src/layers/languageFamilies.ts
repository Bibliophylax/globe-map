import { geoContains } from 'd3';
import type { Feature, FeatureCollection, MultiPolygon, Point } from 'geojson';
import dataUrl from '../data/language-families.json?url';
import type { DataLayer } from './index';
import { darken, drawRegionLabels, labelLayout, labelStyle } from './labels';
import { DATA } from './order';

interface Fam { languages: number; km2: number; genera: [string, number][]; macro: Record<string, number>; examples: string[] }
type Areas<P> = FeatureCollection<MultiPolygon, P>;
interface Data {
  areas: Areas<{ name: string; color: string; edge?: string }>;
  areasLow: Areas<{ name: string; color: string; edge?: string }>; // coarse copy: cheap while morphing / at world zoom
  labels: FeatureCollection<Point, { name: string; area: number; w: number; h: number; text?: string; s0?: number }>;
  info?: Record<string, Fam>;
}

const [FILL, LINE, SEL, NAMES] = ['language-fill', 'language-line', 'language-selected', 'language-names'];
const zoomInterp = (...s: unknown[]) => ['interpolate', ['linear'], ['zoom'], ...s] as never;
let data: Data | null = null;
let loading: Promise<void> | null = null;
type LabelF = Feature<Point, Data['labels']['features'][0]['properties']>;
let labels: LabelF[] = [];

export const languageFamilies: DataLayer = {
  id: 'language-families',
  label: 'Language families',
  swatch: ['#c8452c', '#2f56a6', '#e0a425', '#2a9d8f'],
  attribution: 'Language locations: WALS Online (CC BY 4.0)',

  load: () =>
    (loading ??= fetch(dataUrl).then((r) => r.json()).then((d: Data) => {
      data = d;
      for (const f of [...d.areas.features, ...d.areasLow.features]) f.properties.edge = darken(f.properties.color);
      const styled: LabelF[] = [];
      for (const f of d.labels.features) {
        const [lon, lat] = f.geometry.coordinates, st = labelStyle(f.properties.name, f.properties.w, f.properties.h, lat);
        if (st) styled.push({ ...f, properties: { ...f.properties, ...st, lon, lat } as never });
      }
      d.labels.features = styled;
      labels = styled.sort((a, b) => b.properties.area - a.properties.area);
    })),

  addToGlobe(map, pick) {
    if (!data || map.getSource('language-areas')) return;
    map.addSource('language-areas', { type: 'geojson', data: data.areas });
    map.addSource('language-labels', { type: 'geojson', data: data.labels });
    const before = map.getStyle().layers.find((l) => l.type === 'symbol')?.id; // under basemap labels, first claim on label space
    const hide = { visibility: 'none' } as const;
    map.addLayer({ metadata: DATA, id: FILL, type: 'fill', source: 'language-areas', layout: hide, paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.72 } }, before);
    map.addLayer({ metadata: DATA, id: LINE, type: 'line', source: 'language-areas', layout: hide, paint: { 'line-color': ['get', 'edge'], 'line-opacity': 0.95, 'line-width': zoomInterp(1, 0.7, 8, 1.8) } }, before);
    map.addLayer({ metadata: DATA, id: SEL, type: 'line', source: 'language-areas', layout: hide, filter: ['==', ['get', 'name'], ''], paint: { 'line-color': '#fff', 'line-width': 3 } }, before);
    map.addLayer({ metadata: DATA, id: NAMES, type: 'symbol', source: 'language-labels', layout: { ...hide, ...labelLayout() }, paint: { 'text-color': '#000', 'text-halo-width': 0 } }, before);

    map.on('click', FILL, (e) => pick(e.features?.[0]?.properties?.name ?? null));
    map.on('click', (e) => {
      if (map.getLayoutProperty(FILL, 'visibility') === 'visible' && !map.queryRenderedFeatures(e.point, { layers: [FILL] }).length) pick(null);
    });
    map.on('mousemove', FILL, () => (map.getCanvas().style.cursor = 'pointer'));
    map.on('mouseleave', FILL, () => (map.getCanvas().style.cursor = ''));
  },

  setGlobe(map, { on, palette: p, selected }) {
    for (const id of [FILL, LINE, SEL, NAMES]) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
    if (!map.getLayer(FILL)) return;
    const sel = selected ?? '';
    map.setPaintProperty(FILL, 'fill-opacity', ['case', ['==', ['get', 'name'], sel], 0.92, selected ? 0.35 : 0.72]);
    map.setPaintProperty(SEL, 'line-color', p.text);
    map.setFilter(SEL, ['==', ['get', 'name'], sel]);
    map.setPaintProperty(NAMES, 'text-color', p.text);
  },

  drawFlat({ ctx, path, projection, size, settled, k, palette: p, selected, boxes }) {
    if (!data) return;
    const prec = projection.precision();
    if (!settled) projection.precision(1.2);
    const areas = !settled || k < 2.2 ? data.areasLow : data.areas;
    ctx.save();
    for (const f of areas.features) {
      ctx.globalAlpha = f.properties.name === selected ? 0.92 : selected ? 0.35 : 0.72;
      ctx.beginPath(); path(f); ctx.fillStyle = f.properties.color; ctx.fill();
    }
    ctx.globalAlpha = 0.95; ctx.lineWidth = 1.1;
    for (const f of areas.features) { ctx.beginPath(); path(f); ctx.strokeStyle = f.properties.edge ?? p.ink; ctx.stroke(); }
    const sf = selected && areas.features.find((f) => f.properties.name === selected);
    if (sf) { ctx.globalAlpha = 1; ctx.strokeStyle = p.text; ctx.lineWidth = 3; ctx.beginPath(); path(sf); ctx.stroke(); }
    ctx.restore();
    projection.precision(prec);
    if (settled) drawRegionLabels(ctx, labels.map((f) => ({ ...f.properties, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] })), projection, size, p, boxes);
  },

  pick: (lon, lat) => data?.areas.features.find((f) => geoContains(f, [lon, lat]))?.properties.name ?? null,

  info(name) {
    const f = data?.info?.[name];
    const color = data?.areas.features.find((x) => x.properties.name === name)?.properties.color ?? '#999';
    if (!f) return { title: name, color, facts: [] };
    return {
      title: name, color,
      facts: [
        ['Languages sampled', String(f.languages)],
        ['Branches', String(f.genera.length)],
        ['Approx. area', `${(f.km2 / 1e6).toFixed(1)} million km²`],
        ['Regions', Object.entries(f.macro).map(([k, v]) => `${k} ${v}`).join(' · ')],
      ],
      bars: { title: 'Languages per branch', rows: f.genera },
      chips: { title: 'Examples', items: f.examples },
      note: 'Traditional range, estimated from the locations of sampled languages (WALS). Not current speaker numbers.',
    };
  },
};
