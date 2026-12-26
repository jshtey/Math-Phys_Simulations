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
| `test.js` | Known-answer checks: `node test.js`, or one group: `light`, `wood`, `water`, `books`, `genes`, `real` | Node |
| `search.js` | Tests what the space can reach. Writes `reach.json` | Node |
| `fresh.js` | Regrows each winner of the search from ten seeds it never used | Node |
| `worlds.js` | Evolves stands in seven worlds and compares them. `worlds-result.txt` is what it gave | Node |
| `species-data.js` | Published measurements of seven real species, with sources. Notes say which numbers are mine | nothing |
| `species.js` | Reads from a grown tree what a forester measures, and compares it with a range | nothing |
| `species-search.js`, `species-starts.js`, `species-found.json` | Looks for the species in the gene space, then grows each winner from ten fresh seeds | Node |
| `species-words.js`, `species-build.js`, `species-found.js` | What the page says about each species; makes the list the page shows and prints the full table | Node |
| `species-limit.js` | Does a species change with the piece limit? | Node |
| `strange.json`, `found-build.js`, `found.js` | Nine odd forms picked by eye; makes the list that the page shows | Node |
| `vendor/` | three.js 0.160.0 (MIT), and solver 75 (light in air), both unchanged | |

```js
const { growTree } = require('./grow.js'), Gen = require('./genome.js'), { Random } = require('./random.js');
const t = growTree(Gen.random(Random(7)), { years: 25, seed: 1, cap: 2000, world: { gravity: 3.7 } });
t.alive; t.height; t.log;          // alive?, meters, carbon books
```

## What comes from where

**From laws:** light through leaves (Beer and Lambert) in 11 directions, usable photons of a star of any temperature (Planck), bending under weight and wind (beam theory, wood locks in its bent shape as rings are added), bending by reaction wood (thin ring on a round beam), buckling of the whole tree, water pulled up against gravity and friction (Darcy), water lost for each carbon gained (both diffuse through the same pores), air density (ideal gas), and the carbon, water and light books.

**Fits to measurements:** leaf photosynthesis (Farquhar, von Caemmerer and Berry 1980, constants of Bernacchi 2001), wood stiffness and strength from density (USDA Wood Handbook 2010, green hardwoods), leaf mass against leaf life, pipes that widen toward the root, water in loam (Clapp and Hornberger 1978), crowns that fold in strong wind (drag grows as U^1.2 above 9 m/s; small whole conifers gave 0.9 to 1.3, one large oak 1.8), sugar burned by living wood (Ryan and others 1995). Numbers marked `(m)` in `physics.js` are from memory of papers that could not be opened while building this. Check those before using them for anything serious.

**Simplified:** always 20 °C, no winter, equinox sun; one kind of leaf chemistry; no soil food; roots are a circle that takes a fixed share of growth, not grown; trees do not uproot; no disease and no animals; leaves in one grid cell share its light; all wood carries water like broadleaf wood, though conifer wood carries about a fifth as much; at most 2,000 pieces for a tree on the page (1,400 on a phone, 320 in a stand). When a tree needs more, pairs of small outer branches near each other become one that stands for both, with their leaves, wood and living wood kept to round-off (stochastic simplification, Cook and others 2007, used on a growing tree).

**My own choice, not biology:** the senses, the acts, the gene formula, the mutation rates and how far one push goes.

## Limits that were measured

- A dense ball in low sun catches too much light because the grid smears it: 1.3% too much with the light 90° high, 3.6% at 55°, 8.0% at 24°. A finer grid shrinks it.
- Forms depend a little on luck: the same genes with another seed can grow another tree, or die. "Reached" below means at least 5 of 10 seeds that the search never used.
- The conditions for the 23 models are the book's key turned into numbers by hand. They are a check, not a botanist's verdict.

## Corrected after V1 first ran

| What was wrong | Checked at the code | Now |
| --- | --- | --- |
| Wood followed the piece limit: seed 20 gave 63, 146, 284 and 564 kg at 500, 1,000, 2,000 and 4,000 pieces | True: growth stopped at the limit | Bundles. The test grows three genomes from three seeds each: 4 times the pieces changes the wood by a factor of 1.4 on average. A single tree can still differ by a factor of 2 through luck, in either direction |
| Reaction wood bent twice as fast as it should | True: the strain is a difference between two sides, so the factor is 2, not 4. The old test fed the formula half the difference and so passed | 2, and the test uses the difference |
| Living wood burned too much sugar | True: 20 μmol/m³/s, and without the 0.75 used for the sugar gained. Ryan and others 1995 give 4.8 to 8.3 at 10 °C and 1.7 times more for each 10 °C | 11.1 at 20 °C |
| Too much drag in strong wind | True for small trees: it grew as U^1.65 | U^1.2 above 9 m/s. May be too little for large trees |
| Leaf mass against leaf size was credited to Niklas 2007 | The number is from Milla and Reich 2007 | Credit fixed |

The smallest leaf is now 0.2 cm² instead of 6 cm², so needles are possible. Old gene lists get one more gene that keeps their leaves as they were.

## Real species

`species-search.js`: seven species, 4,600 to 18,400 tries each. Each is one gene list, grown for 30 years on Earth, and compared at the middle of ten trees from seeds the climb never used. All ten lived for every species.

