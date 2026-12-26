# Light simulator V1

`index.html` is the page. `light-engine.js` is the physics, with no page code in it, so other simulations can load it alone.

## Using the engine elsewhere

```js
const E = LightEngine;
const air = E.makeAtmosphere({ planet: "earth", air: 1, haze: 0.1, ozone: 300 });   // slow part, once per kind of air
const map = E.skyMap(air, sunHeight);                                               // once per Sun height, radians
E.toXYZ(map.direct)                                   // sunlight on a surface facing the Sun, with its color
E.toXYZ(map.sky)                                      // light from the whole sky on level ground
E.radiance(air, { h: 1500, dir, sun, len: 20000 }, o) // haze between you and a mountain 20 km away; the mountain's own light gets through as o.S
E.sunTransmittance(air, height, sineOfSunHeight)      // sunlight reaching a height above sea level
```

- Directions are unit vectors with y up. Values are ratios to sunlight above the air at the 16 wavelengths in `E.NODES`.
- `E.toXYZ` turns them into color. Y times 683 is lux or cd/m². Off Earth, multiply by `map.sunlight`.
- To pass your own store for `o`, use the object that `E.newPath()` returns.
- To draw a sky in WebGL 2, put `E.GLSL` in your shader and call `leSkyAt`. `sky-view.js` shows how, and `worker.js` keeps the sums off the page.
- Water for the ocean: `E.index("water", nm)` and `E.fresnel(n1, n2, cosine)`. Light absorbed inside water is not in V1.

## Tests

- `node --test tests/*.test.js` checks the physics, in a few seconds.
- `node tests/browser.js` checks the page and that the graphics card draws what the engine says. It needs Playwright.
- `node tests/make-reference.js` redoes the slow Monte Carlo sky in `tests/reference.json`, in about half a minute.
