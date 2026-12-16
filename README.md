# globe-map

Interactive static site: a MapLibre tile globe and a D3 world map (Equal Earth / Robinson)
with an animated "unrolling" transition between them, and a shared overlay layer for data viz.

**Stack:** React 19 · Vite · TypeScript · MapLibre GL (globe tiles) · D3 (flat map, morph, overlay)

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + static build into dist/
npm run preview
```

## Deploy (GitHub -> Cloudflare Pages)

1. Push this folder to a GitHub repo.
2. Cloudflare dashboard -> Workers & Pages -> Create -> Pages -> Connect to Git.
3. Build command `npm run build`, output directory `dist`. No environment variables needed.

`public/_headers` sets long-lived caching for hashed assets.

## How it works

```
src/
  lib.ts              constants, shared types, animate(), year formatting
  geo.ts              globe camera model, Equal Earth, globe->map morph, world data (50 m / 110 m)
  skin.ts             skins (parchment / satellite): palette + MapLibre style layers tagged per skin
  imagery.ts          satellite imagery reprojected into Equal Earth (so the map wears the same skin as the globe)
  App.tsx             state + the globe <-> map transition; one data layer at a time
  views/              GlobeView (MapLibre) · FlatView (d3 canvas) · Controls · Dock · TimeDock · Timeline · Bars
  layers/             DataLayer interface + registry (index.ts), languageFamilies.ts, politicalPowers.ts
  data/               language-families.json, political.json (generated), events.ts (curated milestones)
scripts/              build_language_families.py, build_political.py, qgis_to_layer.py
```

**Political powers** uses [Cliopatria](https://github.com/Seshat-Global-History-Databank/cliopatria) (Seshat Global History
Databank): about 12.9k dated polity polygons, 3400 BC - 2024 AD, each valid between `FromYear` and `ToYear`.
`scripts/build_political.py` simplifies and delta-encodes them into `political.json` (8.5 MB, ~2 MB gzipped).
Check the Cliopatria repository for its licence and citation requirements before publishing.
The timeline drives a year filter (MapLibre `setFilter` on the globe, a per-frame filter on the map).
Add milestones in `data/events.ts`.

Skins: globe = Esri imagery or the parchment vector style. The world map uses the same: Esri imagery
reprojected into Equal Earth (satellite) or the parchment palette (while morphing it shows matching vector colours).

Labels (both layers): bold capitals tracked out to span the territory's widest horizontal chord (`scripts/geo_labels.py`), sized from
the territory, so they scale with the map instead of staying a fixed size. While a data layer is on, the basemap is dimmed and
modern country names, city names and borders are hidden (seas, continents and geography stay). Palette: `scripts/geo_labels.py`.

**Physical features** (`layers/physicalFeatures.ts`, `layers/earth.ts`, `scripts/build_earth.py`): the changing Earth itself, 118,000 BC - AD 2024,
on a blank skin (the basemap is hidden): sea, land exposed by lower sea level, vegetation and ice. 68 eras, 2 ka steps before 12,000 BC and 1 ka
after, one small file each in `src/data/earth/`, fetched as the timeline reaches them. Sources: ICE-6G_C (VM5a) 10' topography and ice, 0-26 ka
(PMIP4 page `data:ice_ice6g_c`, files `I6_C.VM5a_10min.<ka>.nc`); Beyer et al. 2020 biomes, land-sea mask and ice, 120 ka-present (figshare 12293345).
Older than 26 ka the coast is modern bathymetry cut at a sea level read off Beyer's land-sea mask (calibrated against ICE-6G) - approximate.
Vegetation is 0.5 deg model output, smoothed. Deserts, mountain ranges, rivers and lakes as outlines were removed until a reliable time-aware source exists.

**Parchment skin** (`layers/decor.ts`, `scripts/build_decor.py`): hand-drawn look from Natural Earth 10m land and lakes (lightly simplified, then softened
with Chaikin corner cutting), brown mountain hats and wave strokes. Mountains are chains of connected hats ^^^ along lattice rows: every run of rough ground (local relief from ICE-6G 0 ka
topography) becomes one chain, so bigger clusters get longer chains, each hat as tall as the land under it; the lattice gets finer in four steps as you zoom in.
It sits over the vector basemap, so no streets, towns or modern borders show. On the changing earth (Physical features) the era's own land is used and
the waves are hidden. The era polygons (ice, vegetation, exposed shelf) are smoothed in `build_earth.py`, vegetation is clipped exactly to the coast, and all are drawn without outlines at 95% opacity.

Dock: clicking a coloured area opens the dock with the layer's `info(name, year)`. New layers only implement
`DataLayer` and get the dock (and, with `time` + `summary`, the timeline and time dock) for free.

### Navigation

Mouse only: drag to move, wheel or double-click to zoom. On the world map, dragging sideways turns the
globe underneath (the map wraps around forever); vertical panning works once zoomed in. Keyboard
navigation is off.

### Transition

MapLibre cannot draw Equal Earth, so the world map is drawn by D3. Going to the map, the D3 canvas
(set to the exact camera MapLibre shows) fades in over the tiles, then `morphProjection` blends a
vertical-perspective globe into Equal Earth (positions are interpolated, the far hemisphere unrolls
from the edge, the rotation eases to the central meridian). Going back is the reverse.

### Data layers

A layer implements `DataLayer` (`layers/types.ts`) and is drawn twice from the same data:

- **globe**: native MapLibre layers (exact alignment with the tiles, GPU, automatic label collision),
- **map**: D3 on the canvas, which also follows the morph.

Register it in `layers/index.ts` and its switch appears in the top-left corner.

#### Language families

`src/data/language-families.json` holds approximate territories of ~60 language families
(traditional ranges, not today's speakers), built from language locations in
[WALS Online](https://wals.info) (CC BY 4.0). Each 0.25 degree land cell goes to the nearest language
whose family reach covers it; cells are merged per family, simplified and clipped to the Natural Earth
coastline. Neighbouring families get different colours. Large sampling gaps (Siberia, Sahara, Amazonia)
stay uncoloured rather than guessed. The file also contains a coarse copy (`areasLow`) used while morphing.

Rebuild (needs Python and `npm install` first):

```bash
pip install numpy scipy shapely rasterio
python scripts/build_language_families.py
```

Knobs at the top of the script: `MIN_LANGS`, the reach formula, `CELL`, the pigment list.

### Tuning

- Labels missing on the globe: the style requests glyphs from `tiles.openfreemap.org/fonts/` using the font
  "Noto Sans Italic". If that ever changes, edit `glyphs` / `text-font` in `skin/medieval.ts` and
  `layers/languageFamilies.ts`.
- Flat map misaligned with the tiles when switching: check `DEFAULT_FOV_DEG` and `globeModel()`.
- Different skin: change `PALETTE` and `MEDIEVAL_STYLE` in `skin/medieval.ts` (one place, both views).
- More detail on the flat map: switch `world.ts` to `countries-50m.json`.
- Pacific-centred map: set `CENTRAL_MERIDIAN` (e.g. 150).


After `build_earth.py` / `build_decor.py`, run `node scripts/fixwind.mjs src/data/decor.json src/data/earth/*.json`: d3 fills a wrongly wound polygon as the whole sphere minus it (this flips Antarctica etc.).

Landform names and areas: `ICE6G=... BEYER=... python scripts/build_landforms.py` (names in src/data/landforms.ts, areas derived from the Beyer biomes and the relief mask), then fixwind on landforms.json.