| Species | Published numbers | My own limits | Outside |
| --- | --- | --- | --- |
| Douglas fir | 8 inside, 0 close, 0 far | 6 inside, 0 close, 0 far | nothing |
| Western red cedar | 3 inside, 2 close, 1 far | 6 inside, 1 close, 0 far | height (close), wide (close), leaf (far), lai (close) |
| Mountain hemlock | 4 inside, 0 close, 0 far | 6 inside, 1 close, 0 far | lai (close) |
| Red oak | 6 inside, 0 close, 0 far | 8 inside, 0 close, 0 far | nothing |
| Silver birch | 6 inside, 2 close, 0 far | 5 inside, 1 close, 0 far | height (close), trunk (close), egg (close) |
| Weeping willow | 3 inside, 3 close, 0 far | 7 inside, 0 close, 0 far | height (close), wide (close), wood (close) |
| Coconut palm | 4 inside, 0 close, 0 far | 6 inside, 0 close, 0 far | nothing |

- **Inside** is within the published range, **close** within about 15% of it, **far** beyond that. `node species-build.js` prints every number.
- **Not every number is measured.** Nobody we could open has published open-grown trees of known age for most of these species. Heights are mostly from forest site curves. Crown widths are judged at the trunk the grown tree has, with curves from open-grown trees for Douglas fir, red oak and (paper) birch, and from forest trees for the cedar and hemlock. Where a page gives a word ("cone", "hanging"), the number is mine, and so are the conditions no page bothers to state: one upright trunk, an even crown, enough branches. The notes in `species-data.js` say which is which.
- **Numbers alone do not make a species.** Before those conditions, a bent pole met 8 of 9 numbers for red oak. The species were then checked by eye, and the page says what still looks wrong.
- The climb starts from random genomes, from earlier winners, and from gene lists written by hand (`species-starts.js`). The palm grew out of one of those.
- **Piece limit** (`species-limit.js`, three seeds): from 1,400 to 4,000 pieces the wood changes by up to 7% for six of them and by 30% for the cedar.

## What the space reached

`search.js`, then `fresh.js`, on Earth, 25 years, 2,000 pieces, after the corrections above. 928 of 4,000 random genomes lived. Each winner was then regrown from ten seeds the search had never used.

- **Plain forms:** single trunk 10 of 10, cone 9, round crown 8, weeping 10, many stems 10, flat top 10, column 9, tiers 10, low mat 10, vase 10, tall tuft 8, spiral 9, green blades 10. Bottle 0: it was 9 before the corrections.
- **The 23 models:** 16 hold in at least 5 of 10. It was 21 before. Leeuwenberg, McClure, Koriba, Prévost, Nozeran, Mangenot and Troll were lost, and longer climbs did not bring them back; growth no longer stops at the piece limit, so forms that leaned on that stop no longer hold. The table is in the page under About.
- Some climbs (Tomlinson, Cook, Koriba, cone) had gene lists written by hand among their starts in the first version, and this search started from its winners.
- The first tree of the page is a new flat top. The old one uses more sugar than it makes under the corrected physics and dies at 21 to 23 years.
- The definitions of the 23 models are from memory of the book's key. Koriba, Prévost, Fagerlind, Petit, Nozeran, McClure, Aubréville and Cook were checked against excerpts of a reprint of it.

`worlds.js 500 4`: seven worlds, four stands each, about 15 generations, all from the same random starts (`worlds-result.txt`), after the corrections. Clear against the spread between stands: on dry land the leaf area is a fifth of Earth's (0.8 ± 0.2 against 4.0 ± 0.5), and under the red star a stand has about a quarter of the leaf and makes a fifth of the seed. Not clear: height and wood density in any world, and thicker trunks in the heavy world, which the first version did show. Starving is now the main death (46% on Earth, 6% before), because growth no longer stops at the piece limit. Four stands are few.

## Where the space is still too small

| Missing | What it would take |
| --- | --- |
| Banyans, mangroves, stems that merge | A tip that roots when it touches the ground, and a sense for touch |
| Vines and climbers | The same sense for touch |
| Late shoots from old wood, coppice, epicormic crowns  | Sleeping buds that wake later. Now a shoot can only start at a growing tip |
| Bare winters, budburst, tree line | Temperature and a real season |
| Buttresses, swollen or hollow trunks | Wood that can thicken by a different amount on each side and at each height |
| Compound and shaped leaves, real flowers and cones | A leaf that grows by the same genes |
| Conifers with the right water flow, true cedar scales, flat sprays | A gene for the kind of wood, a smaller least leaf, and shoots that know a plane |
| Palm trunks that never thicken, wide oaks that fork as they age | Growth in width at the tip, and buds that fork late |
| A real race for height in a stand | More than 320 pieces for each tree, and longer runs |

## Using it elsewhere

- `grow.js` has no page in it. `new Site({ size: 24, world, trees: [{ genes, seed, at: [x, y] }] })`, then `site.year()`, then `picture(tree)`: 19 numbers for each piece, ready for `view.js`.
- `LightGrid` in `physics.js` works for any plants: `add(cell, leafArea)`, `run()`, `lit(cell, direction)`. Its books add up to round-off.
- `genome.js` knows nothing about trees except the names of its senses and acts.
- For weight on branches later, such as snow: add it to the load where `grow.js` adds up weight, and the bending, buckling and snapping follow.
