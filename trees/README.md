# Tree space V1

Trees grow from a list of small genes. One growth code, no kinds of tree in it. Private page, not linked from the website.

A gene is six numbers: `[sense, gate, act, weight, threshold, slope]`, read as "when I sense this, while that signal is on (or off), do that, this strongly, above this threshold". Every growing tip runs the whole list and reads only what is around it. A genome is a list of any length, up to 80.

| File | What it holds | Needs |
| --- | --- | --- |
| `genome.js` | The gene space: 14 senses, 18 acts, 6 signals; how rules add up, mutate, cross; the path between two genomes; a flat sheet through three | nothing |
| `physics.js` | Laws and numbers, each marked LAW, MEASURED, FIT, SIMPLE or CHOSEN; light through leaves on a grid | nothing |
| `random.js` | Seeded random numbers, solver 54 of the Solver map | nothing |
| `grow.js` | A tree, and a place for one tree or a stand: light, sugar, water, weight, wind, growth, wood | the three above |
| `form.js` | Reads the form of a grown tree: plain words, and the 23 models of Hallé and Oldeman | nothing |
| `stand.js` | Trees that compete, seed and change over generations | `grow.js`, `genome.js`, `random.js` |
| `view.js` | Draws any list of tree pictures in 3D (three.js), and small flat drawings | three.js |
| `worker.js`, `app.js`, `index.html`, `style.css` | The page. All growth runs in workers | all |
| `test.js` | Known-answer checks: `node test.js`, or one group: `light`, `wood`, `water`, `books`, `genes` | Node |
| `search.js` | Tests what the space can reach. Writes `reach.json` | Node |
| `fresh.js` | Regrows each winner of the search from ten seeds it never used | Node |
| `worlds.js` | Evolves stands in seven worlds and compares them. `worlds-result.txt` is what it gave | Node |
| `strange.json`, `found-build.js`, `found.js` | Nine odd forms picked by eye; makes the list that the page shows | Node |
| `vendor/` | three.js 0.160.0 (MIT), and solver 75 (light in air), both unchanged | |

```js
const { growTree } = require('./grow.js'), Gen = require('./genome.js'), { Random } = require('./random.js');
const t = growTree(Gen.random(Random(7)), { years: 25, seed: 1, cap: 2000, world: { gravity: 3.7 } });
t.alive; t.height; t.log;          // alive?, meters, carbon books
```

## What comes from where

**From laws:** light through leaves (Beer and Lambert) in 11 directions, usable photons of a star of any temperature (Planck), bending under weight and wind (beam theory, wood locks in its bent shape as rings are added), bending by reaction wood (thin ring on a round beam), buckling of the whole tree, water pulled up against gravity and friction (Darcy), water lost for each carbon gained (both diffuse through the same pores), air density (ideal gas), and the carbon, water and light books.

**Fits to measurements:** leaf photosynthesis (Farquhar, von Caemmerer and Berry 1980, constants of Bernacchi 2001), wood stiffness and strength from density (USDA Wood Handbook 2010, green hardwoods), leaf mass against leaf life, pipes that widen toward the root, water in loam (Clapp and Hornberger 1978), crowns that fold in strong wind. Numbers marked `(m)` in `physics.js` are from memory of papers that could not be opened while building this. Check those before using them for anything serious.

**Simplified:** always 20 °C, no winter, equinox sun; one kind of leaf chemistry; no soil food; roots are a circle that takes a fixed share of growth, not grown; trees do not uproot; no disease and no animals; a twig stands for a small bundle; leaves in one grid cell share its light; at most 2,000 pieces for a tree on the page (320 in a stand).

**My own choice, not biology:** the senses, the acts, the gene formula, the mutation rates and how far one push goes.

## Limits that were measured

- A dense ball in low sun catches too much light because the grid smears it: 1.3% too much with the light 90° high, 3.6% at 55°, 8.0% at 24°. A finer grid shrinks it.
- Forms depend a little on luck: the same genes with another seed can grow another tree, or die. "Reached" below means at least 5 of 10 seeds that the search never used.
- The conditions for the 23 models are the book's key turned into numbers by hand. They are a check, not a botanist's verdict.

## What the space reached

`search.js`, then `fresh.js`, on Earth, 25 years, 2,000 pieces. 1,291 of 5,000 random genomes lived. Each winner was then regrown from ten seeds the search had never used.

- **Plain forms:** single trunk 10 of 10, cone 8, round crown 4, weeping 3, many stems 10, flat top 10, column 10, low mat 10, vase 10, tall tuft 7, spiral 10, green blades 10, bottle 9. "Tiers" scored 3 of 10, but by eye the tree is not tiers, so it counts as not reached.
- **The 23 models:** 21 hold in at least 5 of 10. Chamberlain holds in 1 of 10 and Mangenot in 3 of 10. Koriba is right at the line with 5. The table is in the page under About.
- A blind search did not reach Tomlinson, and reached Cook in only 1 of 5 seeds. Their climbs were then started from gene lists written by hand. The climbs for Koriba and cone also had a hand-written list among their starts. They are still only gene lists in the same space.
- The chance counts in `reach.json` for cone, round crown, tiers and single trunk were taken before the definitions of those words were made stricter.
- The definitions of the 23 models are from memory of the book's key. Koriba, Prévost, Fagerlind, Petit, Nozeran, McClure, Aubréville and Cook were checked against excerpts of a reprint of it.

`worlds.js 500 4`: seven worlds, four stands each, about 10 generations, all from the same random starts (`worlds-result.txt`). Clear against the spread between stands: on dry land the wood grows denser (744 ± 178 against 414 ± 186 kg/m3), the leaf area is a third, and starving is 29% of deaths against 6%; in the heavy world trunks are twice as thick for their height (30 ± 6 against 15 ± 6%); under the red star a stand makes a sixth of the seed. Not clear: height, in any world. Four stands are few.

## Where the space is still too small

| Missing | What it would take |
| --- | --- |
| Banyans, mangroves, stems that merge | A tip that roots when it touches the ground, and a sense for touch |
| Vines and climbers | The same sense for touch |
| Late shoots from old wood, coppice, epicormic crowns (and steadier Chamberlain and Mangenot models) | Sleeping buds that wake later. Now a shoot can only start at a growing tip |
| Bare winters, budburst, tree line | Temperature and a real season |
| Buttresses, swollen or hollow trunks | Wood that can thicken by a different amount on each side and at each height |
| Compound and shaped leaves, real flowers and cones | A leaf that grows by the same genes |
| Full-size old trees with fine twigs | More pieces than 2,000, or twigs drawn from a pattern |
| A real race for height in a stand | More than 320 pieces for each tree, and longer runs |

## Using it elsewhere

- `grow.js` has no page in it. `new Site({ size: 24, world, trees: [{ genes, seed, at: [x, y] }] })`, then `site.year()`, then `picture(tree)`: 19 numbers for each piece, ready for `view.js`.
- `LightGrid` in `physics.js` works for any plants: `add(cell, leafArea)`, `run()`, `lit(cell, direction)`. Its books add up to round-off.
- `genome.js` knows nothing about trees except the names of its senses and acts.
- For weight on branches later, such as snow: add it to the load where `grow.js` adds up weight, and the bending, buckling and snapping follow.
