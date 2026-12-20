"""Satellite texture for each vegetation type (biome), taken from today's photo where that biome grows today.

A past landscape is drawn with real photo texture from a present-day "analog" region of the same biome
(e.g. ice-age steppe in Europe takes its look from today's Kazakh or Mongolian steppe). For every Beyer biome class
this script picks up to four clean 128 px windows of the z6 photo (about 300 km wide), from different regions of the
world, so each place can borrow from its nearest analog. Clean = land, no snow, no lakes, inside a large area of that biome.

Also writes today's Earth as tiles (OUT/today/{z}/{x}/{y}.jpg, z0-4) and one stitched z3 picture (OUT/today/world3.jpg),
which the Satellite skin shows while its Esri imagery loads.

Reads OUT/photo, OUT/elev and OUT/biome/0.png (scripts/build_paleo.py), writes
  OUT/tex/atlas.jpg   the windows, side by side in a grid
  OUT/tex/atlas.json  {size, cols, analogs: {class: [[lon, lat, slot], ...]}, fallback: {class: class}}
Run: OUT=app/public/paleo python scripts/build_paleo_textures.py
"""
import json, math, os
import numpy as np
from PIL import Image

OUT = os.environ.get("OUT", "app/public/paleo")
Z, N, S, STEP = 6, 64, 128, 32        # zoom of the source photo, tiles per side, window size, window search step
LAND = 160                            # elev PNG value of 0 m (band -160..+95 m)
MAX_LAT = 72                          # Mercator stretch above this
PER_CLASS, MIN_SEP = 4, 25.0          # analogs per biome, minimum distance between them (degrees)
# biomes rare or absent today borrow a similar one (Beyer et al. 2020 / BIOME4 classes)
FALLBACK = {5: 8, 9: 7, 16: 15, 17: 11, 18: 11, 19: 12, 22: 14, 25: 24, 26: 24, 27: 21}

biome = np.asarray(Image.open(f"{OUT}/biome/0.png").convert("RGB"))[:, :, 0]


def lat_of(ty):
    return math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * ty / N))))


def cells(lat0, lat1, lon0, lon1):
    r0, r1 = int((90 - lat0) * 2), int((90 - lat1) * 2)
    c0, c1 = int((lon0 + 180) * 2), int((lon1 + 180) * 2)
    return biome[r0:max(r1, r0 + 1), c0:max(c1, c0 + 1)]


def load(kind, x, y, ext):
    p = f"{OUT}/{kind}/{Z}/{x}/{y}.{ext}"
    return np.asarray(Image.open(p).convert("RGB")).astype(np.int16) if os.path.exists(p) else None


def dist(a, b):
    dl = abs(a[0] - b[0]) % 360
    return math.hypot(min(dl, 360 - dl) * math.cos(math.radians((a[1] + b[1]) / 2)), a[1] - b[1])


