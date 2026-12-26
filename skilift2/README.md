# Ski lift V2

The Mt. Baker ski area on its real lidar ground: Chairs 1 to 8, the mapped runs, trees, skiers. Private page, separate from `skilift/` (V1). What is measured, solved, fitted, estimated and simplified is listed on the page under About.

- `rope.js`, `lift.js`, `sky.js`, `lib/drone-engine.js`: copies from V1.
- `chairs.js`: `FixedLift`, a real fixed-grip lift on `RopeLoop`; "live" (rope solved) or "light" (chairs run along the settled shape). `plans(land, rest)` holds the facts and estimates per lift.
- `land.js`: ground, slopes, runs, trees. `crowd.js`: skiers on the runs. `people.js`: jointed bodies. `world.js`: drawing. `app.js`: camera, controls, panels.
- `data/`: made by `tools/make_data.py` (needs the raw downloads) and `tools/make_rest.js` (run again after changing a rope, tower or the ground).
- Test: `node tests/test.js`.
