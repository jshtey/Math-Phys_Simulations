/* The lab, without the page: what a designed cell pays, and how it does in a test tube.
   There are no rules here. budget() repeats the sums of world.js for one cell on its own (test.js checks that both agree), and trial() runs the real world.js. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const G = node ? require('./genome.js') : root.CellGenome, F = node ? require('./physics.js') : root.CellPhysics, { World } = node ? require('./world.js') : root.CellWorld;
  const { P, DAY } = F, { S, A, NS, NA, LEN } = G, PI = Math.PI, NONE = { tweak: 0, copy: 0, lose: 0, sense: 0, action: 0 };

  /* What a cell senses, 0 to 1. at: light (pg C/um^2/s), food and dead (pg C/um^3), near (cells in reach), signal, store (sugar against weight), V (um^3) */
  function senses(at) {
    const r = Math.cbrt(3 * at.V / (4 * PI)), half = 50e-6 * 12 / P.PHOTONS, out = new Float64Array(NS);
    out[0] = at.light / (at.light + half); out[1] = at.food / (at.food + 1e-6); out[2] = at.dead / (at.dead + P.HALF_DEAD); out[3] = at.near / (at.near + 2); out[4] = at.signal || 0; out[5] = at.store / (at.store + 0.25); out[6] = Math.min(1, Math.log(Math.max(1, r)) / Math.log(20));
    return out;
  }
  /* Shares of protein and the bill, as parts of the cell's own weight a day. p: world.phys */
  function budget(genes, at, p) {
    const n = G.count(genes), lev = new Float64Array(NA), turn = new Float64Array(NS), V = at.V, r = Math.cbrt(3 * V / (4 * PI)); G.express(genes, senses(at), lev, turn);
    const carry = P.CARRY * n, small = P.MINOR * (lev[A.divide] + lev[A.turn] + lev[A.send] + lev[A.long] + lev[A.flat]), sum = 1 + lev[A.catch] + lev[A.uptake] + lev[A.digest] + lev[A.attack] + lev[A.stick] + lev[A.swim] + small + carry;
    const long = F.stretch(lev[A.long]), flat = F.stretch(lev[A.flat]), f = [1, 1, 1]; F.form(long, flat, f); const area = 4 * PI * r * r * f[0], wall = P.WALL * (area - 4 * PI * r * r);
    const core = Math.max(0, 1 - (P.CORE + P.GENE_ROOM * n + wall) / V), grow = core / sum, push = P.THRUST * area * lev[A.swim] / sum * core, v = push > 0 ? F.speed(p.eta, r * f[2], push) : 0, B = V * P.CARBON;
    const least = 1.2 * P.CORE + P.GENE_ROOM * n, share = { grow: 1 / sum, carry: carry / sum, small: small / sum }; for (const k of ['catch', 'uptake', 'digest', 'attack', 'stick', 'swim']) share[k] = lev[A[k]] / sum;
    return { n, level: Array.from(lev), share, core, speed: v, long, flat, form: f, wall: wall / V, splitAt: 2.4 * least,
      growMost: P.GROW * grow * p.wm * DAY,                                                                        // with all the sugar and minerals it can use
      rest: P.REST * P.WET / P.CARBON / P.ENERGY * p.wm * DAY, genes: P.REST * P.WET / P.CARBON / P.ENERGY * P.CARRY_REST * n * p.wm * DAY,
      keep: P.KEEP * (1 - grow / Math.max(1e-9, core)) * p.wm * DAY, swim: push * v * 1e-6 / P.SWIM_EFF / P.ENERGY / B * DAY };
  }
  /* What can never work, whatever the cell senses. Each line is worked out from the genes alone. */
  function faults(genes, eat) {
    const top = new Float64Array(NA); for (let q = 0; q < genes.length; q += LEN) { const f = x => 1 / (1 + Math.exp(-genes[q + 4] * (x - genes[q + 3]))); if (genes[q + 2] > 0) top[genes[q + 1]] += genes[q + 2] * Math.max(f(0), f(1)); }
    const out = []; if (top[A.divide] <= 0.5) out.push('It can never divide. That takes a push to divide above 0.5.');
    if (top[A.uptake] + top[A.digest] + (eat ? top[A.attack] : 0) < 0.01) out.push(top[A.catch] >= 0.01 ? 'It gets no minerals. Light gives sugar only, so it also needs to pump, digest or hunt.' : 'It has no way to feed.');
    if (top[A.attack] >= 0.01 && !eat) out.push('Eating others is off in this drop, so its hunting gear only costs.');
    return out;
  }
  /* A test tube: the same drop and water, only without mutation. rival: genes that share it half and half, or null. step(ms) works for a while and says if it is done. */
  function trial(genes, water, rival, days, seed) {
    const o = Object.assign({}, water, { seed: seed || 1, rates: NONE, start: rival ? 100 : 200, ancestor: Array.from(rival || genes) }), w = World(o), mine = [], other = []; let lab = 0, life = 0; if (rival) lab = w.release(genes, 100, {}).id;
    const inc = [0, 0, 0, 0], of = i => w.kinds.get(w.types.get(w.c.g[i]).kind).lab === lab;
    function note() { let a = 0; for (const i of w.list) if (of(i)) a++; mine.push(a); other.push(w.pop - a); } note();
    return { mine, other, step(ms) {
      const t0 = Date.now(), end = days * 144; while (Date.now() - t0 < ms && w.step < end && w.pop) { w.tick(); life += w.pop / 144; for (let k = 0; k < 4; k++) inc[k] += w.flow[k]; if (w.step % 144 === 0 || !w.pop) note(); }
      return { done: w.step >= end || !w.pop, part: w.step / end, mine, other, days: w.step / 144, inc, every: w.births ? life / w.births : 0, deaths: w.deaths, full: w.full, body: w.count().perBody, audit: w.audit() };
    } };
  }
  /* All the test tubes for one design: alone once, then three times half and half with the first cell. tell gets news on the way. Returns a function that stops it. */
  function test(genes, water, days, tell) {
    const jobs = [null, 1, 2, 3].map(s => trial(genes, water, s && Array.from(G.ANCESTOR()), days, s || 1)), out = []; let k = 0, stop = false;
    const go = () => { if (stop) return; const r = jobs[k].step(24); if (r.done) { out.push(r); k++; } if (k === jobs.length) return tell({ done: true, days, runs: out }); tell({ part: (k + (r.done ? 0 : r.part)) / jobs.length }); setTimeout(go, 0); };
    setTimeout(go, 0); return () => { stop = true; };
  }
  const U = [S.size, A.divide, 1, 0.42, 20];
  /* Designs to start from, made by hand. */
  const STARTS = [
    { name: 'First cell', genes: Array.from(G.ANCESTOR()) },
    { name: 'Light catcher', genes: [S.light, A.catch, 0.8, 0, 6, S.food, A.uptake, 0.3, 0, 4, ...U] },
    { name: 'Scavenger', genes: [S.dead, A.digest, 0.6, 0, 6, S.food, A.uptake, 0.3, 0, 4, ...U] },
    { name: 'Hunter', genes: [S.food, A.attack, 0.5, 0, 4, S.food, A.uptake, 0.2, 0, 4, S.food, A.swim, 0.05, 0, 4, ...U] },
    { name: 'Rod', genes: [S.food, A.uptake, 0.6, 0, 4, S.size, A.long, 1.4, 0, 0, ...U] },
    { name: 'Leaf', genes: [S.light, A.catch, 0.5, 0, 6, S.food, A.uptake, 0.5, 0, 4, S.size, A.flat, 1.2, 0, 0, S.size, A.long, 0.6, 0, 0, ...U] },
    { name: 'Body builder', genes: [S.food, A.uptake, 0.6, 0, 4, S.food, A.stick, 0.6, 0, 4, ...U] }
  ];
  const api = { senses, budget, faults, trial, test, STARTS };
  if (node) module.exports = api; else root.CellLab = api;
})(typeof self !== 'undefined' ? self : globalThis);
