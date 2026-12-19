#!/usr/bin/env python3
"""Builds app/src/data/decor.json: the hand-drawn parchment skin.
  land, lakes  Natural Earth 10m, lightly simplified and softened with Chaikin corner cutting
  a, b, c, d   mountain chains [lon of first peak, lat, one altitude digit 0-9 per peak] on lattices of 5, 2.5, 1.33 and 0.67 deg, one tier per zoom range: seeds on rough ground,
               highest first, spaced by altitude (non-linear); the app draws each as rows of connected hats, from a lone ^ on hills to a 4-row mass
  waves        [lon, lat] small wave strokes over open sea
    ICE6G=<folder> python scripts/build_decor.py"""
import json, os, sys
import numpy as np, netCDF4, rasterio.features
from rasterio.transform import from_origin
from scipy.ndimage import binary_closing, binary_dilation, maximum_filter, minimum_filter
from shapely.geometry import MultiPolygon, Polygon, shape
from shapely.ops import unary_union
from shapely.geometry.polygon import orient
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from earth_model import ne

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rng = np.random.default_rng(7)
nc = lambda v: np.roll(np.flipud(np.array(netCDF4.Dataset(os.path.join(os.environ.get("ICE6G", "ice6g"), "I6_C.VM5a_10min.0.nc"))[v][:])), 1080, axis=1)

def chaikin(ring, n=2):
    p = np.array(ring)[:-1]
    for _ in range(n):
        q = np.roll(p, -1, axis=0)
        p = np.stack([0.75 * p + 0.25 * q, 0.25 * p + 0.75 * q], 1).reshape(-1, 2)
    return np.vstack([p, p[:1]])

def soft(geom, tol, min_area, n=1):
    out = []
    for g in (geom.geoms if hasattr(geom, "geoms") else [geom]):
        if g.area < min_area: continue
        g = orient(g.simplify(tol, preserve_topology=True), sign=1.0 if g.bounds[1] < -89 and g.bounds[2] - g.bounds[0] > 300 else -1.0) if g.geom_type == "Polygon" else g.simplify(tol, preserve_topology=True)   # d3 winding (checked in Chromium): clockwise exteriors, Antarctica the other way
        if g.is_empty or g.geom_type != "Polygon": continue
        out.append([chaikin(g.exterior.coords, n).round(2).tolist()] + [chaikin(r.coords, n).round(2).tolist() for r in g.interiors if Polygon(r).area > min_area])
    return out

def load(name):
    return unary_union([shape(f["geometry"]).buffer(0) for f in json.load(open(ne(name)))["features"]])

land_raw = load("ne_50m_land")   # also the wave mask
land, lakes = soft(load("ne_10m_land"), 0.05, 0.04), soft(load("ne_10m_lakes"), 0.05, 0.08)

T = from_origin(-180, 90, 1 / 6, 1 / 6)
modern = rasterio.features.rasterize([(land_raw, 1)], out_shape=(1080, 2160), transform=T, fill=0, dtype="uint8").astype(bool)
land10 = rasterio.features.rasterize([(load("ne_10m_land"), 1)], out_shape=(1080, 2160), transform=T, fill=0, dtype="uint8").astype(bool)
lake10 = rasterio.features.rasterize([(load("ne_10m_lakes"), 1)], out_shape=(1080, 2160), transform=T, fill=0, dtype="uint8").astype(bool)
from scipy.ndimage import binary_dilation
lakew = binary_dilation(lake10, iterations=3)                       # a margin of ~0.5 deg round every lake
dry = land10 & ~lake10                                              # hats stand on dry land only: not on the sea, not on a lake
topo, ice0 = nc("Topo"), nc("sftgif") > 50
t = np.where(ice0, 0, topo)                                        # ice-sheet surfaces are not mountains
relief = maximum_filter(t, 7) - minimum_filter(t, 7)               # local relief over ~1.2 deg (1/6 deg grid)
mount = (t >= 800) & (relief >= np.maximum(1200, 0.3 * t))         # rough ground, not low plains or flat plateaus (needs more relief the higher it sits)
tiers = {}
for name, b, fmin in (("a", 30, 0.2), ("b", 15, 0.2), ("c", 8, 0.3), ("d", 4, 0.4)):
    n0, n1 = 1080 // b, 2160 // b
    f = mount.reshape(n0, b, n1, b).mean((1, 3))
    h = np.where(mount, t, 0).reshape(n0, b, n1, b).max((1, 3))
    cell = (f >= fmin) & (dry.reshape(n0, b, n1, b).mean((1, 3)) >= 0.5) & dry[b // 2::b, b // 2::b] & ~lakew.reshape(n0, b, n1, b).any((1, 3))
    cell[:int(12 * 6 / b)] = False; cell[n0 - int(12 * 6 / b):] = False  # none beyond 78 N / S
    dig = np.round(np.clip((h - 300) / 4700, 0, 1) * 9).astype(int)   # one peak per cell, size = altitude; neighbours in a row join into a chain
    out = []
    for r in range(n0):
        c = 0
        while c < n1:
            if not cell[r, c]: c += 1; continue
            e = c
            while e < n1 and cell[r, e]: e += 1
            out.append([round(-180 + (c + 0.5) * b / 6, 2), round(90 - (r + 0.5) * b / 6, 2), "".join(str(dig[r, k]) for k in range(c, e))])
            c = e
    tiers[name] = out

m = modern
near = binary_dilation(m, iterations=14)                          # ~2.3 deg from any coast
waves = []
for lat in np.arange(-66, 78, 4.0):
    for lon in np.arange(-180, 180, 4.0 / max(np.cos(np.radians(lat)), 0.35)):
        x, y = lon + rng.uniform(-1, 1), lat + rng.uniform(-1, 1)
        if not near[min(1079, int((90 - y) * 6)), int(((x + 180) % 360) * 6) % 2160] and abs(y) < 78: waves.append([round(x, 1), round(y, 1)])
out = os.path.join(ROOT, "app/src/data/decor.json")
json.dump({"land": land, "lakes": lakes, **tiers, "waves": waves}, open(out, "w"), separators=(",", ":"))
print(len(land), "land,", len(lakes), "lakes,", {k: len(v) for k, v in tiers.items()}, len(waves), "waves,", os.path.getsize(out) // 1024, "KB")
