#!/usr/bin/env python3
"""
Builds src/data/physical.json: deserts, mountain ranges, lakes and rivers with valid-from/to years (time vectors).

Natural Earth supplies the outlines. Time vectors come from:
  - ice: lakes and rivers only appear once the (schematic) ice sheets have left them,
  - Sahara: the desert follows the African Humid Period (southern limit moves with climate phases),
  - historic lakes (Natural Earth): Aral Sea, Lake Chad, Lake Texcoco, Lop Nur, replaced by their shrunk/drained state,
  - Yellow River: the southern course of 1194-1855.

    pip install numpy shapely
    python scripts/build_physical.py
"""
import json, math, os, sys
from shapely.geometry import LineString, MultiLineString, MultiPolygon, Point, Polygon, box, mapping, shape
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from earth_model import MAX_YEAR, MIN_YEAR, ice_free_from, ne
from geo_labels import chord

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "src/data/physical.json")
COLORS = {"desert": "#d9b864", "range": "#8c7a62", "lake": "#6fa3c7", "river": "#5aa0d0"}

def load(name):
    return json.load(open(ne(name)))["features"]

def rnd(o):
    if isinstance(o, float): return round(o, 2)
    if isinstance(o, (list, tuple)): return [rnd(x) for x in o]
    return o

feats = []

def poly_feature(kind, name, geom, a, b, tol=None):
    parts = [p for p in (geom.geoms if hasattr(geom, "geoms") else [geom]) if isinstance(p, Polygon) and not p.is_empty]
    if not parts:
        return
    g = MultiPolygon(parts)
    tol = tol or min(0.15, max(0.03, math.sqrt(g.area) * 0.01))
    s = g.simplify(tol, preserve_topology=True)
    parts = [p for p in (s.geoms if hasattr(s, "geoms") else [s]) if isinstance(p, Polygon) and not p.is_empty and p.area > tol * tol * 4]
    if not parts:
        return
    lon, lat, w, h = chord(MultiPolygon(parts) if len(parts) > 1 else parts[0])
    oriented = MultiPolygon([orient(p, sign=-1.0) for p in parts])
    feats.append({"type": "Feature", "properties": {"kind": kind, "name": name, "color": COLORS[kind], "from": a, "to": b,
                                                     "lon": lon, "lat": lat, "w": w, "h": h, "area": round(g.area, 1)},
                  "geometry": {"type": "MultiPolygon", "coordinates": rnd(mapping(oriented)["coordinates"])}})

def line_feature(name, geom, a, b, rank):
    g = geom.simplify(0.03)
    if g.is_empty:
        return
    feats.append({"type": "Feature", "properties": {"kind": "river", "name": name, "color": COLORS["river"], "from": a, "to": b, "rank": rank},
                  "geometry": {"type": "MultiLineString", "coordinates": rnd(mapping(MultiLineString([g] if g.geom_type == "LineString" else list(g.geoms)))["coordinates"])}})

RENAME = {"Desierto De Atacama": "Atacama Desert", "Appennini": "Apennines", "Quilian Mountains": "Qilian Mountains", "Chaîne Annamitique": "Annamite Range"}
DROP = {"Punjab", "Caatingas", "Cord. Central", "Cord. Occidental", "Cordillera  Real", "Cordillera Occidental", "Cordillera Oriental", "Chugach Mountains",
        "Coast Ranges", "Eastern Sayan Mountains", "Siwalik Hills", "Altun Mountains", "Atlas Saharien", "Haut Atlas", "Hejaz Mountains", "Asir Mountains"}
def title(n):
    n = n.title() if n.isupper() else n
    return RENAME.get(n, n)

land = unary_union([shape(f["geometry"]).buffer(0) for f in load("ne_50m_land")])

# ---- deserts and ranges (Natural Earth regions) ----
for f in load("ne_10m_geography_regions_polys"):
    p = f["properties"]
    if title(p["NAME"]) in DROP:
        continue
    if p["FEATURECLA"] == "Desert" and (p["SCALERANK"] <= 3 or (p["SCALERANK"] == 4 and p["NAME"].isupper())):
        g = shape(f["geometry"]).buffer(0)
        if p["NAME"] == "SAHARA":
            # follows the African Humid Period: (start, end, southern limit in degrees N; None = modern outline)
            for a, b, south in [(MIN_YEAR, -12800, 13), (-12800, -10900, 22), (-10900, -9700, 18), (-9700, -5000, 25),
                                (-5000, -3500, 22), (-3500, -2500, 19), (-2500, -1500, 17), (-1500, MAX_YEAR, None)]:
                if south is None:
                    sg = g
                else:
                    x0, _y0, x1, y1 = g.bounds
                    sg = unary_union([g, box(x0, south, x1, 16)]).intersection(land).intersection(box(-180, south, 180, 90))
                poly_feature("desert", "Sahara", sg, a, b)
        else:
            poly_feature("desert", title(p["NAME"]), g, MIN_YEAR, MAX_YEAR)
    elif p["FEATURECLA"] == "Range/mtn" and (p["SCALERANK"] <= 2 or (p["SCALERANK"] == 3 and p["NAME"].isupper())):
        g = shape(f["geometry"]).buffer(0)
        if g.centroid.y < -60:
            continue  # Antarctica
        poly_feature("range", title(p["NAME"]).replace("Mts.", "Mountains").replace("Ra.", "Range").replace("Mtns.", "Mountains"), g, MIN_YEAR, MAX_YEAR)

