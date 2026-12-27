# Moist air engine V2 (3D)

Wind, clouds, fog, rain, ice clouds and snow over any height map, with sunlight and a ground that warms by day and cools at night. The 2D slice still works: `ny: 1`. V1, the 2D engine (`moist-air.js`, `README-2d.md`), is needed for its starting-air helpers.

| File | What it is |
| --- | --- |
| `air3d.js` | The engine. No page code. Node or a Web Worker |
| `air3d.c`, `build.sh` | The inner loops, and how to compile them (clang and wasm-ld) |
| `air3d-wasm.js` | Compiled, 32-bit numbers: for pages |
| `air3d-wasm-long.js` | Compiled, 64-bit numbers (`long: true`): for checks |
| `scenes.js` | Five starting days. Chosen, not measured |
| `test.js`, `test-ref.json` | 19 known-answer checks: `node test.js`, about 4 minutes |
| `moist-air.js`, `test-2d.js`, `README-2d.md` | V1: the engine in a 2D slice, its 16 tests and its notes |
| `cut.js` | Reads the solved air along any line (solves nothing), and places a 2D slice under a line |
| `index.html`, `app.js`, `view.js`, `section.js`, `worker.js`, `land-a.json`, `land-b.json` | The page |

The page flies the shared drone engine, `drone-engine.js`, copied unchanged from commit 9635910. It is only a camera: the air does not feel it.

## Use

```js
const land = Air3D.landFor(source, { x, y, nx: 64, ny: 64, dx: 500, rim: 5000 });  // source: { nx, ny, cell, ground } or anything with heightAt(x, y)
const a = new Air3D({ nx: 64, ny: 64, nz: 40, dx: 500, dz: Air3D.layers(40, 90, 13000), ground: land.ground,
  air: MoistAir.standardAir({ T: 280, RH: 0.9 }), wind: z => [10, 0], day: { lat: 47, date: 45, hour: 9 }, sponge: { side: 4000, top: 3500, time: 150 } });
a.run(3600); a.field('ql'); a.map('snow'); a.map('pack'); a.at(16000, 16000, 2000); a.budget();
```

x points east, y south, z up. The laws, fits and choices, with their sources, are listed at the top of `air3d.js`.

## Cross sections and 2D

`CUT.cut(a, [ax, ay, bx, by], n)` gives warmth, humidity, cloud, ice, rain, snow and the wind along, up and through the line, at n places and every layer. Meters from the middle of the box, x east, y south.

The page's 2D option is the same engine with `ny: 1` on the ground under the line, turned to the line's direction (`day.turn` turns the Sun with it). It is not V1: the laws and fits are those of the 3D air. Wind across the line is left out. Flat land is added past both ends, 0.375 of the width of the box. Rain depends on that length (wave day, most rain in 3 h: 4.7, 8.1 and 11.7 mm for 5, 12 and 30 km); cloud cover hardly does.

## Fixed: near-ground lists in 3D

Until this version the lists of cell sides near the ground were partly empty in 3D, because the engine's memory grew while they were being stored. Air behind steep steps was carried wrongly, by up to 52% of the strongest rise over a 1000 m ridge. 2D slices were right. Check 18 guards it. The hill of check 10 is now within 6.3% of theory (it was 8.2%).

## Speed

On one core of the cloud machine it was built on, with everything on: 48 x 48 x 32 cells take 50 to 150 ms a step, and a step is 5 to 20 s of weather, so 1.5 to 5 minutes of weather pass in a second. 64 x 64 x 40 is about 2.2 times slower. Not measured on a real laptop or phone.

## Limits

- Cells of 300 to 700 m: fog in valleys needs 300 m or finer; single clouds are a few cells wide.
- Left out: Earth's spin, hail, rays between slopes, cloud shade along the Sun's slant, soil water, fog drops settling, snow as a blanket.
- The WRF comparison uses WRF's program text turned into Python line by line, not a run of WRF itself.
- Melting snow also evaporates here, as in WSM6; WRF's WSM5 file leaves that out.
- The sides repeat. The strip near them is a sponge, not weather.

## V1's low storm rain

V1's test storm (`node test-2d.js`) rained less than the published range at 6000 and 9000 s. Cause: V1 stirs water and its latent heat between cells at 200 m2/s, and the published equations of that test do not stir water. Without that stirring V1 gives 29, 64 and 65 mm at 3000, 6000 and 9000 s, against the published 20-55, 63-104 and 62-172. V1 is left as it was.