classes = sorted(int(c) for c in np.unique(biome) if 0 < c < 28 and c not in FALLBACK)
windows, analogs = [], {}
for c in classes:
    tiles = []
    for ty in range(N):
        la0, la1 = lat_of(ty), lat_of(ty + 1)
        if max(abs(la0), abs(la1)) > MAX_LAT:
            continue
        for tx in range(N):
            f = (cells(la0, la1, tx / N * 360 - 180, (tx + 1) / N * 360 - 180) == c).mean()
            if f > 0.5:
                tiles.append((f, tx, ty))
    tiles.sort(reverse=True)
    cand = []
    for f, tx, ty in tiles[:40]:
        photo, elev = load("photo", tx, ty, "jpg"), load("elev", tx, ty, "png")
        if photo is None or elev is None:
            continue
        lum = photo.mean(2)
        bad = (elev[:, :, 0] < LAND) | ((photo.min(2) > 120) & (photo.max(2) - photo.min(2) < 30)) | (photo.min(2) > 150) | ((photo[:, :, 2] > photo[:, :, 0] + 8) & (lum > 90)) | ((photo[:, :, 2] >= photo[:, :, 1]) & (lum < 80)) | (lum < 12)
        for wy in range(0, 256 - S + 1, STEP):
            for wx in range(0, 256 - S + 1, STEP):
                clean = 1 - bad[wy:wy + S, wx:wx + S].mean()
                lon = (tx + (wx + S / 2) / 256) / N * 360 - 180
                lat = lat_of(ty + (wy + S / 2) / 256)
                pure = (cells(lat + 1, lat - 1, lon - 1.5, lon + 1.5) == c).mean()
                score = pure * clean ** 4
                if clean > 0.995 and pure > 0.6:
                    cand.append((score, lon, lat, tx, ty, wx, wy))
    cand.sort(reverse=True)
    picked = []
    for cd in cand:
        if all(dist(cd[1:3], p[1:3]) >= MIN_SEP for p in picked):
            picked.append(cd)
        if len(picked) == PER_CLASS:
            break
    if not picked:
        print(f"biome {c}: no clean analog")
        continue
    analogs[c] = []
    for score, lon, lat, tx, ty, wx, wy in picked:
        win = load("photo", tx, ty, "jpg")[wy:wy + S, wx:wx + S].astype(np.uint8)
        analogs[c].append([round(lon, 2), round(lat, 2), len(windows)])
        windows.append(win)
    print(f"biome {c}: " + ", ".join(f"{a[0]:.0f},{a[1]:.0f}" for a in analogs[c]))

cols = 16
rows = -(-len(windows) // cols)
atlas = np.zeros((rows * S, cols * S, 3), np.uint8)
for i, w in enumerate(windows):
    atlas[(i // cols) * S:(i // cols + 1) * S, (i % cols) * S:(i % cols + 1) * S] = w
os.makedirs(f"{OUT}/tex", exist_ok=True)
Image.fromarray(atlas).save(f"{OUT}/tex/atlas.jpg", quality=88)
fb = {k: v for k, v in FALLBACK.items()}
json.dump({"size": S, "cols": cols, "analogs": analogs, "fallback": fb}, open(f"{OUT}/tex/atlas.json", "w"), separators=(",", ":"))
print(f"{len(windows)} windows, {os.path.getsize(f'{OUT}/tex/atlas.jpg') // 1024} KB")

# ---- today's Earth as plain tiles (z0-4, sea coloured by depth like the compositor) and one stitched z3 world picture:
# the Satellite skin shows them at once, from this site, while the Esri imagery is still on its way.
TZ = 4
def sea_colour(photo, elev):
    h = elev.astype(np.float32) - LAND                                   # metres relative to today's sea (band -160..+95)
    t = np.clip((1 - h) / 2, 0, 1); wet = t * t * (3 - 2 * t)           # smooth(1, -1, h): a soft 1-2 m shore
    t = np.clip(-h / 120, 0, 1); d = t * t * (3 - 2 * t)                 # depth 0-120 m
    sea = np.stack([14 + 26 * (1 - d), 40 + 56 * (1 - d), 70 + 50 * (1 - d)], -1)
    out = photo * (1 - wet[..., None]) + sea * wet[..., None]
    return np.clip(out, 0, 255).astype(np.uint8)

world = np.zeros((256 * 8, 256 * 8, 3), np.uint8)
for z in range(TZ + 1):
    for x in range(2 ** z):
        for y in range(2 ** z):
            ph, el = f"{OUT}/photo/{z}/{x}/{y}.jpg", f"{OUT}/elev/{z}/{x}/{y}.png"
            if not (os.path.exists(ph) and os.path.exists(el)):
                continue
            img = sea_colour(np.asarray(Image.open(ph).convert("RGB")).astype(np.float32), np.asarray(Image.open(el).convert("L")))
            os.makedirs(f"{OUT}/today/{z}/{x}", exist_ok=True)
            Image.fromarray(img).save(f"{OUT}/today/{z}/{x}/{y}.jpg", quality=85)
            if z == 3:
                world[y * 256:(y + 1) * 256, x * 256:(x + 1) * 256] = img
Image.fromarray(world).save(f"{OUT}/today/world3.jpg", quality=85)
print(f"today tiles z0-{TZ} + world3.jpg ({os.path.getsize(f'{OUT}/today/world3.jpg') // 1024} KB)")
