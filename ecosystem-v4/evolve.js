/* evolve.js: how the mean genes of a herd change. No page code.

     Evolve.slopes(H, job)              which way each gene should go in one place, from mutants that live beside the herd for a year
     Evolve.change(herd, years, o)      all herds of a map climb, mix with their neighbors and drift

   THE LAW  Lande 1976: a mean gene climbs the slope of the growth rate, dz/dt = V x slope, where V is how much the gene varies in the herd.
            Kirkpatrick & Barton 1997: it also mixes with what walks in from next door.
   MENDEL   Young get half of their genes from each parent, and in the ecosystem the father is the nearest grown animal, who pays nothing. So half of what a mutant bears is counted, and half of what it fathers at the herd's rate.
   No gene is told where to go. For each of the 17 genes that do something, two rare mutants (0.05 more, 0.05 less) eat, grow, breed and starve by the same rules on the same food,
   weather and crowd as the herd did. Whichever grows faster shows the way. The marker gene does nothing, so it only drifts.
   V grows by mutation (the ecosystem's own 0.012 a copy) and by mixing of different herds, and shrinks by selection and in small herds.
   THE ENDS A gene runs from 0 to 1 and a mutation that would leave is turned back. Pressed against an end, V is at most 0.285 x (distance)^2: that of a folded bell curve, halved because a body shows the mean of two copies.
   DRIFT    V / (NE x animals) a generation, Lande's formula.
   CHOSEN   The size of a mutant's step, NE = 0.4 (share of a herd that counts for drift), STRIDE (how far selection may move a gene between two looks), GENERATION at 21 kg, and the largest V: more would stop a herd from breeding with itself.
   SIMPLIFIED  Each gene on its own: genes that travel together are lost. One herd per place cannot hold two types at once. */
