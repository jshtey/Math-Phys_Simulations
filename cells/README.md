# Cells V1

A drop of water that starts with one kind of single cell. Genes are small rules: when I sense this, do that, this strongly. Private page, not linked from the website.

| File | What it holds | Needs |
| --- | --- | --- |
| `genome.js` | The gene space: senses, actions, how rules add up, mutation | nothing |
| `physics.js` | Laws and numbers, each marked LAW, MEASURED, CHOSEN or SIMPLE | nothing |
| `random.js` | Seeded random numbers, solver 54 of the Solver map | nothing |
| `world.js` | The drop: every cell, its matter and energy, bodies, hunting, books | the three above |
| `lab.js` | The lab: what a design costs, what can never work, test tubes | the four above |
| `host.js`, `look.js`, `labpage.js`, `app.js`, `index.html`, `style.css` | The page. `host.js` runs the drop in a worker | all |
| `test.js` | Known-answer checks: `node test.js`, or one group: `laws`, `books`, `drift`, `steps`, `lab` | Node |
| `experiment.js` | Many seeds, with and without hunting; what counts as "appeared" is written at its top | Node |
| `results.json` | What the 60 drops gave | |
| `evolved.json` | A saved drop that the page can open | |

```js
const { World } = require('./world.js'), w = World({ seed: 1, eat: true });
for (let k = 0; k < 144; k++) w.tick();     // one day, in steps of 10 minutes
w.count(); w.audit();                       // what lives there; what matter is missing (nothing)
```

To grow bodies in the ecosystem later, use `genome.js` as it is: `express(genes, sensed, levels, turn)` needs seven senses between 0 and 1, from any world.

## The lab

`w.release(genes, 50, { name, x, y })` puts designed cells in a running drop, near a spot or everywhere. They arrive like the first cells (about 80 um3, some sugar and minerals), and their matter is added to the books as brought in. After that the drop treats them like any other cell. Only the family tree remembers where they came from. `World({ ancestor: genes, lab: 'name' })` starts a drop with a design.

`lab.js` has no rules of its own: `budget()` repeats the sums of `world.js` for one cell on its own (the test compares both, cell by cell), and `trial()` runs the real drop without mutation. No rule or number of the drop changed for the lab, and seed 25 still repeats the experiment.

## Changed after early trial runs, before the 60 drops

- The first minerals (4 mM nitrogen) held so few large cells that chance ended the drops. Now 10 mM, between two common algae media.
- Hunters caught prey of every size equally well. They now do best at a third of their own length, as measured (Hansen and others 1994).
- Cells of a body now glue wherever they touch, not only mother to daughter.
- Slow stirring no longer counts as cells meeting.
- Steps went from 5 to 10 minutes after a comparison with 2.5 and 5 minutes agreed.

No rule was changed after the 60 drops began. Saving was: it now keeps what each cell felt in the last step, so a loaded drop goes on exactly as the saved one would have. `World({ seed: 25, eat: true })` still gives the experiment's drop number for number.

## Results

60 drops, seeds 1 to 30 with and without eating, up to 1000 days (`results.json`). Bars for "appeared" are at the top of `experiment.js`.

| | Can eat others | No eating |
| --- | --- | --- |
| Hunting | 27 of 30 | 0 of 30 |
| Bodies of 4 or more | 2 of 30 (seeds 19 and 25) | 0 of 30 |
| Division of labor | 0 of 30 | 0 of 30 |
| Light, dead matter | 30 of 30 | 30 of 30 |
| Died out | 25 of 30 | 0 of 30 |

2 against 0 is not enough to say that hunters cause bodies (Fisher's exact test, p = 0.49). In both drops the bodies were gone again within months. The 9,000-cell limit was reached in 21 drops; the 11 with eating were run again with a limit of 20,000: hunting in 10, bodies in 0, 9 died out.

## Known rough spots

- A newborn's first 10-minute step uses the working share of whichever cell had its slot in memory before. It is one step in a life and moves no matter wrongly. Left in, so that the page repeats the 60 drops.
- Energy use goes as size to the power 0.96 to 1.01 after 1000 days, but that is mostly built in, since costs are charged by weight. In the early weeks, with mixed genomes, one drop gave 0.7 to 0.8.
- Diffusion near the round edge, and glue, are coarse (25 um boxes, flat bodies).
