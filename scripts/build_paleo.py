#!/usr/bin/env python3
"""
Builds the Paleo Earth skin data (app/public/paleo/): a realistic Earth for any year of the last 120,000 years, composed in the browser
(app/src/paleo/) from today's satellite photo, a detailed elevation map cut at that year's sea level, the ice sheets and the vegetation.

  photo/{z}/{x}/{y}.jpg   z0-6, 256 px Web Mercator: NASA Blue Marble (land) + shaded sea floor (ETOPO 2022) where the sea is today
  elev/{z}/{x}/{y}.png    same grid, 8-bit: elevation -160..+95 m at 1 m steps (clamped); only the band where coasts move matters
  ice6g/{ka}.png          720x360 (0.5 deg, rows 90N..90S): G = ice fraction, R*256+B = ICE-6G topography change vs today + 32768 (m)
                          (opaque RGB only: browsers premultiply alpha when decoding, which would spoil data kept in a translucent pixel)
  biome/{ka}.png          720x360: R = Beyer 2020 biome (0 = sea / no data, 28 = ice), G = Beyer ice fraction
  index.json              {sea: [[ka, m], ...] (Spratt & Lisiecki 2016, 1 ka steps), ice6g: [ka...], biome: [ka...]}

Sources (downloaded by fetch_paleo.sh, all free to reuse with credit):
  NASA Blue Marble Next Generation, August 2004, 21600x10800 (public domain)
  ETOPO 2022 60 arc-second surface elevation (NOAA NCEI, public domain; via NOAA ERDDAP)
  Spratt & Lisiecki 2016 sea-level stack (NOAA paleo archive)
  ICE-6G_C (VM5a) 10' topography and ice, 0-26 ka (Peltier et al. 2015, PMIP4)
  Beyer et al. 2020 biomes, 0.5 deg, 0-120 ka (figshare 12293345)

    SRC=<download folder> OUT=app/public/paleo python scripts/build_paleo.py
"""
import glob, json, math, os, re
import numpy as np, netCDF4
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
SRC = os.environ.get("SRC", "paleo-src")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.environ.get("OUT", os.path.join(ROOT, "app/public/paleo"))
ZMAX, T = 6, 256
LO, HI = -160, 95                                              # elevation band kept at 1 m steps (sea level never left it in 120 ka)
MAX_KA = 120


def save(img, path, **kw):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, **kw)


# ---- equirectangular grids -> Web Mercator tiles ---------------------------------------------------------------------------------

def tile_lonlat(z, x, y):
    n = 2 ** z
    f = (np.arange(T) + 0.5) / T
    lon = (x + f) / n * 360 - 180
    lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * (y + f) / n))))
    return np.meshgrid(lon, lat)


def sample(grid, lon, lat):
    """Bilinear sample of an equirectangular grid (rows 90N..90S, cols 180W..180E, cell-centred), wrapping east-west."""
    H, W = grid.shape[:2]
    u = (lon + 180) / 360 * W - 0.5
    v = np.clip((90 - lat) / 180 * H - 0.5, 0, H - 1)
    x0 = np.floor(u).astype(int); y0 = np.floor(v).astype(int)
    fx = (u - x0)[..., None] if grid.ndim == 3 else u - x0
    fy = (v - y0)[..., None] if grid.ndim == 3 else v - y0
    xa, xb = x0 % W, (x0 + 1) % W
    ya, yb = y0, np.minimum(y0 + 1, H - 1)
    top = grid[ya, xa] * (1 - fx) + grid[ya, xb] * fx
    bot = grid[yb, xa] * (1 - fx) + grid[yb, xb] * fx
    return top * (1 - fy) + bot * fy


