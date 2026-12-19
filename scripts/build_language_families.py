#!/usr/bin/env python3
"""
Builds app/src/data/language-families.json: approximate traditional territories of
language families, from language locations in WALS Online (Dryer & Haspelmath, CC BY 4.0).

Method: every 0.25 deg land cell is given to the nearest language point whose family
"reach" covers it (reach grows with the number of languages sampled in the family),
cells are merged per family, simplified and clipped to the Natural Earth 50 m coastline.
This is a visual estimate from point data, not a boundary survey.

Usage (from repo root, after `npm install`):
    pip install numpy scipy shapely rasterio
    python scripts/build_language_families.py
"""
import csv, io, json, math, os, sys, urllib.request
from collections import Counter, defaultdict

import numpy as np
import rasterio.features
from rasterio.transform import from_origin
from scipy.ndimage import binary_dilation
from scipy.spatial import cKDTree
import shapely
from shapely.geometry import MultiPolygon, Point, Polygon, mapping, shape
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo_labels import PALETTE as _P, chord

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WALS_URL = "https://raw.githubusercontent.com/cldf-datasets/wals/master/cldf/languages.csv"
OUT = os.path.join(ROOT, "app/src/data/language-families.json")

CELL = 0.125
LOW_TOLERANCE = 0.4              # coarse copy used while the globe morphs and at world-view zoom
MIN_LANGS = 5                      # show families sampled with at least this many languages
KEEP_SMALL = {"Japonic", "Koreanic"}
EARTH_KM = 6371.0
PIGMENTS = _P[:12]

# --- WALS cleanup -------------------------------------------------------------------
def family_of(r):
    fam, genus = r["Family"], r["Genus"]
    if fam == "other":
        return None                            # creoles, pidgins, sign languages
    if fam == "Altaic":                        # contested: show its three branches
        return genus if genus in ("Turkic", "Mongolic", "Tungusic") else None
    if fam == "Kordofanian":
        return "Niger-Congo"
    if not fam and genus == "Japanese":
        return "Japonic"
    if not fam and genus == "Korean":
        return "Koreanic"
    return fam or None                         # empty = isolate / unclassified

EXCLUDE_NAMES = {"Afrikaans"}                   # colonial-era presence, not traditional range

def load_wals():
    raw = urllib.request.urlopen(WALS_URL, timeout=60).read().decode("utf8")
    pts = []
    for r in csv.DictReader(io.StringIO(raw)):
        if not r["Latitude"] or r["Name"] in EXCLUDE_NAMES:
            continue
        fam = family_of(r)
        if fam:
            pts.append((fam, float(r["Longitude"]), float(r["Latitude"]), r["Name"], r["Genus"], r["Macroarea"]))
    return pts

# --- land ---------------------------------------------------------------------------
LAND_URL = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_land.geojson"

def load_land():
    """Natural Earth 50 m land (planar, already cut at the antimeridian)."""
    gj = json.loads(urllib.request.urlopen(LAND_URL, timeout=120).read())
    return unary_union([shape(f["geometry"]).buffer(0) for f in gj["features"]])

def km_from_chord(c):
    return 2 * EARTH_KM * np.arcsin(np.clip(c / 2, 0, 1))

def unit(lon, lat):
    lo, la = np.radians(lon), np.radians(lat)
    return np.stack([np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la)], axis=-1)

