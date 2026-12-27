# Drone engine V1

One drone that any sim can load. `drone-engine.js` does the flying and draws nothing. It has no libraries and runs in a page and in Node. `index.html` with `demo.js` is the test page.

```bash
node drone/tests/test.js          # all known-answer tests, a few seconds
node drone/tests/test.js battery  # only the tests with that word in their title
```

## Plug it into a sim

```js run
const DroneEngine = require('./drone-engine.js');          // in a page: <script src="drone-engine.js"></script>
const hills = (x, z) => 40 * Math.sin(x / 200) * Math.cos(z / 300);
const drone = new DroneEngine({
  at: [0, 60, 0], size: 1.7,                               // m; x east, y up, z south
  world: {                                                 // everything here is optional; what you leave out is absent
    ground: hills,                                         // height of the ground in m at (x, z)
    gravity: 9.80665,                                      // m/s^2 downward, or p => a number, or p => [gx, gy, gz]
    air: p => 1.225 * Math.exp(-p[1] / 8500),              // kg/m^3, or p => an object with rho, such as solver 80's air
    wind: (p, t) => [4, 0, 0],                             // m/s
    solid: p => Math.hypot(p[0] - 50, p[1] - 60, p[2]) - 10   // m to the nearest solid thing, below 0 inside it: here a ball
  }
});
drone.dial = 0.3;                                          // easy mode: -1 to 1 on the speed dial, below 0 is backward
drone.input.turn = 0.2;                                    // turn, look, climb, forward, side: each -1 to 1
for (let i = 0; i < 120; i++) drone.step(1 / 60);          // once a picture
const eye = drone.view(), r = drone.readout();             // fwd, right, up of the camera; speed, height, size as text, and r.reality
const tree = drone.where.sub([10, 0, -50]);                // draw everything at (its place) - (drone.where): here the other way round
check(r.speed > 20 && r.height > 0 && r.reality.level === 0, 'flies in easy mode');
drone.setMode('real'); drone.input.turn = 0;               // now thrust, weight, drag and wind move it
for (let i = 0; i < 600; i++) drone.step(1 / 60);
check(Math.hypot(...drone.velocity) < 0.05 && drone.readout().battery.watts > 100, 'holds its place in the wind in real mode');
```

Each plug-in gets `(p, t, place, size)`: plain meters `[x, y, z]`, the time in s, the exact `Place`, and how big the visitor is. `ground` alone gets `(x, z)`, as in the mountain sims. On a round world use `height: p => m above the ground` and `up: p => [x, y, z]` in place of `ground`.

**Always show `readout().reality.text`** when it isn't empty. Level 2 means that nothing, or no quadcopter, can move like that.

## The controls, the same in every sim

One call gives a page all of them. After it, `drone.step()` reads the controls by itself.

```js
const hand = drone.controls(canvas, { fov: () => camera.fov, then: what => say(what), mouse: state => show(state) });
camera.fov = hand.lens(60);                                // each picture: your widest view in degrees, zoomed in
```

| Control | Does |
| --- | --- |
| Scroll forward, back | Faster; slower, and past zero backward. It rests at a standstill for three notches first |
| Press the scroll wheel, or F | Stops, always |
| Click on the picture, or T | Takes the mouse; T or Escape gives it back |
| Move the mouse, while taken | Looks around |
| Hold left click, right click, while taken | Down, up |
| Left click and drag, while the mouse is free | Looks around |
| Shift + scroll, or a pinch on a trackpad | Zooms, from your widest view to 15 times |
| Space or E, Q or Alt | Up, down |
| W S | Speed in easy mode; forward and back in real mode |
| A D | Turn in easy mode; sideways in real mode |
| Arrows | Turn and look |

In real mode, scrolling sets `drone.cruise`, a speed that the autopilot keeps with no key held. The dial stays the speed at full stick. `hand.touch = { climb, turn, look, forward, side }` adds sticks on the screen, `hand.stop()` is for a stop button, and `hand.off()` takes all of it away. For your own buttons, `drone.nudge(0.04)` is one notch faster. Don't also write to `drone.input`: `step()` overwrites it.

**Mouse look.** While the drone has the mouse, both buttons belong to it and nothing else on the page hears them. So tools work while the mouse is free, and T switches. The click that takes the mouse doesn't move the drone. The `mouse: state => show(state)` option tells the page who has it: `'locked'`, `'free'` or `'refused'`. While it is locked, always show the way out, such as "Left click down, right click up. T or Esc: free the mouse". After Escape, browsers refuse for about a second, so it asks once more by itself. During a trip, moving the mouse does nothing. `mouse: false` leaves mouse look out. Call `hand.off()` when the drone stops flying: until then, a click on the picture takes the mouse.

Ctrl and Shift are not flying keys: Ctrl + W closes the tab. On Windows, Alt + Space opens the window's menu, and no page can block that.

## Stopping

`controls` includes this. A page with its own controls can have it alone:

```js
drone.wheelStops(what => say(what));                       // what: 'stopped', 'braking', 'no air', 'thin air' or 'empty battery'
```

Or call `drone.stop()` from your own button. Easy mode stops at once and the dial goes to 0. In real mode the autopilot brakes as hard as it can (90% of full thrust), then holds the place where it comes to rest. That also ends `assist: 'drift'` and `raw`, and starts the motors if they were off in the air. `cruise` goes to 0. The dial stays, because in real mode it only sets the speed at full stick. Without enough air, or with an empty battery, real mode can't stop.

A control that was on at the press does nothing until its `input` goes back to 0. If your page turns keys into a dial setting, clear those keys in the callback, and ignore `keydown` events with `repeat`.