def pyramid(name, make, ext, mode):
    """z6 sampled from the source, every lower zoom the 2x2 average of its children (no aliasing)."""
    level = {}
    n = 2 ** ZMAX
    for x in range(n):
        for y in range(n):
            level[(x, y)] = make(ZMAX, x, y)
    for z in range(ZMAX, -1, -1):
        for (x, y), a in level.items():
            img = Image.fromarray(np.clip(np.rint(a), 0, 255).astype(np.uint8), mode)
            p = f"{OUT}/{name}/{z}/{x}/{y}.{ext}"
            save(img, p, **({"quality": 82, "optimize": True} if ext == "jpg" else {"optimize": True}))
        if z == 0: break
        up = {}
        for x in range(2 ** (z - 1)):
            for y in range(2 ** (z - 1)):
                q = np.concatenate([np.concatenate([level[(2 * x, 2 * y)], level[(2 * x + 1, 2 * y)]], 1),
                                    np.concatenate([level[(2 * x, 2 * y + 1)], level[(2 * x + 1, 2 * y + 1)]], 1)], 0)
                up[(x, y)] = q.reshape(T, 2, T, 2, *q.shape[2:]).mean(axis=(1, 3))
        level = up
        print(name, "z", z, "done", flush=True)


def build_tiles():
    z = np.zeros((10800, 21600), np.float32)                    # cell (row, col) = 1' cell centred at (89.99..-89.99, -179.99..179.99)
    for p in sorted(glob.glob(f"{SRC}/ETOPO_2022_60s_*.nc")):    # 45 x 90 deg blocks from ERDDAP (grid points on whole minutes)
        nc = netCDF4.Dataset(p)
        la = np.array(nc["latitude" if "latitude" in nc.variables else "lat"][:]); lo = np.array(nc["longitude" if "longitude" in nc.variables else "lon"][:])
        v = np.array(nc["z"][:], dtype=np.float32)
        r = np.clip(np.floor((90 - la) * 60 + 1e-6).astype(int), 0, 10799); c = np.clip(np.floor(((lo + 180) % 360) * 60 + 1e-6).astype(int), 0, 21599)   # ERDDAP longitudes run 0..360
        z[np.ix_(r, c)] = v
    print("etopo", z.shape, float(z.min()), float(z.max()), flush=True)
    # sea floor shading (light from the north-west) for today's sea, so land the lower sea exposes has relief; in row blocks to spare memory
    floor = np.empty(z.shape, np.uint8)
    H = z.shape[0]
    cell = 1852.0                                                # 1 arc-minute in metres (north-south)
    az, alt = np.radians(315), np.radians(45)
    for r0 in range(0, H, 1200):
        a, b = max(0, r0 - 1), min(H, r0 + 1201)
        blk = z[a:b]
        gy, gx = np.gradient(blk)
        coslat = np.cos(np.radians(90 - (np.arange(a, b) + 0.5) * 180 / H))[:, None]
        dzdx, dzdy = gx / (cell * np.maximum(coslat, 0.05)), -gy / cell
        slope = np.arctan(3.0 * np.hypot(dzdx, dzdy))            # 3x vertical exaggeration
        aspect = np.arctan2(dzdy, -dzdx)
        shade = np.sin(alt) * np.cos(slope) + np.cos(alt) * np.sin(slope) * np.cos(az - aspect)
        floor[r0:min(H, r0 + 1200)] = (np.clip(shade, 0, 1) * 150 + 70)[r0 - a:r0 - a + min(1200, H - r0)].astype(np.uint8)   # neutral grey; the browser tints it

    photo = np.asarray(Image.open(glob.glob(f"{SRC}/world.topo*.jpg")[0]).convert("RGB"), dtype=np.uint8)
    print("photo", photo.shape, flush=True)

    def photo_tile(zz, x, y):
        lon, lat = tile_lonlat(zz, x, y)
        rgb = sample(photo, lon, lat).astype(np.float32)
        e = sample(z, lon, lat)
        f = sample(floor, lon, lat)
        sea = np.clip((5 - e) / 40, 0, 1)[..., None]              # today's sea: shaded floor instead of the photo's flat blue
        return rgb * (1 - sea) + f[..., None] * sea

    def elev_tile(zz, x, y):
        lon, lat = tile_lonlat(zz, x, y)
        return np.clip(sample(z, lon, lat), LO, HI) - LO

    pyramid("elev", elev_tile, "png", "L")
    pyramid("photo", photo_tile, "jpg", "RGB")


# ---- era fields ------------------------------------------------------------------------------------------------------------------

def png4(path, r, g, b, a):
    save(Image.fromarray(np.dstack([np.clip(np.rint(c), 0, 255).astype(np.uint8) for c in (r, g, b, a)]), "RGBA"), path, optimize=True)


