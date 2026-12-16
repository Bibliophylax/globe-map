import type { Feature, MultiPolygon, Point } from 'geojson';
import { darken, labelStyle } from './labels';

/** political.json: polity rows valid from..to (inclusive; negative = BC), geometry delta-encoded in 1/unit degrees. */
export interface Raw {
  unit: number;
  names: [string, string][];
  rows: [number, number, number, number, string, number, number, number, number, number[][][]][]; // name, from, to, area, wiki, lon, lat, w, h, polygons
}
export interface PolityProps { name: string; color: string; edge: string; from: number; to: number; area: number; wiki: string }
export interface LabelProps { name: string; from: number; to: number; area: number; lon: number; lat: number; w: number; h: number; text: string; s0: number }

export function decode(d: Raw) {
  const k = 1 / d.unit, edges = d.names.map(([, c]) => darken(c));
  const areas: Feature<MultiPolygon, PolityProps>[] = [], low: typeof areas = [], labels: Feature<Point, LabelProps>[] = [];
  const rings = (polys: number[][][], step: number) =>
    polys.map((poly) => poly.map((flat) => {
      const pts: number[][] = [];
      let x = 0, y = 0;
      for (let i = 0; i < flat.length; i += 2) pts.push([(x += flat[i]) * k, (y += flat[i + 1]) * k]);
      const s = pts.length > 60 ? step : 1;       // coarse copy for the morph: every s-th vertex
      const out = s > 1 ? pts.filter((_, i) => i % s === 0 || i === pts.length - 1) : pts;
      out.push([...out[0]]);
      return out;
    }));
  d.rows.forEach(([ni, from, to, area, wiki, lon, lat, w, h, polys], id) => {
    const [raw, color] = d.names[ni], name = raw.replace(/^\((.*)\)$/, '$1'); // Cliopatria marks some entries "(Name)"
    const properties = { name, color, edge: edges[ni], from, to, area, wiki };
    areas.push({ type: 'Feature', id, properties, geometry: { type: 'MultiPolygon', coordinates: rings(polys, 1) } });
    low.push({ type: 'Feature', id, properties, geometry: { type: 'MultiPolygon', coordinates: rings(polys, 4) } });
    const st = labelStyle(name, w, h, lat);
    if (st) labels.push({ type: 'Feature', properties: { name, from, to, area, lon, lat, w, h, ...st }, geometry: { type: 'Point', coordinates: [lon, lat] } });
  });
  return { areas, low, labels };
}
