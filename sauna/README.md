# Sauna simulator V1

A sauna you can sit in and fly around. The air in the room is solved in three dimensions:
a heater with stones, water poured on them, a door that lets the cold pour in along the floor,
bodies that heat the air and sweat into it, an ice bath, and a fart that drifts with the same
wind as the heat, with the share of people who would notice it where you are sitting.

Seven places: a wooden cabin, a barrel, an outdoor hut in the woods, a basement, a hut on a
frozen lake, the UW IMA, and a Seattle public pool.

You start sitting on the bench in your own eyes: click the room and look around with the mouse,
scroll to zoom. **Fly around** lifts you off the bench as a drone (scroll forward to speed up, back
to slow and reverse, wheel or F stops, left click down, right click up, Space up, Q down,
Shift+scroll zooms), **Step out** goes outside looking in, **Sit back down** returns you to the bench.

Open `index.html` from a web server (the engine runs in a Web Worker, so `file://` will not do):

    python3 -m http.server 8731     # then open http://localhost:8731/index.html

Checks: `node tests/test.js` (or `node tests/test.js door` for one block).

## The files

| file | what it is |
|---|---|
| `air.c`, `build.sh`, `air-wasm.js` | the room-air solver, C compiled to WebAssembly and inlined as base64 |
| `room.js` | the room: walls, benches, heater, door, vents, people, pouring, the ice bath, the farts |
| `body.js` | one person: heat, blood, sweat, the skin's water film, a felt hat |
| `fart.js` | the space of farts, the diets, the thresholds and who would notice |
| `worker.js` | runs the room off the main thread and posts a small picture of it |
| `view.js`, `app.js`, `index.html` | drawing, the page, the buttons |
| `lib/` | reused unchanged: `drone-engine.js` + `rocket-physics.js` (the drone), `moist-air.js` (moist-air routines), `three.min.js` |
| `tests/test.js` | 53 known-answer checks |

## Solved from laws

* **The air.** Finite volumes on a staggered grid with cut-cell open shares, so a half-open
  door is a half-open face. Mass of gas, of water vapor, of fart gas and of fog is carried
  through the faces by second-order upwind transport with a van Leer limiter, in space and in
  time, so none of it is created or lost. Momentum by Heun's method with buoyancy against the
  outside air. One pressure throughout (low Mach): the gas law sets how much each cell must
  swell or shrink, and a pressure Poisson equation — conjugate gradients with one multigrid
  V-cycle as the preconditioner — makes the wind obey it. The solver carries the heat the gas
  holds, not just its temperature, so mixing warm and cool air conserves energy exactly.
* **Fog.** Water turns to fog and back by Clausius-Clapeyron, with the latent heat it gives up,
  solved by one Newton step so the air lands exactly on saturation.
* **Skin.** Convection, radiation (Stefan-Boltzmann, against the walls and the stones),
  and evaporation driven by the vapor-pressure difference between wet skin and the air. The
  same law with its sign turned makes steam condense onto you when the air is wetter than your
  skin; that water is counted apart from sweat.
* **Stones and walls.** Each has its own heat store, what it gives the air, what it radiates,
  and what leaks out through the wall layers.
* **The ice bath.** Still water pulls heat from the skin at the measured rate and the ice melts
  as it does.

## Measured, or fitted to measurements

* **Sweat command**: Fiala, Lomas & Stohrer (1999), *J. Appl. Physiol.* 87, 1957 —
  `(0.8 tanh(0.59 dTsk - 0.19) + 1.2) dTsk + (5.7 tanh(1.98 dThy - 1.03) + 6.3) dThy` g/min,
  capped at 30 g/min. Blood to the skin and shivering from Gagge's two-node model (1986).
  Sauna measurements to compare against (PubMed 3218894): 80-100 C air, 300-600 W/m2 onto the
  skin, skin 40-41 C, sweat 0.6-1 kg/h, core up about 0.9 C in 30 minutes.
* **Doors and vents**: discharge coefficient 0.6 at the face, orifice loss on the gap speed.
  Houses measure 0.4 to 0.65. This engine's doorway comes out at **0.50**, with nothing tuned.
* **Skin in cold water**: 110 W/m2 per degree (106-112 measured).
* **Farts**: hydrogen sulfide 1.06, methanethiol 0.21, dimethyl sulfide 0.08 umol/l
  (Suarez, Springfield & Levitt 1998, *Gut* 43, 100). Volumes 476-1491 ml a day, median 705,
  methane in about a third of people, a liquid fiber-free diet cutting the day to 214 ml
  (Tomlin, Lowis & Read 1991, *Gut* 32, 665). Odor thresholds log-normal: H2S 0.42 ppb
  (sd 0.44 in log10), methanethiol 0.021 (0.51), DMS 1.8 (0.28), Wu et al. 2018, *Sensors* 18,
  788; Nagata's triangle odor bag method gives 0.41 and 3.0 ppb for the first and last.