## For the stellar nursery

A cloud needs no ground, no gravity to speak of and almost no air. Places are in meters, so multiply parsecs by `DroneEngine.PC`. Draw with `place.sub(drone.where)`, never with plain differences of big numbers: 10 light-years out a plain number moves in steps of 16 m.

```js run
const DroneEngine = require('./drone-engine.js'), { PC, LY, Place } = DroneEngine;
const atoms = p => 1e10 * Math.exp(-((Math.hypot(...p) / (0.5 * PC)) ** 2));     // stand-in for the sim's gas: atoms per cubic meter at p, in m
const inside = new DroneEngine({
  size: 1.7, world: { air: p => atoms(p) * 1.67e-27 },
  stops: [[0, 0], [0.1, 1.4], [0.3, 183], [0.5, DroneEngine.C], [1, LY]]          // the dial: [turn, m/s]
});
const star = new Place(1.2 * PC, 0.3 * PC, -0.8 * PC), pebble = star.clone().add([3, 0, 0]);
inside.flyTo(star, { stand: 10 }); while (inside.trip) inside.step(1 / 60);
check(Math.abs(inside.where.distance(star) - 10) < 1e-6, 'stops 10 m from a star 1.5 parsecs away');
check(Math.abs(pebble.sub(star)[0] - 3) < 1e-9, 'and sees two things 3 m apart there');
inside.dial = 1; for (let i = 0; i < 60; i++) inside.step(1 / 60);
check(/^Not possible/.test(inside.readout().reality.text), 'says that the speed is not possible');
check(/years$/.test(inside.tripTimes(star.distance([0, 0, 0]))[1].text), 'gives the real time of the trip');
```

In three.js, WebGL numbers hold up to about 1e38, so meters work even for light-years. Use `logarithmicDepthBuffer: true`, and put the camera at the origin.

Wind over a mountain, from the moist air engine (a 2D slice, west to east): `wind: p => { const c = air.at(p[0] + x0, p[1]); return [c.u, c.w, 0]; }`.

## The parts

| Part | Solves | Where | Test | Limits |
| --- | --- | --- | --- | --- |
| Quadcopter | Motion and spin from four rotors, weight, drag and wind | `DroneEngine`, `setMode('real')` | 1 to 7, 14 | Drag measured to 20 m/s; no ground effect, gust, rotor wash or crash damage; other drones need their own numbers |
| Autopilot | Which rotor speeds hold a place, a speed or a lean | `autopilot`, `assist` | 5, 7, 12 | A design, not a law |
| Top speed | Fastest level flight in any air | `topSpeed(rho, g)` | 3, 14 | As the drag |
| Power and battery | Watts, volts, time left | `power`, `battery` | 8 | Lithium-polymer cells, 5 to 70 C; hover flight time 11% long; cold and age left out |
| Exact places | Add and compare positions at any size | `DroneEngine.Place` | 9, 10 | About 32 digits |
| Easy camera | Go where you look, without passing through things | `stepEasy` | 11, 12 | No forces |
| Stop | Ends any flight: at once in easy mode, by braking in real mode | `stop`, `wheelStops` | 19 | Real mode needs air and battery |
| Controls | Mouse and keys for any sim | `controls`, `nudge`, `cruise` | 20, and in a browser | One drone per page |
| Trips | A smooth flight from 1 m to light-years | `flyTo` | 10 | A camera move; goes in a straight line, but not through the ground |
| Is it possible? | Compares a speed with real craft and light | `reality`, `tripTimes` | 15 | Records as of Dec 2025; times ignore speeding up and the slower clocks of fast travelers |
| Words for numbers | mm to light-years, microseconds to billions of years | `lengthText`, `speedText`, `timeText` | 16 | Metric only |

`lib/rocket-physics.js` is solver 80 and `tests/round-earth.js` is solver 63, both copied unchanged from the Solver map.

## Solved, fit, simplified

**Solved from laws:** Newton's second law; Euler's equations for spin; thrust and torque as air density times rotor speed squared; body drag as air density times speed squared; all against the moving air. Hover power from momentum theory.

**Fit or measured:** the drone's numbers. Mass, inertia, arm, rotor constants, rotor drag and the two tilt gains: Sun et al., arXiv:2109.01365, tables I and II. Motor delay and propeller: Foehn et al., arXiv:2307.06100. Battery curve, efficiencies, body area: Bauersfeld and Scaramuzza, arXiv:2109.04741, table I and figure 1.

**Chosen here:** a body drag coefficient of 1; sea-level air for the papers' tests, which name none; rotor drag that fades below half the hover rotor speed, and an extra sideways lift that stops growing at 20 m/s; the other autopilot gains.

**Simplified:** a rotor loses thrust in a straight line with speed; the rotors' drag grows in step with air density; no ground effect, blade bending, gyroscopic rotors or gusts; touching things removes the speed into them.

## Against measurements

- Power while circling at 4 to 10 m/s, read by eye from figure 5 of arXiv:2109.04741: within 9%.
- Hover: 123 W, where the paper says 130 W. Hover time 12.2 minutes, where the paper says 11.
- Top speed: 138 km/h. The builders report 131 km/h, reached while still speeding up, so the two are close but not the same thing.
- The published torque constant alone would give 170 W in hover, 30% too much. So the battery uses the battery paper's formula, and the torque constant only turns the drone.
- The battery paper doesn't say in which units its power enters the voltage formula. Watts per amp-hour gives back the paper's own capacity formula within 4%. Watts per cell misses it by far.
