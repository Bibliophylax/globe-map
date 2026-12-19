import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { fitZoom } from '../geo';
import { LAYERS, ownsEarth, type LayerFlags } from '../layers';
import { earth } from '../layers/earth';
import { C, camera, type GlobeCamera } from '../lib';
import { applySkin, paletteFor, SKINS, skinById, STYLE, type SkinId } from '../skins';

maplibregl.setWorkerUrl(workerUrl); // Vite dev pre-bundling moves maplibre away from its worker file

export interface GlobeHandle {
  getView(): GlobeCamera;
  jumpTo(v: Pick<GlobeCamera, 'center' | 'zoom'>): void;
  setActive(active: boolean): void;
}
interface Props {
  ref?: Ref<GlobeHandle>;
  skin: SkinId;
  layers: LayerFlags;
  selected: string | null;
  year: number;
  onPick(layer: string, name: string | null): void;
}

export function GlobeView({ ref, skin, layers, selected, year, onPick }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const props = useRef({ skin, layers, selected, year, onPick });
  props.current = { skin, layers, selected, year, onPick };
  const apply = useRef(() => {});

  useEffect(() => {
    const el = host.current!;
    skinById(props.current.skin).load();   // fetch the skin's data while the map and the era earth load
    const map = new maplibregl.Map({
      container: el, style: STYLE, center: C.center,
      zoom: fitZoom({ w: el.clientWidth, h: el.clientHeight }, C.center[1]),
      minZoom: C.minZoom, maxZoom: C.maxZoom, maxPitch: 0,
      dragRotate: false, pitchWithRotate: false, keyboard: false, // mouse only
      attributionControl: false, canvasContextAttributes: { antialias: true },
    });
    mapRef.current = map; (globalThis as unknown as { __map: unknown }).__map = map; map.on('error', (e) => console.log('maperr', String(e.error)));
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
    map.on('style.load', () => map.setProjection({ type: 'globe' }));
    map.on('move', () => {
      const c = map.getCenter();
      let fov = C.fov;
      try { fov = map.getVerticalFieldOfView() || C.fov; } catch { /* keep default */ }
      camera.last = { center: [c.lng, c.lat], zoom: map.getZoom(), fov };
    });

    let ready = false, idle = false;
    map.once('idle', () => { idle = true; apply.current(); });
    const added = new Set<string>();
    let earthReady = false;
    const skinsAdded = new Set<SkinId>();
    /** Every skin the same way: once the earth is in (skins sit around it), fetch the skin's data the first time it is shown, add its layers. */
    const addSkin = (id: SkinId) => {
      skinById(id).load();   // start the download at once, in parallel with the era earth
      if (!earthReady || skinsAdded.has(id)) return;
      skinsAdded.add(id);
      skinById(id).load().then(() => { if (mapRef.current === map) skinById(id).addToGlobe(map, () => apply.current()); apply.current(); });
    };
    apply.current = () => {
      if (!ready) return;
      const p = props.current;
      const dim = LAYERS.some((l) => p.layers[l.id]), timed = ownsEarth(p.layers);
      for (const sk of SKINS) if (sk.id === p.skin || idle) addSkin(sk.id);   // the other skins are prepared once the first view is up, so switching is instant
      applySkin(map, p.skin, { dim, timed });
      if (earthReady) earth.setGlobe(map, { on: timed, palette: paletteFor(p.skin), year: p.year, skin: p.skin });
      for (const l of LAYERS) if (added.has(l.id)) l.setGlobe(map, { on: !!p.layers[l.id], palette: paletteFor(p.skin), selected: p.selected, year: p.year });
    };
    const loaded = new Promise<void>((res) => map.once('load', () => ((ready = true), res())));
    for (const l of LAYERS) {
      Promise.all([l.load(), loaded]).then(() => {
        if (mapRef.current !== map) return;
        l.addToGlobe(map, (name) => props.current.onPick(l.id, name));
        added.add(l.id);
        apply.current();
      });
    }
    loaded.then(() => apply.current());
    earth.load().then(() => loaded.then(() => {
      if (mapRef.current !== map) return;
      earth.addToGlobe(map);
      earthReady = true;
      apply.current();
    }));
    return () => { map.remove(); mapRef.current = null; };
  }, []);

  useEffect(() => apply.current(), [skin, layers, selected, year]);

  useImperativeHandle(ref, () => ({
    getView() {
      const m = mapRef.current;
      if (!m) return camera.last;
      const c = m.getCenter();
      return { center: [c.lng, c.lat], zoom: m.getZoom(), fov: camera.last.fov };
    },
    jumpTo: (v) => void mapRef.current?.jumpTo({ center: v.center, zoom: v.zoom }),
    setActive(a) {
      if (wrap.current) wrap.current.style.visibility = a ? 'visible' : 'hidden';
      if (a) mapRef.current?.resize();
    },
  }));

  return <div ref={wrap} className="layer"><div ref={host} className="map-host" /></div>;
}
