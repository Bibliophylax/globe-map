#!/usr/bin/env python3
"""
Builds app/src/data/political.json from Cliopatria (Seshat Global History Databank): ~13k dated polity
polygons, 3400 BC - 2024 AD. Each row is valid between FromYear and ToYear (inclusive; negative = BC).
Geometry is simplified and stored as delta-encoded integers (1/100 degree) to stay small.

    pip install shapely
    python scripts/build_political.py
"""
import json, math, os, sys, urllib.request, zipfile, zlib
from shapely.geometry import MultiPolygon, Polygon, shape
from shapely.geometry.polygon import orient
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo_labels import PALETTE, chord

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "https://raw.githubusercontent.com/Seshat-Global-History-Databank/cliopatria/main/cliopatria.geojson.zip"
CACHE = os.path.join(ROOT, "scripts/.cache")
OUT = os.path.join(ROOT, "app/src/data/political.json")
U = 100  # integer units per degree (0.01 deg ~ 1 km)

def load():
    os.makedirs(CACHE, exist_ok=True)
    zp = os.path.join(CACHE, "cliopatria.geojson.zip")
    if not os.path.exists(zp):
        urllib.request.urlretrieve(URL, zp)
    with zipfile.ZipFile(zp) as z:
        return json.loads(z.read("cliopatria.geojson"))["features"]

def color(name):
    return PALETTE[zlib.crc32(name.encode()) % len(PALETTE)]

def encode_ring(ring):
    pts = [(round(x * U), round(y * U)) for x, y in list(ring.coords)[:-1]]
    out, px, py = [], 0, 0
    for x, y in pts:
        out += [x - px, y - py]; px, py = x, y
    return out

def main():
    feats = [f for f in load() if f["properties"]["Type"] == "POLITY" and f["geometry"]]
    names, rows = {}, []
    for f in feats:
        p = f["properties"]
        g = shape(f["geometry"])
        if not g.is_valid:
            g = g.buffer(0)
        tol = min(0.1, max(0.02, math.sqrt(max(g.area, 1e-6)) * 0.014))
        s = g.simplify(tol, preserve_topology=True)
        parts = sorted([q for q in (s.geoms if hasattr(s, "geoms") else [s]) if isinstance(q, Polygon) and not q.is_empty], key=lambda q: -q.area)
        parts = [q for i, q in enumerate(parts) if i == 0 or q.area > tol * tol]
        if not parts:
            continue
        polys = []
        for q in parts:
            q = orient(Polygon(q.exterior, [r for r in q.interiors if Polygon(r).area > tol * tol * 4]), sign=-1.0)  # clockwise exterior = d3
            polys.append([encode_ring(q.exterior)] + [encode_ring(r) for r in q.interiors])
        lx, ly, w, h = chord(MultiPolygon(parts) if len(parts) > 1 else parts[0])
        ni = names.setdefault(p["Name"], len(names))
        rows.append([ni, p["FromYear"], p["ToYear"], int(p["Area"] or 0), (p["Wikipedia"] or "")[:60], lx, ly, w, h, polys])
    rows.sort(key=lambda r: (r[1], r[0]))
    out = {
        "unit": U,
        "source": "Cliopatria, Seshat Global History Databank (https://github.com/Seshat-Global-History-Databank/cliopatria)",
        "names": [[n, color(n)] for n in names],
        "rows": rows,
    }
    json.dump(out, open(OUT, "w"), separators=(",", ":"), ensure_ascii=False)
    print(len(rows), "rows,", len(names), "polities,", os.path.getsize(OUT) // 1024, "KB")

if __name__ == "__main__":
    main()
