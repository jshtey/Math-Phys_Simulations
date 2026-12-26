# Light simulator V2: sunlight through a cloud

Open `index.html` through a web server (the worker needs one). No build step.

| File | What it is | Reuse |
|---|---|---|
| `light-engine.js` | V1's engine, unchanged: Sun, air, sky, haze, Mie, color | yes |
| `cloud-light.js` | droplets, cloud grids, single light paths, flat-cloud solver, color scale, shader code (`GLSL`) | yes, needs only `light-engine.js` |
| `cloud-view.js` | draws any cloud grid by following light paths on the graphics card | yes, needs the two above |
| `cloud-data.js` | the moist air engine's cloud, minute by minute | made by `make-cloud-data.js` |
| `moist-air.js` | the moist air engine, unchanged | only used by `make-cloud-data.js` |
| `worker.js`, `app.js`, `flat-view.js`, `index.html`, `style.css` | the page | |

Another simulation's cloud: `CloudLight.makeField({ nx, ny, nz, d, y0, water, unit })` with cloud water as bytes, `unit` kg/m³ per step, then `view.setField(field)`.
Droplet radius is not in the cloud engine. It is chosen: 10 µm.

Checks:

    node --test tests/*.test.js
    node tests/browser.js physics
    node tests/browser.js laptop
    node tests/browser.js phone
