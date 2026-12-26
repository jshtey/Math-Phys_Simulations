# Ski lift V1

A chairlift that works from its mechanics: a rope under tension, a friction drive wheel, a counterweight and swinging chairs.
Open `index.html` from a web server. Nothing here is linked from the site yet.

| File | What it is |
|---|---|
| `rope.js` | **The rope solver** (`RopeLoop`). No page code, no lift code. Reusable. |
| `lift.js` | **The lift** (`SkiLift`): towers, stations, chairs, motor, brakes, warnings. No page code. Takes any ground. |
| `view.js` | The three.js drawing. No physics. |
| `app.js`, `index.html`, `style.css` | The page: controls, cameras, plots |
| `lib/drone-engine.js` | Unchanged copy of `../drone/drone-engine.js`, the drone camera |
| `sky.js` | Sky colors, made by `tools/bake-sky.js` from the light solver |
| `tests/` | `sh skilift/tests/run.sh` runs all 18 tests; `node skilift/tests/test.js 5` runs one |

**Reset**, next to Drone, puts the lift, all settings, the clock and the view back to how the page opens.

## The drone

Press **Drone** on the main view. The controls are the same list as in the other sims:

| Control | Does |
|---|---|
| Scroll forward, back (or W, S) | faster, slower; past zero it flies backward |
| Press the scroll wheel, or F | stops at once |
| Click the picture, or T | the mouse steers with no button held; T or Esc frees it |
| Left click, right click, while the mouse steers | down, up; both together cancel |
| Drag while the mouse is free (or arrows, A, D) | look around |
| Shift + scroll | zoom, no wider than 60 degrees |
| Space or E; Q or Alt | up; down |
| Esc | leave |

A phone has a speed slider and Up, Down and Hover (stop) buttons; drag to look, pinch to zoom.
It is a camera (easy mode of `drone-engine.js`), without real flight physics. It stays above the snow but passes through towers and buildings.
The reverse gear is a few lines in `app.js` (`CameraDrone`); the engine is unchanged.

## Put the lift on other ground

```js
const lift = new SkiLift({ x1: 900, towers: 10, ground: x => heightAt(x) });  // x: m along the line, height: m
lift.launch();              // start already running, chairs full
lift.advance(1 / 60);       // seconds
lift.chairs(); lift.readout(); lift.warnings();
```

The line is straight seen from above, so `ground` is the height along that line. The mountain can be any map that returns a height.

## Use only the rope

```js
const r = new RopeLoop({ lo, hi, supports, mass, EA, strength, d, pull, ... });  // options are listed at the top of rope.js
r.settle(); r.run(2); r.shape(0); r.grip(); r.energy();
```

## Solved from laws

- Rope: point masses joined by elastic pieces, Newton's second law, Verlet steps. Sag, kinks, waves, stretch and tower loads follow.
- Drive wheel: the Euler-Eytelwein limit T1/T2 = e^(mu wrap). It grips below the limit and slides at it.
- Chairs: pendulums on their grips, free to swing in both directions. They pull back on the rope.
- Counterweight, motor work, rollback and the energy total.

## Measured or fitted

- Rope 40 mm: 5.87 kg/m, breaks at 1,040 kN (Katradis). Stiffness 100 kN/mm2 of metal (EN 12930). Other sizes scale with area.
- Chair: 485 lb quad (Breckenridge). Other sizes scale by seats. Rider 170 lb and liner friction from ANSI B77.1; lining 0.25 from mine hoists.
- Wind drag: a cyclist's measured drag area stands in for a rider's. No chairlift value was found.

## Chosen, with no measured source found

- Tower wheels resist with 3% of their load. Damping of chairs and rope. The gusts, which are three waves. Friction on an iced wheel.

## Left out

- Rope bending stiffness and twist. Sideways rope motion is for small angles and adds no tension.
- Single tower wheels: each row is a smooth arc of 12 m radius. A rope that lifts off can fall back; it never derails.
- Chairs hitting towers (there is only a warning). The force that slows chairs in stations. Gear losses, temperature and wear.
- After a break the picture freezes. The broken rope's whip is not solved.

## Limits of the rope solver

- One loop, two strands, a straight line seen from above, supports in order along x.
- Slope of the rope below about 45 degrees next to a support, and support arcs must not overlap. It stops with a clear message if they do.
- The time step follows the speed of sound in the rope and the piece length: about 0.7 ms for 5 m pieces. Finer pieces cost the square.
- Tested for spans up to a few hundred meters and speeds up to 7 m/s.
