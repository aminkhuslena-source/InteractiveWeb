# NC Tower website

- `npm install`, then `npm run dev` to open it locally; `npm run build` writes the site to `dist/`.
- Text in both languages: `src/content.js`. Camera shots and light: `src/main.js`. Walking: `src/walk.js`.
- Finishes: `src/finish.js`. Surfaces follow the Revit material names (the `FINISH` table in `scripts/convert.mjs`).
  Floor coverings (`FLOORS`) and ceilings are proposals: the model only has bare concrete slabs.
- New model: `npm run convert -- "path/to/model.ifc"` (an IFC4 export from Revit). It leaves out basements and Revit names.
- Surroundings: `node scripts/context.mjs` rebuilds them from `data/osm-pin.json` and `data/terrain`. They are a snapshot from 2026-12-29.
  The position is the owner's map pin (`PIN` in the script); the location stored in the Revit model is about 9 km off. Most neighbouring building heights are estimates.

Map data © OpenStreetMap contributors (ODbL); the on-page credit must stay. Elevation: Terrain Tiles on AWS (Mapzen, SRTM and others).

## How the city is drawn

- Building outlines, roads and known heights come from OpenStreetMap (`scripts/context.mjs`). Facade types, colours, trees, cars and street furniture are drawn by this project's own code (`src/context.js`, `src/props.js`), using street and satellite photos only as a visual reference. No Google images or map data are included.
- Гранд плаза was shaped by hand from photos: a mall of about 24 m, with a tower of about 52 m on its south-east corner. The car wash to the west is set to 5.4 m. These heights are estimates.
- Tree and car positions are generated along the real roads and yards. They are not surveyed.

## Indoors

- `scripts/convert.mjs` splits the moving panels off every door in the model and stores hinges in `meta.json`; `src/rooms.js` opens them when a visitor is within 1.9 m.
- Ceilings, downlights, table lamps, skirting and floor finishes are design proposals. The Revit model stops at the bare slab. Change them in `CEIL` and `FLOORS` in `src/finish.js`.
- Reflections indoors come from one picture of the room, taken when the visitor enters the floor.

## Outside of the tower

- The facade is the architect's Rhino design. `python scripts/facade.py "path/to/model.3dm"` (needs `pip install rhino3dm`) writes `data/facade.json` and `data/facade.bin`; then run `npm run convert` with the Revit file.
- It replaces Revit's outer curtain walls and terrace railings on every floor, matched by Revit element number. Everything indoors still comes from Revit.
- The two models are lined up on the ground-floor columns; the script stops if they are more than 5 cm apart. Where the Revit model has a door in the new glass, an opening is cut for it.
- Colours follow the Rhino file, so the "Bronze fins" layer is white there and here. Change them in `PART` in `scripts/convert.mjs`.

## Publishing

Every push to `main` builds and publishes the site (`.github/workflows/pages.yml`). In Settings > Pages, Source must be "GitHub Actions": with "Deploy from a branch" the raw source replaces the site and the page is blank.
`data/facade.*` is not in the repository; `scripts/facade.py` writes it from the Rhino file and only `npm run convert` needs it.
