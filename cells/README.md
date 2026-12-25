# Cells V1

A drop of water that starts with one kind of single cell. Genes are small rules: when I sense this, do that, this strongly. Private page, not linked from the website.

| File | What it holds | Needs |
| --- | --- | --- |
| `genome.js` | The gene space: senses, actions, how rules add up, mutation | nothing |
| `physics.js` | Laws and numbers, each marked LAW, MEASURED, CHOSEN or SIMPLE | nothing |
| `random.js` | Seeded random numbers, solver 54 of the Solver map | nothing |
| `world.js` | The drop: every cell, its matter and energy, bodies, hunting, books | the three above |
| `lab.js` | The lab: what a design costs, what can never work, test tubes | the four above |
| `host.js`, `look.js`, `labpage.js`, `app.js`, `index.html`, `style.css` | The page. `host.js` runs the drop in a worker | all |
| `test.js` | Known-answer checks: `node test.js`, or one group: `laws`, `books`, `drift`, `steps`, `lab` | Node |
| `experiment.js` | Many seeds, with and without hunting; what counts as "appeared" is written at its top | Node |
| `results.json` | What the 54 drops gave | |
| `evolved.json` | A saved drop that the page can open | |

```js
const { World } = require('./world.js'), w = World({ seed: 1, eat: true });
for (let k = 0; k < 144; k++) w.tick();     // one day, in steps of 10 minutes
w.count(); w.audit();                       // what lives there; what matter is missing (nothing)
```

To grow bodies in the ecosystem later, use `genome.js` as it is: `express(genes, sensed, levels, turn)` needs seven senses between 0 and 1, from any world.

## The lab

`w.release(genes, 50, { name, x, y, z })` (y is height) puts designed cells in a running drop, near a spot or everywhere. They arrive like the first cells (about 80 um3, some sugar and minerals), and their matter is added to the books as brought in. After that the drop treats them like any other cell. Only the family tree remembers where they came from. `World({ ancestor: genes, lab: 'name' })` starts a drop with a design.

`lab.js` has no rules of its own: `budget()` repeats the sums of `world.js` for one cell on its own (the test compares both, cell by cell), and `trial()` runs the real drop without mutation.

## Form

Two actions, `long` and `flat`, set length : width and width : thickness, each `1 + 3 * push`, at most 10. The cell is an ellipsoid with the volume of its matter. `physics.js` works out, against a ball of the same volume, its surface, its capacity (diffusive uptake, average drag) and its drag lengthwise, from Carlson's integrals (DLMF 19.33, Oberbeck 1876, Perrin 1936).

| Form changes | How | Kind |
| --- | --- | --- |
| Food and minerals reaching the cell, random motion, sinking | capacity | law |
| Swimming | drag along the longest axis | law |
| Pumps, enzymes, swimming gear | room on the surface | law for the surface |
| Light caught | average shadow is a quarter of the surface (Cauchy); pigment as in a ball with the same mean path | law, then simplified |
| Meeting other cells | radius with the same average shadow | simplified |
| Room for working machines | surface beyond a ball's needs wall 0.12 um thick (yeast) | measured, then simplified |
| What a hunter can swallow, place in a body | volume only | simplified |
| Bend, taper, lobes | from the gene numbers, in `look.js` | only drawn |

`World({ form: false })` lets the two actions mutate but gives form no effect.

## The drop and the view

The drop was a flat slice seen from the side. It is now half a ball, radius 300 um, in boxes of 25 um, so that it can be seen from above; the volume and the number of cells are about the same. Light still falls straight down and things still sink. The page draws x and z, and uses the height for focus: blur grows with distance from the plane in focus, much less than in a real microscope.

The drop always stays in view on the page. Each section opens from a button and scrolls on its own.

## Changed with form and the half ball, before the 54 drops

- Swimming at random spreads as v^2 T / 3 (three directions), not / 2.
- Bodies grow in three directions.
- A newborn now starts with its mother's working share. Before, its first step used whatever was in that place in memory.

Nothing was changed after the 54 drops began. Two lab examples, Rod and Leaf, were changed to keep their form at all times. They are not part of the drops.

## Results

Seeds from 1 (`results.json`). Bars for "appeared" are at the top of `experiment.js`.

| | Can eat others, 1000 days | No eating, 500 days | No eating, form has no effect, 500 days |
| --- | --- | --- | --- |
| Flat cells | 15 of 30 | 12 of 12 | 0 of 12 |
| Long cells | 14 of 30 | 10 of 12 | 0 of 12 |
| Hunting | 27 of 30 | 0 of 12 | 0 of 12 |
| Bodies of 4 or more | 2 of 30 (seeds 1 and 5) | 0 of 12 | 0 of 12 |
| Division of labor | 0 of 30 | 0 of 12 | 0 of 12 |
| Light | 29 of 30 | 12 of 12 | 12 of 12 |
| Dead matter | 30 of 30 | 12 of 12 | 12 of 12 |
| Died out | 13 of 30 | 0 of 12 | 0 of 12 |

Flat 12 against 0 and long 10 against 0 are far beyond chance (Fisher's exact test, p < 0.0001). At the end of the drops without eating, 10% of cells sit at the 10 : 1 limit for flatness and 1% at the one for length.

The plan was 20 drops for each arm without eating. It was cut to 12 to save time, before any run had ended. The 9,000-cell limit stopped divisions in 30 of the 54 drops; flat cells spread in all 5 no-eating drops that never met it.

The version before this one (flat slice, round cells, 60 drops) is in git at df6240c. There, hunting came up in 27 of 30, bodies in 2 of 30, and 25 of 30 died out.

## Known rough spots

- With eating there is no arm where form has no effect, so chance is not ruled out there. Those drops often hold fewer than 500 large cells at the end, so chance is strong.
- How strongly flat cells win depends on the chosen numbers: the 10 : 1 limit, the push of 3, the cost of the two actions and of the wall.
- Diffusion in the drop is up to 4% off, from the 25 um boxes (halving them halves the error).
- Cells tumble in the sum, but are drawn lying down. Bodies are laid out as if cells were balls.
- Energy use goes as size to the power 0.91 to 1.03, mostly built in, since costs are charged by weight.
