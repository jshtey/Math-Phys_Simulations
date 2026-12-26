# Ecosystem V4: life on many possible lands

Terrain Engine V1 grows a land from its causes (13 to 103 km wide). Plants and one plant eater live on all of it, spread, evolve and change by chance. One patch, about 800 x 500 m on 5 m cells, can be cut out of the map to see every animal, and handed back. `search/` looks through the space of possible lands for ones where life does well in different ways. Separate from Noah's `ecosystem3`, which it does not touch.

Serve this folder and open `index.html` (the page uses a Web Worker). Tests: `node ecosystem-v4/tests/all.js`, about 5 minutes on 4 free cores.

| File | What it does |
|---|---|
| `handoff.js` | **The shared file.** Height, water, rain and warmth from any land to any sim, in meters, years and °C |
| `daywater.js` | Rivers and lakes from day to day, with depth and spilling |
| `visit.js` | One living patch: joins the ecosystem to a land, and says who can walk where |
| `herds.js` | Many animals of one kind in one place as a table: 8 body sizes, 7 conditions |
| `places.js` | A land cut into places that a walker can cross. Deep water cuts them |
| `lifemap.js` | **The life map**: plants, soil, snow and herds of every place; spreading; chance |
| `evolve.js` | How mean genes change, with nobody telling them where to go |
| `zoom.js` | The patch as the zoom of the map: takes its squares and animals out, puts them back |
| `history.js` | Life and land together through deep time |
| `genes.js` | Helper worker, so that several cores measure genes |
| `grown.js` | A land of Terrain Engine V1 that goes on aging, new or as saved |
| `region.js` | The older land of V3 (25 km, two causes). Only the tests use it now |
| `sites.js` | Finding a strait, a lake, a river |
| `search/lab.js` | Grows a map from its causes, lets life live on it, measures it |
| `search/search.js` | **The search**: random maps, then MAP-Elites |
| `search/full.js`, `report.js` | Does the quick run tell what the full one finds? Which causes matter? |
| `search/keep.js`, `pictures.js` | Saves the chosen maps and their pictures in `maps/` |
| `terrain/` | Terrain Engine V1, exact copies |
| `hooks.js` | The 14 places where the ecosystem asks the land something |
| `update.js` | Fetches newer engine and ecosystem files: `node update.js --fetch`, then run the tests |
| `land/`, `terrain/`, `eco/world.js` | Exact copies, never edited. `sources.json` says from which commit |
| `eco/world-land.js` | Built from `eco/world.js` by `hooks.js`. Do not edit |
| `worker.js`, `page.js`, `index.html`, `style.css` | The test page |

**When the predator fix is ready**, run `node update.js --fetch`. If a line that a hook needs has changed, it stops and names it. Without a land, the hooked file runs exactly like the original (`tests/world.js`).

## Use the shared file

```js
const land  = Handoff.land(source, { Router: Mountain.Router });   // a live Mountain, Mountain.terrain(json), or { nx, ny, cell, z, h, rain, temp }
const piece = Handoff.piece(land, { x, y, width: 800, height: 500, cell: 5 });
```

`piece` has one extra cell on every side, snaps to the land's points, and needs the land's cell to be a whole number of its own cells. The rest is at the top of the file.

## Life on the map

```js
const M = new LifeMap(land, { Eco, Herds, Places, Evolve, block: 4, seed: 1 });
const grazers = M.release({ genes: Eco.PLAIN, each: 0.02 });   // animals for each square of 25 m2
M.years(10);                                                    // or step(), see the top of the file
const zoom = new Zoom(M, { x, y, seed: 1, Visit, Router });      // meters
```

**Where to add things later**

| To add | Where |
|---|---|
| Hunters | A herd whose step fills `env.kill` (share taken a day, by body size) for the others. `herds.js` takes it already and books the dead. The hunt itself is not written |
| More plant eaters | `M.release` again. They already share food and crowding |
| Swimmers, flyers | Another `Places` with its own rule for which points can be crossed, and its own links |
| Other genes | `GENES` in the ecosystem, and what they do in `Herds.kind`. `evolve.js` measures any gene without change |
| Fungus, trees | They need their own store in each place, next to grass and shrub in `eco/world.js` |

