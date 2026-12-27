# Moist air engine V1

Wind, temperature, pressure, vapor, cloud water and rain in a vertical slice over ground of any shape. `moist-air.js` is the engine: one file, no page code, no libraries. It runs in a page, a worker and Node.

```js
const MoistAir = require('./moist-air.js');              // in a page: <script src>, in a worker: importScripts
const a = new MoistAir({
  nx: 192, nz: 80, dx: 625, dz: 200,                     // cells and their size in m; nx a multiple of 8, best with many 2s
  ground: x => 1500 / (1 + ((x - 52000) / 6000) ** 2),   // heights in m (0 or more), or an array of nx heights
  air: MoistAir.standardAir({ T: 288.15, RH: 0.8 }),     // or steadyN, evenT, or your own (z, p, thermo) => ({ T, q })
  wind: 12,                                              // m/s, or z => m/s
  sponge: { side: 15000, top: 5000, time: 100 }          // edges that let waves out; leave it out for a box that wraps round at the sides
  rain: true                                             // off unless asked for; { over: 0.0005 } and so on changes one of the fits
});
a.run(3600);
a.fields();        // T, p, qv, ql, qr, u, w, B at cell centers; cell (i, k) is at i * (nz + 1) + k
a.at(60000, 2500); // one point
a.budget();        // where every kilogram and joule went
a.rainfall();      // rain on the ground, mm in each column; a.rainRate() is mm per hour now
a.cloudBase(); a.save(); MoistAir.load(saved);
const s = MoistAir.slice(savedMountain, { from: [0, 32000], to: [64000, 32000] });   // a cut through a "mountain-terrain" file: { ground, width, low }
```

`node test-2d.js` runs all 16 tests, `node test-2d.js 4` one of them. The page now shows V2 (`README.md`), which uses this engine for its starting air.

## Why not the gas solver (30)

It was measured first. A frictionless swirl should keep all its energy. In solver 30, after one trip across 32 cells, it kept 95% at Mach 0.3 but 65% at Mach 0.03 (about 10 m/s), and that took 2,438 steps, because sound sets the step. Slow wind is what this engine is for. So sound is left out (anelastic flow), and the step follows the wind. The pressure then comes from Poisson's equation. Solver 31's method, multigrid, was the right idea, but its code is for gravity in a cube of equal cells, so it was written anew with walls, thinning air and whole columns solved at once.

## Rain

The scheme is **Kessler (1969)** in the form of Klemp and Wilhelmson (1978). Its four rules are fits to measured drops:

| What | Fit |
|---|---|
| Cloud turns into rain | 0.001 per s of the cloud over 1 g/kg |
| Rain collects cloud | 2.2 qc qr^0.875 per s |
| Rain falls | 36.34 (0.001 rho qr)^0.1364 sqrt(rho at sea level / rho) m/s |
| Rain evaporates | (1.6 + 124.9 x^0.2046) x^0.525 / (5.4e5 + 2.55e6 / (p qs)) (1 - qv/qs) / (0.001 rho) per s, x = 0.001 rho qr, p in hPa |

The papers could not be opened. The numbers come from NCAR's own copy of the scheme, `schemes/kessler/kessler.F90` in the public repository ESCOMP/atmospheric_physics, which names the equation in the paper behind each one. One of them is in doubt: NCAR has the power 0.1364 for the fall speed, and arXiv:2207.02190 prints 0.1346. NCAR's is used. The other changes the squall line's rain from 55 to 58 mm.

Everything else about rain follows from the laws already in the engine. Water only changes form, so evaporating rain cools the air by itself. Rain weighs on the air. Falling drops carry their water and warmth down, and the height they lose becomes heat. Two choices were made here: rain has the temperature of the air around it, and where rain falls out, dry air takes its place, because the engine keeps the density of the air fixed.

With rain off, the numbers are the same to the last digit as before rain was added.

**Rough:**