def main():
    pts = load_wals()
    count = defaultdict(int)
    for f, *_ in pts:
        count[f] += 1
    fams = sorted(count)
    fid = {f: i for i, f in enumerate(fams)}
    reach_km = np.array([min(1500, max(300, 250 + 220 * math.sqrt(count[f]))) for f in fams])

    plon = np.array([p[1] for p in pts]); plat = np.array([p[2] for p in pts])
    pfam = np.array([fid[p[0]] for p in pts])
    tree = cKDTree(unit(plon, plat))

    land = load_land()
    # grid of cell centres, north -> south
    cols = int(360 / CELL); rows = int(180 / CELL)
    lons = -180 + CELL * (np.arange(cols) + 0.5)
    lats = 90 - CELL * (np.arange(rows) + 0.5)
    LON, LAT = np.meshgrid(lons, lats)
    on_land = shapely.contains_xy(land, LON.ravel(), LAT.ravel()).reshape(rows, cols)
    cand = binary_dilation(on_land, iterations=1) & (LAT > -60)    # coast cells; clipped later
    ci = np.argwhere(cand)
    cv = unit(LON[cand], LAT[cand])

    K = 12
    dist, idx = tree.query(cv, k=K)
    km = km_from_chord(dist)
    lab = np.full(len(cv), -1, dtype=np.int32)
    done = np.zeros(len(cv), dtype=bool)
    for j in range(K):                         # nearest neighbour whose family reach covers the cell
        f = pfam[idx[:, j]]
        ok = (~done) & (km[:, j] <= reach_km[f])
        lab[ok] = f[ok]
        done |= ok
    grid = np.full((rows, cols), -1, dtype=np.int32)
    grid[ci[:, 0], ci[:, 1]] = lab

    # every language point claims its own cell, so islands are not lost
    for lo, la, f in zip(plon, plat, pfam):
        r = int((90 - la) / CELL); c = int((lo + 180) / CELL)
        if 0 <= r < rows and 0 <= c < cols and grid[r, c] < 0:
            grid[r, c] = f

    shapes = defaultdict(list)
    for geom, val in rasterio.features.shapes(grid, mask=grid >= 0, transform=from_origin(-180, 90, CELL, CELL)):
        shapes[int(val)].append(shape(geom))

    keep = [f for f in fams if count[f] >= MIN_LANGS or f in KEEP_SMALL]
    pts_by_fam = defaultdict(list)
    for f, lo, la, *_ in pts:
        pts_by_fam[f].append(Point(lo, la))

    land_s = land.simplify(0.01)
    areas = {}
    for f in keep:
        parts = shapes.get(fid[f], [])
        if not parts:
            continue
        g = unary_union(parts).simplify(0.07, preserve_topology=True)
        g = shapely.intersection(g, land_s)
        polys = [p for p in (g.geoms if hasattr(g, "geoms") else [g]) if isinstance(p, Polygon) and not p.is_empty]
        fp = pts_by_fam[f]
        kept = [p for p in polys if p.area >= 0.3 or any(p.distance(q) < 0.6 for q in fp)]
        if kept:
            areas[f] = MultiPolygon(kept)

    # colour so that neighbouring families differ
    names = sorted(areas, key=lambda n: -areas[n].area)
    adj = {n: set() for n in names}
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            if areas[a].distance(areas[b]) < 0.4:
                adj[a].add(b); adj[b].add(a)
    color = {}
    for n in sorted(names, key=lambda n: -len(adj[n])):
        used = {color[m] for m in adj[n] if m in color}
        usage = lambda i: sum(1 for c in color.values() if c == i)
        free = [i for i in range(len(PIGMENTS)) if i not in used] or list(range(len(PIGMENTS)))
        color[n] = min(free, key=usage)          # least-used colour that no neighbour has

    area_feats, low_feats, label_feats, info = [], [], [], {}
    biggest = max(g.area for g in areas.values())
    for rank, n in enumerate(names):
        g = areas[n]
        polys = sorted(g.geoms, key=lambda p: -p.area)
        rows = [q for q in pts if q[0] == n]
        nm = sorted(q[3] for q in rows)
        info[n] = {
            "languages": count[n],
            "km2": int(round(sum(q.area * 111.32 ** 2 * math.cos(math.radians(q.centroid.y)) for q in polys), -3)),
            "genera": Counter(q[4] for q in rows if q[4]).most_common(12),
            "macro": dict(Counter(q[5] for q in rows).most_common()),
            "examples": nm[::max(1, len(nm) // 10)][:10],
        }
        oriented = MultiPolygon([orient(p, sign=-1.0) for p in polys])   # clockwise exterior = d3 convention
        area_feats.append({
            "type": "Feature",
            "properties": {"name": n, "color": PIGMENTS[color[n]], "languages": count[n], "rank": rank},
            "geometry": json.loads(json.dumps(mapping(oriented), default=list)),
        })
        low = g.simplify(LOW_TOLERANCE, preserve_topology=True)
        low_parts = [q for q in (low.geoms if hasattr(low, "geoms") else [low]) if q.area >= 1.0] or [max(polys, key=lambda q: q.area)]
        low_feats.append({
            "type": "Feature",
            "properties": {"name": n, "color": PIGMENTS[color[n]]},
            "geometry": json.loads(json.dumps(mapping(MultiPolygon([orient(q, sign=-1.0) for q in low_parts])), default=list)),
        })
        placed = []
        for p in polys[:3]:
            if p.area < max(polys[0].area * 0.2, 6) and placed:
                continue
            if p.area < 3:
                continue
            lx, ly, w, h = chord(p)
            if any(abs(lx - q[0]) < 15 and abs(ly - q[1]) < 15 for q in placed):
                continue
            placed.append((lx, ly))
            label_feats.append({
                "type": "Feature",
                "properties": {"name": n, "area": round(p.area, 1), "w": w, "h": h},
                "geometry": {"type": "Point", "coordinates": [lx, ly]},
            })

    def rnd(o):
        if isinstance(o, float): return round(o, 2)
        if isinstance(o, list): return [rnd(x) for x in o]
        if isinstance(o, dict): return {k: rnd(v) for k, v in o.items()}
        return o
    out = {
        "source": "Language locations: WALS Online (Dryer & Haspelmath, eds.), CC BY 4.0, https://wals.info. "
                  "Territories are an estimate from point data (see scripts/build_language_families.py).",
        "areas": rnd({"type": "FeatureCollection", "features": area_feats}),
        "areasLow": rnd({"type": "FeatureCollection", "features": low_feats}),
        "labels": {"type": "FeatureCollection", "features": label_feats},
        "info": info,
    }
    json.dump(out, open(OUT, "w"), separators=(",", ":"))
    print(len(area_feats), "families,", len(label_feats), "labels,", os.path.getsize(OUT) // 1024, "KB")
    for n in names:
        print(f"  {n:24s} {count[n]:4d} langs  area {areas[n].area:8.0f} deg2  {PIGMENTS[color[n]]}")

if __name__ == "__main__":
    main()
