# globe-map

**An interactive atlas of world history, languages and the changing Earth.**

Spin a globe, unroll it into a flat world map, and switch on layers of historical data: who ruled where in any year from 3400 BC to today, where the world's language families were traditionally spoken, and how coastlines, ice sheets and vegetation looked as far back as the last Ice Age.

**Try it:** https://bibliophylax.github.io/globe-map/

## What you can do

- **Globe or map.** Turn the globe with the mouse, then press **Map** to watch it unroll into an Equal Earth world map, and back again.
- **Two looks.** **Parchment** is a hand-drawn style with mountains and waves, like an old atlas. **Satellite** shows real imagery of the Earth.
- **Data layers** (top left). Click a coloured area to read about it.
  - **Political powers:** states and empires through time, 3400 BC to AD 2024, with a timeline you can scrub or play and key events for each period.
  - **Language families:** the traditional ranges of about 60 language families.
  - **Physical features:** the Earth itself over the last 120,000 years: sea level, land bridges, ice sheets and vegetation. On the Satellite skin it is a realistic, photo-based Earth for any year.

Navigation is mouse only: drag to move, scroll or double-click to zoom.

## Where the data comes from

| Layer | Source | Licence |
| --- | --- | --- |
| Political powers | [Cliopatria](https://github.com/Seshat-Global-History-Databank/cliopatria), Seshat Global History Databank | see source |
| Language families | [WALS Online](https://wals.info) | CC BY 4.0 |
| Physical features | Spratt & Lisiecki 2016 sea level, ICE-6G_C (Peltier et al. 2015), Beyer et al. 2020 biomes, NASA Blue Marble, ETOPO 2022 (NOAA) | see sources; NASA and NOAA data are public domain |
| Land, lakes, borders | [Natural Earth](https://www.naturalearthdata.com) | public domain |
| Satellite imagery | Esri World Imagery (Esri, Maxar, Earthstar Geographics) | Esri terms of use |
| Vector basemap | [OpenFreeMap](https://openfreemap.org), OpenStreetMap contributors | ODbL |

Historical boundaries are approximations drawn from scholarly datasets, not exact lines. Coverage is uneven across regions and periods. If you spot an error, please open an issue.

## Where this is going

globe-map is the visual front door to a planned **open library** of pre-AI-era scientific and historical sources: manuscripts, cuneiform tablets, papers and books, placed on the map in space and time. It will only host public-domain or openly licensed material and will link out to everything else.

## Run it yourself

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
git clone https://github.com/bibliophylax/globe-map.git
cd globe-map/app   # the website lives in app/
npm install
npm run dev      # then open http://localhost:5173
```

How the code works, how to rebuild the data and how to deploy are covered in the [developer guide](docs/DEVELOPMENT.md).

## Contributing

Issues and pull requests are welcome, especially corrections to historical data, new events for the timeline (`app/src/data/events.ts`) and new data layers. Each layer is a self-contained module; see the developer guide for its format.

Built with React, Vite, TypeScript, MapLibre GL and D3.