- The squall line gives less rain than the published runs: 55 mm at the wettest spot after 9000 s, against 62 to 172 mm (and 85 mm for the published run with the same 250 m cells). Its first rain comes at 1740 s (published: about 1200 s in one paper, after 1500 s in the other). Cells of 125 m give 51 mm, so cell size is not the reason, and the reason has not been found. The published runs also disagree with each other by more than a factor of two.
- Rain on a mountain depends on the cells more than cloud does: with cells of 2000, 1000, 500 and 250 m, 52, 43, 36 and 33 tons per meter of ridge fell in 3 hours. The page's cells are 375 to 940 m, so expect it to show too much rain by some 10 to 30%. (The 250 m run takes minutes and is not in test 16.)

## What is solved, fit and simplified

**Solved from laws:** Newton's second law and mass conservation (anelastic), the first law of thermodynamics with heat of condensation, Clausius-Clapeyron, ideal gases, water conservation. Cloud appears exactly at saturation.

**Measured or fit:** the four rules of the rain scheme (above); the constants of air and water (Bryan and Fritsch 2002, as listed in arXiv:1311.4265); the standard atmosphere's 6.5 C per km; how humidity falls with height (Weisman and Klemp 1982). The cases on the page choose their own lapse rate, 4.5 to 6.5 C per km, and say so.

**Simplified:** two dimensions; one fall speed for all the rain in a cell; no ice, snow, sunlight, Earth's spin, or heat, water and friction from the ground; no model of swirls smaller than a cell (the upwinding smooths them, and their energy is counted as lost, not turned to heat); air at the sides and top is drawn back to the background.

## Where it stops being valid

- **Wind:** up to about 100 m/s (Mach 0.3). Faster air squashes, which is left out.
- **Heights:** tested to 30 km. The warmth may not stray far from the background: tested to 15 C.
- **Cells:** with 5 cells across its half width, the wind over a mountain was 15% off, with 10 cells 6%, with 20 cells 2% (test 7). Cloud base came out 20 to 80 m high with cells 100 m high. Under about 100 m, real air has 3D swirls this does not have.
- **Slopes:** tested to 45 degrees and one cliff. Wind along steep ground is rough: the ground is slippery, and cells cut by it are only first-order accurate.
- **Cloud towers:** in 2D they are rolls, not towers. The wind over the lee of a high, steep mountain can pass 100 m/s at the ends of the page's sliders, which is outside the limit above.

## Sources that could not be opened

Pauluis (2008), Bryan and Fritsch (2002), Straka et al. (1993), Romps (2017), Smith and Barstad (2004), Weisman and Klemp (1982) and the numerics papers are behind sites this session could not reach. Their benchmark numbers come from open papers that quote them: arXiv:1409.2861 (moist bubble), arXiv:2110.00853 and 2404.19559 (cold bubble), arXiv:2412.04395 (cold bubble with and without sound), arXiv:2004.05784 (mountain waves). Pauluis's equations were derived again here from the first law, and the energy ledger tests them. Romps's formula and Weisman and Klemp's profile were written from memory. A direct search checks the first; nothing here checks the second.

## Against solver 24 (mountain rain)

Over a 600 m ridge in nearly saturated air, the engine carries 23 kg/s of cloud water over each meter of crest, and Smith and Barstad's formula with solver 24's numbers gives 46. The formula condenses more for each meter of lift: 3.3e-6 kg per m3 near the ground, where the heat laws here give about 2.1e-6. The rest of the gap has not been explained. Solver 24 is meant for average rain, so this is a comparison and not a test.

## Mistakes found on the way

- Rain on the ground changed by 7% with the time step. The rain scheme now takes steps of its own, 5 s at most, and the change is 2%.
- Still air crept at 0.2 m/s where the air differed from the background: buoyancy was taken at the wrong height in cut cells.
- Ground steeper than about 30 degrees fed the wind until it ran away, worse with finer cells. The energy ledger showed it. Air from behind a closed side now brings only the momentum it came in with, and pressure and inertia use the same mass. Test 11 watches for it.
- The first momentum-flux formula in test 5 had lost a factor k.
