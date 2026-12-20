# globe-map: developer guide

How the code is organised, how to rebuild the data and how to deploy. For what the project is, see the [README](../README.md).


**Stack:** React 19 · Vite · TypeScript · MapLibre GL (globe tiles) · D3 (flat map, morph, overlay)

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + static build into dist/
npm run preview
```

## Deploy

The build is plain static files in `dist/`, so any static host works. The only setting is the URL prefix
the site lives under, read from `BASE_PATH` at build time (default `/`).

**GitHub Pages (current).** `.github/workflows/pages.yml` builds and publishes on every push to `main`.

1. Repo Settings -> Pages -> Build and deployment -> Source: **GitHub Actions** (one time).
2. Push to `main` (or run the workflow by hand from the Actions tab).
3. The site is at `https://<owner>.github.io/<repo>/`. The workflow sets `BASE_PATH` to that `/<repo>/` prefix
   (or `/` with a custom domain) via `actions/configure-pages`.

Pages on a private repository needs a paid GitHub plan; on the free plan the repository must be public.

**Elsewhere (later).** Vercel, Netlify, AWS S3 + CloudFront: build command `npm run build`, output `dist`,
leave `BASE_PATH` unset. Hashed files in `dist/assets/` can be cached for a year (`immutable`); `index.html` should not be.

## How it works

```
src/
  lib.ts              constants, shared types, animate(), year formatting
  geo.ts              globe camera model, Equal Earth, globe->map morph, world data (50 m / 110 m)
  App.tsx             state + the globe <-> map transition; one data layer at a time
  skins/              Skin interface (types.ts) + registry and MapLibre style (index.ts), parchment.ts, satellite.ts
  layers/             DataLayer interface + registry (index.ts), languageFamilies.ts, politicalPowers.ts,
                      physicalFeatures.ts (+ earth.ts, the era earth it draws), labels.ts, order.ts
  views/              GlobeView (MapLibre) · FlatView (d3 canvas) · Controls · Dock · TimeDock · Timeline · Bars
  data/               generated layer and skin data (see each entry below), events.ts (curated milestones)
scripts/              build_*.py generators, geo_labels.py, fixwind.mjs, qgis_to_layer.py
```

Labels on data layers: bold capitals tracked out to span the territory's widest horizontal chord (`scripts/geo_labels.py`),
sized from the territory, so they scale with the map instead of staying a fixed size. While a data layer is on, the basemap is
dimmed and modern country names, city names and borders are hidden (seas, continents and geography stay).

Dock: clicking a coloured area opens the dock with the layer's `info(name, year)`.

### Skins

A skin implements `Skin` (`skins/types.ts`) and is registered in `skins/index.ts`; its button appears under **Skin**.
Every skin goes through the same steps, and nothing outside `skins/` checks which one is on:

- `style`: base sources and layers merged into the one MapLibre style (tagged per skin, hidden while another skin is on),
- `load()`: its heavy data, fetched the first time the skin is shown,
- `addToGlobe` / `setGlobe`: extra MapLibre layers once loaded, and their state,
- `drawFlatBase` / `drawFlatTop`: the world map's sea and land, and decoration above it.

Until a skin's data has loaded (and while morphing, where needed) both views fall back to plain vector colours from its palette.

| Skin | Globe | World map | Data |
| --- | --- | --- | --- |
| **Parchment** | hand-drawn land, lakes, mountain hats and waves over a vector fallback | the same, drawn with D3 | `data/decor.json` from `scripts/build_decor.py` |
| **Satellite** | Esri World Imagery raster tiles | the same tiles stitched into a mosaic and reprojected into Equal Earth | streamed from Esri |

Parchment: Natural Earth 10m land and lakes (lightly simplified, then softened with Chaikin corner cutting), brown mountain hats
and wave strokes. Mountains are chains of connected hats ^^^ along lattice rows: every run of rough ground (local relief from ICE-6G
0 ka topography) becomes one chain, each hat as tall as the land under it; the lattice gets finer in four steps as you zoom in.
No streets, towns or modern borders show. On a layer that draws its own earth (Physical features) only the hats stay.

### Data layers

A layer implements `DataLayer` (`layers/index.ts`) and is registered in `LAYERS`; its switch appears in the top-left corner.
Each is drawn twice from the same data: native MapLibre layers on the globe (exact alignment with the tiles, GPU, automatic
label collision) and D3 on the canvas for the map (which also follows the morph). Optional fields: `time` (shows the timeline
and, with `summary`, the time dock), `ownsEarth` (the layer draws sea and land itself), `skins` (skins it can be shown on).

Every layer below follows the same layout: what it shows, source and licence, files, how to rebuild.

#### Language families

