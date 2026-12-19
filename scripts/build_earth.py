#!/usr/bin/env python3
"""
Builds app/src/data/earth/: the changing Earth for the Physical features layer, one small file per era so the app loads only what it shows.
  index.json       slices [{from,to,ka,level,land,ice}] (years: AD, negative = BC; ka = thousand years before 1950)
  base.json        modern coast and lakes (Natural Earth 50m), drawn as reference lines
  s<i>.json        land exposed by low sea, ice, vegetation (kind: land | ice | veg, cls 1-6)
Sources: ICE-6G_C (VM5a) 10' paleo-topography and ice for 0-26 ka (pmip4.lsce.ipsl.fr/doku.php/data:ice_ice6g_c, files I6_C.VM5a_10min.<ka>.nc);
Beyer et al. 2020 biomes, land-sea mask and ice, 0.5 deg, 120 ka-present (figshare 12293345, LateQuaternary_Environment.nc).
Older than 26 ka: coast = modern bathymetry (ICE-6G 0 ka) cut at the sea level that best fits Beyer's land-sea mask; ice from Beyer.
    ICE6G=<folder> BEYER=<file.nc> python scripts/build_earth.py
"""
import json, math, os, sys
from multiprocessing import Pool
import numpy as np, netCDF4, rasterio.features
from rasterio.transform import from_origin
from scipy.ndimage import distance_transform_edt, gaussian_filter, label, zoom
from shapely.geometry import MultiPolygon, Polygon, mapping, shape
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from earth_model import ne

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "app/src/data/earth")
ICE6G, BEYER = os.environ.get("ICE6G", "ice6g"), os.environ.get("BEYER", "env.nc")
KS = list(range(120, 13, -2)) + list(range(13, -1, -1))      # 2 ka steps before 12k BC (14 ka BP), then 1 ka
ICE_KA = {k for k in range(27) if os.path.exists(f"{ICE6G}/I6_C.VM5a_10min.{k}.nc")}   # ICE-6G steps present locally
R = 1 / 6
T = from_origin(-180, 90, R, R)
yr = lambda k: 1950 - 1000 * k
CLS = {**{i: 1 for i in range(1, 12)}, 12: 2, 13: 4, 14: 4, 15: 4, 16: 2, 17: 2, 18: 2, 19: 3, 20: 3, 21: 5, 22: 3, 23: 6, 24: 6, 25: 6, 26: 6, 27: 5}

def km2(g):
    return sum(p.area * 111.32 ** 2 * math.cos(math.radians(p.centroid.y)) for p in (g.geoms if hasattr(g, "geoms") else [g])) / 1e6

ori = lambda q: orient(q, sign=1.0 if q.bounds[1] < -89 and q.bounds[2] - q.bounds[0] > 300 else -1.0)   # d3 winding: clockwise exteriors, but the polygon around the south pole (Antarctica) the other way (checked in Chromium)

def clean(geom, tol, min_area):
    parts = [p for p in (geom.geoms if hasattr(geom, "geoms") else [geom]) if isinstance(p, Polygon) and p.area >= min_area]
    out = [ori(Polygon(p.exterior, [r for r in p.interiors if Polygon(r).area > min_area]))
           for p in (q.simplify(tol, preserve_topology=True) for q in parts) if not p.is_empty]
    return MultiPolygon(out) if out else None

rnd = lambda o: round(o, 2) if isinstance(o, float) else [rnd(x) for x in o] if isinstance(o, (list, tuple)) else o
def feat(kind, g, **p):
    g = MultiPolygon([q for q in (g.geoms if hasattr(g, "geoms") else [g]) if isinstance(q, Polygon)])
    return {"type": "Feature", "properties": {"kind": kind, **p}, "geometry": {"type": "MultiPolygon", "coordinates": rnd(mapping(orient_all(g))["coordinates"])}}
orient_all = lambda g: MultiPolygon([ori(q) for q in g.geoms])
def chaikin(ring, n=2):                                          # corner cutting: rounds the 10' grid's staircase edges
    a = np.array(ring)[:-1]
    for _ in range(n):
        b = np.roll(a, -1, axis=0)
        a = np.stack([0.75 * a + 0.25 * b, 0.25 * a + 0.75 * b], 1).reshape(-1, 2)
    return np.vstack([a, a[:1]])

