# Fire simulator V1

A 3D fire in the browser. Open `index.html` through any web server, or run the parts in Node. No libraries.

| File | What it does |
|---|---|
| `reaction.js` | One cell burns: fuel gas + O2 -> CO2 + water + soot + heat. Swap this file for a full chemical reaction sim. |
| `gas.js` | Slow, hot, buoyant 3D gas with large density changes, on the processor, 64 bits. The reference. |
| `gas-gpu.js` | The same steps on the graphics card (WebGL2, 32 bits). Same outside calls. |
| `materials.js` | Every number for wood, bark, brush, liquids and extinguishers, each with its source. |
| `fuel.js` | A piece of wood in rings (heat, drying, gas, char) and a pool of liquid. |
| `drops.js` | Water, oil, foam and sand in flight, and sparks. |
| `world.js` | Joins them: pieces, radiation, starters, pouring, lid, saving, readouts. |
| `scenes.js`, `ready.js` | Ready-made fires, and saved burning states of them made by the sim. |
| `results.js` | Checks and scoreboards, copied from the test runs below. |
| `draw.js`, `app.js`, `index.html`, `style.css` | The page. |

## Swapping the reaction

`FireReaction.react(s, T, hot, dt, o)` changes the 12 numbers of one cell and returns the heat released (J/m3). `FireReaction.glsl` holds the same step for the graphics card.
A new reaction must keep both, or `gas-gpu.js` will still burn the old way.

## The gas solver on its own

```js
const g = new FireGas({ nx: 32, ny: 32, nz: 48, h: 0.04 });          // or FireGasGPU.make(webgl2, {...})
g.clearSources(); g.splat(x, y, z, rates); g.step(Math.min(0.01, g.maxdt()));
```

`rates` holds 16 numbers, listed in `gas.js`. Good for: slow hot plumes, burners, smoke, ventilation with a fixed outside pressure. Not for: sound, shocks, explosions, sealed rooms (pressure is held at the outside value), or gas near 3000 K, where CO2 and water break up.

Limits found while building:
- Keep the time step at half a cell per step. At 0.8 the pressure step drifts, and the fire can blow up.
- The burner needs about 12 to 16 cells across to puff at the measured rate. At 8 it does not puff properly.
- What the graphics version reads back (`probe`, `coarse`, speed) is a few steps old. So heat traded between gas and fuel is exact on the processor and slightly late on the card.

## Tests

| Run | What it checks |
|---|---|
| `node tests/reaction.test.js` | Heat capacities, atoms, mass and energy in one cell, what puts a heptane flame out |
| `node tests/balance.js 12` | Atoms and energy of a grass fire with water poured on it |
| `node tests/browser.js tests/gpu.html` | Graphics card against processor |
| `node tests/pool-run.js 0.3 0.5 14 14 40 64` | Flicker, flame height and speeds over a burner (width in m, strength, cells across, seconds, grid) |
| `node tests/fuels.js fir` | Best-fuel test for one fuel |
| `node tests/extinguish.js gasoline foam 24` | One extinguisher on one fire |
| `node tests/act.js oil 24 5 1.5:water=0.05` | A ready-made fire with things done to it at set times |
| `node tests/starters.js torch fir log` | One starter on one piece of fuel |
| `node tests/build.js match 30 grass:armful:2 fir:twigs:4` | Fuel placed the way the page places it, then lit |
| `node tests/skip.js` | Skip 10 min on the real page |
| `node tests/speed.js 60` | The campfire's first minute at one speed; compare with 1 |
| `node tests/air.js bellows 1` | A burning campfire with one air source |
| `node tests/duo.js oak sticks` | The page's side-by-side recipe for one fuel |
| `node tests/steps.js 1280 800 [new]` | Presses the page's real buttons; `new` does air, lab and side by side |
| `node tests/page.js out.png 1280 800 20` | Opens the page, prints readouts and errors, takes a picture |

`browser.js` and `page.js` need Playwright.