- **Shows:** approximate traditional ranges (not today's speakers) of ~60 language families. Neighbouring families get different
  colours; large sampling gaps (Siberia, Sahara, Amazonia) stay uncoloured rather than guessed.
- **Source:** language locations from [WALS Online](https://wals.info) (CC BY 4.0).
- **Files:** `layers/languageFamilies.ts`, `data/language-families.json` (with a coarse copy, `areasLow`, used while morphing).
- **Method:** each 0.25 degree land cell goes to the nearest language whose family reach covers it; cells are merged per family,
  simplified and clipped to the Natural Earth coastline.
- **Rebuild:** `pip install numpy scipy shapely rasterio` then `python scripts/build_language_families.py`.
  Knobs at the top of the script: `MIN_LANGS`, the reach formula, `CELL`, the pigment list.

#### Political powers

- **Shows:** polities through time, 3400 BC - AD 2024, with a timeline and a time dock of milestones.
- **Source:** [Cliopatria](https://github.com/Seshat-Global-History-Databank/cliopatria) (Seshat Global History Databank),
  about 12.9k dated polity polygons, each valid between `FromYear` and `ToYear`. Check its licence and citation requirements before publishing.
- **Files:** `layers/politicalPowers.ts`, `layers/politicalData.ts`, `data/political.json` (8.5 MB, ~2 MB gzipped), `data/events.ts` (add milestones here).
- **Method:** the timeline drives a year filter (MapLibre `setFilter` on the globe, a per-frame filter on the map).
- **Rebuild:** `python scripts/build_political.py` (simplifies and delta-encodes the polygons).

#### Physical features

- **Shows:** the changing Earth itself, 118,000 BC - AD 2024: sea, land exposed by lower sea level, vegetation and ice, on a blank
  skin (`ownsEarth`; Parchment only). 68 eras, 2 ka steps before 12,000 BC and 1 ka after, fetched as the timeline reaches them.
- **Source:** ICE-6G_C (VM5a) 10' topography and ice, 0-26 ka (PMIP4 page `data:ice_ice6g_c`, files `I6_C.VM5a_10min.<ka>.nc`);
  Beyer et al. 2020 biomes, land-sea mask and ice, 120 ka-present (figshare 12293345); Natural Earth.
- **Files:** `layers/physicalFeatures.ts`, `layers/earth.ts`, `data/earth.json`, `data/earth/*.json`, `data/landforms.*`.
- **Method:** older than 26 ka the coast is modern bathymetry cut at a sea level read off Beyer's land-sea mask (calibrated against
  ICE-6G), so approximate. Vegetation is 0.5 deg model output, smoothed and clipped exactly to the coast; era polygons are drawn without
  outlines at 95% opacity. Outlines of deserts, ranges, rivers and lakes were removed until a reliable time-aware source exists.
- **Rebuild:** `python scripts/build_earth.py`; landform names and areas with `ICE6G=... BEYER=... python scripts/build_landforms.py`
  (names in `data/landforms.ts`). Then run fixwind (below).

After `build_earth.py`, `build_decor.py` or `build_landforms.py`, run `node scripts/fixwind.mjs src/data/decor.json src/data/earth/*.json src/data/landforms.json`:
d3 fills a wrongly wound polygon as the whole sphere minus it (this flips Antarctica etc.).

### Navigation

Mouse only: drag to move, wheel or double-click to zoom. On the world map, dragging sideways turns the
globe underneath (the map wraps around forever); vertical panning works once zoomed in. Keyboard
navigation is off.

### Transition

MapLibre cannot draw Equal Earth, so the world map is drawn by D3. Going to the map, the D3 canvas
(set to the exact camera MapLibre shows) fades in over the tiles, then `morphProjection` blends a
vertical-perspective globe into Equal Earth (positions are interpolated, the far hemisphere unrolls
from the edge, the rotation eases to the central meridian). Going back is the reverse.

### Tuning

- Labels missing on the globe: the style requests glyphs from `tiles.openfreemap.org/fonts/` using the font
  "Noto Sans Italic". If that ever changes, edit `glyphs` / `text-font` in `skins/index.ts` and `layers/labels.ts`.
- Flat map misaligned with the tiles when switching: check `C.fov` in `lib.ts` and `globeModel()` in `geo.ts`.
- Skin colours: `PALETTE` and `dim` in `skins/parchment.ts` / `skins/satellite.ts` (one place, both views).
- Pacific-centred map: set `C.meridian` in `lib.ts` (e.g. 150).

### Paleo Earth (Physical features on Satellite)

A realistic Earth for any year of the last 120,000 years, composed tile by tile in the browser (`app/src/paleo/`): today's
Blue Marble photo, a detailed elevation band (ETOPO 2022) cut at the year's sea level (Spratt & Lisiecki 2016, plus ICE-6G_C's
land uplift pattern for 0-26 ka), the ice sheets (ICE-6G_C, then Beyer et al. 2020) and the vegetation (Beyer biomes). Where a biome
differed from today, the land gets real satellite texture of that biome from the nearest present-day region where it grows:
`scripts/build_paleo_textures.py` picks up to four clean 128 px windows of the z6 photo per biome (`paleo/tex/atlas.jpg` + `.json`,
~140 KB), and the compositor mixes them with wavy, noise-shifted edges and keeps the photo's own relief shading on top.
Tiles are composed in a small pool of Web Workers (`app/src/paleo/worker.ts` running `render.ts`; `index.ts` dispatches), which
start decoding the data shortly after page load. The same script also writes `paleo/today/` (today's Earth, z0-4, plus a stitched
`world3.jpg`) that the Satellite skin shows at once while its Esri imagery is still loading. Data layers (Political powers 16 MB,
Language families) are fetched when switched on or in the background a few seconds after the first view, never before it. The data is not in git: `scripts/fetch_paleo.sh` downloads
the sources (~2 GB) and `scripts/build_paleo.py` writes `app/public/paleo/` (~90 MB). The Pages workflow does both once and caches
the result until either script changes (the texture atlas is rebuilt every run, about a minute); `.github/workflows/paleo-data.yml` builds it on branches and prints a character map per age
(`scripts/check_paleo.mjs`) as a smoke test. Locally: `SRC=paleo-src scripts/fetch_paleo.sh && SRC=paleo-src python scripts/build_paleo.py`.
On Parchment, Physical features keeps the drawn vector earth (`app/src/layers/earth.ts`).
