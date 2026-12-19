#!/usr/bin/env python3
"""Builds app/src/data/landforms.json: the main landforms of today (names and title spots from app/src/data/landforms.ts) and the room each title has, derived from data:
  deserts, forests, grasslands, tundra: the connected Beyer et al. 2020 biome region (0 ka) around the named spot, limited to a disk of 9/17/28 degrees (size 1/2/3)
  mountain ranges: the connected rough ground (the relief mask of build_decor.py) around the named spot, limited to 8/14/25 degrees
  Output per landform: n, k, lon, lat (the title spot), w, h (the room around it in degrees: the region's horizontal and vertical run through the spot), area (million km2)
    ICE6G=<folder> BEYER=<env.nc> python scripts/build_landforms.py"""
import json, os, re, sys
import numpy as np, netCDF4, rasterio.features
from rasterio.transform import from_origin
from scipy.ndimage import binary_closing, distance_transform_edt, label, maximum_filter, minimum_filter, zoom
from shapely.geometry import Polygon, shape
from shapely.ops import unary_union
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from earth_model import ne

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = from_origin(-180, 90, 1 / 6, 1 / 6)
nc = lambda v: np.roll(np.flipud(np.array(netCDF4.Dataset(os.path.join(os.environ["ICE6G"], "I6_C.VM5a_10min.0.nc"))[v][:])), 1080, axis=1)
land = unary_union([shape(f["geometry"]).buffer(0) for f in json.load(open(ne("ne_50m_land")))["features"]])
modern = rasterio.features.rasterize([(land, 1)], out_shape=(1080, 2160), transform=T, fill=0, dtype="uint8").astype(bool)

topo, ice0 = nc("Topo"), nc("sftgif") > 50
t = np.where(ice0, 0, topo)
relief = maximum_filter(t, 7) - minimum_filter(t, 7)
mount = binary_closing((t >= 800) & (relief >= np.maximum(1200, 0.3 * t)), np.ones((5, 5)))

mount2 = binary_closing((t >= 400) & (relief >= 450), np.ones((5, 5)))      # for low, old ranges (Urals, Appalachians, Ghats) that the strict mask misses

CLS = {**{i: 1 for i in range(1, 12)}, 12: 2, 13: 4, 14: 4, 15: 4, 16: 2, 17: 2, 18: 2, 19: 3, 20: 3, 21: 5, 22: 3, 23: 6, 24: 6, 25: 6, 26: 6, 27: 5}
b = np.array(netCDF4.Dataset(os.environ["BEYER"])["biome"][-1])[::-1]       # last time step = today, rows 90..-60
cls = np.zeros(b.shape, int)
for k, v in CLS.items(): cls[np.nan_to_num(b) == k] = v
iy, ix = distance_transform_edt(cls == 0, return_distances=False, return_indices=True)
cls = np.repeat(np.repeat(cls[iy, ix], 3, 0), 3, 1)                       # 900 x 2160 (90..-60), nearest class everywhere
CL = np.zeros((1080, 2160), int); CL[:900] = cls
KINDS = {"d": (4, 5), "f": (1,), "g": (2, 3), "t": (6,)}
R = {"m": {3: 25, 2: 14, 1: 8}, "o": {3: 28, 2: 17, 1: 9}}
lat_of = lambda r: 90 - (r + 0.5) / 6
lon_of = lambda c: -180 + (c + 0.5) / 6
rows = np.arange(1080)[:, None]; cols = np.arange(2160)[None, :]
cosr = np.cos(np.radians(lat_of(rows)))

def chaikin(ring, n=2):
    p = np.array(ring)[:-1]
    for _ in range(n):
        q = np.roll(p, -1, axis=0); p = np.stack([0.75 * p + 0.25 * q, 0.25 * p + 0.75 * q], 1).reshape(-1, 2)
    return np.vstack([p, p[:1]])

ROOM = {False: {3: (28, 12), 2: (16, 8), 1: (9, 4.5)}, True: {3: (24, 6), 2: (12, 4), 1: (7, 3)}}   # least room a title gets (degrees), so a small or broken region does not shrink it to nothing
src = open(os.path.join(ROOT, "app/src/data/landforms.ts")).read()
out = []
for name, k, lon, lat, sz in re.findall(r"\['([^']+)', '(\w)', (-?[\d.]+), (-?[\d.]+), (\d)\]", src):
    lon, lat, sz = float(lon), float(lat), int(sz)
    for attempt in (0, 1):
        m = mount2 if (k == "m" and attempt) else None
        if name == "Antarctic Polar Desert": m = modern & (lat_of(rows) < -66) & (cols >= 0)
        elif m is None: m = mount if k == "m" else binary_closing(np.isin(CL, KINDS[k]) & modern, np.ones((3, 3)), iterations=3) & modern
        r0, c0 = int((90 - lat) * 6), int((lon + 180) * 6) % 2160
        if not m[r0, c0]:                                                # the named spot is not in the region: use the nearest cell of it
            d, (iy2, ix2) = distance_transform_edt(~m, return_indices=True); r0, c0 = iy2[r0, c0], ix2[r0, c0]
        rad = R["m" if k == "m" else "o"][sz]
        dx = ((cols - c0 + 1080) % 2160 - 1080) / 6 * np.cos(np.radians(lat_of(r0)))
        disk = (dx ** 2 + ((rows - r0) / 6) ** 2) <= rad ** 2
        lab, nl = label(m & disk, structure=np.ones((3, 3)))              # the biggest connected piece inside the disk (the named spot may sit on a stray patch)
        if nl == 0: reg = np.zeros_like(m); break
        sizes = np.bincount(lab[lab > 0], weights=np.broadcast_to(cosr, lab.shape)[lab > 0])
        reg = lab == (1 + int(np.argmax(sizes[1:])))
        if k != "m" or (reg * cosr).sum() * (111.32 / 6) ** 2 / 1e6 >= 0.15: break
    if reg.sum() < 12: continue
    # title room: the region's horizontal run through the title spot, and the vertical run through the middle of that run (the spot itself is the title's place)
    r, c = int((90 - lat) * 6), int((lon + 180) * 6) % 2160
    if not reg[r, c]:
        d, (iy2, ix2) = distance_transform_edt(~reg, return_indices=True); r, c = iy2[r, c], ix2[r, c]
    a = c
    while a > 0 and reg[r, a - 1]: a -= 1
    e = c
    while e < 2159 and reg[r, e + 1]: e += 1
    cm = (a + e) // 2
    u = r
    while u > 0 and reg[u - 1, cm]: u -= 1
    d_ = r
    while d_ < 1079 and reg[d_ + 1, cm]: d_ += 1
    area = float((reg * cosr).sum() * (111.32 / 6) ** 2 / 1e6)
    out.append({"n": name, "k": k, "lon": lon, "lat": lat, "w": round(max((e - a + 1) / 6, ROOM[k == "m"][sz][0]), 2), "h": round(max((d_ - u + 1) / 6, ROOM[k == "m"][sz][1]), 2), "area": round(area, 2)})
    print(name, round(area, 2), "Mkm2", "room", round((e - a + 1) / 6, 1), "x", round((d_ - u + 1) / 6, 1))
json.dump(out, open(os.path.join(ROOT, "app/src/data/landforms.json"), "w"), separators=(",", ":"))
print(len(out), "landforms,", os.path.getsize(os.path.join(ROOT, "app/src/data/landforms.json")) // 1024, "KB")
