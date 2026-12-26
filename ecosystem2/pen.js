/* THE TEST PEN. Three small fenced worlds, away from the map, with today's climate. What you made in the Lab lives there for a year by the same rules as on the map, and the page says how it went. Nothing on the map changes.
   SIMPLIFIED: a pen is 60 × 44 squares, 300 by 220 m, with plain land, no people unless they are what is tested, no disasters and nobody coming in from outside. Hunters get prey that suits their size, and every 10 days a keeper brings new prey for what was eaten. So the test shows whether an animal can live in this weather and catch its food, not whether the map has enough prey for it. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined', E = node ? require('./world.js') : root.Eco, need = (f, k) => node ? require(f) : root[k];
  if (node) require('./danger.js');
  const F = need('./plants.js', 'EcoPlants'), X = need('./disasters.js', 'EcoDisasters'), ST = need('./stuff.js', 'EcoStuff'), P = need('./people.js', 'EcoPeople'), B = need('./beast.js', 'EcoBeast'), NA = need('./nature.js', 'EcoNature'), Z = need('./animals.js', 'EcoAnimals');
  const W = 60, H = 44, WARM = 120, DAYS = E.YEAR, PENS = 3;

  // job: { kind: 'animals' | 'people' | 'plants', climate, matter, genes, name, folk, crew, plant }
  function make(job, seed) {
    const w = E.World({ seed, W, H, cap: 900, matter: job.matter, lands: false, thirst: true, ways: true, arrivals: false }); F.add(w); X.add(w); ST.add(w); P.add(w, { cap: 120 }); B.add(w); NA.add(w);
    w.auto = false; w.start(0); w.still = true; if (job.climate) w.climate = Object.assign({}, job.climate);
    w.paint('lake', 9, 9, 4); return w;
  }
  const isHunter = g => { const e = E.uptake(g[3]); return e[1] > 0.2 && e[1] > e[0]; };
  // Prey for a hunter: up to two kinds of real plant eaters, from a fiftieth of its weight to its own weight, three times that for one that hunts in packs. CHOSEN
  function preyFor(g) {
    const m = E.GENES[0].to(g[0]), top = m * (g[13] > 0.2 ? 3 : 1), L = Z.LIST.filter(a => a.group === 'Plant eaters').map(a => ({ a, m: E.GENES[0].to(a.genes[0]) })).sort((p, q) => p.m - q.m), ok = L.filter(q => q.m <= top && q.m >= m / 50); if (!ok.length) ok.push(L[0]);
    return ok.length > 2 ? [ok[0], ok[ok.length - 1]] : ok;
  }
  function put(w, job) {
    const T = { was: 0, prey: [], keep: [] };
    if (job.kind === 'animals') {
      if (isHunter(job.genes)) for (const q of preyFor(job.genes)) { const n = Math.max(4, Math.min(80, Math.round(1500 / q.m))); w.release(q.a.genes, n, 36, 24, q.a.name); T.prey.push(`${n} × ${q.a.name.toLowerCase()}`); T.keep.push([q.a, n]); }
      const n = Math.max(2, Math.min(isHunter(job.genes) ? 4 : 20, Math.round(w.groupSize(job.genes) / 3))), s = w.release(job.genes, n, 30, 22, job.name || 'Test animal'); T.id = s.id; T.was = s.n;
    } else if (job.kind === 'people') { const c = w.people.release(job.folk, 30, 22, Math.min(30, job.crew || 12), 0); T.was = c.n; }
    else { T.id = w.newPlant(Object.assign({}, job.plant)); w.plant(T.id, 30, 22, 6); T.was = w.plantMass(T.id); }
    return T;
  }
  const alive = (w, job, T) => job.kind === 'animals' ? (w.species[T.id].n) : job.kind === 'people' ? w.people.list.length : w.plantMass(T.id);
  // One test. step() works for about ms thousandths of a second and says whether it is done, so that the page never stops.
  function start(job) {
    const pens = Array.from({ length: PENS }, (_, k) => ({ w: make(job, 101 + 7 * k), T: null, day: -WARM, trail: [] })); let done = false;
    const test = { pens, job, get done() { return done; }, get part() { return pens.reduce((t, p) => t + p.day + WARM, 0) / (PENS * (WARM + DAYS)); },
      step(ms = 12) {
        const end = Date.now() + ms; while (!done && Date.now() < end) {
          const p = pens.reduce((a, b) => b.day < a.day ? b : a); if (p.day >= DAYS) { done = true; break; }
          p.w.step(); p.day++; if (p.day === 0) p.T = put(p.w, job); else if (p.day > 0 && p.day % 10 === 5) for (const [a, n] of p.T.keep) { const s = p.w.species.find(s => s.genes[0] === a.genes[0] && s.genes[1] === a.genes[1]); if (s.n < n - 1) p.w.release(a.genes, n - s.n, 40, 24, a.name); } if (p.day > 0 && p.day % 5 === 0) p.trail.push(alive(p.w, job, p.T));
        } return done; },
      result() {
        const R = pens.map(p => ({ was: p.T ? p.T.was : 0, now: p.T ? alive(p.w, job, p.T) : 0, prey: p.T ? p.T.prey : [] })), why = {}; let born = 0;
        for (const p of pens) { if (!p.T) continue; const D = job.kind === 'animals' ? p.w.species[p.T.id].deaths : job.kind === 'people' ? p.w.people.deaths : {}; for (const k in D) if (D[k] > 0) why[k] = (why[k] || 0) + D[k]; if (job.kind === 'animals') born += p.w.species[p.T.id].born; }
        return { pens: R, why: Object.entries(why).sort((a, b) => b[1] - a[1]), born, lived: R.filter(q => job.kind === 'plants' ? q.now > 0.2 * q.was : q.now > 0).length, grew: R.filter(q => q.now > q.was).length };
      } };
    return test;
  }
  root.EcoPen = { start, W, H, PENS, DAYS }; if (node) module.exports = root.EcoPen;
})(typeof window !== 'undefined' ? window : globalThis);
