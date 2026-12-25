# Land and water engine, V1.1

One set of files for every terrain sim: land over millions of years, water over seconds. They run in a page, in a worker and in Node, with nothing to install.

| File | What it does |
|---|---|
| `land/` | The land: `plates.js` and `mountain.js` of Mountain simulator V2, page version 1798170217-286b, copied as they are. They belong to that simulator. To swap in newer ones, copy both files here and run `node engine/tests/all.js land.js`. |
| `water.js` | The water: shallow water over any ground, any cell size. Also mud and gravel moved by a flood. |
| `water-gpu.js` | The same steps on the graphics card (WebGPU), or `water.js` when there is none. |
| `rivers.js` | An add-on for V1 of mountain.js: rivers that also drop what they carry, over years to millions of years. |
| `flood.js` | Opens a saved mountain and floods it, whole or a finer piece. |
| `tests/` | `node engine/tests/all.js` runs everything. |
| `test-page/` | The test page. Pour water, Raise ground and Dig work while you hold down (`hold()` in `worker.js`), over a circle you choose. Pouring is a spring that follows the pointer, in m³ per second of water time; the water lands with no speed of its own. Raising and digging call `moveGround` in meters per second of the user's own time. The usual rates and the round shape of the push are chosen. Springs (`springs()` in `worker.js`) are placed with a click and removed with a button, from 1 L/s to 1 km³/s, over one cell or a wider circle. The flow classes are Meinzer's magnitudes and the examples are real springs, both read from Wikipedia lists and the IUGS geoheritage page, not from the first reports. The page says when a flow passes the largest real spring found (220 m³/s) and when the water would stand too deep for its width. The width is chosen: no survey of spring widths was found. A spring has a fixed flow; no groundwater is solved. |

## Use it in a sim

Lengths are in meters. Maps go row by row from the north-west corner; x runs east, y runs south.

```html
<script src="plates.js"></script> <script src="mountain.js"></script>
<script src="water.js"></script> <script src="water-gpu.js"></script> <script src="flood.js"></script>
```
```js
// 1. Water over your own ground
const w = new Water({ nx: 200, ny: 100, cell: 5, z: heights, manning: 0.035, edges: 'open' });
w.setRain(30);                      // mm per hour, one number or one per cell
w.addSpring(20, 50, 100);           // cubic meters a second
w.advance(600);                     // seconds of water time
w.heightAt(x, y);                   // ground; w.h depth, w.z ground, w.speed(c) speed in cell c
w.budget().gap;                     // water unaccounted for, over all water

// 2. A saved mountain, flooded
const f = Flood.open(json, { x: 20000, y: 16000, size: 8000, cell: 40, storm: 30, season: 'summer' });
f.water.advance(3600); f.storm(0);  // the rain stops, ice melt goes on

// 3. On the graphics card if there is one, with the same answers
const run = await WaterGPU.start(f.water, 'auto');   // or 'webgpu', 'plain'
await run.advance(60, 12);          // up to 60 s of water time, or about 12 ms of work
const now = await run.read();       // a Water with the state of this moment
await run.edit(w => w.setRain(0));  // change anything this way while it runs

// 4. Rivers that drop sediment
const m = new Mountain({ n: 128 }), r = Rivers.attach(m, { G: 1 }); m.step(10000);
```

Edges, all alike or per side: `'wall'`, `'open'` (a river or lake that goes on past the map; water may leave), `'through'` (the same, but water may also come in), `'sea'` (held at `seaLevel`; for coasts and river mouths), `'ocean'` (still sea outside at `seaLevel`; for waves), `'fall'` (dry outside, so water drops off). With `'open'`, water standing level at the edge stays. With `'fall'` it drains, but a slow river is pulled down near the edge: 2 m of water on a slope of 0.002 falls to about 1.2 m there, and is over 1% low for the last 680 m.

A gate is a narrow place between two cells: `w.setGate(i, j, 'west', 0.4)` leaves 40% of that face open. 0 is shut, 1 is no gate, and it may change while water flows. For a cut 50 m wide in cells of 128 m, give 50 / 128 = 0.39.

