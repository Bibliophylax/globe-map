/// <reference lib="webworker" />
import { loadIndex, loadTex, renderTile, yearGrid } from './render';

/** Renders Paleo Earth tiles off the main thread (paleo/index.ts keeps a small pool of these). */
type Msg = { id: number; ka: number; z: number; x: number; y: number } | { warm: number[] };

self.onmessage = async (e: MessageEvent<Msg>) => {
  const m = e.data;
  if ('warm' in m) {   // fetch and decode the data ahead of the first tile, saying what is ready (the loading screen lists it)
    const post = (stage: string) => (self as unknown as Worker).postMessage({ stage });
    await loadIndex().then(() => post('sea')).catch(() => {});
    await Promise.all([Promise.all(m.warm.map((ka) => yearGrid(ka))).then(() => post('ice')), loadTex().then(() => post('biomes'))]).catch(() => {});
    return;
  }
  try {
    const img = await renderTile(m.ka, m.z, m.x, m.y);
    (self as unknown as Worker).postMessage({ id: m.id, buf: img.data.buffer }, [img.data.buffer]);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id: m.id, error: String(err) });
  }
};
