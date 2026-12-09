import type { Feature, FeatureCollection, MultiPolygon, Point } from 'geojson';
import dataUrl from '../data/language-families.json?url';
import { PALETTE } from '../skin/medieval';
import type { DataLayer } from './types';

interface AreaProps {
  name: string;
  color: string;
  languages: number;
  rank: number;
}
interface LabelProps {
  name: string;
  size: number;
  area: number;
}
interface Data {
  areas: FeatureCollection<MultiPolygon, AreaProps>;
  /** Coarse copy: cheap to draw while morphing and at world-view zoom. */
  areasLow: FeatureCollection<MultiPolygon, Pick<AreaProps, 'name' | 'color'>>;
  labels: FeatureCollection<Point, LabelProps>;
}

const SRC_AREAS = 'language-areas';
const SRC_LABELS = 'language-labels';
const LAYER_IDS = ['language-fill', 'language-line', 'language-names'] as const;
const FILL_OPACITY = 0.6;

let data: Data | null = null;
let loading: Promise<void> | null = null;
let labelsBySize: Feature<Point, LabelProps>[] = [];

export const languageFamilies: DataLayer = {
  id: 'language-families',
  label: 'Language families',
  swatch: ['#c8452c', '#2f56a6', '#e0a425', '#2a9d8f'],
  attribution: 'Language locations: WALS Online (CC BY 4.0)',

  load() {
    loading ??= fetch(dataUrl)
      .then((r) => r.json() as Promise<Data>)
      .then((d) => {
        data = d;
        labelsBySize = [...d.labels.features].sort((a, b) => b.properties.area - a.properties.area);
      });
    return loading;
  },

  addToGlobe(map) {
    if (!data || map.getSource(SRC_AREAS)) return;
    map.addSource(SRC_AREAS, { type: 'geojson', data: data.areas });
    map.addSource(SRC_LABELS, { type: 'geojson', data: data.labels });
    // Sit under the basemap's own labels, but claim label space before them.
    const before = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
    const hidden = { visibility: 'none' } as const;
    map.addLayer(
      {
        id: LAYER_IDS[0],
        type: 'fill',
        source: SRC_AREAS,
        layout: hidden,
        paint: { 'fill-color': ['get', 'color'], 'fill-opacity': FILL_OPACITY },
      },
      before,
    );
    map.addLayer(
      {
        id: LAYER_IDS[1],
        type: 'line',
        source: SRC_AREAS,
        layout: hidden,
        paint: {
          'line-color': PALETTE.ink,
          'line-opacity': 0.4,
          'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.4, 8, 1.2],
        },
      },
      before,
    );
    map.addLayer(
      {
        id: LAYER_IDS[2],
        type: 'symbol',
        source: SRC_LABELS,
        layout: {
          ...hidden,
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Italic'],
          'text-size': [
            'interpolate',
            ['linear'],
            ['zoom'],
            1,
            ['*', ['get', 'size'], 0.8],
            7,
            ['*', ['get', 'size'], 1.3],
          ],
          'text-letter-spacing': 0.05,
          'text-max-width': 7,
          'symbol-sort-key': ['*', ['get', 'area'], -1],
          'text-padding': 3,
        },
        paint: {
          'text-color': '#24160a',
          'text-halo-color': PALETTE.halo,
          'text-halo-width': 1.8,
        },
      },
      before,
    );
  },

  setGlobeVisible(map, visible) {
    for (const id of LAYER_IDS) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
    }
  },

  drawFlat({ ctx, path, projection, size, settled, k }) {
    if (!data) return;
    const precision = projection.precision();
    if (!settled) projection.precision(1.2); // cheaper frames while morphing

    const areas = !settled || k < 2.2 ? data.areasLow : data.areas;
    ctx.save();
    ctx.globalAlpha = FILL_OPACITY;
    for (const f of areas.features) {
      ctx.beginPath();
      path(f);
      ctx.fillStyle = f.properties.color;
      ctx.fill();
    }
    ctx.globalAlpha = 0.4;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (const f of areas.features) path(f);
    ctx.stroke();
    ctx.restore();

    if (!settled) {
      projection.precision(precision);
      return;
    }
    projection.precision(precision);

    // Names: biggest territories first, skip anything that would overlap.
    const scale = 0.85 + 0.17 * Math.log2(k);
    const boxes: [number, number, number, number][] = [];
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const f of labelsBySize) {
      const xy = projection(f.geometry.coordinates as [number, number]);
      if (!xy || xy[0] < -40 || xy[1] < -20 || xy[0] > size.w + 40 || xy[1] > size.h + 20) continue;
      const px = f.properties.size * scale;
      ctx.font = `italic ${px.toFixed(1)}px system-ui, 'Segoe UI', sans-serif`;
      const w = ctx.measureText(f.properties.name).width;
      const box: [number, number, number, number] = [xy[0] - w / 2 - 3, xy[1] - px / 2 - 2, xy[0] + w / 2 + 3, xy[1] + px / 2 + 2];
      if (boxes.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
      boxes.push(box);
      ctx.lineWidth = 3.4;
      ctx.strokeStyle = PALETTE.halo;
      ctx.strokeText(f.properties.name, xy[0], xy[1]);
      ctx.fillStyle = '#24160a';
      ctx.fillText(f.properties.name, xy[0], xy[1]);
    }
    ctx.restore();
  },
};
