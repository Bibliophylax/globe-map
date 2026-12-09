import { languageFamilies } from './languageFamilies';
import type { DataLayer } from './types';

/** Add new data layers here; the UI switches and both renderers pick them up. */
export const LAYERS: DataLayer[] = [languageFamilies];

export type LayerState = Record<string, boolean>;
export const initialLayerState = (): LayerState => Object.fromEntries(LAYERS.map((l) => [l.id, false]));
