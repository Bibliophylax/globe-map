#!/usr/bin/env python3
"""
Turns a QGIS export into app/src/data/language-families.json (the format the layer reads).

In QGIS: put the polygons in one layer with a text field `name` (and optionally `color`, e.g. #c8452c),
CRS EPSG:4326, then  Export > Save Features As > GeoJSON.

    python scripts/qgis_to_layer.py my_families.geojson
"""
import json, math, os, sys
from shapely.geometry import MultiPolygon, Polygon, mapping, shape
from shapely.geometry.polygon import orient
from shapely.ops import polylabel

PIGMENTS = ["#c8452c", "#2f56a6", "#2a9d8f", "#e0a425", "#b5456b", "#6a8f3b",
            "#6b4c9a", "#a0522d", "#1f6f8b", "#8c8a2f", "#5b6b7a", "#d27d2d"]
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app/src/data/language-families.json")

def parts(g):
    return [p for p in (g.geoms if hasattr(g, "geoms") else [g]) if isinstance(p, Polygon) and not p.is_empty]

def clean(ps):                                      # clockwise exterior = d3 convention
    return json.loads(json.dumps(mapping(MultiPolygon([orient(p, sign=-1.0) for p in ps])), default=list))

gj = json.load(open(sys.argv[1], encoding="utf8"))
feats = sorted(gj["features"], key=lambda f: -shape(f["geometry"]).area)
areas, low, labels = [], [], []
biggest = shape(feats[0]["geometry"]).area
for i, f in enumerate(feats):
    p = f["properties"]; name = p["name"]; color = p.get("color") or PIGMENTS[i % len(PIGMENTS)]
    g = shape(f["geometry"]).buffer(0)
    ps = sorted(parts(g), key=lambda q: -q.area)
    areas.append({"type": "Feature", "properties": {"name": name, "color": color, "languages": p.get("languages", 0), "rank": i}, "geometry": clean(ps)})
    lo = [q for q in parts(g.simplify(0.4, preserve_topology=True)) if q.area >= 1.0] or ps[:1]
    low.append({"type": "Feature", "properties": {"name": name, "color": color}, "geometry": clean(lo)})
    for q in ps[:3]:
        if q.area < max(ps[0].area * 0.2, 6) and q is not ps[0]:
            continue
        c = polylabel(q, tolerance=0.1)
        labels.append({"type": "Feature", "properties": {"name": name, "size": round(11 + 8 * math.sqrt(min(q.area / biggest, 1)), 1), "area": round(q.area, 1)},
                       "geometry": {"type": "Point", "coordinates": [round(c.x, 2), round(c.y, 2)]}})
json.dump({"source": "custom", "areas": {"type": "FeatureCollection", "features": areas},
           "areasLow": {"type": "FeatureCollection", "features": low},
           "labels": {"type": "FeatureCollection", "features": labels}}, open(OUT, "w"), separators=(",", ":"))
print(len(areas), "features ->", OUT)
