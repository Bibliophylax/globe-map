import { useCallback, useRef, useState } from 'react';
import { DEFAULT_MODE, FADE_MS, MORPH_MS, type Mode } from './config';
import { initialLayerState, type LayerState } from './layers';
import { animate, linear, nextFrame } from './lib/animate';
import { cameraStore } from './lib/camera';
import { Controls } from './views/Controls';
import { FlatView, type FlatHandle } from './views/FlatView';
import { GlobeView, type GlobeHandle } from './views/GlobeView';

export default function App() {
  const [mode, setMode] = useState<Mode>(DEFAULT_MODE);
  const [busy, setBusy] = useState(false);
  const [layers, setLayers] = useState<LayerState>(initialLayerState);

  const globe = useRef<GlobeHandle>(null);
  const flat = useRef<FlatHandle>(null);
  const modeRef = useRef<Mode>(DEFAULT_MODE);
  const busyRef = useRef(false);

  /**
   * Globe -> map:  the D3 canvas (same camera) fades in over MapLibre, then morphs t: 0 -> 1.
   * Map -> globe:  the reverse; MapLibre is first moved to where the map was looking.
   */
  const goTo = useCallback(async (next: Mode) => {
    const g = globe.current;
    const f = flat.current;
    if (!g || !f || busyRef.current || next === modeRef.current) return;
    busyRef.current = true;
    setBusy(true);
    modeRef.current = next;
    setMode(next);

    try {
      if (next === 'flat') {
        f.setGlobeCamera(g.getView());
        f.setMorph(0);
        await animate(FADE_MS, (k) => f.setOpacity(k), linear);
        g.setActive(false);
        await animate(MORPH_MS, (k) => f.setMorph(k));
        f.setInteractive(true);
      } else {
        f.setInteractive(false);
        const focus = f.isMoved() ? f.getFocus() : null;
        await f.resetView();
        const cam = { ...cameraStore.lastGlobe, center: focus ?? cameraStore.lastGlobe.center };
        g.jumpTo(cam);
        g.setActive(true);
        f.setGlobeCamera(cam);
        await nextFrame();
        await animate(MORPH_MS, (k) => f.setMorph(1 - k));
        await animate(FADE_MS, (k) => f.setOpacity(1 - k), linear);
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);

  const toggleLayer = useCallback(
    (id: string) => setLayers((prev) => ({ ...prev, [id]: !prev[id] })),
    [],
  );

  return (
    <div className="stage" data-mode={mode}>
      <GlobeView ref={globe} layers={layers} />
      <FlatView ref={flat} layers={layers} />
      <Controls mode={mode} busy={busy} layers={layers} onMode={goTo} onToggleLayer={toggleLayer} />
    </div>
  );
}
