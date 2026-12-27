# Ski lift V2.3

The Mt. Baker ski area on its real lidar ground: Chairs 1 to 8, the mapped runs, trees, skiers. What is measured, solved, fitted, estimated and simplified is listed on the page under About.

- `rope.js`, `lift.js`, `sky.js`, `lib/drone-engine.js`: shared with the first ski lift sim (V1).
- `chairs.js`: `FixedLift`, a real fixed-grip lift on `RopeLoop`; "live" (rope solved) or "light" (chairs run along the settled shape). `plans(land, rest)` holds the facts and estimates per lift.
- `land.js`: ground, slopes, runs, trees. `crowd.js`: skiers on the runs. `people.js`: jointed bodies. `world.js`: drawing. `app.js`: camera, controls, panels.
- `skier.js`: one skier, solved (no drawing). `play.js`: skiing on the page: keys, buttons, camera, falls, tracks, spray.
- `data/`: made by `tools/make_data.py` (needs the raw downloads) and `tools/make_rest.js` (run again after changing a rope, tower or the ground).
- Tests: `node tests/test.js` (area, lifts, crowd), `node tests/ski.js` (skier, snowboard), `node tests/wild.js` (moguls, stumps, Mt. Shuksan).

## Reusable

- `rope.js` (`RopeLoop`): moving rope loop on towers. Test: `node tests/test.js ropes`. Limits: no sideways wind, no rope bending stiffness.
- `chairs.js` (`FixedLift`): any fixed-grip chairlift from its ends, towers and ground. Limits: straight lines, no detachable grips.
- `skier.js` (`Skier`): needs only `ground(x, z)` and an optional `hit(x, y, z, r)`. `skier.board = 1` rides a snowboard; `skier.easy = true` is a game helper. Limits: one ski, no fore-and-aft balance; steering, leg and balance numbers are fitted. `Skier.SNOW` holds four kinds of snow (`skier.snow = Skier.SNOW.powder`); edge grip on ice, slush and powder is an estimate. Tests: `tests/ski.js`, `tests/jumps.js`, `tests/snow.js`.
- `park.js` (`Park`): jump landings with the same small fall at every speed (Hubbard's equation, no air drag), rails, and a halfpipe with exact walls. `touch(x, y, z)` gives the nearest snow, its normal and the gap. Test: `tests/park.js`. Each jump is built for the speed a coasting skier has there. Limits: one fixed site; halfpipe walls are the same along their length.
- `weather.js`: wind, fog, snowfall, temperature, snow that wears (4 m cells). Page only, except the wind drag in `skier.js` (`skier.breeze = [east, 0, south]` in m/s, `skier.rho`), tested in `tests/ski.js`.
- `crowd.js` (`Crowd.watch`): closest-approach avoidance; the one uphill yields. Test: `tests/crowd.js`. Limits: they follow run lines and shift sideways only.
- `sound.js`: wind, skis, landings and lift, made in the browser from the sim's numbers. Loudness and tone are chosen by ear.
- `land.js`: 16-bit height PNG reader (browser and Node), tree lookup, smooth curve through coarse height points (`coarse`). `people.js`: jointed bodies.