Add `sediment: { mud: 1, gravel: 1 }` (meters of loose ground) to let the flood move them. Move the ground with `w.moveGround(meters, cell)`. Water on it moves with it. Sea from `setSea` keeps its level, and turns into dry land where the ground reaches it. `Flood.open` reads files of versions 1 and 2 and refuses others. Call `m.drain()` before `m.save()`: each step moves the ground after it finds the lakes, so without it the file holds the lakes of one step earlier, and they can shift by tens of meters when opened. On a saved map the outermost ring of cells is where the rivers leave, not land. In Node: `require` the files, then `Flood.use(Mountain, Water)`. The top of each file lists the rest.

## What is solved, what is a fit, what is simplified

**Solved from laws.** Conservation of water and momentum in two dimensions (the shallow water equations), second order in space and time. Conservation of rock in the rivers and in the flood. Water falling off a `'fall'` edge: Ritter's exact flow onto dry ground.

**Fits to measurements.**
- Friction of the bed: Manning's formula.
- Mud lifting off: Partheniades (1965). Settling speed: Ferguson & Church (2004).
- Gravel rolling along the bed: Meyer-Peter & Müller, as refitted by Wong & Parker (2006).
- Rivers cutting and dropping rock: the law of Davy & Lague (2009), solved in the implicit way of Yuan et al. (2019). G sets how readily they drop it.
- Ice melt per warm day, rain and snow: the numbers of mountain.js.

**Simplified: gates.** The narrow place is smaller than a cell, so the flow in it is not solved. It follows the textbook laws of a short opening without friction: critical flow when the far side is low, and otherwise energy kept into the opening and momentum kept behind it, which gives the Borda-Carnot loss. The stream is taken to fill the opening. Behind sharp corners it narrows: with the opening drawn in fine cells, the same difference in energy drove 0.84 to 0.92 of the gate's flow when free, and about half when the far side was deep. Give a smaller share there. A long cut's own friction is not in it.

**Simplified: the rest.** One water speed from top to bottom, so no splashes, plunging or short waves. Nothing soaks into the ground. Muddy water weighs the same as clear. One size of mud and one of gravel. Mountain rivers have no width.

**Chosen, not measured.** Manning 0.035 if you give none; grain sizes, how fast mud lifts off and at what pull; 40% pores; the storm has the pattern of the yearly rain; rivers enter a piece at once with all rain from upstream; sea at height 0 stays level.

**Limits that are not physics.** There is no speed cap. These stay:

| Limit | Value | Why |
|---|---|---|
| `dry` | 0.01 mm | thinner water does not flow |
| `cfl` | 0.42 | part of a cell a wave may cross in one step |
| `slowest` | 1 m/s | keeps a step finite where almost nothing moves |
| `still` | 0.001 mm/s | blocks of cells slower than this, and too level to reach it, rest until something reaches them |

## Sources, and what was read

| Used for | Source | Checked |
|---|---|---|
| Water scheme | Delestre et al., FullSWOF, arXiv 1204.3210 | Paper: the equations were compared |
| Slopes inside cells | Audusse et al. 2004, 10.1137/S1064827503431090 | Paper, by the Solver map |
| Bed steps | Chen & Noelle 2017, 10.1137/15M1053074 | Abstract |
| Friction step | Xia & Liang 2018, 10.1016/j.advwatres.2018.05.004 | Abstract |
| Friction at second order | Chertock et al. 2015, 10.1137/151005798. The formula for Manning friction was worked out here | Other source: the authors' slides |
| Manning 0.035 | Arcement & Schneider 1984, USGS WSP 2339 | Other source: the Solver map |
| Gate, free flow | Critical flow, any open-channel text (Henderson 1966; Chow 1959) | No, reference only |
| Gate, deep far side | Borda-Carnot loss | Other source: Wikipedia, which cites Chanson 2004 |
| Rivers with sediment | Davy & Lague 2009, 10.1029/2008JF001146 | Other source: Landlab |
| How they are solved | Yuan et al. 2019, 10.1029/2018JF004867 | Abstract, and the authors' FastScape code |
| Mud | Partheniades 1965, 10.1061/JYCEAJ.0001165 | Other source |
| Settling | Ferguson & Church 2004, 10.1306/051204740933 | Other source |
| **Gravel** | Wong & Parker 2006, 10.1061/(ASCE)0733-9429(2006)132:11(1159) | **No.** 3.97 and 0.0495 still need checking |
| Exact answers | Ritter 1892, Stoker 1957, Thacker 1981 | No, but the solver closes in on each as cells shrink |

