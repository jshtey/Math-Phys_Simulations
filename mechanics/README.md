# Classical mechanics sim V1.1

New in V1.1: a chosen part turns into another kind with one click (`swap` in `app.js`), its settings open beside it (`beside`), and a wheel holds any number of points (part `peg` in the solver).

| File | What it is |
|---|---|
| `machine-solver.js` | Motion of any flat machine. No drawing, no page code. Units, laws, limits and the input format are at the top of the file. |
| `machines.js` | The gallery, and `random(seed, Machine)`, which returns a machine it has already run for 6 s. |
| `draw.js` | Draws a machine as an ink figure on a canvas. |
| `app.js`, `index.html`, `mechanics.css` | The page. |
| `tests/physics.test.js` | `node tests/physics.test.js [exact others laws wheel odd long random speed]`. For random machines, `FROM=1 COUNT=200` picks the seeds. |
| `tests/compare-methods.js` | The same double pendulum by ten methods. |
| `tests/others.js` | Lifts entries 1, 9 and 10 of the Solver map out of their live files, unchanged. |

```js
const { Machine } = require('./machine-solver.js');
const m = new Machine({ nodes: [{ x: 0, y: 0, fixed: 1 }, { x: 1, y: 0, m: 1 }], parts: [{ t: 'bar', a: 0, b: 1, m: 0 }] });
m.analyze();      // { dof: 1, extra: 0, special: false, mobile: true, ... }
m.advance(2);     // seconds
m.y;              // x0, y0, x1, y1, ..., then the speeds in the same order
m.energy();       // K, V, damp, dry, jerk, motor, hand, error
m.stop;           // null, or 'apart', 'fight', 'stuck'
```
