import { geoGraticule10, geoPath, pointer, select, zoom as d3zoom, zoomIdentity, zoomTransform, type ZoomBehavior } from 'd3';
import { useCallback, useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { flatProjection, isIdentity, loadWorld, morphProjection, type World } from '../geo';
import { LAYERS, ownsEarth, type LayerFlags } from '../layers';
import { earth } from '../layers/earth';
import { C, camera, reducedMotion, type GlobeCamera, type Size } from '../lib';
import { paletteFor, skinById, type SkinId } from '../skins';
import { drawBasemapLabels } from './basemapLabels';

export interface FlatHandle {
  setMorph(t: number): void; // 0 = globe, 1 = flat map
  setGlobeCamera(cam: GlobeCamera): void;
  setOpacity(o: number): void;
  setInteractive(on: boolean): void;
  isMoved(): boolean;
  getFocus(): [number, number] | null;
  resetView(): Promise<void>;
}
interface Props {
  ref?: Ref<FlatHandle>;
  skin: SkinId;
  layers: LayerFlags;
  selected: string | null;
  year: number;
  onPick(layer: string, name: string | null): void;
}

const sphere = { type: 'Sphere' } as const;
const graticule = geoGraticule10();

export function FlatView({ ref, skin, layers, selected, year, onPick }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<World | null>(null);
  const zoomer = useRef<ZoomBehavior<HTMLCanvasElement, unknown> | null>(null);
  const raf = useRef(0);
  const s = useRef({ t: 1, cam: camera.last, size: { w: 0, h: 0 } as Size, dpr: 1, interactive: false, fastUntil: 0, yearAt: 0, skin, layers, selected, year, onPick });
  Object.assign(s.current, { skin, layers, selected, year, onPick });

  const draw = useCallback(() => { raf.current ||= requestAnimationFrame(() => render()); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const render = useCallback(() => {
    raf.current = 0;
    const cv = canvas.current, st = s.current;
    if (!cv || !st.size.w || cv.style.opacity === '0') return;   // hidden behind the globe: nothing to draw (setOpacity redraws)
    const { w, h } = st.size, ctx = cv.getContext('2d')!;
    const active = LAYERS.some((l) => st.layers[l.id]), p = paletteFor(st.skin), boxes: number[][] = [];
    ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const zt = zoomTransform(cv), settled = st.t >= 1, wd = world.current;
    const projection = settled ? flatProjection(st.size, zt) : morphProjection(st.t, st.size, st.cam);
    const path = geoPath(projection, ctx);
    const fill = (obj: object, color: string) => { ctx.beginPath(); path(obj as never); ctx.fillStyle = color; ctx.fill(); };
    const stroke = (obj: object, color: string, width: number, alpha = 1, dash: number[] = []) => {
      ctx.beginPath(); path(obj as never);
      Object.assign(ctx, { strokeStyle: color, lineWidth: width, globalAlpha: alpha }); ctx.setLineDash(dash); ctx.stroke();
      ctx.globalAlpha = 1; ctx.setLineDash([]);
    };

    // the skin draws its own base (hand-drawn land, reprojected imagery); until it is loaded, or while it cannot, plain vector colours stand in
    const timed = ownsEarth(st.layers);   // e.g. Physical features draws its own earth (coast, sea, vegetation, ice)
    const skin = skinById(st.skin);
    const scrubbing = performance.now() - st.yearAt < 200;   // the year is moving (timeline dragged or playing): cheaper imagery
    const sc = { ctx, path, projection, size: st.size, zoom: zt, palette: p, settled, fast: performance.now() < st.fastUntil || scrubbing, timed, redraw: draw };
    const own = skin.drawFlatBase(sc), outlines = !own || skin.flatOutlines;
    if (!own) fill(sphere, p.sea);
    stroke(graticule, p.graticule, 0.6);
    const land = wd && (settled ? wd.land : wd.landLow), borders = wd && (settled ? wd.borders : wd.bordersLow);
    if (land && !own && !timed) fill(land, p.land);
    if (timed) earth.drawFlat(ctx, path, p, st.year, projection, st.size, boxes, settled, st.skin === 'satellite' ? { zoom: zt, fast: sc.fast, redraw: draw } : undefined); // sea level, ice, landforms of the era
    skin.drawFlatTop?.(sc);   // e.g. hand-drawn mountains, waves
    for (const l of LAYERS) {
      if (st.layers[l.id]) l.drawFlat({ ctx, path, projection, size: st.size, settled: settled && performance.now() - st.yearAt > 200, k: zt.k, palette: p, selected: st.selected, year: st.year, boxes });
    }
    if (land && !timed && outlines) stroke(land, p.ink, 0.9);
    if (borders && !active) stroke(borders, p.border, 0.6, 1, [3, 2]); // modern frontiers are hidden under data layers
    if (settled && wd) drawBasemapLabels(ctx, projection, st.size, zt.k, p, wd, !active, boxes);
    stroke(sphere, p.ink, 1.4);
  }, [draw]);

  useEffect(() => {
    const cv = canvas.current!, box = wrap.current!;
    let settle = 0;
    const zb = d3zoom<HTMLCanvasElement, unknown>()
      .scaleExtent([1, C.flatMaxZoom])
      .filter((e: Event) => s.current.interactive && (!(e as MouseEvent).ctrlKey || e.type === 'wheel') && !(e as MouseEvent).button)
      .on('zoom', () => {
        s.current.fastUntil = performance.now() + 170; // cheap imagery while moving, sharp once still
        draw(); clearTimeout(settle); settle = window.setTimeout(draw, 190);
      });
    zoomer.current = zb;
    select(cv).call(zb);

    const resize = () => {
      const w = box.clientWidth, h = box.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
      Object.assign(s.current, { size: { w, h }, dpr });
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      zb.extent([[0, 0], [w, h]]).translateExtent([[0, 0], [w, h]]); // pan stays inside the map
      draw();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(box); resize();

    // click (d3-zoom swallows the click that ends a drag) -> which feature is under the cursor
    const click = (e: MouseEvent) => {
      const st = s.current;
      if (!st.interactive) return;
      const ll = flatProjection(st.size, zoomTransform(cv)).invert?.(pointer(e, cv));
      if (ll && isFinite(ll[0])) {
        for (const l of LAYERS) {
          const name = st.layers[l.id] ? l.pick(ll[0], ll[1], st.year) : null;
          if (name) return st.onPick(l.id, name);
        }
      }
      st.onPick('', null);
    };
    cv.addEventListener('click', click);

    loadWorld().then((w) => { world.current = w; draw(); });
    const prefetch = window.setTimeout(() => { for (const l of LAYERS) l.load().then(draw); }, 8000);   // data layers in the background (switched on: at once, below)
    earth.onReady = draw;
    earth.load().then(draw);
    return () => { ro.disconnect(); clearTimeout(settle); clearTimeout(prefetch); cancelAnimationFrame(raf.current); raf.current = 0; cv.removeEventListener('click', click); select(cv).on('.zoom', null); };
  }, [draw]);

  const lastYear = useRef(year);
  useEffect(() => {   // scrubbing the timeline: cheap borders without titles while the year moves, sharp 200 ms after it stops
    if (lastYear.current === year) return;
    lastYear.current = year; s.current.yearAt = performance.now();
    const t = setTimeout(draw, 220);
    return () => clearTimeout(t);
  }, [year, draw]);

  useEffect(() => {
    skinById(skin).load().then(draw);   // first time a skin is shown: fetch its data, then redraw
    for (const l of LAYERS) if (layers[l.id]) l.load().then(draw);
    draw();
  }, [skin, layers, selected, year, draw]);

  useImperativeHandle(ref, () => ({
    setMorph: (t) => { s.current.t = t; draw(); },
    setGlobeCamera: (cam) => { s.current.cam = cam; draw(); },
    setOpacity(o) { if (canvas.current) canvas.current.style.opacity = String(o); if (o > 0) draw(); },
    setInteractive(on) { s.current.interactive = on; if (canvas.current) canvas.current.style.pointerEvents = on ? 'auto' : 'none'; },
    isMoved: () => (canvas.current ? !isIdentity(zoomTransform(canvas.current)) : false),
    getFocus() {
      const cv = canvas.current;
      const p = cv && flatProjection(s.current.size, zoomTransform(cv)).invert?.([s.current.size.w / 2, s.current.size.h / 2]);
      return p ? [p[0], p[1]] : null;
    },
    resetView() {
      const cv = canvas.current, zb = zoomer.current;
      if (!cv || !zb || isIdentity(zoomTransform(cv))) return Promise.resolve();
      return new Promise<void>((done) => {
        const sel = select(cv);
        if (reducedMotion()) { sel.call(zb.transform, zoomIdentity); return done(); }
        sel.transition().duration(450).call(zb.transform, zoomIdentity).on('end interrupt', () => done());
      });
    },
  }));

  return <div ref={wrap} className="layer"><canvas ref={canvas} className="flat-canvas" style={{ opacity: 0, pointerEvents: 'none' }} /></div>;
}
