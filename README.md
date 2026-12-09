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
  config.ts            timings, globe limits, central meridian
  skin/medieval.ts     THE skin: parchment palette + MapLibre vector style (globe) - the D3 map uses the same palette
  App.tsx              mode controller: runs the globe <-> map transition
  views/
    GlobeView.tsx      MapLibre globe (mouse: drag to turn, wheel / double-click to zoom)
    FlatView.tsx       D3 canvas, Equal Earth (mouse: drag to turn the map, wheel to zoom, drag up/down when zoomed)
    Controls.tsx       view switch (bottom) and data-layer switches (top left)
  geo/
    globeModel.ts      D3 model of MapLibre's globe camera (radius, perspective, horizon)
    morph.ts           one d3 projection that blends globe -> Equal Earth (t = 0..1)
    flat.ts            Equal Earth + drag-to-turn
    world.ts           loads world-atlas TopoJSON
  layers/
    types.ts           DataLayer interface
    languageFamilies.ts  first data layer
    index.ts           registry (LAYERS)
  data/language-families.json   generated, see below
scripts/build_language_families.py   regenerates the data file
```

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