def soft(g):
    ps = [Polygon(chaikin(p.exterior.coords), [chaikin(r.coords) for r in p.interiors if len(r.coords) > 4]).buffer(0) for p in (g.geoms if hasattr(g, "geoms") else [g]) if isinstance(p, Polygon) and len(p.exterior.coords) > 4]
    return unary_union(ps) if ps else g

sm = lambda m, sg=1.5: gaussian_filter(m.astype(float), sg) > 0.5   # soften the staircase edges of the grid
polys = lambda m, e=0: unary_union([shape(s) for s, _ in rasterio.features.shapes(m.astype("uint8"), mask=m, transform=T)]).buffer(e)   # raw grid cells, e = tiny overlap so neighbouring fills leave no seam

def ice6g(ka, v):
    a = np.array(netCDF4.Dataset(f"{ICE6G}/I6_C.VM5a_10min.{ka}.nc")[v][:])
    return np.roll(np.flipud(a), 1080, axis=1)                  # rows 90..-90, cols -180..180

def init(cal=None):
    global land, base, lakes, lakes_c, modern, topo0, caspian, ice_s, LV, CB, CL
    land = unary_union([shape(f["geometry"]).buffer(0) for f in json.load(open(ne("ne_50m_land")))["features"]])
    base = clean(land, 0.02, 0.02)                                # the coast drawn under every era; veg is clipped to exactly this + the era's extra land
    modern = rasterio.features.rasterize([(land, 1)], out_shape=(1080, 2160), transform=T, fill=0, dtype="uint8").astype(bool)
    topo0 = ice6g(0, "Topo")
    lab = label(~modern)[0]; caspian = lab == lab[int((90 - 42) / R), int((51 + 180) / R)]   # the Caspian: the closed water body inside modern land, always water, never shelf
    lakes = unary_union([shape(f["geometry"]).buffer(0) for f in json.load(open(ne("ne_50m_lakes")))["features"]])
    lakes_c = clean(lakes, 0.03, 0.02)
    LV, CB, CL = cal or (None, None, None)
    ice_s = ice6g(26, "sftgif") > 50                             # Antarctic ice south of 60S (Beyer stops there)

LAT_W = np.cos(np.radians(np.linspace(89.75, -59.75, 300)))[:, None]

def calibrate():
    """Sea level for ICE-6G eras = how much shallower the deep ocean floor is than today (median over open ocean). Paired with Beyer's land
    area at the same time, this lets Beyer-only eras (older than 26 ka) read a level off their land-sea mask."""
    t0 = topo0
    deep = (t0 < -1500) & (t0 > -4500); deep[:300] = False; deep[780:] = False
    d = netCDF4.Dataset(BEYER); t = np.array(d["time"][:])
    lv, wb = {}, {}
    for k in sorted(ICE_KA):
        lv[k] = -float(np.median((ice6g(k, "Topo") - t0)[deep]))
        wb[k] = (LAT_W * np.isfinite(np.array(d["biome"][int(np.argmin(abs(t + k * 1000)))])[::-1])).sum()
    return lv, wb