The words are those of the Solver map: only "paper" means the equation was read in the paper itself. The same tags stand in the code as `SOURCE` and `CHOSEN`.

No code was taken from others. Celeris-WebGPU was looked at (MIT license) and not used.

## Test numbers

Land tests use the V2 files in `land/`. For V1: `MOUNTAIN=mountain/mountain.js`.

| Water, plain engine | Result |
|---|---|
| Lake at rest over rough ground with islands | fastest water 2e-10 m/s |
| Dam break, dry bed and wet bed, cells of 20, 10, 5 m | depth error 1.0, 0.5, 0.25% |
| Round dam break | 0.4% from round at the old rim; up to 8% at the moving front |
| Steady flow at Manning's speed, 24 directions, slopes 0.002 to 1 | 5e-12 |
| Free slide to 196 m/s | 2e-15 |
| Rain on a plane | 0.11% |
| Thacker's bowl, circling, cells of 60, 30, 15 m | 2.5, 0.9, 0.3% |
| Thacker's bowl, breathing | 5.5, 2.0, 0.65% |
| Order in time, measured | 1.93 |
| Flood onto a film of 0.1 mm, one step | 13 m/s; a free fall gives 52 |
| 1,000 random floods over steps and films, top speed over the fastest possible front | 0.89, none faster |
| Gate, nothing beyond, O 0.1 to 0.7: flow against O (2/3)^1.5 √g E^1.5 | 4e-12 |
| Gate with 7 to 9.9 m of water beyond, against the full law | within 0.4% |
| Sea floor raised to an island and dug away again: sea level off by | 0 m |
| Sea entering dry ground 3 m below it, first 20 s on 50 m cells, against Ritter | 26% too much; its level an hour later is right to 2e-7 m |
| Lake at rest with a gate on most faces | 5e-16 m/s |
| Still water beside gates for 20 hours, resting off: 16 cells; 12 random lakes | 2e-13; 2e-8 m/s, fading |
| Pools cut by gates, 10 cm waves, 10 hours | energy never rises in any step |
| 1,000 random floods through random gates, top speed over the fastest possible front | 0.87, none faster |
| Water off a `'fall'` edge, 10 m deep, against 8/27 h √(gh) | 2e-5 |
| Closed pool, 20 and 60 m deep, 10 cm waves, 10 hours | energy never rises in any step |
| Standing wave period, 20 and 60 m deep | 0.07% short |
| Water unaccounted for | 8e-13 of all water |
| Map turned and mirrored 7 ways, with erosion | 1e-13 m |
| Mud settling; gravel against Wong & Parker | 6e-14; 4e-5 |
| Sediment unaccounted for | 1e-15 |

| Graphics card against plain (a software card) | Result |
|---|---|
| Mean depth difference, sixteen scenes | 1e-9 to 1e-5 |
| Flood onto a film of 0.1 mm, fastest water anywhere | 32 m/s |
| Water and sediment unaccounted for | at most 3e-6 and 7e-8 |

| Land | V1 | V2 |
|---|---|---|
| Settled river slopes against U(1+G)/(K√Q), middle cell, G 0.5, 1, 2 | 4e-6, 2e-5, 6e-4 | not tested here: V2 has its own river law |
| Mean height against Landlab 2.12.0 | within 0.14% | within 0.08% (G = 0 only) |
| Cell by cell against Landlab after 6 million years | 2.1 to 3.2% | 2.1% |
| Rock unaccounted for | 6e-8 | 3e-9 |
| Grown hotspot ranges: sides wrongly closed; water moved in 20 minutes without rain | not tested | none; none |
| Map turned 7 ways, mean and worst cell, of about 590 m | 0.03 and 7.6 m | 0.0005 and 0.25 m |
| Lakes split in two, 60 maps | not tested | none |
| G = 0 against mountain.js alone, mean | 0.0002 m | runs V2's own code |
| Opened lakes, 20 minutes without rain, worst change | 0.00002 m | 0.38 m (the file rounds to 0.3 m) |

