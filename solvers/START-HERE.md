# Start here

One pick for each job, chosen by test results. Numbers are the solver numbers used everywhere in this folder.

1. Find your job below and note the numbers.
2. `README.md` has each number's file, what goes in, what comes out, and where it stops being valid.
3. `checks.md` has working code for each number. Copy a block, change the inputs, keep a check.
4. Run `node test.js` once, so you know that your copy works.

**Never invent physics.** If nothing here fits, say so in your report instead of making up a rule. If you find a better method, use it, check it against the same known answers, and report it.

| Job | Use | Where it's weak | Not this |
| --- | --- | --- | --- |
| Mountains, rivers and ice over ages | 22 to 25, 71, 72 (`engine/land/`) | Finer cells cut rivers about 30% less; valleys come out comb-like | `mountain/`, the first version, kept for 27 |
| Water you can pour, flood or drain | 28, 73, 74 (`engine/`) | Slopes over 1 in 10 run too fast. Edge `open` is for rivers only | 46's soil water; 12 |
| Water you lift and drop | 68, then 28 for the flood | Free fall, no splash and no air | |
| Wind, clouds and rain | 81, 82 (`moist-air/`) | A 2D slice, no ice or sunlight. Rain is a fit | 30, which smears slow wind away |
| Average rain on a mountain | 24 | One steady wind, not weather | |
| Joining any land to any other sim | 89 | Smooth between the land's points | Your own converter: units and cell sizes go wrong there |
| Lakes and rivers from day to day | 90 | No groundwater; rivers too wide in floods | 28, which steps in seconds |
| Plants and animals | 46 to 50, and 91 to put them on real land | Never compared with a real meadow; nothing swims | |
| Single cells in water | 92, and 93 for genes that act as rules | Up to about 0.1 mm; many numbers are choices | 50, whose genes are for animals |
| Blasts, and gas in space | 30, 31 | No walls, one type of gas | 81, which has no sound or shocks |
| Rods, springs, ropes, wheels | 76, 77 | Flat, and parts pass through each other | 9 and 10, except as a check |
| Planets, asteroids, collisions | 3 to 5, 6 for black holes, 7 for a date | Flat, up to about 200 heavy bodies | |
| Anything else that changes over time | 1, with 57 for typed formulas | Over about 100 stiff equations; very long orbits | A new stepper for one page |
| Waves, heat, ringing on any shape | 13, 14, 85 | Edges reflect; doesn't bend like metal | 12, except for a quick flat sketch |
| Metal plates and sand patterns | 83, 84 | Flat squares and discs | 14, which has no stiffness |
| Sound | 86 for any set of notes, 95 for a real drum or plate | Open air, no room | |
| Quantum | 16 levels, 17 motion, 70 to check, 19 hydrogen | One particle in 1D | |
| Rockets, reentry, satellites | 80 | Flat, no wings, drag is a fit | 87 above 20 m/s |
| Drones, and a camera for any scale | 87 to fly for real, 88 for the camera | One real drone's numbers | |
| Sky, light and color | 75, 94 for clouds, 38 for glowing things | Thick haze and twilight; no ice clouds | |
| Stars | 35 lives, 36 insides | Fits, best from 0.5 to 50 Suns | |

**Nothing here yet:** weather in 3D, slow flow that can't be squashed (around walls), pressure waves in a pipe (water hammer), splashing water, wings and lift, solid objects that touch, folds and faults, light bending in air, open edges for waves.

**In your final report, say:** which numbers you used as they are, copied, rewrote or avoided, and why, and anything you looked for here and didn't find. That is how this folder gets better.
