# Solvers

The solvers behind the sims in one place, copied unchanged from the versions named below on Dec 24 and 25, 2026. The numbers are those of the Solver map.

**New here? Read `START-HERE.md` first.** It names the best pick for each job and what to avoid, on one page.

```bash
node test.js             # all 155 known-answer checks, about 15 seconds; exits with 1 if any fails
node test.js pendulum    # only the blocks with that word in their title
```

The test needs only Node, with nothing to install. The checks are in `checks.md`, which is also the place to copy working code from.

## Load a file

**In Node:** `const ODE = require('./ode/ode-solver.js')`. **In a page:** `<script src="ode/ode-solver.js"></script>`, which makes the global named below.

These files need more than that. They were left as they are.

| File | What it needs |
| --- | --- |
| `pages/star-nursery/tracks.js`, `gas-wasm.js` | They work in a page. In Node, `require` gives nothing back, because they have no export. Read them as text, as blocks 30 and 35 in `checks.md` do. |
| `pages/star-nursery/stars.js` | `tracks.js` first in a page, or a global `TRACKS` in Node (block 35). `engine.js` needs the global `STARS` too as soon as there are stars. |
| `wave2/harmonics.js` | `wave2/exact.js` and `wave2/surface.js` first, in Node and in a page. |
| `wave2/shapes.js` | `wave2/surface.js` first, in Node and in a page. |
| `wave25/chladni.js` | `wave25/plate.js` first, in Node and in a page. |
| `wave25/equations.js` | `wave25/exact.js`, `surface.js`, `shapes.js` and `harmonics.js` first, in Node and in a page. |
| `wave26/voice.js` | All of `wave25/` first, in the order of block 95, in Node and in a page. |
| `engine/land/mountain.js` | In a page, `engine/land/plates.js` first. |
| `engine/flood.js` | In a page, `mountain.js` and `water.js` too. In Node, call `Flood.use(Mountain, Water)`. |
| `rocket/parts.js`, `rocket/flight.js` | In a page, `rocket-physics.js` first, then `parts.js`, then `flight.js`. |
| `ecosystem2/disasters.js`, `ecosystem2/people.js` | In a page, `ecosystem2/world.js` first. |
| `ecosystem-v3-land/daywater.js`, `visit.js` | Hand them `Router` from `engine/land/mountain.js`, and `visit.js` also `Eco` from `eco/world-land.js`, as blocks 90 and 91 do. |
| `cells/world.js` | In a page, `genome.js`, `physics.js` and `random.js` first. |
| `pages/light-simulator/cloud-light.js` | In a page, `light-engine.js` first. |
| `pages/lift-mount-baker/lift.js` | Works on a `Sim` from `sim.js`, as in block 68. |

**Not on the same page:**

- `pages/space-sandbox/core.js` and `pages/star-nursery/engine.js`. Both put their names (`G`, `World`, `Engine` and more) straight into the page, and the second one stops with an error.
- `mountain/mountain.js` and `engine/land/mountain.js`. Both make a global `Mountain`, and the last one loaded wins without a warning.
- `ecosystem2/world.js` and `ecosystem-v3-land/eco/world-land.js`. The second is the first with 13 places where it asks the land something.

`wave2/` and `wave25/` both use the global `W2`, and the four files that they have in common are the same, byte for byte. Load one set or the other: `wave2/shapes.js` after `wave25/equations.js` drops the square plate that `equations.js` adds, without a warning.

## The solvers

Places are branches of this repo with the commit, or private pages with the version. `engine` is `claude/gallant-thompson-vroikk`, `rocket` is `claude/sleepy-wozniak-belfk8`, `ecosystem2` is `claude/cool-noether-1pptpe`, `moist-air` is `claude/happy-ritchie-ww4yxb`, `wave25` is `claude/festive-mccarthy-i2ksba`, `wavesound` is `claude/ecstatic-feynman-kkwfev`, `drone` is `claude/happy-sagan-cvt5ky`, `v3-land` is `claude/sharp-knuth-zckuzl`, `cells` is `claude/funny-pascal-mzrkm8` and `wave26` is `claude/festive-mccarthy-i2ksba`. **Lifted** means that the solver sat inside a page or its script: its lines are unchanged, and a note, a wrapper and an export were added around them.

