import { geoClipAntimeridian, geoClipCircle, geoEqualEarthRaw, geoProjection, type GeoProjection } from 'd3';
import { feature, mesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, MultiLineString, MultiPolygon, Polygon } from 'geojson';
import url50 from 'world-atlas/countries-50m.json?url';
import url110 from 'world-atlas/countries-110m.json?url';
import { C, type GlobeCamera, type Size } from './lib';

const RAD = Math.PI / 180;
type Raw = (lambda: number, phi: number) => [number, number];
const flatRaw = geoEqualEarthRaw as Raw;

// ---- Globe: a model of MapLibre's camera (radius ~ worldSize / 2π / cos lat, vertical perspective) ----
export function globeModel(cam: GlobeCamera, height: number) {
  const R = (C.tile * 2 ** cam.zoom) / (2 * Math.PI) / Math.cos(Math.min(Math.abs(cam.center[1]), C.maxLat) * RAD);
  const P = 1 + ((0.5 / Math.tan((cam.fov * RAD) / 2)) * height) / R;
  return { R, P, horizon: Math.acos(1 / P) };
}

/** Zoom at which the globe fills `fill` of the smaller viewport side. */
export const fitZoom = (s: Size, lat: number, fill = 0.36) =>
  Math.log2((fill * Math.min(s.w, s.h) * 2 * Math.PI * Math.cos(Math.min(Math.abs(lat), C.maxLat) * RAD)) / C.tile);

/** Raw globe projection in units of R: perspective view, with the far side unfolded outward
 *  (rather than folded back), so it can be blended into a flat map. */
function globeRaw(P: number): Raw {
  const rh = Math.sqrt((P - 1) / (P + 1));
  const ch = Math.acos(1 / P);
  return (lambda, phi) => {
    const cosPhi = Math.cos(phi);
    const cosc = Math.max(-1, Math.min(1, cosPhi * Math.cos(lambda)));
    const c = Math.acos(cosc), sinc = Math.sin(c);
    if (sinc < 1e-12) return [0, 0];
    let r = ((P - 1) * sinc) / (P - cosc);
    if (c > ch) r = 2 * rh - r;
    const k = r / sinc;
    return [k * cosPhi * Math.sin(lambda), k * Math.sin(phi)];
  };
}

// ---- Flat map (Equal Earth) ----
export interface ZoomState { k: number; x: number; y: number }
export const isIdentity = (z: ZoomState) => z.k < 1.001 && Math.abs(z.x) < 0.5 && Math.abs(z.y) < 0.5;

/** Scale of the flat map: its flat top and bottom (the poles) touch the top and bottom of the screen; on a narrow screen the sides run off and can be panned to. */
export const fitFlat = (s: Size) => s.h / (2 * flatRaw(0, Math.PI / 2)[1]);
/** Half the width of the flat map at zoom 1, in px. */
export const flatHalfWidth = (s: Size) => fitFlat(s) * flatRaw(Math.PI, 0)[0];

export const flatProjection = (s: Size, z: ZoomState): GeoProjection =>
  geoProjection(flatRaw)
    .rotate([-C.meridian, 0])
    .scale(fitFlat(s) * z.k)
    .translate([(s.w / 2) * z.k + z.x, (s.h / 2) * z.k + z.y])
    .clipExtent([[0, 0], [s.w, s.h]])
    .precision(0.3);

// ---- Morph: one projection from the globe view (t=0) to the flat map (t=1) ----
export function morphProjection(t: number, size: Size, cam: GlobeCamera): GeoProjection {
  const g = globeModel(cam, size.h), rawG = globeRaw(g.P), s1 = fitFlat(size), a = 1 - t;
  const raw: Raw = (l, p) => {
    const gp = rawG(l, p);
    if (t <= 0) return [g.R * gp[0], g.R * gp[1]];
    const fp = flatRaw(l, p);
    return [a * g.R * gp[0] + t * s1 * fp[0], a * g.R * gp[1] + t * s1 * fp[1]];
  };
  const lon0 = -cam.center[0];
  const dLon = ((((-C.meridian - lon0) % 360) + 540) % 360) - 180;       // shortest way round
  const angle = g.horizon + (Math.PI - 1e-3 - g.horizon) * Math.min(1, t / 0.55); // far side unrolls from the limb
  return geoProjection(raw)
    .scale(1)
    .translate([size.w / 2, size.h / 2])
    .rotate([lon0 + dLon * t, -cam.center[1] * a])
    .preclip((s) => geoClipAntimeridian(geoClipCircle(angle)(s)))
    .precision(0.3);
}

// ---- World data (Natural Earth via world-atlas): 50 m when settled, 110 m while morphing ----
export interface World {
  land: Feature<MultiPolygon | Polygon>; borders: MultiLineString;
  landLow: Feature<MultiPolygon | Polygon>; bordersLow: MultiLineString;
  countries: FeatureCollection<MultiPolygon | Polygon, { name: string }>;
}
const parse = (t: Topology) => {
  const o = t.objects as Record<string, GeometryCollection>;
  return { land: feature(t, o.land) as unknown as World['land'], borders: mesh(t, o.countries, (a, b) => a !== b), countries: feature(t, o.countries) as unknown as World['countries'] };
};
let world: Promise<World> | null = null;
export const loadWorld = () =>
  (world ??= Promise.all([url50, url110].map((u) => fetch(u).then((r) => r.json() as Promise<Topology>))).then(([hi, lo]) => {
    const a = parse(hi), b = parse(lo);
    return { ...a, landLow: b.land, bordersLow: b.borders };
  }));
