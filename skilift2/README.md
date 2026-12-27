# Ski lift V3.4

The Mt. Baker ski area on its real lidar ground: Chairs 1 to 8, the mapped runs, trees, skiers. What is measured, solved, fitted, estimated and simplified is listed on the page under About.

- `rope.js`, `lift.js`, `sky.js`, `lib/drone-engine.js`: shared with the first ski lift sim (V1).
- `chairs.js`: `FixedLift`, a real fixed-grip lift on `RopeLoop`; "live" (rope solved) or "light" (chairs run along the settled shape). `plans(land, rest)` holds the facts and estimates per lift.
- `land.js`: ground, slopes, runs, trees. `crowd.js`: skiers on the runs. `people.js`: jointed bodies. `world.js`: drawing. `app.js`: camera, controls, panels.
- `skier.js`: one skier, solved (no drawing). `play.js`: skiing on the page: keys, buttons, camera, falls, tracks, spray.
- `data/`: made by `tools/make_data.py` (needs the raw downloads) and `tools/make_rest.js` (run again after changing a rope, tower or the ground).
- Tests: `node tests/test.js` (area, lifts, crowd), `node tests/ski.js` (skier, snowboard), `node tests/wild.js` (moguls, stumps, Mt. Shuksan), `node tests/builder.js` (own jumps), `node tests/preset.js` (picked tricks always land), `node tests/slip.js` (side-slip, look ahead for warnings), `node tests/falls.js` (a fall never gains energy), `node tests/climb.js` (climbing, letting go of a turn), `node tests/cover.js` (which snow lies where).

## Reusable