### Motion

| # | Solver | File, global | In | Out | Stops being valid | Copied from |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | General equation solver | `ode/ode-solver.js`, `ODESolver` | The rate of change of each number, a start, an end time, how exact | The whole path, readable at any moment | Slow over about 100 stiff equations; long orbits drift; can't hold a rod's length | main 9bc1cab |
| 2 | Equilibrium finder | same, `equilibria` | The same rule, and a range for each unknown | Every resting point and whether it is stable | More than 2 unknowns | main 9bc1cab |
| 3 | Gravity between many bodies | `gravity_sim_v7.js`, `GravityV7` | Masses in Suns; x, y in AU; speeds in AU a year | The same list, later | Not flat, not points, near light speed, over about 200 bodies | main 9bc1cab, lifted |
| 4 | Collision finder and merger | same, `meet`, `merge` | The state of 3 and a radius for each body | Time used, which two touched, the merged body | Anything but a full merge | main 9bc1cab, lifted |
| 5 | Asteroid stepper | same, `stride` | The state of 3, heavy bodies first, and how many are heavy | The same list, later | When light bodies matter to each other | main 9bc1cab, lifted |
| 6 | Gravity with black holes | `pages/space-sandbox/core.js`, `World` | Bodies with a kind, mass, place and speed | Bodies later, with mergers and gravitational waves | Close to a black hole, where orbits turn two thirds as fast as they should | Space sandbox 1798104867-ebd6 |
| 7 | Planet positions | `gravity_sim_v7.js` `ellipse`; `pages/orbit-spirograph/orbit-spirograph.js`, `OrbitSpirograph.solveKepler` | Size, stretch, two angles, central mass; or mean anomaly and stretch | Place and speed; or the angle E | Planets pulling on each other; `ellipse` can fail over a stretch of 0.98, `solveKepler` doesn't | main 9bc1cab and Orbit spirograph 1797990480-4f16, both lifted |
| 8 | Three-body loop player | `gravity_sim_v7.js` `build`, `precompute`, `playAt` | The name of a known loop | The state at any moment | As soon as anything disturbs the loop | main 9bc1cab, lifted |
| 9 | N-pendulum | `n_pendulum.js`, `NPendulum.Chain` | Links, length, g, starting angles and speeds | Angles and speeds later | Unequal weights, bending rods, collisions | main 9bc1cab, lifted |
| 10 | Triple pendulum | `Triple-pendulum.js`, `TriplePendulum` | Three angles and speeds, lengths, masses, g, damping | How fast the angles and speeds change (move it with 1) | Any number of rods but three | main 9bc1cab, lifted |
| 11 | Coupled metronomes | `pages/metronome-synchrony/metronomes.js`, `MetroCore` | How many, their spread, the board's share, the clockwork push | Angles, and how well they are in step | Other kinds of coupling; the usual push is 10 times the measured one | Metronomes 1798100604-9796, lifted |
| 76 | Any flat machine | `mechanics/machine-solver.js`, `MachineSolver` | Points, and the parts between them | Places, speeds, forces, energy | Collisions, very stiff springs, over about 150 constraints | main 6d05435 |
| 77 | Freedom counter | same, `analyze` | The lists of 76 | How many ways it can move | It uses random nudges, so it isn't a proof | main 6d05435 |
| 80 | Air, drag, thrust and orbits | `rocket/rocket-physics.js`, `RocketPhysics`; `parts.js` and `flight.js` build and fly whole rockets | SI units: height, speed, masses, thrust, shape | Air, drag, heating, orbits, motion | Wings and plates (no lift), wind, over 1,000 km for air, `keplerMove` over a stretch of 0.98 | rocket ef3ccdb |

### Waves, quantum and light