(function (root) {
'use strict';
const D = 0.05, NE = 0.4, STRIDE = 0.02, GENERATION = 1.8, MOST = 0.02, LEAST = 1e-6, MARKER = 7, MUTATION = 0.012, WALL = 0.285;
/* job: { genes, table (the herd at the start of the year), trace (T, grass, shrub, see, crowd for each step), days (in a step), only (gene numbers, else all) }
   The year is lived twice: once so that the mutants' herd takes its own shape, once to see how fast it grows. */
const env = { T: 0, grass: 0, shrub: 0, see: 0, crowd: 0, half: false }, out = {}; let spare = null, body = null, sires = null;
/* sire: null for the herd itself, which writes down how many young each grown animal fathers in each step. Mutants then get as many as fathers, of the mother's birth size, and pay nothing for them */
function growth(H, k, job, sire) { const n = body = body || new Float64Array(H.SIZE), { trace, days } = job, steps = trace.length / 5, note = sire ? null : (sires = { each: new Float64Array(2 * steps), birth: k.birth }); n.set(job.table); env.half = !!sire; let q0 = 0;
  for (let lap = 0; lap < 2; lap++) { const all = H.count(n, 0); if (!(all > 0)) return -Infinity; for (let b = 0; b < n.length; b++) n[b] /= all;
    for (let t = 0, q = 0; t < steps; t++, q += 5, q0++) { env.T = trace[q]; env.grass = trace[q + 1]; env.shrub = trace[q + 2]; env.see = trace[q + 3]; env.crowd = trace[q + 4]; const men = H.adults(n, 0); H.step(k, n, 0, env, days, out); if (note) note.each[q0] = men > 0 ? out.born / men : 0; else if (sire.each[q0] > 0) H.newborn(k, n, 0, sire.birth, 0.5 * sire.each[q0] * men); } } return Math.log(H.count(n, 0)); }
/* job.alone: the mutant is a species of its own that does not breed with the herd, so only what it bears itself counts */
function slopes(H, job) { const NG = job.genes.length, slope = new Float64Array(NG), bend = new Float64Array(NG), g = Array.from(job.genes), kind = v => spare = H.kind(v, spare), r0 = growth(H, kind(g), job), sire = job.alone ? null : sires;
  for (const k of job.only || g.keys()) { if (k === MARKER) continue; const z = g[k]; g[k] = z - D; const a = growth(H, kind(g), job, sire) - r0; g[k] = z + D; const b = growth(H, kind(g), job, sire) - r0; g[k] = z; if (Number.isFinite(a) && Number.isFinite(b)) { slope[k] = (b - a) / (2 * D); bend[k] = Math.min(0, (a + b) / D / D); } } return { slope, bend, r: r0 }; }

/* herd: { z, V, slope, bend (NG for each place), size (animals) }, links with rate[l] = m2 a year that mix over link l, area m2.
   Mixing is solved backward in time, so any number of years is safe; selection follows its measured slope and bend exactly within a short step. */
function change(herd, years, o) {
  const { z, V, slope, bend, size } = herd, { links, rate, area, rnd, luck, weight } = o, N = size.length, NG = z.length / N, L = rate.length, steps = years <= 1 ? 1 : Math.min(24, Math.ceil(years / 10)), dt = years / steps, start = z.slice(), moved = new Float64Array(N * NG);
  // gene flow into each place: what walks in, over who is there
  const into = new Float64Array(2 * L), sum = new Float64Array(N), near = Array.from({ length: N }, () => []); if (o.mix !== false) for (let l = 0; l < L; l++) { const a = links[2 * l], b = links[2 * l + 1]; if (!(size[a] > 0 && size[b] > 0)) continue; const p = size[a] / area[a], q = size[b] / area[b], f = rate[l] * dt * (weight || 1); into[2 * l] = f / area[a] * Math.min(1, q / p); into[2 * l + 1] = f / area[b] * Math.min(1, p / q); sum[a] += into[2 * l]; sum[b] += into[2 * l + 1]; near[a].push(b, 2 * l); near[b].push(a, 2 * l + 1); }
  for (let c = 0; c < steps; c++) {
    if (o.mix !== false && L) { const z0 = z.slice(), v0 = V.slice(); for (let lap = 0; lap < 6; lap++) for (let q = 0; q < N; q++) { const i = lap % 2 ? N - 1 - q : q, w = near[i]; if (!w.length) continue; const f = 1 / (1 + sum[i]); for (let k = 0; k < NG; k++) { const e = i * NG + k; let s = z0[e], v = v0[e]; for (let m = 0; m < w.length; m += 2) { const x = w[m] * NG + k, y = into[w[m + 1]], d = z[x] - z[e]; s += y * z[x]; v += y * (V[x] + 0.5 * d * d); } z[e] = s * f; V[e] = v * f; } } }      // a gene has two copies, so half of the squared difference between two herds shows up as spread
    for (let i = 0; i < N; i++) { if (!(size[i] > 0)) continue; const ne = Math.max(1, NE * size[i]), gen = herd.gen ? herd.gen[i] : GENERATION; for (let k = 0; k < NG; k++) { const e = i * NG + k, b = bend[e], v = Math.min(MOST, Math.max(LEAST, V[e])), g = slope[e] + b * (z[e] - start[e]), pull = -b * v * dt, climb = v * g * dt * (pull > 1e-9 ? (1 - Math.exp(-pull)) / pull : 1), to = Math.max(-STRIDE, Math.min(STRIDE, moved[e] + climb));
      let x = z[e] + to - moved[e]; moved[e] = to; if (luck) x += Math.sqrt(v * Math.min(1, dt / gen / ne)) * rnd.normal(); x = x < 0 ? -x : x > 1 ? 2 - x : x; z[e] = Math.max(0, Math.min(1, x));
      const cut = -b * dt, die = 1 + dt / gen / (2 * ne), has = v + dt * MUTATION * MUTATION / 2 / gen; V[e] = Math.max(LEAST, Math.min(MOST, cut > 1e-12 ? 2 * has / (die + Math.sqrt(die * die + 4 * cut * has)) : has / die)); const near = Math.min(z[e], 1 - z[e]), need = Math.sqrt(V[e] / WALL); if (need > near) { const at = (near + need) / 2; z[e] = z[e] < 0.5 ? at : 1 - at; V[e] = Math.max(LEAST, WALL * at * at); } } } }
}
const Evolve = { slopes, change, D, NE, STRIDE, GENERATION, MARKER };
if (typeof module !== 'undefined' && module.exports) module.exports = Evolve; else root.Evolve = Evolve;
})(typeof self !== 'undefined' ? self : this);
