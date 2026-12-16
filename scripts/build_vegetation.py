#!/usr/bin/env python3
"""Adds vegetation (kind 'veg', cls 1-6) to src/data/earth.json from Beyer et al. 2020 biomes (figshare 12293345,
LateQuaternary_Environment.nc, 0.5 deg, every 1 ka). Run after build_earth.py:  BEYER=env.nc python scripts/build_vegetation.py"""
import json, os, sys
import numpy as np, netCDF4, rasterio.features
from rasterio.transform import from_origin
from shapely.geometry import MultiPolygon, mapping, shape
from shapely.ops import unary_union
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_earth import OUT, SLICES, KA, clean, rnd

# 1 forest, 2 woodland/savanna, 3 grass/steppe, 4 shrubland, 5 desert/barren, 6 tundra  (biome ids 1..27 -> class)
CLS = {**{i: 1 for i in range(1, 12)}, 12: 2, 13: 4, 14: 4, 15: 4, 16: 2, 17: 2, 18: 2, 19: 3, 20: 3, 21: 5, 22: 3,
       23: 6, 24: 6, 25: 6, 26: 6, 27: 5}

def main():
    from scipy.ndimage import distance_transform_edt, gaussian_filter, zoom
    d = netCDF4.Dataset(os.environ.get("BEYER", "env.nc"))
    t = np.array(d["time"][:])
    T = from_origin(-180, 90, 1 / 6, 1 / 6)                    # 0.5 deg biomes -> 1/6 deg, smoothed class fields
    data = json.load(open(OUT))
    feats = [f for f in data["features"]["features"] if f["properties"]["kind"] != "veg"]
    data["features"]["features"] = feats
    for (a, b, *_), ka in zip(SLICES, KA):
        b_ = np.nan_to_num(np.array(d["biome"][int(np.argmin(abs(t + ka * 1000)))])).astype(int)[::-1]
        cls = np.zeros(b_.shape, int)
        for k_, v in CLS.items(): cls[b_ == k_] = v
        iy, ix = distance_transform_edt(cls == 0, return_distances=False, return_indices=True)
        cls = cls[iy, ix]                                    # fill sea/ice cells from the nearest land biome
        field = np.stack([gaussian_filter(zoom((cls == c).astype(float), 3, order=1), 1.5) for c in range(1, 7)])
        best = field.argmax(0) + 1
        land = unary_union([shape(f["geometry"]) for f in data["features"]["features"] if f["properties"]["kind"] == "land" and f["properties"]["from"] <= a and b <= f["properties"]["to"]]).simplify(0.08).buffer(0.02)
        for c in range(1, 7):
            m = best == c
            if not m.any(): continue
            g = unary_union([shape(x) for x, _ in rasterio.features.shapes(m.astype("uint8"), mask=m, transform=T)]).intersection(land)
            g = clean(g, 0.12, 0.4) if not g.is_empty else None
            if g is not None:
                feats.append({"type": "Feature", "properties": {"kind": "veg", "cls": c, "from": a, "to": b},
                              "geometry": {"type": "MultiPolygon", "coordinates": rnd(mapping(g)["coordinates"])}})
        print(a, b, ka, "ok")
    data["features"]["features"] = feats
    data["source"] = data["source"].split("; vegetation")[0] + "; vegetation: Beyer et al. 2020 biomes (smoothed, clipped to ICE-6G coast)"
    json.dump(data, open(OUT, "w"), separators=(",", ":"))
    print(len(feats), "features,", os.path.getsize(OUT) // 1024, "KB")

if __name__ == "__main__":
    main()
