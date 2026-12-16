import { geoContains } from 'd3';
import type { Feature, MultiPolygon, Point } from 'geojson';
import type { GeoJSONSource } from 'maplibre-gl';
import dataUrl from '../data/political.json?url';
import { fmtYear } from '../lib';
import type { BarRow, DataLayer } from './index';
import { earth } from './earth';
import { drawRegionLabels, labelLayout } from './labels';
import { DATA } from './order';
import { decode, type LabelProps, type PolityProps } from './politicalData';

const [FILL, LINE, SEL, NAMES] = ['political-fill', 'political-line', 'political-selected', 'political-names'];
const zoomInterp = (...s: unknown[]) => ['interpolate', ['linear'], ['zoom'], ...s] as never;
const yearFilter = (y: number) => ['all', ['<=', ['get', 'from'], y], ['>=', ['get', 'to'], y]];
const live = (p: { from: number; to: number }, y: number) => p.from <= y && y <= p.to;
const km2 = (a: number) => (a >= 1e6 ? `${(a / 1e6).toFixed(2)} million km²` : `${Math.round(a).toLocaleString('en')} km²`);

let areas: Feature<MultiPolygon, PolityProps>[] = [];
let low: typeof areas = []; // coarse copy for the morph
let labels: Feature<Point, LabelProps>[] = []; // biggest first
let loading: Promise<void> | null = null, labelYear = NaN;

