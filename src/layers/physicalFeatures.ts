import { earth } from './earth';
import type { DataLayer } from './index';

/** The earth itself is the data: coast, ice and vegetation through 120,000 years (layers/earth.ts). Outlines of deserts, ranges, rivers and lakes
 *  were removed until a reliable time-aware source is found. */
export const physicalFeatures: DataLayer = {
  id: 'physical-features',
  label: 'Physical features',
  swatch: ['#d9b864', '#5f9358', '#a9b9a6', '#f3f7fb'],
  ownsEarth: true,
  skins: ['parchment'],   // no satellite: the imagery shows today's coast
  attribution: 'Coast and ice: ICE-6G_C (Peltier et al. 2015); vegetation: Beyer et al. 2020; Natural Earth',
  // 2 ka steps before 12,000 BC, 1 ka after; the axis gives the last millennia more room
  time: { min: -118050, max: 2024, start: -18050, stops: [[-118050, 0], [-12000, 0.5], [-3400, 0.72], [0, 0.9], [2024, 1]] },
  load: () => earth.load(),
  addToGlobe() {},
  setGlobe() {},
  drawFlat() {},
  pick: () => null,
  info: () => null,
  summary(year) {
    const e = earth.summary(year);
    return {
      count: Math.round(e.ka * 10) / 10, label: 'ka BP',
      bars: { title: 'Earth at this time', rows: [['Sea level below today (m)', Math.max(0, -e.level), '#4a7fa5'], ['Ice sheets (million km²)', e.ice, '#9fb6c9'], ['Land exposed by low sea (million km²)', e.land, '#c9a24a']] },
    };
  },
};
