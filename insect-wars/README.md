# Insect wars V1

Real insects at true size fight in 3D. Open `index.html` through a web server (`npx http-server insect-wars`). No build step.

| File | What it is |
| --- | --- |
| `sim.js` | New. The battle, with no drawing. Units: mm, mg, s, °C. Every number is marked MEASURED, LAW, FIT, ESTIMATE or MADE. |
| `view.js`, `app.js` | The 3D picture; the buttons, armies, drone and tables. |
| `lib/drone-engine.js` | Unchanged copy of solvers 87 and 88. Only the easy camera is used. The controls follow Ant colony V1. |
| `lib/three.min.js` | three.js 0.160.0, MIT license. |

## Checks

`node tests/test.js` runs all, `node tests/test.js ball` one part.

| Check | Sim | Real |
| --- | --- | --- |
| Lasius ants, 10 against 10, 77 minutes | 9.7 and 2.8 left | 9 and 3 (this was fitted) |
| Army size, 2 or 3 against 1: strength grows as n^p | p = 1.4 to 1.6 | Fire ants about 1; *Nasutitermes* termites under 2 |
| 500 bees around a hornet | 46.3 °C, dead after 9 minutes | 46 to 47 °C, about 10 minutes (heat of one bee was fitted) |
| 15 or 30 bees | 33 or 41 °C, too cold to cook it | no number found |
| Bees killed by one hornet, no ball | 28 a minute | 20 to 40, popular sources only (fitted) |
| Bombardier against mantis, 20 fights | 0 eaten | 0 eaten |
| 60 glue termites against 8 ants, 10 fights | termites win all | no ant survived |

Fight rate: the Lasius rate from `ants.js` of Ant colony V1, times 0.18 (fit), times 550 for show. Ant colony V1's rules for ganging up were not used, because they let big armies win too easily.

The papers were read as search summaries, not in full: the network blocked most journal sites. What is solved, fitted and made up is listed on the page under Science.
