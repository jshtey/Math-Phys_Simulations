/* lab.js: grows a map from its causes, lets life live on it, and measures what became of it. No page code.

     const c = Lab.causes(12);                         // a random point of Terrain Engine V1's space of causes, with a width and an age
     const t = Lab.grow(c);                            // the land (terrain/terrain.js)
     const r = Lab.live(t, Lab.QUICK);                 // or Lab.FULL: the ecosystem on it. r.life, r.kinds, r.homes, r.lived

   WHAT IS SEARCHED  Terrain.random's own ranges, except:
     width    129 cells of 100, 200 or 400 m (13, 26 or 52 km), so that a place of the life map is never wider than it was tested with by much. Hotspots need the plate to drift, so they get 800 m cells (103 km)
     speed    plates that close or part are slowed as the map is narrower than the engine's usual one, as region.js does: what thickens or thins crust is speed over width
     age      100,000 to 3 million years, evenly in its logarithm
     left out the 2 km dune fields: they are one place or two for the life map

   HOW LIFE STARTS  Average grazers everywhere. The first years are as warm as WARM on land, then it cools to the map's own climate over the first 60% of the time, so a cold map is not judged by a sudden cold that nothing could adapt to.
   Each lived year stands for 1,000, as in history.js. The land stands still meanwhile.

   MEASURES, all from the life itself, mean of the last years:
     life     kg of animals for each km2 of the map, sea included
     lived    share of the dry land that has animals
     kinds    how many different gene mixes live there: similarity-sensitive diversity of order 2 (Leinster & Cobbold 2012), 1 / sum of p_i p_j Z_ij over places, p = share of the animals' weight,
              Z = exp(-d2 / (2 LIKE^2)), d2 = squared difference of the 17 genes that do something. 1: all alike. LIKE = 0.1 of a gene's range is CHOSEN
     homes    how many herds cannot reach each other: 1 / sum of the squared shares of the animals' weight in each piece of land that they can walk through (inverse Simpson). Two equal lands: 2. A crumb next to a continent: hardly more than 1 */
(function (root) {
'use strict';
const node = typeof module !== 'undefined' && module.exports, at = (f, k) => node ? require('../' + f) : root[k];
const Terrain = at('terrain/terrain.js', 'Terrain'), Mountain = at('land/mountain.js', 'Mountain'), Eco = at('eco/world-land.js', 'Eco'), Handoff = at('handoff.js', 'Handoff'), Herds = at('herds.js', 'Herds'), Places = at('places.js', 'Places'), Evolve = at('evolve.js', 'Evolve'), LifeMap = at('lifemap.js', 'LifeMap');
const N = 130, CELLS = [100, 200, 400], USUAL = { collide: 256000, stretch: 128000 }, WARM = 16, LIKE = 0.1, QUICK = { block: 12, years: 30, look: 6, last: 6 }, FULL = { block: 4, years: 60, look: 25, last: 10 };
function causes(seed) { const r = Mountain.rng(seed * 15485863 + 3); let k = seed, p; do { p = Terrain.random(k, N); k += 1000003; } while (p.width <= 2000); p.seed = seed; p.cell = p.lift === 'hotspot' ? 800 : CELLS[r() * 3 | 0]; p.age = Math.round(1e5 * Math.pow(30, r())); return p; }
function grow(c, each) { const p = Object.assign({}, c, { width: (N - 1) * c.cell }); if (USUAL[p.lift]) p.speed = c.speed * p.width / USUAL[p.lift]; const t = new Terrain(p); t.run({ years: c.age }, each); return t; }
const land = t => Handoff.terrain(t, { Router: Mountain.Router });

function measure(M, h) { const { N, P } = M, NG = Eco.NG, kg = new Float64Array(N), up = Int32Array.from({ length: N }, (_, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; let all = 0, here = 0, dry = 0;
  for (let p = 0; p < N; p++) { dry += P.points[p]; if (h.size[p] >= 1) { kg[p] = M.H.mass(h.kinds[p], h.n, p * M.H.SIZE) * M.squares[p]; all += kg[p]; here += P.points[p]; } }
  const area = M.land.nx * M.land.ny * (M.land.cell / 1000) ** 2, o = { life: all / area, lived: dry ? here / dry : 0, dry: dry / (M.land.nx - 4) / (M.land.ny - 4), kinds: 0, homes: 0 }; if (!(all > 0)) return o;
  for (let l = 0; l < P.width.length; l++) { const a = P.links[2 * l], b = P.links[2 * l + 1]; if (kg[a] > 0 && kg[b] > 0) up[find(a)] = find(b); } const home = new Map(); for (let p = 0; p < N; p++) if (kg[p] > 0) { const q = find(p); home.set(q, (home.get(q) || 0) + kg[p] / all); } let s = 0; for (const v of home.values()) s += v * v; o.homes = 1 / s;
  const live = []; for (let p = 0; p < N; p++) if (kg[p] > 0) live.push(p); s = 0; for (let a = 0; a < live.length; a++) for (let b = a; b < live.length; b++) { let d = 0; for (let k = 0; k < NG; k++) if (k !== Evolve.MARKER) { const x = h.z[live[a] * NG + k] - h.z[live[b] * NG + k]; d += x * x; } s += (a === b ? 1 : 2) * kg[live[a]] * kg[live[b]] / all / all * Math.exp(-d / (2 * LIKE * LIKE)); } o.kinds = 1 / s; return o; }

/* o: QUICK or FULL, and seed. keep: also hand back the map and the herd */
function live(t, o) { const L = t.ground ? t : land(t), M = new LifeMap(L, { Eco, Herds, Places, Evolve, block: o.block, look: o.look, seed: o.seed || 1, pace: 1000 }), P = M.P; let warm = 0, n = 0; for (let p = 0; p < M.N; p++) { warm += (L.temp - L.lapse * Math.max(0, P.height[p])) * P.points[p]; n += P.points[p]; }
  const r = { life: 0, lived: 0, kinds: 0, homes: 0, places: M.N, temp: n ? warm / n : NaN, gap: 0 }; if (!M.N) return r; const h = M.release({ genes: Eco.PLAIN.slice(), each: 0.02, name: 'Grazers' }), before = M.matter(), up = Math.max(0, WARM - r.temp), base = L.temp; let k = 0;
  for (let y = 0; y < o.years; y++) { M.w.climate.temp = base + up * Math.max(0, 1 - y / (0.6 * o.years)); M.years(1); if (!(h.total >= 1)) { r.died = y + 1; break; } if (y >= o.years - o.last) { const q = measure(M, h); for (const f of ['life', 'lived', 'kinds', 'homes']) r[f] += q[f]; k++; } }
  if (k) for (const f of ['life', 'lived', 'kinds', 'homes']) r[f] /= k; r.gap = M.matter() / before - 1; if (h.total >= 1) r.genes = Array.from({ length: Eco.NG }, (_, g) => +M.mean(h, g).toFixed(3)); if (o.keep) Object.assign(r, { M, h }); return r; }
const Lab = { causes, grow, land, live, measure, QUICK, FULL, WARM, LIKE, N, CELLS };
if (node) module.exports = Lab; else root.Lab = Lab;
})(typeof self !== 'undefined' ? self : this);