# ---- lakes ----
SPECIAL = {"Aral Sea": (1986, MAX_YEAR), "South Aral Sea": (1986, MAX_YEAR), "North Aral Sea": (1986, MAX_YEAR), "Lake Chad": (1973, MAX_YEAR)}  # shrunk modern outlines
for f in load("ne_10m_lakes"):
    p = f["properties"]
    if p["scalerank"] is None or p["scalerank"] > 1 or not p["name"]:
        continue
    g = shape(f["geometry"]).buffer(0)
    if p["name"] in SPECIAL:
        a, b = SPECIAL[p["name"]]
    else:
        a, b = ice_free_from(g.representative_point()), MAX_YEAR   # appears when the ice has left
    poly_feature("lake", p["name"], g, a, b, tol=0.02)
HIST = {"Aral Sea": (-6000, 1985), "Lake Chad": (-3000, 1972), "Lake Texcoco": (-9500, 1606), "Lop Nur": (-6000, 1972)}
for f in load("ne_10m_lakes_historic"):
    n = f["properties"]["name"]
    if n in HIST:
        poly_feature("lake", n, shape(f["geometry"]).buffer(0), *HIST[n], tol=0.02)

# ---- rivers ----
ALIAS = {"Donau": "Danube", "Dnepre": "Dnieper", "Dnipro": "Dnieper", "Firat": "Euphrates", "Al Furat": "Euphrates", "Dicle": "Tigris",
         "Chang Jiang": "Yangtze", "Jinsha": "Yangtze", "Huang": "Yellow River", "Heilong Jiang": "Amur", "Ertis": "Irtysh", "Ertix": "Irtysh",
         "Amazonas": "Amazon", "Ayeyarwady": "Irrawaddy", "Bahr el Jebel": "White Nile", "El Bahr el Abyad": "White Nile", "Albert Nile": "White Nile",
         "Abay": "Blue Nile", "El Bahr el Azraq": "Blue Nile", "Bénoué": "Benue", "Argun’": "Argun", "Ideriyn": "Selenge"}
SKIP = ("Bratul", "Braco", "Branch", "Canal", "Delta", "Protoka", "IJssel")
YELLOW_WEST = box(-180, -90, 114.5, 90)
for f in load("ne_10m_rivers_lake_centerlines"):
    p = f["properties"]
    if p["scalerank"] is None or p["scalerank"] > 4 or not p["name"] or any(k in p["name"] for k in SKIP):
        continue
    g = shape(f["geometry"])
    p["name"] = ALIAS.get(p["name"], p["name"])
    if "Yellow" in p["name"] or "Huang" in p["name"] or "Yellow" in p["name"]:
        west, east = g.intersection(YELLOW_WEST), g.difference(YELLOW_WEST)
        if not west.is_empty: line_feature(p["name"], west, MIN_YEAR, MAX_YEAR, p["scalerank"])
        if not east.is_empty:   # modern lower course: absent 1194-1855
            line_feature(p["name"], east, MIN_YEAR, 1193, p["scalerank"])
            line_feature(p["name"], east, 1856, MAX_YEAR, p["scalerank"])
        continue
    a = ice_free_from(g.interpolate(0.5, normalized=True)) if g.geom_type in ("LineString",) else ice_free_from(g.representative_point())
    line_feature(p["name"], g, a, MAX_YEAR, p["scalerank"])
# southern course of the Yellow River, 1194-1855 (through the Huai River bed to the Yellow Sea)
line_feature("Yellow River (1194-1855 course)", LineString([(114.35, 34.8), (115.65, 34.4), (116.3, 34.43), (117.2, 34.3), (118.3, 33.95), (119.0, 33.6), (119.9, 34.0), (120.3, 34.3)]), 1194, 1855, 1)

json.dump({"source": "Natural Earth (public domain); time vectors and Sahara phases by scripts/build_physical.py",
           "type": "FeatureCollection", "features": feats}, open(OUT, "w"), separators=(",", ":"))
import collections
print(len(feats), collections.Counter(f["properties"]["kind"] for f in feats), os.path.getsize(OUT) // 1024, "KB")
for f in feats:
    n = f["properties"]["name"]
    if f["properties"]["kind"] == "lake" and f["properties"]["from"] > MIN_YEAR:
        print("  lake", n, f["properties"]["from"], f["properties"]["to"])
for k in ("desert", "range"):
    print(k, sorted(set(f["properties"]["name"] for f in feats if f["properties"]["kind"] == k)))