def down(a, f):   # area mean of f x f blocks
    H, W = a.shape
    return a.reshape(H // f, f, W // f, f).mean(axis=(1, 3))


def build_ice6g():
    files = {float(re.search(r"10min\.([\d.]+)\.nc", p).group(1)): p for p in glob.glob(f"{SRC}/I6_C.VM5a_10min.*.nc")}
    def read(p, v):
        a = np.array(netCDF4.Dataset(p)[v][:], dtype=np.float32)
        return np.roll(np.flipud(a), a.shape[1] // 2, axis=1)    # rows 90N..90S, cols 180W..180E
    t0 = down(read(files[0.0], "Topo"), 3)
    kas = sorted(files)
    for ka in kas:
        d = np.clip(np.rint(down(read(files[ka], "Topo"), 3) - t0), -32768, 32767).astype(np.int32) + 32768
        ice = down(read(files[ka], "sftgif"), 3) / 100 * 255
        png4(f"{OUT}/ice6g/{ka:g}.png", d >> 8, ice, d & 255, np.full_like(ice, 255))
        print("ice6g", ka, flush=True)
    return [float(f"{k:g}") for k in kas]


def build_biome(ice26):
    d = netCDF4.Dataset(glob.glob(f"{SRC}/LateQuaternary_Environment*.nc")[0])
    t = np.array(d["time"][:]); lat = np.array(d["latitude"][:] if "latitude" in d.variables else d["lat"][:])
    kas = []
    for i, ti in enumerate(t):
        ka = round(-float(ti) / 1000, 3) + 0.0                   # + 0.0: no "-0" file name for today
        if ka < 0 or ka > MAX_KA: continue
        b = np.array(d["biome"][i], dtype=np.float32)
        if lat[0] < lat[-1]: b = b[::-1]
        full = np.zeros((360, 720), np.float32)                  # Beyer stops at 60S: Antarctica gets ice from ICE-6G (26 ka, as in the old layer)
        top = int(round((90 - (lat.max() + 0.25)) / 0.5))
        full[top:top + b.shape[0]] = np.nan_to_num(b)
        ice = (full == 28) * 255.0
        ice[top + b.shape[0]:] = np.maximum(ice[top + b.shape[0]:], ice26[top + b.shape[0]:])
        png4(f"{OUT}/biome/{ka:g}.png", full, ice, np.zeros_like(ice), np.full_like(ice, 255))
        kas.append(ka)
    print("biome", len(kas), "eras", flush=True)
    return sorted(kas)


def build_sea():
    rows = []
    for line in open(glob.glob(f"{SRC}/spratt2016*.txt")[0], encoding="latin-1"):
        p = line.split()
        if len(p) >= 4 and re.fullmatch(r"-?\d+(\.\d+)?", p[0]) and not line.startswith("#"):
            try: rows.append([float(x) if x not in ("NaN", "nan") else math.nan for x in p])
            except ValueError: pass
    a = np.array(rows)
    # columns: age_calkaBP, SeaLev_shortPC1, SeaLev_shortPC1_err_sig, SeaLev_shortPC1_err_lo, SeaLev_shortPC1_err_up, SeaLev_longPC1, ...
    age, lev = a[:, 0], a[:, 5] if a.shape[1] > 5 else a[:, 1]
    keep = (age <= MAX_KA + 1) & np.isfinite(lev)
    age, lev = age[keep], lev[keep]
    lev = lev - np.interp(0, age, lev)                           # the stack is not anchored at today: make today 0 m
    return [[round(float(k), 1), round(float(v), 1)] for k, v in zip(age, lev)]


def main():
    os.makedirs(OUT, exist_ok=True)
    sea = build_sea()
    ice_kas = build_ice6g()
    ice26 = np.asarray(Image.open(f"{OUT}/ice6g/26.png"))[..., 1].astype(np.float32)
    biome_kas = build_biome(ice26)
    json.dump({"sea": sea, "ice6g": ice_kas, "biome": biome_kas, "elev": [LO, HI], "zmax": ZMAX}, open(f"{OUT}/index.json", "w"), separators=(",", ":"))
    if os.environ.get("SKIP_TILES") != "1": build_tiles()


if __name__ == "__main__":
    main()