def slice_job(a):
    i, k, lo, hi = a
    d = netCDF4.Dataset(BEYER); t = np.array(d["time"][:])
    b = np.array(d["biome"][int(np.argmin(abs(t + k * 1000)))])[::-1]
    level = LV[k] if k in LV else float(np.interp((LAT_W * np.isfinite(b)).sum(), CB, CL))
    if k in ICE_KA:
        ice_m = ice6g(k, "sftgif") > 50
        land_m = ice6g(k, "Topo") > 0
    else:
        ib = zoom(np.nan_to_num(b) == 28, 3, order=0)
        ice_m = np.zeros((1080, 2160), bool); ice_m[:900] = ib > 0.5
        ice_m[900:] = ice_s[900:]
        land_m = topo0 > level
    # the era's coast = today's coast (Natural Earth, so the data stays stuck to the reference lines) + land the lower sea exposed + ice over the shelf, all smoothed
    fs = []
    ex_m = (land_m | ice_m) & ~modern & ~caspian
    extra = soft(polys(sm(ex_m), 0.004)).buffer(0.05).simplify(0.02) if ex_m.any() else None
    ice = soft(polys(sm(ice_m & ~caspian, 2.0), 0.004)).buffer(0).simplify(0.02) if ice_m.any() else None
    # coast that moved inland: today's land the era's sea covers (ICE-6G topography under today's, or today's low coast when the sea stood higher), e.g. the Gulf head at Sumer
    if k in ICE_KA: flood_m = modern & (ice6g(k, "Topo") <= 0) & (topo0 > 0) & ~caspian
    elif level > 0: flood_m = modern & (topo0 <= level) & (topo0 > 0)
    else: flood_m = np.zeros_like(modern)
    flood = soft(polys(flood_m, 0.01)).buffer(0).simplify(0.02) if flood_m.any() else None
    if flood is not None and not flood.is_empty: flood = unary_union([g for g in (flood.geoms if hasattr(flood, "geoms") else [flood]) if g.area > 0.02]).intersection(base)
    else: flood = None
    era_land = unary_union([g for g in (base, extra, ice) if g is not None])     # for clipping only; the file stores just what the modern coast (base.json) lacks
    if extra is not None and not extra.is_empty: fs.append(feat("land", extra))   # exposed shelf (it runs under the ice too, so no sliver shows at the ice edge)
    if flood is not None and not flood.is_empty:
        era_land = era_land.difference(flood)
        fs.append(feat("flood", flood))
    if ice is not None:
        ice = ice.intersection(era_land)
        if not ice.is_empty: fs.append(feat("ice", ice))
    cls = np.zeros(b.shape, int)                                 # vegetation: the raw 0.5 deg biome cells, clipped to this era's land
    for k_, v in CLS.items(): cls[np.nan_to_num(b) == k_] = v
    iy, ix = distance_transform_edt(cls == 0, return_distances=False, return_indices=True)
    cls = np.repeat(np.repeat(cls[iy, ix], 3, 0), 3, 1)
    for c in range(1, 7):
        m = cls == c
        if not m.any(): continue
        g = soft(polys(m, 0.02)).buffer(0).simplify(0.03).intersection(era_land)   # smoothed, then clipped to the smoothed coast: the data stays stuck to it
        if not g.is_empty: fs.append(feat("veg", g, cls=c))
    dist = distance_transform_edt(~land_m)                      # wave strokes over open sea of this era (>= 2.3 deg from any coast)
    rng, ws = np.random.default_rng(i), []
    for lat in np.arange(-66, 78, 4.0):
        for lon in np.arange(-180, 180, 4.0 / max(np.cos(np.radians(lat)), 0.35)):
            x, y = lon + rng.uniform(-1, 1), lat + rng.uniform(-1, 1)
            if abs(y) < 78 and dist[min(1079, int((90 - y) * 6)), int(((x + 180) % 360) * 6) % 2160] > 14:
                ws.append([round(x, 1), round(y, 1)])
    fs.append({"type": "Feature", "properties": {"kind": "wave"}, "geometry": {"type": "MultiPoint", "coordinates": ws}})
    json.dump({"type": "FeatureCollection", "features": fs}, open(f"{OUT}/s{i}.json", "w"), separators=(",", ":"))
    print(i, k, "ka level", level, "files", len(fs), flush=True)
    return {"from": lo, "to": hi, "ka": k, "level": round(level), "land": round(km2(extra), 1) if extra is not None else 0, "ice": round(km2(ice), 1) if ice is not None else 0}

def main():
    os.makedirs(OUT, exist_ok=True)
    init()
    lv, wb = calibrate()
    order = sorted(lv, key=lambda k: wb[k]); cal = (lv, np.array([wb[k] for k in order]), np.array([lv[k] for k in order]))
    print({k: lv[k] for k in sorted(lv)})
    bounds = [(yr(KS[0]) if i == 0 else round((yr(KS[i - 1]) + yr(k)) / 2), 2024 if i == len(KS) - 1 else round((yr(k) + yr(KS[i + 1])) / 2)) for i, k in enumerate(KS)]
    json.dump({"type": "FeatureCollection", "features": [feat("land", base), feat("lake", lakes_c)]}, open(f"{OUT}/base.json", "w"), separators=(",", ":"))
    with Pool(2, initializer=init, initargs=(cal,)) as pool:
        meta = pool.map(slice_job, [(i, k, *bounds[i]) for i, k in enumerate(KS)], chunksize=1)
    json.dump({"slices": meta, "source": "ICE-6G_C (VM5a), Peltier et al. 2015; Beyer et al. 2020; Natural Earth"}, open(f"{OUT}/index.json", "w"), separators=(",", ":"))
    print(len(meta), "slices,", sum(os.path.getsize(f"{OUT}/{f}") for f in os.listdir(OUT)) // 1024, "KB")

if __name__ == "__main__":
    main()
