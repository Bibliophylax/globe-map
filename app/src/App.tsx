import { useCallback, useRef, useState } from 'react';
import { LAYERS, type LayerFlags, type Selection } from './layers';
import { animate, C, camera, linear, nextFrame, type Mode } from './lib';
import { DEFAULT_SKIN, type SkinId } from './skins';
import { Controls } from './views/Controls';
import { Dock } from './views/Dock';
import { FlatView, type FlatHandle } from './views/FlatView';
import { GlobeView, type GlobeHandle } from './views/GlobeView';
import { Loading } from './views/Loading';
import { TimeDock } from './views/TimeDock';
import { Timeline } from './views/Timeline';

export default function App() {
  const [mode, setMode] = useState<Mode>('globe');
  const [busy, setBusy] = useState(false);
  const [skin, setSkin] = useState<SkinId>(DEFAULT_SKIN);
  const [layers, setLayers] = useState<LayerFlags>(() => Object.fromEntries(LAYERS.map((l) => [l.id, false])));
  const [sel, setSel] = useState<Selection>(null);
  const [year, setYear] = useState(1);
  const [timeOpen, setTimeOpen] = useState(true);

  const globe = useRef<GlobeHandle>(null);
  const flat = useRef<FlatHandle>(null);
  const cur = useRef<Mode>('globe');
  const working = useRef(false);

  /** Globe -> map: the d3 canvas (same camera) fades in over MapLibre, then morphs 0 -> 1. Map -> globe: reverse. */
  const goTo = useCallback(async (next: Mode) => {
    const g = globe.current, f = flat.current;
    if (!g || !f || working.current || next === cur.current) return;
    working.current = true; cur.current = next; setBusy(true); setMode(next);
    try {
      if (next === 'flat') {
        f.setGlobeCamera(g.getView()); f.setMorph(0);
        await animate(C.fadeMs, f.setOpacity, linear);
        g.setActive(false);
        await animate(C.morphMs, f.setMorph);
        f.setInteractive(true);
      } else {
        f.setInteractive(false);
        const focus = f.isMoved() ? f.getFocus() : null;
        await f.resetView();
        const cam = { ...camera.last, center: focus ?? camera.last.center };
        g.jumpTo(cam); g.setActive(true); f.setGlobeCamera(cam);
        await nextFrame();
        await animate(C.morphMs, (k) => f.setMorph(1 - k));
        await animate(C.fadeMs, (k) => f.setOpacity(1 - k), linear);
      }
    } finally { working.current = false; setBusy(false); }
  }, []);

  const pick = useCallback((layer: string, name: string | null) => setSel(name ? { layer, name } : null), []);
  // one layer at a time (their polygons would overlap)
  const toggle = (id: string) => {
    const l = LAYERS.find((x) => x.id === id);
    if (l?.time && !layers[id]) setYear((y) => (y < l.time!.min || y > l.time!.max ? l.time!.start : y));
    setTimeOpen(true);
    if (l?.skins && !layers[id] && !l.skins.includes(skin)) setSkin(l.skins[0]);   // e.g. no satellite under Physical features
    setLayers((p) => Object.fromEntries(LAYERS.map((x) => [x.id, x.id === id && !p[id]])));
  };

  const layer = LAYERS.find((l) => layers[l.id]) ?? null;
  const active = sel && layer?.id === sel.layer ? sel : null;
  const info = active ? layer!.info(active.name, year) : null;
  const time = layer?.time;

  return (
    <div className="stage" data-time={!!time}>
      <GlobeView ref={globe} skin={skin} layers={layers} selected={active?.name ?? null} year={year} onPick={pick} />
      <FlatView ref={flat} skin={skin} layers={layers} selected={active?.name ?? null} year={year} onPick={pick} />
      <Loading />
      <Controls mode={mode} busy={busy} skin={skin} layers={layers} onMode={goTo} onSkin={setSkin} onToggleLayer={toggle} />
      <div className="right-col">
        {info && <Dock info={info} onClose={() => setSel(null)} />}
        {time && layer && timeOpen && <TimeDock year={year} summary={layer.summary?.(year) ?? null} onClose={() => setTimeOpen(false)} />}
      </div>
      {time && !timeOpen && <button type="button" className="panel reopen" onClick={() => setTimeOpen(true)}>Year data</button>}
      {time && <Timeline year={year} min={time.min} max={time.max} stops={time.stops} onChange={setYear} />}
    </div>
  );
}