| # | Solver | File, global | In | Out | Stops being valid | Copied from |
| --- | --- | --- | --- | --- | --- | --- |
| 12 | Wave on a flat grid | `wave-physics.js`, `Wave` | Heights now and one step ago, walls, damping | Heights later | Under 30 cells for each wave, over 0.7 cells a step; edges reflect | main 9bc1cab |
| 13 | Wave on any surface | `wave2/surface.js`, `W2` | A triangle mesh | Heights at each corner, and the surface Laplacian | Over about 16,000 points; a surface that bends | main 9bc1cab |
| 14 | Natural modes of any surface | `wave2/harmonics.js`, `W2.calculate` | The surface of 13, how many modes | The shape and k of each mode | High modes, stiff plates, bells | main 9bc1cab |
| 15 | Exact drum and sphere waves | `pages/wave-sim-drum-sphere/wave-modes.js`, `WM` | A drum or sphere, and pokes | Heights at any time | Very sharp pokes, which come out blurred | Drum and sphere build 1797996675-3e17 |
| 16 | Quantum energy levels | `quantum/quantum-solver.js`, `QM.eigenstates` | A potential on a grid (hbar = m = 1) | Energies and wave functions | More than one dimension; a potential huge next to the grid gives wrong levels without a warning | main 9bc1cab |
| 17 | Quantum motion | same, `makeStepper` | A start wave and a potential | The wave later | Once the wave reaches a wall, which reflects it | main 9bc1cab |
| 18 | Particle on a ring | `pages/ring-superposition/ring.js`, `Ring` | How much of each whole-number wave, -10 to 10 | The wave around the ring | With a potential, or over 21 waves | Ring 1798100605-7999, lifted |
| 19 | Hydrogen atom | `hydrogen_visualizer.js`, `Hydrogen` | n, l and a radius in Bohr radii | The radial wave function | n over 10; spin, relativity, light | main 9bc1cab, lifted |
| 20 | Bessel functions, spherical harmonics | `wave2/exact.js`, `W2` | An order and a value | The function, or its zeros | Orders that aren't whole, complex values, over degree 40 | main 9bc1cab |
| 21 | Fourier arrows | `fourier_spirograph.js`, `Fourier` | A closed curve x(t), y(t), how many arrows | One arrow for each whole number | Curves that don't close, over 100 arrows | main 9bc1cab, lifted |
| 70 | Quantum scattering | `quantum/scattering.js`, `SC` | A barrier, well or step, and an energy | The exact share that gets through | More than one dimension, a moving target | main 9bc1cab |
| 75 | Light in air, drops and glass | `pages/light-simulator/light-engine.js`, `LightEngine` | A planet's air, haze, Sun height in radians | Light at 16 wavelengths, and its color | About 4% off in clean air, 20% in thick haze, 20 to 40% at twilight | Light simulator V1 1798098335-d65c |
| 83 | Thin plates and stiff drumheads | `wave25/plate.js`, `W2.plateModes`, `PlateSim` | A flat rectangle or disc, stiffness, tension, how a stretched material thins (nu) | Its modes, and heights at any time | Thick plates, large bends, clamped edges (only free or hinged), other outlines | wave25 99c5dcf |
| 84 | Shaken plate and Chladni patterns | `wave25/chladni.js`, `W2.Driven` | A free plate's metal, size, thickness, and the shaker's place and force | How far it swings at each frequency, its peaks, sand patterns | As 83; the sand is a simple rule, not real grains | wave25 99c5dcf |
| 85 | Heat and Klein-Gordon on any surface | `wave25/equations.js`, `W2.EquationSim` | A mesh of 13 and a start shape | Heat or wave heights later | As 13; the Klein-Gordon pull m / c over 50 | wave25 99c5dcf |
| 94 | Light in a cloud | `pages/light-simulator/cloud-light.js`, `CloudLight` | Cloud water on a grid or as a sheet, droplet size, the Sun | Light that comes back and goes through, single light paths, tables for a shader | Ice; all colors share one path; the cloud doesn't shade the sky | Light simulator V2 1798186574-2e09 |
| 95 | What a real drum or plate sounds like | `wave26/voice.js`, `W2.realObject`, `hear`; `engine.js`, `makeRingEngine`, plays the notes | The standing waves of 14 or 83, a real size, a skin or a metal | Real pitch, fading, the pressure at two ears | Rooms and echoes; shapes that are neither flat in a wide wall nor thin and closed. On one measured plate fading was up to 3 times off | wave26 ffca43d |
| 86 | Sound from standing waves | `wavesound/physics.js`, `WaveBox`; `engine.js`, `makeSoundEngine`; `melody.js`, `Melody` | A box's shape, a lowest pitch, taps or a typed curve | Pitches, fading, and sound samples | Boxes that aren't rectangles with held edges; the fading is chosen | wavesound 44fc3d4 |

