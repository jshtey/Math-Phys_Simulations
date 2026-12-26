# Terrain Engine V1

Any land is a point in one space of causes: what lifts it, rock hardness, sea level, latitude and warmth, rain, wind, sand, ice, waves and time.
Nothing in the engine knows a word like "desert". Names are only starting points (`Terrain.starts`).

```js
const Terrain = require('./engine/terrain.js');
const t = new Terrain({ ...Terrain.starts.pnw.p, seed: 7 });    // or Terrain.random(12), or your own causes
t.run({ years: 5e5 });                                           // or t.step(t.pace())
t.z, t.loose, t.sand, t.ice, t.lake, t.biome, t.cover, t.summary(), t.save()
```

| Part | File | Test (`node terrain/tests/...`) | Good for | Limits |
|---|---|---|---|---|
| Shared land, clock, starts, random, zoom, save | `engine/terrain.js` | `terrain.js`, `checklist.js` | any map | one height per cell: no caves |
| Wind-blown sand and dunes, plants on dunes | `engine/dunes.js` | `dunes.js` | cells up to 20 m, side a power of 2 | slantwise dunes grow 40% too slowly |
| Climate, plants, frozen ground | `engine/climate.js` | `climate.js` | any place on Earth | fits; 17 of 20 real places right |
| Avalanches, landslides, slope strength | `engine/slides.js` | `slides.js` | sheets wider than deep; the ring needs about 8 cells across | dry or fully mixed flow, no pick-up of new snow or ground, one pressure in all directions |
| Slides of any size on a map of any cell | `engine/slip.js` | `slip.js` | rings from an eighth of a map cell up; 2,790 km³ and more ran | depth and grip of a rock slab are the caller's choice; friction fitted on Earth; at rest under 2% of its highest power |
| Coasts: sand along the shore, cliffs | `engine/coast.js` | `coast.js` | sand: cells up to 150 m; cliffs: any | no tides, currents or wave-bending round islands |
| Hands: pour, lift and drop water, streams, lift and drop land, on a clock of seconds | `engine/hands.js` | `hands.js` | any cells | no splash, crater, air drag or soaking in; a falling piece lands column by column |
| Survey: peak, steepest slope, deepest water, shares of forest, rock, ice, sand and so on | `engine/survey.js` | `survey.js` | any map | slopes over two cells; the limits between soil, sand, rock and ice are choices |
| The drone | `engine/reused/drone-engine.js` | its own | copy from `claude/happy-sagan-cvt5ky` (9635910), unchanged; its `controls()` is the shared list of controls | on a stretched picture, `look.js` turns the look angle; the flight stays in true meters |
| Lifting water to a level, a ball as columns | `engine/reused/lift.js` | in `hands.js` | copy from Lift Mount Baker, unchanged | |
| Plates, rivers, rain, glaciers, slopes (22 to 26, 71) | `engine/reused/plates.js`, `mountain.js` | their own | copies, unchanged | see the Solver map |
| Flowing water (28) | `engine/reused/water.js` | its own | cloudbursts | copy, unchanged; erosion in a flood (73) is not switched on |

Slot for the moist-air engine: set `land.weather = land => land.rainfall.set(...)` (m of water a year). Until then it is solver 24.
Its snow has no effect yet: glaciers and snow cover still split rain from snow by warmth.

`tests/grow.js` grows every start and writes `starts/`. The page is `index.html`, `style.css`, `app.js` (buttons), `look.js` (corner numbers, height scale, cross-section, drone), `view.js` (drawing), `worker.js` (runs the engine).
The engine has no page code. To see the page, serve this folder: `npx http-server terrain`.