## Still wrong or missing

- **Huge springs are solved, but the equations do not fit all of them.** The step now allows for the wave that arriving water makes: x² = g h + 4 g r (reach) / x, with r in m/s, worked out from the wave speed √(g h) and the dry front 2√(g h). Before that, 1,000 m³/s through one 20 m cell gave depths 47% off and water at 66 m/s instead of 8. With it, 1,000 m³/s to 1 km³/s stays within 3% of runs in steps 24 to 44 times shorter. At 100 km³/s the water passes 1,481 m/s, the speed of sound in water, so the page stops at 1 km³/s. The equations also leave out up and down motion, so water about as deep as it is wide is only a rough picture. A lake that falls from a height is not solved: there is no fall and no splash.
- **Speed on a real graphics card is not measured.** Only a software card was available. The plain engine takes about 0.5 millionths of a second per cell and step.
- **V2 drops river sediment itself.** There `rivers.js` adds nothing and only sets V2's own G, so no rock counts twice. The add-on's own law is for V1.
- **V2 is sensitive.** A nudge of 1 mm can move a river, and that changes the mean height by up to 1.7 m in a million years. Compare V2 maps as a whole, not cell by cell.
- **Waves fade on their own.** The scheme takes energy out of them: a wave twice as long as a pool of 40 cells loses about 4% of its energy each swing with no friction at all. Shorter waves fade faster.
- **Beside a gate the water is first order.** Nothing slopes inside a cell along the axis of its gate, as at a wall. Chosen, a numerical rule and not physics: with slopes, rounding noise in still water grew to 0.5 m/s in 20 hours.
- **Each sea edge has one weak side.** At `'sea'` a wave trough leaves the map (0.7% comes back), but a crest comes back upside down, almost whole (99.6%). At `'ocean'` crests and troughs both leave (0.7% comes back), but a river of 1 m/s and 10 m depth stands 0.92 m too high at its mouth, against 1 mm at `'sea'`. Use `'ocean'` for waves and `'sea'` for rivers.
  - Solved from the equations: at `'sea'`, water running out has the speed that the wave reaching the edge carries, u + 2 √(g h), exact while it is slower than its waves. Everywhere else the edge is a meeting of two waters (HLL, as between cells). Nothing is fitted.
  - Simplified: one level for the whole sea, no tide or wind waves, and nothing outside the map is solved. At `'ocean'` the sea outside never moves; at `'sea'` it is at rest only when it flows in.
  - Dry ground 3 m under the sea gets 1.11 times Ritter's flow in the first 20 s on 50 m cells, 1.02 on 5 m cells. Before, it was 1.7 times, and 50 of 960 small still lakes started to move; now none does.
- **Friction is first order at a flood's edge.** The second-order fix is left out in any cell whose depth more than doubles between the first half of the step and its end. The limit of 2 is chosen: a numerical limit, not physics. Without it, water ran onto films at thousands of m/s.
- **V2 cells are wide**, 0.6 to 2.7 km. Flood a finer piece; the test page uses 250 m or less.
- **V2 files do not say which sides are closed.** `flood.js` finds them the way V2 does, from the seed. If V2 changes that rule, saved files should carry `wall`.
- **A piece cut through a lake drains** where the land falls away at the cut. Choose a piece that holds the whole lake.
- Lake sediment on V1 fills the first lake cell instead of spreading out.
- Flood sediment is first order in time, and the gravel rule is used on slopes steeper than it was measured on.
- Nothing soaks in, and snow on the ground does not melt: the terrain format does not hold it.
- A finer piece has no finer detail than the saved map, only smooth ground between its points.