### Land, water and gas

| # | Solver | File, global | In | Out | Stops being valid | Copied from |
| --- | --- | --- | --- | --- | --- | --- |
| 22 | River erosion | `engine/land/mountain.js`, `Mountain` | Cells a side, a seed, a cause, climate, years | Heights in m, river flow | Comparing cell sizes: rivers cut 33% less from 2.7 to 1.3 km cells | engine b5e3ac3 |
| 23 | Water routing | same, `Mountain.Router` | A square height map, cell size | Lake levels, where each cell drains | Rivers that split: all water takes one path | engine b5e3ac3 |
| 24 | Mountain rain | same, `Mountain.stormRain` | A square height map, cells a side a power of 2, wind | Rain in mm an hour above or below the even rain | Weather: it is a steady average over smooth land | engine b5e3ac3 |
| 25 | Glaciers | same, `Mountain.Ice` | Heights, climate | Ice in m | Steep steps; ice has no temperature | engine b5e3ac3 |
| 26 | Landslides and creep | same, part of `step` | Heights, years | Heights after slides and creep | Totals: nearly 5 times more with finer cells | engine b5e3ac3 |
| 27 | Random range maker | `mountain/mountain.js`, `Mountain` (V1) | A seed and a shape | A pattern of uplift, 0 to 1 | As geology: the shapes are drawn | main c85131c |
| 71 | Moving plates | `engine/land/plates.js`, `Plates` | Used by 22 through `cause` | Uplift, and how the plate bends | Folds and thrust faults; the highest ranges may be too high | engine b5e3ac3 |
| 28 | Flowing water | `engine/water.js`, `Water`; `engine/water-gpu.js`, `WaterGPU`, the same on the graphics card | Heights, water, rain, springs, edges, roughness (m, s) | Depth, speed, a water budget | Slopes over about 1 in 10, splashes, swell. Use `open` only for a river leaving the map: a deep, level lake over jagged ground can drain through it. Use `wall`, `sea` or `ocean` there. `sea` bounces wave crests, and at `ocean` rivers pile up. Never set `manning` to 0 on rough ground | engine 61a24a6 |
| 72 | Rivers that drop sediment | `engine/rivers.js`, `Rivers` | A mountain from V1's file | The same mountain, sediment in `fill` | With V2's land, which settles its own | engine b5e3ac3 |
| 73 | Erosion during a flood | `engine/water.js`, `sediment` | 28, and how much mud and gravel | A bed that wears and fills | As 28; the gravel rule is for even gravel up to 29 mm on slopes up to about 0.02 | engine 61a24a6 |
| 74 | Mountain to water | `engine/flood.js`, `Flood` | A saved mountain, a place, a storm | A `Water` on finer cells | As 28 | engine b5e3ac3 |
| 29 | Mountain cutter | `pages/lift-mount-baker/rock.js`, `Rock` | A height map, its water, a point | The piece above a smooth base, its volume | A mountain's base is a definition | Lift Mount Baker 1798101890-50cb |
| 68 | Lift, dig and pour | `pages/lift-mount-baker/sim.js`, `Sim`; `lift.js`, `Lift`, for an exact amount | A height map with water, a list of cells or an outline and cubic meters | The lifted water or rock, as a ball, cube or cone, to drop anywhere | As 28, with fewer edge types. Free fall without air or splash; the downward motion is lost at landing | Lift Mount Baker 1798189959-5d51 |
| 30 | Gas in 3D | `pages/star-nursery/engine.js`, `Engine`, with `gas-wasm.js` (C code in `source/`) | Density, momentum, energy in each cell | The same, later | Walls; any gas but 5/3, so not air | Star nursery 1798104876-0452 |
| 31 | Gravity field on a grid | same, `forces`, `pull` | The density of 30 | The pull at any point | Finer than two cells | Star nursery 1798104876-0452 |
| 32 | Star-gas heating and cooling | same, `balanceT` | Atoms per cubic centimeter | The temperature it settles at | Any gas but thin gas between stars | Star nursery 1798104876-0452 |
| 81 | Moist air over any ground | `moist-air/moist-air.js`, `MoistAir` | Heights in m, the air's temperature and humidity, wind | Wind, temperature, pressure, vapor and cloud, with a water and energy budget | Out of a 2D slice; ice, snow, sunlight; wind over about 100 m/s. Rain is off unless you pass `rain: true` | moist-air 0d5036d |
| 82 | Moist air at one point | same, `MoistAir.Thermo` | Temperature, pressure, humidity; or heat, water, pressure | Cloud base, what the air can hold, cloud water | Ice and rain | moist-air 0d5036d |
| 89 | Hand any land to any sim | `ecosystem-v3-land/handoff.js`, `Handoff`; `region.js` and `sites.js` make a 25 km region and find places in it | A height map, a live mountain engine or a saved mountain, rain, warmth | Ground, ice, water, lakes, rivers, rain and warmth in one format, whole or as a finer window | It adds no detail between points; the land's cell must be a whole number of window cells | v3-land e2e5095 |
| 90 | Rivers and lakes from day to day | `ecosystem-v3-land/daywater.js`, `DayWater` | A land and a window from 89, each day's rain, warmth and sun | Depth of lakes and rivers, flow, a budget of all the water | Floods in seconds (use 28); groundwater; lakes with several hollows. River width is too wide in floods | v3-land e2e5095 |

