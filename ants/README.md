# Ant colony V1

A 3D outdoor ant colony: `index.html` (needs a web server, for example `npx http-server ants`). No build step.

| File | What it is |
| --- | --- |
| `soil.js` | New solver. Dirt you can dig, with a count of every load, water, a roof limit and slumping piles. No drawing. |
| `trails.js` | New solver. Scent that spreads and fades, the way an ant chooses, and the double bridge test. No drawing. |
| `ants.js` | New solver. The ants, young, food energy, fights, genes, stages, saves. Uses the two above. No drawing. |
| `view.js`, `app.js`, `trial.js` | The 3D picture, the game, and the hidden colonies for "Let nature choose". |
| `lib/drone-engine.js` | Unchanged copy of solvers 87 and 88 (branch `claude/happy-sagan-cvt5ky`). Only its easy camera mode is used. |
| `lib/three.min.js` | three.js 0.160.0, MIT license. |

## Tests

`node tests/test.js` runs everything in about three minutes; `node tests/test.js bridge` runs one part.

- Dirt: off by 0 loads in every run. Food energy: off by at most 0.3 J after a year.
- Fork: walkers follow the published choice curve with an rms error of 0.02.
- Double bridge, length ratio 2, 100 runs: 70 end with over 80% on the short path, 27 on the long. Published rule alone: about 71%. Real ants: 11 of 14.
- A year without help, winter included, 4 seeds: all colonies live. 20 ants grow to 92 to 178, then rise and fall with food and cold.
- Fed well at a steady 25 C, 2 seeds: last stage on day 225 and 227, 454 and 568 ants on day 300. An earlier run of nearly the same code left one seed short of the last stage on day 300, so the timing varies.
- A queen alone: 4 of 4 colonies live, with 38 to 53 ants after 200 days.
- 10 against 10: bigger ants left 9.3 (paper 9), smaller 1.1 (paper 3). **The small ants lose too many.**
- Big against small armies: losses are close to Lanchester's square law. **A fire ant study rejected that law** (Plowes and Adams 2005).

## Solved, fitted, made up

- **Laws:** scent diffusion and decay, roof balance (width <= 2 c / weight), counts of dirt and energy.
- **Fits:** the choice curve (k + scent)^2 with k = 20, stickiness of damp sand scaled to a measured 1.4 kPa, fight rates.
- **Set by me on a published curve:** the power 3 per step, so that walkers follow the power 2 curve at a fork.
- **Made up:** worker weight, crop size, eggs a day, cost of digging and fighting, how genes change, what stages need, how far scent spreads, the spider, seasons (5 to 25 C, equal all through the soil), showers, 1 day of life per 60 s of walking, fights 20 times faster than filmed.

## The picture

The nest is a full 3D block of soil. "Look inside" draws all tunnels, or everything behind a cut that slides front to back. The ants do not know about the cut. The meadow, flowers, stones and butterflies are scenery: ants walk through them. There is no night.

The drone is a camera. It flies through soil and shows the tunnels around it, or keeps to the tunnels ("Tunnels only"). The scroll wheel sets its speed, forward and back; F or a wheel press stops it; a click on the picture or T takes the mouse for looking, and then left click goes down and right click up (T or Escape frees it); Shift and scroll zooms up to 4 times.

`World.follow`, `note` and `why` keep one ant's diary and tell what she does from the same numbers her rules use.

## Limits of the new solvers

- `soil.js`: a grid of 4 mm cells, a block of 120 x 68 x 48 cells (48 x 27 x 19 cm). Water seeps by a simple rule, not a flow law. The roof rule looks at width only, not shape.
- `trails.js`: a flat floor. Checked for a trail life of 47 minutes and a length ratio of 2.
- `ants.js`: about 1,400 ants at most. All food is energy only. One mixed species, mostly *Lasius niger*.
