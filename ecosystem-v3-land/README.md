# Ecosystem V3, step 1: the land

A 25 km region on 100 m cells ages by up to millions of years. One patch of it, 800 x 500 m on 5 m cells, lives day by day while it is visited. Separate from Noah's `ecosystem3`, which it does not touch.

Serve this folder and open `index.html` (the page uses a Web Worker). Tests: `node ecosystem-v3-land/tests/all.js`, about 2 minutes.

| File | What it does |
|---|---|
| `handoff.js` | **The shared file.** Height, water, rain and warmth from any land to any sim, in meters, years and °C |
| `daywater.js` | Rivers and lakes from day to day, with depth and spilling |
| `visit.js` | One living patch: joins the ecosystem to a land, and says who can walk where |
| `region.js`, `sites.js` | The region with its one step size; finding a strait, a lake, a river |
| `hooks.js` | The 13 places where the ecosystem asks the land something |
| `update.js` | Fetches newer engine and ecosystem files: `node update.js --fetch`, then run the tests |
| `land/`, `eco/world.js` | Exact copies, never edited. `sources.json` says from which commit |
| `eco/world-land.js` | Built from `eco/world.js` by `hooks.js`. Do not edit |
| `worker.js`, `page.js`, `index.html`, `style.css` | The test page |

**When the predator fix is ready**, run `node update.js --fetch`. If a line that a hook needs has changed, it stops and names it. Without a land, the hooked file runs exactly like the original (`tests/world.js`).

## Use the shared file

```js
const land  = Handoff.land(source, { Router: Mountain.Router });   // a live Mountain, Mountain.terrain(json), or { nx, ny, cell, z, h, rain, temp }
const piece = Handoff.piece(land, { x, y, width: 800, height: 500, cell: 5 });
```

`piece` has one extra cell on every side, snaps to the land's points, and needs the land's cell to be a whole number of its own cells. The rest is at the top of the file.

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
- Ice in the patch lies still and melts. Life does not change the region. Nothing is carried from one visit to the next.
- Not tried on a real phone, only in a phone-sized window.
