import { feature, mesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, MultiLineString, MultiPolygon, Polygon } from 'geojson';
import countriesUrl from 'world-atlas/countries-110m.json?url';

export interface World {
  land: Feature<MultiPolygon | Polygon>;
  countries: FeatureCollection<Polygon | MultiPolygon, { name: string }>;
  borders: MultiLineString;
}

let cache: Promise<World> | null = null;

/** 110 m Natural Earth via world-atlas. For more detail, use countries-50m.json. */
export function loadWorld(): Promise<World> {
  cache ??= fetch(countriesUrl)
    .then((r) => r.json() as Promise<Topology>)
    .then((topo) => {
      const objects = topo.objects as Record<string, GeometryCollection>;
      return {
        land: feature(topo, objects.land) as unknown as World['land'],
        countries: feature(topo, objects.countries) as unknown as World['countries'],
        borders: mesh(topo, objects.countries, (a, b) => a !== b),
      };
    });
  return cache;
}
