# Cells V1

A drop of water that starts with one kind of single cell. Genes are small rules: when I sense this, do that, this strongly. Private page, not linked from the website.

| File | What it holds | Needs |
| --- | --- | --- |
| `genome.js` | The gene space: senses, actions, how rules add up, mutation | nothing |
| `physics.js` | Laws and numbers, each marked LAW, MEASURED, CHOSEN or SIMPLE | nothing |
| `random.js` | Seeded random numbers, solver 54 of the Solver map | nothing |
| `world.js` | The drop: every cell, its matter and energy, bodies, hunting, books | the three above |
| `host.js`, `look.js`, `app.js`, `index.html`, `style.css` | The page. `host.js` runs the drop in a worker | all |
| `test.js` | Known-answer checks: `node test.js`, or one group: `laws`, `books`, `drift`, `steps` | Node |
| `experiment.js` | Many seeds, with and without hunting; what counts as "appeared" is written at its top | Node |
| `results.json` | What the 60 drops gave | |
| `evolved.json` | A saved drop that the page can open | |

```js
const { World } = require('./world.js'), w = World({ seed: 1, eat: true });
for (let k = 0; k < 144; k++) w.tick();     // one day, in steps of 10 minutes
w.count(); w.audit();                       // what lives there; what matter is missing (nothing)
```

To grow bodies in the ecosystem later, use `genome.js` as it is: `express(genes, sensed, levels, turn)` needs seven senses between 0 and 1, from any world.

## Changed after early trial runs, before the 60 drops

- The first minerals (4 mM nitrogen) held so few large cells that chance ended the drops. Now 10 mM, between two common algae media.
- Hunters caught prey of every size equally well. They now do best at a third of their own length, as measured (Hansen and others 1994).
- Cells of a body now glue wherever they touch, not only mother to daughter.
- Slow stirring no longer counts as cells meeting.
- Steps went from 5 to 10 minutes after a comparison with 2.5 and 5 minutes agreed.

Nothing was changed after the 60 drops began.