### Stars and planets

| # | Solver | File, global | In | Out | Stops being valid | Copied from |
| --- | --- | --- | --- | --- | --- | --- |
| 35 | Star lives | `pages/star-nursery/stars.js`, `STARS`, with `tracks.js` | Birth mass in Suns, age in millions of years | Brightness, size, temperature | Double stars, other mixes; stretched under 0.5 and over 50 Suns, and clamped to 0.1 to 100 | Star nursery 1798104876-0452 |
| 36 | Inside a star | `pages/star-nursery/inside.js`, `INSIDE` | Mass, radius, one of two shapes | Density, pressure, temperature by depth | Heavy stars: 10 Suns comes out 2.3 times too bright | Star nursery 1798104876-0452 |
| 37 | Star and planet sizes | `gravity_sim_v7.js` `bulk` | Mass in Earths | Radius in AU | One size for each mass; Jupiter is 25% too big | main 9bc1cab, lifted |
| 38 | Black-body color | `pages/space-sandbox/core.js` `blackbody` | Kelvin | Red, green, blue | Things with spectral lines, such as blue flames | Space sandbox 1798104867-ebd6 |
| 39 | Merging black holes | same, `remnant` | Two masses, two spins, which way they turn | Final spin, mass lost to waves | It is a fit to published runs | Space sandbox 1798104867-ebd6 |

### Life and chance