**Checked against runs with every animal** (`tests/exact.js`, 400 x 300 m, stored in `tests/exact-runs.json`)

| What | Result |
|---|---|
| Weight of the herd, 11 runs used for the fit | 0.91 to 1.07 of the exact one |
| The same, 19 runs not used | 0.96 to 1.07 |
| At the cold edge, 10 runs that lived | 0.84 to 1.69 |
| Where the cold kills them | 11 of 15 runs right, the others when shifted by 0.3 °C |
| Mean genes after 100 years | off by 0.06 of a gene's range with warming (4 exact seeds) and 0.05 without (2) |
| Spreading | 143 to 181 m a year, exact 87 to 246. The map misses that it is slower in warmth |

**Known misses.** Adult size falls more slowly on the map (-.03 in 100 years, exact -.11 to -.26). Size at birth goes up a little, exact down. Of two species that differ in one gene, the gain of fast growth is too small. Herds of fast growers and of leaf eaters that died out in exact runs of 160 animals live on the map. The low of the year is about half of its high, exact a third. In one exact run a herd split into a small and a large species; a place on the map has one mean, so it cannot.

**A fit that was replaced.** An earlier one had the right weight but let numbers flip between high and low every other year (by half; exact 5 to 16%). Stronger scatter between animals ended that. Scatter that acts only when food is short was tried too: it spoiled the seasons and body size.

**Speed in Chromium, 4 shared cores, laptop-sized window.** First patch after 6.5 s. Days up to 30 a second with a patch open. About a third to one year a second for the whole map on 400 m places. Ages: 1,700 to 3,900 years a second; 1.12 million years took 9 minutes, matter off by 6e-15. In every mode the page kept drawing: 99% of frames within 17 ms, the longest gap 33 to 67 ms.

## Checked again from Dec 25

| Found then | Now |
|---|---|
| The creature map fits in one engine cell | The region has 100 m cells; the patch covers 8 x 5 of them |
| About 20 s for a million years | About 11 s in Node here. Slower with glaciers: 3 to 5 million years of collision took 110 s |
| Lakes drain to 25 cm | Still in `world.js`. Its runoff is replaced; lakes keep their depth |
| Animals cross the sea; slopes are free | Still in `world.js`. Deep water stops them, and climbing costs energy |
| Water wraps around | Still in `world.js`. Here water, seeds and nutrients stop at the edge. The cloud pattern still repeats; that moves no water |
| A change of time step jolts the land | One step, 10,000 years. Looking at the land does not change it (exactly 0 m) |
| Units and edges differ | Only `visit.js` changes units. Edges come from the land around the patch |

## Method

- **Day to day the water uses the engine's Router**, plus stored water in each lake. Fill-Spill-Merge (Barnes, Callaghan & Wickert) is the better method where one lake has several hollows at low water. It is not used: between 100 m points the ground has few such hollows, so the gain is small. Use it once the patch has finer ground.
- **Plate speed is scaled to the width.** 8 mm a year over 256 km becomes 0.8 mm a year over 25 km, so the crust thickens at the engine's usual rate.

## Limits

- The land engine lets no rain on land dry up; the patch does. Its largest rivers carried 35 to 73% of the engine's.
- Land that is pulled apart at the usual speed is mostly sea after about two million years. Set the speed to 0, or push it together.
- Glaciers are slow on 100 m cells: with ice on half the region (collision at 4 °C, 1.2 million years) one step of 10,000 years took 6 s. Cold lands are not practical for millions of years yet.
- 5 m ground is straight lines between 100 m points, so the patch is smooth and rivers in it are one path.
- Lakes upstream that do not touch the patch are treated as land. No ground water, and water in rivers is not stored.
- Nothing swims. Animals do not plan a way around water; they stop at it.
- Thirst is off: the ecosystem would let animals drink the sea.
- Ice in the patch lies still and melts. Life does not change the land.
- In deep time ten years are lived for every 10,000, in places of 1.2 km. Four gave wrong body sizes.
- After a patch is opened, its first quarter is within 4% of the map (3 seeds). Later it swings more than the map: a boom, a fall to a quarter or half of the map's numbers, then a slow return.
- Clouds on the map are the usual ones every day, so no dry years. Seeds do not cross from place to place. Rivers stop nobody.
- Not tried on a real phone, only in a phone-sized window.
