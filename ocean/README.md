# Clear ocean V1

A real piece of sea (Kealakekua Bay, Hawaii, and 100 by 100 km round it) that can go from real sea water to perfectly clear, seen from a swimming drone.
Open `index.html` through any web server. Tests: `node ocean/tests/test.js`, or with words from a title to run only some of them. `node ocean/tests/test-page.js` opens the page itself, and checks that a broken or missing file is reported: run it before every update of the page.

## Files other sims can use

None of these know about the page. All run in Node and in the browser, except `view.js`, which needs three.js.

| File | What it gives | Test | Limits |
|---|---|---|---|
| `water-light.js` | Water's absorption and scattering at 16 wavelengths, daylight at a depth, light along a path, Snell, Fresnel, the seeming place of things across a surface | 1 to 4 | Open sea water only: no mud, no river color. Depth and color only, same water everywhere |
| `sea-waves.js` | A moving sea from wind and swell: height, slope, surface tension, any depth | 5 to 8 | No breaking, no foam. One depth for all waves. Repeats every 512 m |
| `seafloor.js` | Height at any point from nested height maps, and a 16-bit PNG reader | 9 | A height map: no caves or overhangs |
| `sea-life.js` | 34 animals and corals with sizes, depths, counts and sources, placed by chance | 10, 11 | Counts are averages. How animals move is made up |
| `shapes.js` | Meshes for them, 3 levels of detail | looked at only | Drawn by hand |
| `swim-drone.js` | A camera, and a BlueROV2 Heavy with drag, lift and carried water | 12 | Stays level. No currents, no waves pushing it |
| `view.js` | The picture | looked at only | Has been run only on a software renderer |

Another seafloor plugs in with `new Seafloor([{ n, cell, x, z, h }])`: `n` by `n` heights in meters, `cell` meters apart, first one at `x` (east), `z` (south).

## Solved, fitted, simplified

- **Solved from laws:** bending and mirroring at the surface; light lost along each path; wave speed; how rays bunch on a flat bottom; the drone's motion.
- **Measured:** seafloor and land (NOAA CUDEM 2021; the southwest corner of the wide map, 5.4% of it, is from ETOPO1); absorption by pure water; sunlight; animal counts.
- **Fits:** light taken by tiny plants; fading of daylight; the water's own glow; how big the wind makes each wave; the drone's drag.
- **Simplified:** see "How real is it?" on the page.
- **Changed on purpose:** perfectly clear water. It can't exist.

## Checked against the papers

- **Pope and Fry 1997:** all 140 values equal the table at omlc.org (test 1 reads it from `tests/pope-fry-1997.txt`).
- **Morel and Maritorena 2001:** all 65 rows of Table 2 from 380 to 700 nm, and equations 12 to 14.
- **Elfouhaily et al. 1997:** equations 2, 3, 30 to 34, 40, 41, 44, 57 and 59. One difference, on purpose: the short-wave part is also multiplied by L_PM and J_p. As printed (equation 41) it puts endless height into the longest waves.
- **Tessendorf's course notes:** wave sum, wave speed and the sideways motion.
- **Not opened:** Morel 1974 (scattering by sea water), Gordon 1989 and 1988, Duntley 1963, Cox and Munk 1954, Bruneton 2010. Those numbers are from memory or from search excerpts.

## Solvers from the solver map

- **75** light engine: copied unchanged to `lib/light-engine.js`. It includes what was needed of 64 (sky) and 38 (sunlight color).
- **Drone engine** from `drone/`: copied unchanged to `lib/drone-engine.js`, for places, looking and trips. Its physics is for air, so water has its own.
- **62, 67, 63** terrain and coordinates: not used. Three nested height maps on a flat map with the Earth's drop were simpler, and 63 is centered on Mount Baker.
- **28** flowing water: not used, it doesn't make surface waves. **97** light through plants: not used, there is no kelp in Hawaii.
- **Not found in the folder:** surface waves, light in sea water, a seafloor reader, anything alive.