- `rope.js` (`RopeLoop`): moving rope loop on towers. Test: `node tests/test.js ropes`. Limits: no sideways wind, no rope bending stiffness.
- `chairs.js` (`FixedLift`): any fixed-grip chairlift from its ends, towers and ground. Limits: straight lines, no detachable grips.
- `skier.js` (`Skier`): needs only `ground(x, z)` and an optional `hit(x, y, z, r)`. `skier.board = 1` rides a snowboard; `skier.easy = 1` gives perfect gear and quicker legs (on a snowboard it is still a game helper). `input.hold = 1` keeps the direction when no turn is held; `input.climb = 1` walks uphill (herringbone, then sidesteps). Over bumps the legs follow a parabola fitted to the ground a third of a second each way (`path3`), a FIT for skill. Limits: one ski, no fore-and-aft balance; steering, leg and balance numbers are fitted. `Skier.SNOW` holds four kinds of snow (`skier.snow = Skier.SNOW.powder`); edge grip on ice, slush and powder is an estimate. Tests: `tests/ski.js`, `tests/jumps.js`, `tests/snow.js`.
- `park.js` (`Park`): jump landings with the same small fall at every speed (Hubbard's equation, no air drag), rails, and a halfpipe with exact walls. `touch(x, y, z)` gives the nearest snow, its normal and the gap. Test: `tests/park.js`. Each jump is built for the speed a coasting skier has there. Limits: one fixed site; halfpipe walls are the same along their length.
- `weather.js`: wind, fog, snowfall, temperature, snow that wears (4 m cells). Page only, except the wind drag in `skier.js` (`skier.breeze = [east, 0, south]` in m/s, `skier.rho`), tested in `tests/ski.js`.
- `crowd.js` (`Crowd`): people with their own skill who pick runs and lifts by chance; closest-approach avoidance, the one uphill yields; `Crowd.day(n, f)` counts who skis where without a clock. Test: `tests/crowd.js [seed]`. Limits: they follow run lines; skills, tastes and turn sizes are estimates.
- `moguls.js` (`Moguls.Making`): moguls that form by themselves from skiers' turns, on any ground `base(x, z)` in 1 m squares. Laws: snow is kept, work of gravity. Measured: spacing 5.7 m, 1 cm a turn, 0.1 m to be noticed (Bahr, Pfeffer, Browning 2009). Fit: `UP` (uphill creep). Estimate: `TOP` (height). Test: `tests/moguls.js`. `tools/moguls.js` runs it over the mountain and writes `data/moguls.png`; run it again after changing runs, lifts, the park or the crowd.
- `sound.js`: wind, skis, landings and lift, made in the browser from the sim's numbers. Loudness and tone are chosen by ear.
- `land.js`: 16-bit height PNG reader (browser and Node), tree lookup, smooth curve through coarse height points (`coarse`). `people.js`: jointed bodies.
- `cover.js` (`Cover`): likely snow at each spot from height, sun, wind, trees and grooming, as shares of ice, slush and powder on an 8 m grid. Needs a `Land` and `Skier.SNOW`. Laws: sun position and angle. Measured: 6.5 C per 1,000 m. The rest is estimate or fit. Test: `tests/cover.js`.
- `tricks.js` (`Tricks`): trick keys. Guesses the time in the air by free fall over the real ground ahead, sets the takeoff momentum within `Skier` limits, folds the body in the air to finish on time. Needs a `Skier`. Law: angular momentum. Fit: how hard a skier can throw, and the timing skill. Limits: one body with two moments of inertia, spin and flip separate (no tilted axis). Test: `tests/tricks.js`.
  In the air: `throwIn(kind, skier)`. In Real life it counts only up to 0.4 s after the takeoff, as part of that push. If the legs have not sprung yet they do then (1.6 m/s). In Easy it is a game helper: later too, flips up to 3.2 times and spins 1.6 times as hard.
- `builder.js` (`Builder`): your own jumps and rails on any slope of 6 to 62 %. `plan(land, {k, x, z, dir})` fits an even bed to the ground and solves the landing for that slope (`Park.jump`), or says why not; `add` and `remove` change the ground and put it back exactly. Test: `tests/builder.js`. Limits: at most 4 m of snow moved, no two pieces within 8 m, inside the 2 m ground only. Page part: `build.js`.
- `park.js` plans: `new Park(land)` builds The Sticks (real place, parts and wooden rail; all sizes ESTIMATES), `new Park(land, 'practice', {X0, Z0, DIR})` the made-up practice park, `'none'` an empty one to build in.
- `blank.js`: the blank place, a small ground of its own that stands in for the mountain (`SIM.land`) while you build. `build.js` keeps the design as places from its middle and plans every piece again with `Builder.plan` where you put it.
- `day.js`: the real day. `read(answer, day, hour)` turns an Open-Meteo answer into plain numbers (missing stays missing), `airAt`, `falls` (rain or snow by height). `Cover.real(day)` makes the snow from it. `tools/day.py` saves days from NOAA's open HRRR data into `data/days.json`. Test: `tests/day.js`. Limits: model squares of 3 km, one sky for the mountain. Open-Meteo is free for non-commercial use only and must be credited.
- `night.js`: a first try at night skiing. To take it out, delete the file and its line in `index.html`. Laws: inverse square and angle of the light, moonlight has sunlight's colors. Measured: full moon 0.25 lux (0.05 to 0.3, Wikipedia, Lux). Estimate: 20 lux under the lamps, 400 lumen headlamp, 10 m poles, all places made up. Simple: moonlight is drawn 4 times too bright, lamps cast no shadows, the stars are not the real sky.
- `look.js`: clothes, hat, goggles, skis, skin. Drawing only.

- `help.js`: pause (P), the list of controls and the big trick name. `Tricks.called(skier.done, grab)` names what the body did.
- After a turn (V3.1): `skier.js` RISE and SQUARE. Before, letting go in mid-turn could leave the balance rule stuck, so the skis swung out and whipped back. Law behind it: an inverted pendulum stands up only when its foot goes further than it leans. The four numbers are a fit. Test: "settle after every turn" in `tests/ski.js`.

- Look ahead (V3.1): `skier.js` `twin()` copies the skier, `ahead(seconds, change)` skis on with the same laws and says why it ends in a fall, or ''. The warnings use it (1.2 s, 2.2 s near a park's end). `Tricks.choose` uses the same idea: it flies the jump in the head and throws the biggest trick asked for that lands. Limits: it knows the ground, trees and rails, not other people. Test: `tests/preset.js`, `tests/slip.js`.
- Side-slip (V3.1, `input.slip`): laws are gravity, friction up to what the edges hold, and the balance of a leaning body. The pace (1.5 m/s) and how firmly it is held (GAIN) are choices.
- Falls (V3.1): `Park.solid(x, y, z, r)` gives rails and boxes as solid blocks, so a fallen body is never shoved out of one. Test: `tests/falls.js`.

- Park (V3.2): `Park.jump` takes `raise` (the landing stands higher and rolls out) and `hip` (it slopes to the side); `Park.quarter` is a wall across the way you go, two arcs up to 87.5 degrees. All of them are in `Builder.KINDS` (mega, hip, quarter). `field.js` (`Field.ground('practice')`) is the snowfield with the long practice park: a steep start 40 m up, three lines, rails, halfpipe, a second steep start, mega, hip and quarter. Laws: gravity, friction and drag give the speed, landings follow Hubbard's equation. Sizes: a park jump goes up to about 100 ft (Wikipedia, Terrain park), quarter pipes of 18 ft stood at Mt. Hood Meadows (saminfo.com); angles and radii are ESTIMATES, none published. Limits: the hip's side slope has no equal-fall design of its own. Test: `tests/pieces.js`.
- Rails (V3.2): you may land on one at any angle, `input.half = 1` or `-1` turns the feet around on it, and leaving it sideways the feet turn on. Law: nothing steers on steel. Simple: you are guided along the middle. Test: `tests/rails.js`.

## Build menu (V3.1)
`tools.js` is the menu, the mouse and the circle on the ground; each tool is an entry in `F.box`. `move.js` moves lifts, `hang.js` is the worker that hangs the new rope.
`chairs.js`: `Baker.near(land, options, a, b, end)` finds the nearest line that can be built, `Baker.moved()` gives the options for it, `new FixedLift(options)` hangs the rope. Test: `node tests/move.js` (about 90 s).
- Laws: the rope (rope.js), free fall, the whip after a drop.
- Design rules: tower places and heights, rope size, motor, at most 41 degrees of bend at a tower and 45 degrees into a station.
- Simple: a lift in the air is stiff and stands still, no air drag, towers never break.

### Land (`earth.js`, page part `shape.js`)
`new Earth(land)`: `begin()`, then `lift/build/dig(x, z, radius, meters)` or `drop(x, z, radius, m3)`, `settle()` each frame until false, `end()` gives an undo step; `save()/restore()`, `reset()`. Test: `node tests/earth.js`.
- Laws: land is kept, to the cubic meter; what you let go falls at 9.81 m/s2.
- Measured: piled snow stands at up to 38 degrees (Wikipedia, Angle of repose, from Telluride Magazine). Ground that was steeper when you came may stay so.
- Simple: one material, slides without momentum (no avalanches), trees ride along, 3 m of snow over the earth is chosen, at most 150 m down and 250 m up. Moguls ride along. The park, buildings and the map's edge keep their shape.

### Water (`pool.js`, worker `wet.js`, solver `lib/water.js`)
`lib/water.js` is an unchanged copy of `engine/water.js` from the land and water engine. `new Pool({n, cell, x0, z0, z})`: `pour`, `take`, `rain(mm/h)`, `ground`, `open` (move the window), `run(seconds, ms)`.
- Laws: shallow water equations, water is kept. Skier in water: drag with 1000 kg/m3.
- Fit: Manning 0.035 for stream beds (USGS WSP 2339). Estimate: a skier's legs are 0.3 m wide together.
- Simple: a window of 960 m (640 m on phones) of 4 m squares; what leaves it is gone. No splashes, nothing soaks in, freezes or melts snow. Water is not remembered after a reload.
- Endless worlds (V3.3): `Field.endless('pipes' | 'jumps', seed)` is a ground without an end. `land.grow(s)` makes jumps and trees up to 950 m past s, always the same for the same seed; the hill itself is a formula. `endless.js` only draws it, in stretches of 60 m. `Park.middle(q)` gives the line a rider steers back to after a picked trick. Calm air. Test: `node tests/endless.js [km] [jumps]`. Limits: tested to 3 km a ride; at very long distances (about 100 km) the picture would start to shake because graphics numbers are rounded.
- Halfpipe takeoff (V3.3): `Skier.flight(v, [radius, end angle])` is the time in the air from a curved wall down to 0.55 m inside its edge (law; the 0.55 m is a FIT). The push off the wall that gets you there is at most 1 m/s and allows for the wind. Strong wind (8 m/s) can still end in a fall.
- Loose ski (V3.4): `new Wipe(world, {x, y, z, m}, v, w, {kg, len, waist, mu})`, `wipe.js`, one stiff ski that slides and tumbles over any ground (law: Newton and Euler, friction, energy only down; estimate: friction 0.9 with the ski brake; fit: the snow's spring). Test: `node tests/wipe.js` (sliding distance against v^2 / 2 mu g: 10.20 and 10.19 m). Limits: does not bend, meets no other body.
- Kinds of skis (V3.4): `Skier.KITS`, set `skier.kit`; `Tricks.load(skier)` adds the skis' share to the spin. Measured sizes, weights and radii, sources in `skier.js`. Test: `node tests/skis.js`. No measured bending stiffness found for these models.
- Replay (V3.4): `replay.js` keeps 25 s of drawn poses and plays them back with an orbit camera that stays out of the ground and buildings. No physics. Flying snow is not kept.
- Cliffs (V3.4): `F.CLIFFS` in `play.js`, found in the lidar ground. Test: `node tests/cliffs.js [all]`: 28 of 30 rides landed in powder, 20 of 30 on packed snow.
