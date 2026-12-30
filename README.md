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

## From above

- `src/plan.js` is the camera (starts straight overhead; drag, wheel, pinch, arrow keys); `showPlan` and `pick` in `src/main.js` choose the floor. Only that floor is drawn, cut 2.5 m up, on plain paper. Cut walls and columns are dark because their inside faces are painted (`uPoche` in `src/finish.js`).
- Floors 1, 2, 5, 6 and 17 can also be walked. The other floors have their own small `floor-N.glb`, loaded only when a visitor picks them.

## Questions

- `scripts/parts.mjs` reads the Revit export and writes `public/models/parts.json`: what can be counted, per floor, without Revit names. Run it after `convert.mjs` when the model changes: `node scripts/parts.mjs <model.ifc>`. It stops on a door or wall type it does not know, counts things drawn twice in one place once, and prints them.
- `src/ask.js` answers by counting. It is not AI: it knows a fixed list of Mongolian and English words and turns down any question with another word. Add words there.
- `node scripts/ask-check.mjs` checks about 50 questions against a separate count.
- `src/mark.js` lights up the parts an answer is about.

## Light and surfaces

- `src/film.js` draws the scene to a texture first, then adds soft dark corners (ambient occlusion), sunlight in the air (it follows the sun's shadow map) and the colour grade. The floor plan skips all of it. On slow graphics the first two switch off by themselves.
- `src/finish.js` makes a normal map from every drawn surface, so joints, grain and weave catch the light.
- The glass mirrors the surroundings again each time the time of day has changed and the page is at rest (`capture` in `src/main.js`).
- The river in `src/context.js` has moving ripples that mirror the sky. It is over 1 km from the tower.
- The sky, floorboards, concrete and stone tiles are photos from [Poly Haven](https://polyhaven.com) (CC0): `kloofendal_48d_partly_cloudy_puresky` (Greg Zaal, Jarod Guest), `laminate_floor_02` and `concrete_wall_008` (Dario Barresi, Charlotte Baglioni), `marble_01` (Rob Tuytel). `scripts/photos.mjs` makes the small files in `public/textures`. Colours are divided by their average, so the site's own colours stay.

## Pictures from Blender

The website no longer shows these. They are still pictures for other uses, kept in `blender/pictures` and path traced in Blender 5.3 from the same model the website uses. Views, sun and brightness are in `blender/views.json`; add one there to get a new picture (positions are x east, y up, z south, in metres).

    node blender/export.mjs <work>/glb      # unpack the website's models
    node blender/props.mjs <work>/glb       # cars and street lamps
    sh blender/run.sh <work> all 0.25 12    # quick small test of every view, about a minute
    sh blender/run.sh <work> all 1 96       # full size, 1600 x 900
    node blender/publish.mjs <work>/full ../nc-tower-review/data-nc-tower

`publish.mjs` reads the review, never changes it. While the newest submission is not approved, `images.json` marks the pictures as drafts. After a new model: `scripts/convert.mjs`, then all of the above again. Keep `above` last in `views.json`, because it cuts floor 6 open. Floors, ceilings, lamps and planting are proposals: the Revit model has none.

## The menu

The menu at the bottom (`#dock` in `index.html`) opens the four views: Building, From above, Walk, Drive. `go()` in `src/main.js` switches between any two of them. Tools such as Ask sit at the top right. Icons are the `<symbol>` list at the top of `index.html`.

## The car ride

"Жолоодох / Drive" opens a ride around the tower. The car first follows a lap by itself; any driving key takes the wheel.

- `src/drive.js`: car, traffic, camera, small map. The lap is the `LAP` list at the top, in metres along the tower's own axes.
- `public/models/town.json`: streets and building outlines within about 300 m, written by `node scripts/context.mjs`. Buildings, parked cars, trees and lamps stop the car.
- The cars are the ones in `blender/kit/nc-kit.blend`. Wheels are cut from the `car-suv` model by position, so keep its wheel centres (or change `HUBS` in `src/drive.js`).

## Editing the Blender models

Cars, trees, hedges and street lamps live in `blender/kit/nc-kit.blend` (Blender 5.3).

1. Open it in Blender. Each model is one collection: `car-hatch`, `car-suv`, `lamp`, `tree-a`, `tree-b`, `conifer`, `hedge`. They stand side by side only for viewing; the empty called `<name> (place)` marks where the website puts them.
2. Change shapes or materials, then save. Keep the collection names. Cars look along +X, the ground is at Z = 0, sizes are in metres.
3. Run `sh blender/kit/build.sh` in Git Bash. It writes `public/models/kit.glb` and makes the lighter versions for the distance itself. Reload the site.

What the website reads from a material: Base Color, Roughness, Metallic. The material named `paint` takes a different colour on every car. A material with Emission lights up at night. Trees and hedges use the picture `public/textures/leaves.webp` instead.

- A new kind of model also needs a line in `src/props.js`; where things stand comes from `scripts/context.mjs`.
- `blender/kit/make.py` built the first version of the file. Running it with `-- --overwrite` throws your own changes away.
- Asphalt, grass, paving and leaves are painted by `blender/kit/textures.py` (add `-- ground` or `-- leaves` for one part).
- **After every `scripts/convert.mjs`** (new Revit or Rhino model) run `sh blender/kit/build.sh tower`. It rounds the edges of fins, floor edges and columns. Widths are at the top of `blender/kit/bevel.py`.

Light and camera are in code: times of day in `SKY` (`src/main.js`), brightness and contrast in `film.exposure` and `develop` (`src/film.js`), rooms lit at night in `roomLight` (`src/finish.js`).