* **Stratification**: CFD of electric saunas finds about 28-29 C per meter.
* **Activities**: the heat each one makes comes from the Compendium of Physical Activities.

## Chosen here, not measured

* **Room temperatures.** Personal saunas aim at 80-90 C. The pool sauna aims at 80 C: the middle
  of the three public pool saunas with a published temperature (Grande Prairie, Canada, set to
  70 C, usually 67-70; Fairfax County, Virginia, 180-200 F = 82-93 C at 10-15% humidity;
  Toronto Metropolitan University, about 80-90 C), with Alberta's pool standards capping a dry
  sauna at 85 C. Three places is not a survey, so that is a middle, not an average, and those
  are wall-thermometer or set temperatures, which depend on where the sensor hangs. Those pages
  could not be opened from the machine that built this, so they are second-hand. All three ban
  water on the heater, so pouring is a rule of each place, not of public saunas in general.
  The IMA's 75 C came from the person who asked for the sim, written with a question mark, so
  it is their guess. Every room's aim can be changed on the page.
* Every room's size and layout, and how many people come.
  **The IMA's size (about 4 x 5 m, 15+ people), its 75 C and its layout were given by the
  person who asked for this sim**, not measured; the IMA publishes none of them. Its rules are
  real: a dry sauna, no water on the heating units, a towel to sit on, swimwear or clean
  workout clothes. The pool sauna stands for the Seattle Parks pools that have one (Evans,
  Medgar Evers, Rainier Beach, Southwest); their sizes are not published either.
* How much people differ: when each starts sweating and how hard, and each person's own corner
  of the fart space. The twin study behind the "genes" (Hansen et al. 2011) supports only that
  identical twins share methane-making microbes more often than fraternal ones. There is no
  gene-to-fart rule, and diet and gut microbes matter at least as much, so that draw is a
  choice, not biology.
* Vent sizes, set for 4-6 air changes an hour, which is what sauna builders aim for. How fast
  poured water boils off (about 10 s for 200 ml). The felt hat: 5 mm of wool, k 0.04,
  covering 0.55 of the head. The stirring a moving body gives the air. Sub-grid viscosity
  (Smagorinsky, Cs 0.16, damped by stratification; turbulent Prandtl 0.85) and wall stress.

## Simplified, and where it is wrong

* The body is two nodes with three skin patches. **In a sauna at 80 C its core climbs about
  1.5 C in half an hour where measurements give 0.9** — about 60% too fast, and the test says
  so rather than hiding it. Its skin also cools more slowly than real skin in cold water
  (20.9 C after two minutes).
* **A felt hat changes head skin by under a degree here, and it can go either way**: it keeps
  heat off the scalp, but it also stops the scalp sweating. The felt's outer face does run far
  hotter than skin. No measurement of a sauna hat was found to check against.
* Cells are 13-15 cm, so the thin layer of air along each wall is a fit, not resolved. The
  2 mm crack around a shut door is left out: it made the solver take tiny steps for no visible
  gain.
* Warming from cold is a little slow: 6 kW into a 10 m3 cabin reaches 55 C at head height in
  30 minutes (3.0 kWh) and 75-80 C near the hour.
* No sound, no smells besides the three sulfur gases, no wet floor, no sun, no wind outside,
  no clothing, and nobody leaves because they are uncomfortable.
* The drone is a camera with no forces, and it passes through walls. Seated, you cannot lean or
  walk: your head is wherever the engine has put your body.

## What the checks cover

`node tests/test.js` — 53 known-answer checks in named blocks: cold air through an open doorway
against the measured discharge coefficient; still air staying still and keeping its mass; heating
a shut room against the first law; warm air over cold staying put; a hot blob rising no faster
than free fall; fart gas never lost; fog appearing exactly at saturation with its latent heat;
Fiala's equation to 1e-9; a bather against the measured sauna range (sweat 0.88 kg/h over 30
minutes, sweating starts at 5.5 min); the body's energy books balancing to 0.02%; the cold-water
heat flux; fart volumes and the fiber-free diet against the ward measurements; the share who
notice against the measured thresholds; a room gradient of 30 C/m; a door opening dropping head
height by 42 C in 20 s and recovering; a 0.2 L ladle boiling off in about 10 s and cooling the
stones about 20 C; the IMA refusing a pour and having no ice bath.
