# Ski lift V3.1

The Mt. Baker ski area on its real lidar ground: Chairs 1 to 8, the mapped runs, trees, skiers. What is measured, solved, fitted, estimated and simplified is listed on the page under About.

- `rope.js`, `lift.js`, `sky.js`, `lib/drone-engine.js`: shared with the first ski lift sim (V1).
- `chairs.js`: `FixedLift`, a real fixed-grip lift on `RopeLoop`; "live" (rope solved) or "light" (chairs run along the settled shape). `plans(land, rest)` holds the facts and estimates per lift.
- `land.js`: ground, slopes, runs, trees. `crowd.js`: skiers on the runs. `people.js`: jointed bodies. `world.js`: drawing. `app.js`: camera, controls, panels.
- `skier.js`: one skier, solved (no drawing). `play.js`: skiing on the page: keys, buttons, camera, falls, tracks, spray.
- `data/`: made by `tools/make_data.py` (needs the raw downloads) and `tools/make_rest.js` (run again after changing a rope, tower or the ground).
- Tests: `node tests/test.js` (area, lifts, crowd), `node tests/ski.js` (skier, snowboard), `node tests/wild.js` (moguls, stumps, Mt. Shuksan), `node tests/builder.js` (own jumps), `node tests/climb.js` (climbing, letting go of a turn), `node tests/cover.js` (which snow lies where).

## Reusable

- `rope.js` (`RopeLoop`): moving rope loop on towers. Test: `node tests/test.js ropes`. Limits: no sideways wind, no rope bending stiffness.
- `chairs.js` (`FixedLift`): any fixed-grip chairlift from its ends, towers and ground. Limits: straight lines, no detachable grips.
- `skier.js` (`Skier`): needs only `ground(x, z)` and an optional `hit(x, y, z, r)`. `skier.board = 1` rides a snowboard; `skier.easy = 1` gives perfect gear and quicker legs (on a snowboard it is still a game helper). `input.hold = 1` keeps the direction when no turn is held; `input.climb = 1` walks uphill (herringbone, then sidesteps). Over bumps the legs follow a parabola fitted to the ground a third of a second each way (`path3`), a FIT for skill. Limits: one ski, no fore-and-aft balance; steering, leg and balance numbers are fitted. `Skier.SNOW` holds four kinds of snow (`skier.snow = Skier.SNOW.powder`); edge grip on ice, slush and powder is an estimate. Tests: `tests/ski.js`, `tests/jumps.js`, `tests/snow.js`.
- `park.js` (`Park`): jump landings with the same small fall at every speed (Hubbard's equation, no air drag), rails, and a halfpipe with exact walls. `touch(x, y, z)` gives the nearest snow, its normal and the gap. Test: `tests/park.js`. Each jump is built for the speed a coasting skier has there. Limits: one fixed site; halfpipe walls are the same along their length.
- `weather.js`: wind, fog, snowfall, temperature, snow that wears (4 m cells). Page only, except the wind drag in `skier.js` (`skier.breeze = [east, 0, south]` in m/s, `skier.rho`), tested in `tests/ski.js`.
- `crowd.js` (`Crowd.watch`): closest-approach avoidance; the one uphill yields. Test: `tests/crowd.js`. Limits: they follow run lines and shift sideways only.
- `sound.js`: wind, skis, landings and lift, made in the browser from the sim's numbers. Loudness and tone are chosen by ear.
- `land.js`: 16-bit height PNG reader (browser and Node), tree lookup, smooth curve through coarse height points (`coarse`). `people.js`: jointed bodies.
- `cover.js` (`Cover`): likely snow at each spot from height, sun, wind, trees and grooming, as shares of ice, slush and powder on an 8 m grid. Needs a `Land` and `Skier.SNOW`. Laws: sun position and angle. Measured: 6.5 C per 1,000 m. The rest is estimate or fit. Test: `tests/cover.js`.
- `tricks.js` (`Tricks`): trick keys. Guesses the time in the air by free fall over the real ground ahead, sets the takeoff momentum within `Skier` limits, folds the body in the air to finish on time. Needs a `Skier`. Law: angular momentum. Fit: how hard a skier can throw, and the timing skill. Limits: one body with two moments of inertia, spin and flip separate (no tilted axis). Test: `tests/tricks.js`.
  In the air: `throwIn(kind, skier)`. In Real life it counts only up to 0.4 s after the takeoff, as part of that push. If the legs have not sprung yet they do then (1.6 m/s). In Easy it is a game helper: later too, flips up to 3.2 times and spins 1.6 times as hard.
- `builder.js` (`Builder`): your own jumps and rails on any slope of 6 to 62 %. `plan(land, {k, x, z, dir})` fits an even bed to the ground and solves the landing for that slope (`Park.jump`), or says why not; `add` and `remove` change the ground and put it back exactly. Test: `tests/builder.js`. Limits: at most 4 m of snow moved, no two pieces within 8 m, inside the 2 m ground only. Page part: `build.js`.
- `night.js`: a first try at night skiing. To take it out, delete the file and its line in `index.html`. Laws: inverse square and angle of the light, moonlight has sunlight's colors. Measured: full moon 0.25 lux (0.05 to 0.3, Wikipedia, Lux). Estimate: 20 lux under the lamps, 400 lumen headlamp, 10 m poles, all places made up. Simple: moonlight is drawn 4 times too bright, lamps cast no shadows, the stars are not the real sky.
- `look.js`: clothes, hat, goggles, skis, skin. Drawing only.

## Build menu (V3.1)
`tools.js` is the menu, the mouse and the circle on the ground; each tool is an entry in `F.box`. `move.js` moves lifts, `hang.js` is the worker that hangs the new rope.
`chairs.js`: `Baker.near(land, options, a, b, end)` finds the nearest line that can be built, `Baker.moved()` gives the options for it, `new FixedLift(options)` hangs the rope. Test: `node tests/move.js` (about 90 s).
- Laws: the rope (rope.js), free fall, the whip after a drop.
- Design rules: tower places and heights, rope size, motor, at most 41 degrees of bend at a tower and 45 degrees into a station.
- Simple: a lift in the air is stiff and stands still, no air drag, towers never break.