export const politicalPowers: DataLayer = {
  id: 'political-powers',
  label: 'Political powers',
  swatch: ['#8a6fc2', '#c9a24a', '#4f9d88', '#c2606a'],
  attribution: 'Polities: Cliopatria / Seshat',
  time: { min: -3400, max: 2024, start: 1 },

  load: () =>
    (loading ??= Promise.all([earth.load(), fetch(dataUrl).then((r) => r.json())]).then(([, raw]) => {
      const d = decode(raw);
      areas = d.areas;
      low = d.low;
      labels = d.labels.sort((a, b) => b.properties.area - a.properties.area);
    })),

  addToGlobe(map, pick) {
    if (!areas.length || map.getSource('political-areas')) return;
    map.addSource('political-areas', { type: 'geojson', data: { type: 'FeatureCollection', features: areas }, maxzoom: 8 });
    labelYear = NaN;
    map.addSource('political-labels', { type: 'geojson', data: { type: 'FeatureCollection', features: labels } });
    const before = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
    const hide = { visibility: 'none' } as const, f0 = yearFilter(0) as never;
    map.addLayer({ metadata: DATA, id: FILL, type: 'fill', source: 'political-areas', layout: hide, filter: f0, paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.72 } }, before);
    map.addLayer({ metadata: DATA, id: LINE, type: 'line', source: 'political-areas', layout: hide, filter: f0, paint: { 'line-color': ['get', 'edge'], 'line-opacity': 0.95, 'line-width': zoomInterp(1, 0.7, 8, 1.8) } }, before);
    map.addLayer({ metadata: DATA, id: SEL, type: 'line', source: 'political-areas', layout: hide, filter: f0, paint: { 'line-color': '#fff', 'line-width': 3 } }, before);
    map.addLayer({ metadata: DATA, id: NAMES, type: 'symbol', source: 'political-labels', layout: { ...hide, ...labelLayout() }, paint: { 'text-color': '#000', 'text-halo-width': 0 } }, before);

    map.on('click', FILL, (e) => pick(e.features?.[0]?.properties?.name ?? null));
    map.on('click', (e) => {
      if (map.getLayoutProperty(FILL, 'visibility') === 'visible' && !map.queryRenderedFeatures(e.point, { layers: [FILL] }).length) pick(null);
    });
    map.on('mousemove', FILL, () => (map.getCanvas().style.cursor = 'pointer'));
    map.on('mouseleave', FILL, () => (map.getCanvas().style.cursor = ''));
  },

  setGlobe(map, { on, palette: p, selected, year }) {
    for (const id of [FILL, LINE, SEL, NAMES]) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
    if (!map.getLayer(FILL) || !on) return;
    const sel = selected ?? '', yf = yearFilter(year);
    for (const id of [FILL, LINE]) map.setFilter(id, yf as never);
    if (labelYear !== year) {   // one title per polity for this year (the biggest live border), so none is doubled
      const seen = new Set<string>(), fs = labels.filter((f) => live(f.properties, year) && !seen.has(f.properties.name) && seen.add(f.properties.name));
      (map.getSource('political-labels') as GeoJSONSource).setData({ type: 'FeatureCollection', features: fs });
      labelYear = year;
    }
    map.setFilter(SEL, ['all', yf, ['==', ['get', 'name'], sel]] as never);
    map.setPaintProperty(FILL, 'fill-opacity', ['case', ['==', ['get', 'name'], sel], 0.92, selected ? 0.35 : 0.72]);
    map.setPaintProperty(SEL, 'line-color', p.text);
    map.setPaintProperty(NAMES, 'text-color', p.text);
  },

  drawFlat({ ctx, path, projection, size, settled, palette: p, selected, year, boxes }) {
    const prec = projection.precision();
    if (!settled) projection.precision(1.2);
    const now = (settled ? areas : low).filter((f) => live(f.properties, year));
    ctx.save();
    for (const f of now) {
      ctx.globalAlpha = f.properties.name === selected ? 0.92 : selected ? 0.35 : 0.72;
      ctx.beginPath(); path(f); ctx.fillStyle = f.properties.color; ctx.fill();
    }
    ctx.globalAlpha = 0.95; ctx.lineWidth = 1.1;
    for (const f of now) { ctx.beginPath(); path(f); ctx.strokeStyle = f.properties.edge; ctx.stroke(); }
    const sf = selected && now.find((f) => f.properties.name === selected);
    if (sf) { ctx.globalAlpha = 1; ctx.strokeStyle = p.text; ctx.lineWidth = 3; ctx.beginPath(); path(sf); ctx.stroke(); }
    ctx.restore();
    projection.precision(prec);
    if (settled) drawRegionLabels(ctx, labels.filter((f) => live(f.properties, year)).map((f) => f.properties), projection, size, p, boxes);
  },

  pick(lon, lat, year) {
    let best: Feature<MultiPolygon, PolityProps> | null = null;
    for (const f of areas) {
      if (live(f.properties, year) && (!best || f.properties.area < best.properties.area) && geoContains(f, [lon, lat])) best = f;
    }
    return best?.properties.name ?? null;
  },

  info(name, year) {
    const rows = areas.filter((f) => f.properties.name === name).map((f) => f.properties);
    if (!rows.length) return null;
    const cur = rows.find((r) => live(r, year));
    const p = cur ?? rows[0];
    const span = `${fmtYear(Math.min(...rows.map((r) => r.from)))} – ${fmtYear(Math.max(...rows.map((r) => r.to)))}`;
    return {
      title: name,
      color: p.color,
      facts: cur
        ? [['Mapped', span], ['This border', `${fmtYear(cur.from)} – ${fmtYear(cur.to)}`], ['Area', km2(cur.area)]]
        : [['Not mapped in', fmtYear(year)], ['Mapped', span]],
      link: p.wiki ? { label: 'Wikipedia', href: `https://en.wikipedia.org/wiki/${encodeURIComponent(p.wiki)}` } : undefined,
      note: 'Borders are approximations; historians differ on extents and dates.',
    };
  },

  summary(year) {
    const best = new Map<string, { area: number; color: string }>();
    for (const f of areas) {
      const p = f.properties;
      if (live(p, year) && (best.get(p.name)?.area ?? -1) < p.area) best.set(p.name, { area: p.area, color: p.color });
    }
    const rows: BarRow[] = [...best].sort((a, b) => b[1].area - a[1].area).slice(0, 8).map(([n, v]) => [n, +(v.area / 1e6).toFixed(2), v.color]);
    return { count: best.size, label: 'polities mapped', bars: { title: 'Largest polities (million km²)', rows } };
  },
};
