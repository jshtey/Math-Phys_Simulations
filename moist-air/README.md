# Moist air engine V2 (3D)

Wind, clouds, fog, rain, ice clouds and snow over any height map, with sunlight and a ground that warms by day and cools at night. The 2D slice still works: `ny: 1`. V1, the 2D engine (`moist-air.js`, `README-2d.md`), is needed for its starting-air helpers.

| File | What it is |
| --- | --- |
| `air3d.js` | The engine. No page code. Node or a Web Worker |
| `air3d.c`, `build.sh` | The inner loops, and how to compile them (clang and wasm-ld) |
| `air3d-wasm.js` | Compiled, 32-bit numbers: for pages |
| `air3d-wasm-long.js` | Compiled, 64-bit numbers (`long: true`): for checks |
| `scenes.js` | Five starting days. Chosen, not measured |
| `test.js`, `test-ref.json` | 15 known-answer checks: `node test.js`, about 4 minutes |
| `moist-air.js`, `test-2d.js`, `README-2d.md` | V1: the engine in a 2D slice, its 16 tests and its notes |
| `index.html`, `app.js`, `view.js`, `worker.js`, `land-a.json`, `land-b.json` | The page |

The page flies the shared drone engine, `drone-engine.js`, copied unchanged from commit 9635910. It is only a camera: the air does not feel it.

## Use

```js
const land = Air3D.landFor(source, { x, y, nx: 64, ny: 64, dx: 500, rim: 5000 });  // source: { nx, ny, cell, ground } or anything with heightAt(x, y)
const a = new Air3D({ nx: 64, ny: 64, nz: 40, dx: 500, dz: Air3D.layers(40, 90, 13000), ground: land.ground,
  air: MoistAir.standardAir({ T: 280, RH: 0.9 }), wind: z => [10, 0], day: { lat: 47, date: 45, hour: 9 }, sponge: { side: 4000, top: 3500, time: 150 } });
a.run(3600); a.field('ql'); a.map('snow'); a.map('pack'); a.at(16000, 16000, 2000); a.budget();
```

x points east, y south, z up. The laws, fits and choices, with their sources, are listed at the top of `air3d.js`.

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
