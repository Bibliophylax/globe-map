import {
  geoGraticule10,
  geoPath,
  select,
  zoom as d3zoom,
  zoomIdentity,
  zoomTransform,
  type ZoomBehavior,
} from 'd3';
import { useCallback, useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { FLAT_MAX_ZOOM } from '../config';
import { flatProjection, isIdentity } from '../geo/flat';
import { morphProjection } from '../geo/morph';
import type { GlobeCamera, Size } from '../geo/types';
import { loadWorld, type World } from '../geo/world';
import { LAYERS, type LayerState } from '../layers';
import { prefersReducedMotion } from '../lib/animate';
import { cameraStore } from '../lib/camera';
import { PALETTE } from '../skin/medieval';

export interface FlatHandle {
  /** 0 = globe (matches MapLibre), 1 = flat map. */
  setMorph(t: number): void;
  setGlobeCamera(cam: GlobeCamera): void;
  setOpacity(o: number): void;
  setInteractive(on: boolean): void;
  /** True if the user has zoomed, panned or turned the map. */
  isMoved(): boolean;
  /** lon/lat under the screen centre. */
  getFocus(): [number, number] | null;
  resetView(): Promise<void>;
}

interface Props {
  ref?: Ref<FlatHandle>;
  layers: LayerState;
}

const sphere = { type: 'Sphere' } as const;
const graticule = geoGraticule10();

export function FlatView({ ref, layers }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<World | null>(null);
  const zoomer = useRef<ZoomBehavior<HTMLCanvasElement, unknown> | null>(null);
  const raf = useRef(0);
  const s = useRef({
    t: 1,
    camera: cameraStore.lastGlobe,
    size: { w: 0, h: 0 } as Size,
    dpr: 1,
    interactive: false,
    layers,
  });
  s.current.layers = layers;

  const render = useCallback(() => {
    raf.current = 0;
    const cv = canvas.current;
    if (!cv) return;
    const st = s.current;
    const { w, h } = st.size;
    if (!w || !h) return;
    const ctx = cv.getContext('2d')!;
    ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const zt = zoomTransform(cv);
    const settled = st.t >= 1;
    const projection = settled
      ? flatProjection(st.size, zt)
      : morphProjection({ t: st.t, size: st.size, camera: st.camera });
    const path = geoPath(projection, ctx);

    ctx.beginPath();
    path(sphere);
    ctx.fillStyle = PALETTE.sea;
    ctx.fill();

    ctx.beginPath();
    path(graticule);
    ctx.strokeStyle = PALETTE.graticule;
    ctx.lineWidth = 0.6;
    ctx.stroke();

    const wd = world.current;
    if (wd) {
      ctx.beginPath();
      path(wd.land);
      ctx.fillStyle = PALETTE.land;
      ctx.fill();
    }

    for (const layer of LAYERS) {
      if (st.layers[layer.id]) layer.drawFlat({ ctx, path, projection, size: st.size, settled, k: zt.k });
    }

    if (wd) {
      ctx.beginPath();
      path(wd.land);
      ctx.strokeStyle = PALETTE.ink;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.globalAlpha = 1;

      ctx.beginPath();
      path(wd.borders);
      ctx.setLineDash([3, 2]);
      ctx.strokeStyle = PALETTE.border;
      ctx.lineWidth = 0.6;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.beginPath();
    path(sphere);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }, []);

  const requestDraw = useCallback(() => {
    if (!raf.current) raf.current = requestAnimationFrame(render);
  }, [render]);

  useEffect(() => {
    const cv = canvas.current!;
    const box = wrap.current!;

    const zb = d3zoom<HTMLCanvasElement, unknown>()
      .scaleExtent([1, FLAT_MAX_ZOOM])
      .filter((e: Event) => {
        const ev = e as MouseEvent;
        return s.current.interactive && (!ev.ctrlKey || e.type === 'wheel') && !ev.button;
      })
      .on('zoom', requestDraw);
    zoomer.current = zb;
    select(cv).call(zb);

    const resize = () => {
      const w = box.clientWidth;
      const h = box.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      s.current.size = { w, h };
      s.current.dpr = dpr;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      // Horizontal drag is unlimited (it turns the map); vertical pan stays inside the map.
      zb.extent([[0, 0], [w, h]]).translateExtent([[-1e9, 0], [1e9, h]]);
      requestDraw();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(box);
    resize();

    loadWorld().then((w) => {
      world.current = w;
      requestDraw();
    });
    for (const l of LAYERS) l.load().then(requestDraw);

    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf.current);
      raf.current = 0;
      select(cv).on('.zoom', null);
    };
  }, [requestDraw]);

  useEffect(requestDraw, [layers, requestDraw]);

  useImperativeHandle(ref, () => ({
    setMorph(t) {
      s.current.t = t;
      requestDraw();
    },
    setGlobeCamera(cam) {
      s.current.camera = cam;
      requestDraw();
    },
    setOpacity(o) {
      if (canvas.current) canvas.current.style.opacity = String(o);
      if (o > 0) requestDraw();
    },
    setInteractive(on) {
      s.current.interactive = on;
      if (canvas.current) canvas.current.style.pointerEvents = on ? 'auto' : 'none';
    },
    isMoved() {
      return canvas.current ? !isIdentity(zoomTransform(canvas.current)) : false;
    },
    getFocus() {
      const cv = canvas.current;
      if (!cv) return null;
      const { w, h } = s.current.size;
      const p = flatProjection(s.current.size, zoomTransform(cv)).invert?.([w / 2, h / 2]);
      return p ? [p[0], p[1]] : null;
    },
    resetView() {
      const cv = canvas.current;
      const zb = zoomer.current;
      if (!cv || !zb || isIdentity(zoomTransform(cv))) return Promise.resolve();
      return new Promise<void>((resolve) => {
        const sel = select(cv);
        if (prefersReducedMotion()) {
          sel.call(zb.transform, zoomIdentity);
          resolve();
          return;
        }
        sel
          .transition()
          .duration(450)
          .call(zb.transform, zoomIdentity)
          .on('end interrupt', () => resolve());
      });
    },
  }));

  return (
    <div ref={wrap} className="layer">
      <canvas ref={canvas} className="flat-canvas" style={{ opacity: 0, pointerEvents: 'none' }} />
    </div>
  );
}