| # | Solver | File, global | In | Out | Stops being valid | Copied from |
| --- | --- | --- | --- | --- | --- | --- |
| 46 | Soil water, snow, evaporation | `ecosystem2/world.js`, `Eco.World` | Heights in km (then call `heights()`), a climate, rain in mm a day | Water and snow in each cell by day | Rivers and floods; the land wraps around | ecosystem2 f548c30 |
| 47 | Plants, fungi and nutrients | same | The world of 46 | Grass, shrubs, soil food by day | On ice and sea, where it still grows plants | ecosystem2 f548c30 |
| 48 | Animal energy budget | same, `resting`, `walkCost`, `budget` | Body mass in kg | Megajoules a day | Cold-blooded or sea animals, under 5 or over 300 kg | ecosystem2 f548c30 |
| 50 | Genes and species | same | A world with animals | Genes passed on, two copies each | Genes that act together; some seeds starve | ecosystem2 f548c30 |
| 52 | Crater size | `ecosystem2/disasters.js`, `EcoDisasters.crater` | Width of an iron meteor in m | Crater width in m | Any speed but 12 km/s, angle but 45°, ground but rock | ecosystem2 f548c30 |
| 53 | Life table | `ecosystem2/people.js`, `EcoPeople.expect` | Age, how much illness | Years left | It is a fit to measured groups | ecosystem2 f548c30 |
| 54 | Random numbers and noise | `ecosystem2/world.js`, `Eco.Random` | A seed | The same random numbers every time | As geology: its land is a picture | ecosystem2 f548c30 |
| 91 | Animals on real land | `ecosystem-v3-land/visit.js`, `Visit`, with `eco/world-land.js` | A land from 89, a place on it, herds | A living patch, 800 by 500 m, where deep water stops animals and slopes cost energy | Swimming, finding a way around water. Climbing costs up to 2.5 times too much for most animals | v3-land e2e5095 |
| 92 | One small cell in water | `cells/physics.js`, `CellPhysics` | Size, shape, what it swims in and eats | How fast it sinks, swims, drifts and feeds, the light it catches | Over about 0.1 mm. Many numbers are choices, marked CHOSEN; resting is too cheap | cells 184ea21 |
| 93 | Genes as rules | `cells/genome.js`, `CellGenome`; `world.js` is the whole drop | A list of rules, seven senses from 0 to 1 | How strongly it does each thing, changed copies | As biology: the gene is made up | cells 184ea21 |
| 56 | Chain at a temperature | `n_pendulum.js`, `NPendulum.align`, `temperature` | Length times weight over warmth | How well links line up, or the temperature | Thick rods, or chains out of the plane | main 9bc1cab, lifted |

### Drone

| # | Solver | File, global | In | Out | Stops being valid | Copied from |
| --- | --- | --- | --- | --- | --- | --- |
| 87 | Quadcopter that really flies | `drone/drone-engine.js`, `DroneEngine`, mode `real` | Ground, gravity, air, wind, and the sticks | Place, speed, tilt, battery | Any drone but this one of 0.75 kg; its drag was measured only to 20 m/s | drone 62e4d5b |
| 88 | Exact places and a camera for any scale | same, `DroneEngine.Place`, easy mode | Places in meters, up to light-years apart | Exact differences, a camera that flies there | As physics: it is a camera, with no forces | drone 62e4d5b |

### Input and shapes

| # | Solver | File, global | In | Out | Stops being valid | Copied from |
| --- | --- | --- | --- | --- | --- | --- |
| 57 | Equation reader | `ode/ode-math.js`, `ODEMath` | Typed equations, numbers for the letters | Something 1 can solve, or a function and its slope | Names longer than one letter; systems of three | main 9bc1cab |
| 58 | Surface from a typed equation | `wave2/shapes.js`, `W2.equationMesh` | An equation in x, y, z, each from -2 to 2 | A triangle mesh for 13 and 14 | Surfaces that only touch zero; sharp corners | main 9bc1cab |
| 60 | 4D shapes | `fourth_dimension.js`, `FourthDimension` | The corners of a 4D solid | Its edges, faces and cells | Solids with dents | main 9bc1cab, lifted |
| 61 | Spirograph geometry | `spirograph_generator.js`, `Spirograph` | Arrows, or gear teeth | Turns until the curve closes, its symmetry | Speed ratios that need a bottom number over 10,000, which count as never closing | main 9bc1cab, lifted |
| 63 | Round-Earth coordinates | `pages/mount-baker-drone/world.js`, `RoundEarth` | Meters east and south of Mount Baker, height | A point on the round Earth, and back | Where Earth's flattening matters | Mount Baker drone 1798099918-0eab, lifted |

**No check of their own:** 25, 26 and 71 only run as part of the mountain checks. 27 only runs inside the check of 72. `rocket/parts.js` and `rocket/flight.js` have none here. `wavesound/melody.js` has none either.

**Not here:** the numbers that the map gives no code for, 40 to 45 among them.
