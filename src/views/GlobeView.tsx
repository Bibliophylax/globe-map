import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { DEFAULT_CENTER, DEFAULT_FOV_DEG, GLOBE_MAX_ZOOM, GLOBE_MIN_ZOOM } from '../config';
import { fitZoom } from '../geo/globeModel';
import type { GlobeCamera } from '../geo/types';
import { LAYERS, type LayerState } from '../layers';
import { cameraStore } from '../lib/camera';
import { MEDIEVAL_STYLE } from '../skin/medieval';

export interface GlobeHandle {
  getView(): GlobeCamera;
  jumpTo(view: Pick<GlobeCamera, 'center' | 'zoom'>): void;
  /** Show or hide the map (hidden while the world map is on screen). */
  setActive(active: boolean): void;
}

interface Props {
  ref?: Ref<GlobeHandle>;
  layers: LayerState;
}

export function GlobeView({ ref, layers }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const layersRef = useRef(layers);
  layersRef.current = layers;
  const applyLayers = useRef<() => void>(() => {});

  useEffect(() => {
    const el = host.current!;
    const map = new maplibregl.Map({
      container: el,
      style: MEDIEVAL_STYLE,
      center: DEFAULT_CENTER,
      zoom: fitZoom({ w: el.clientWidth, h: el.clientHeight }, DEFAULT_CENTER[1]),
      minZoom: GLOBE_MIN_ZOOM,
      maxZoom: GLOBE_MAX_ZOOM,
      maxPitch: 0,
      dragRotate: false,
      pitchWithRotate: false,
      keyboard: false, // mouse only
      attributionControl: false,
      canvasContextAttributes: { antialias: true },
    });
    mapRef.current = map;
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
    map.on('style.load', () => map.setProjection({ type: 'globe' }));

    const remember = () => {
      const c = map.getCenter();
      let fov = DEFAULT_FOV_DEG;
      try {
        fov = map.getVerticalFieldOfView() || DEFAULT_FOV_DEG;
      } catch {
        /* keep default */
      }
      cameraStore.lastGlobe = { center: [c.lng, c.lat], zoom: map.getZoom(), fov };
    };
    map.on('move', remember);

    // Data layers: add their MapLibre layers once the style and the data are both ready.
    const styleReady = new Promise<void>((res) => map.once('load', () => res()));
    const ready = new Set<string>();
    applyLayers.current = () => {
      for (const l of LAYERS) {
        if (ready.has(l.id)) l.setGlobeVisible(map, !!layersRef.current[l.id]);
      }
    };
    for (const l of LAYERS) {
      Promise.all([l.load(), styleReady]).then(() => {
        if (mapRef.current !== map) return;
        l.addToGlobe(map);
        ready.add(l.id);
        applyLayers.current();
      });
    }

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => applyLayers.current(), [layers]);

  useImperativeHandle(ref, () => ({
    getView() {
      const map = mapRef.current;
      if (!map) return cameraStore.lastGlobe;
      const c = map.getCenter();
      return { center: [c.lng, c.lat], zoom: map.getZoom(), fov: cameraStore.lastGlobe.fov };
    },
    jumpTo(view) {
      mapRef.current?.jumpTo({ center: view.center, zoom: view.zoom });
    },
    setActive(a) {
      if (wrap.current) wrap.current.style.visibility = a ? 'visible' : 'hidden';
      if (a) mapRef.current?.resize();
    },
  }));

  return (
    <div ref={wrap} className="layer">
      <div ref={host} className="map-host" />
    </div>
  );
}
