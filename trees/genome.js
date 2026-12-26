/* The gene space of trees. No page, no physics and no shapes in here: only rules, and how they add up, change and mix.

   A gene is one rule: "when I sense S, while signal G is on, do A, this strongly, above this threshold".
     [sense, gate, act, weight, threshold, slope]
     push = weight * gate / (1 + exp(-slope * (sensed - threshold)))        sensed is 0 to 1
   gate: 0 = always; k = while signal k is on; -k = while it is off (a number between is partly on).
   A sense can also be a signal, and an act can also be a signal. So genes switch each other on and off:
     s_next = f(sum of pushes on it),   f(x) = x^2 / (x^2 + 1/4) for x > 0, otherwise 0
   A genome is a list of genes of any length. The order does not matter.

   Started from solver 93 (cells/genome.js). New: signals, gates, signed acts, crossing, and the path between two genomes.
   The lists of senses and acts, both formulas and all rates are CHOSEN. This is a made-up gene model, not biology. */
(function (root) {
  'use strict';
  const SENSES = ['always', 'light', 'up', 'high', 'far', 'old', 'side', 'water', 'sent', 'since', 'season', 'chance', 'strain', 'food'];
  const ACTS = ['grow', 'rise', 'seek', 'coil', 'split', 'spread', 'twist', 'share', 'leaf', 'broad', 'flat', 'last', 'stop', 'shed', 'send', 'thick', 'dense', 'right'];
  const SIGNED = new Set(['rise', 'seek', 'coil', 'right']);          // these may be negative: down, away from the light, the other way round
  const NSIG = 6, NS = SENSES.length, NA = ACTS.length, LEN = 6, MAX_GENES = 80;
  const S = {}, A = {}; SENSES.forEach((n, i) => S[n] = i); ACTS.forEach((n, i) => A[n] = i);
  for (let k = 1; k <= NSIG; k++) { S['s' + k] = NS + k - 1; A['s' + k] = NA + k - 1; }
  const LIMIT = { w: 4, t0: -0.3, t1: 1.3, k: 30 };
  const RATES = { tweak: 0.12, copy: 0.02, lose: 0.02, sense: 0.015, act: 0.015, gate: 0.015, fresh: 0.05 };   // chance per gene at each birth; fresh: per genome
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x, signed = Uint8Array.from(ACTS, n => SIGNED.has(n) ? 1 : 0);

  const gene = (sense, act, w, t = 0, k = 10, gate = 0) => [S[sense], gate, A[act], w, t, k];
  const count = g => g.length / LEN;
  const make = list => new Float64Array(list.flat());

  /* sensed: NS + NSIG numbers, signals last. out: NA + NSIG. only: a list of gene places to run instead of all. */
  function express(g, sensed, out, only) {
    out.fill(0); const n = only ? only.length : g.length;
    for (let i = 0; i < n; i += only ? 1 : LEN) {
      const q = only ? only[i] : i, x = g[q + 5] * (sensed[g[q]] - g[q + 4]), gt = g[q + 1]; let p = g[q + 3];
      if (x < 30) { if (x < -30) continue; p /= 1 + Math.exp(-x); }
      if (gt) p *= gt > 0 ? sensed[NS + gt - 1] : 1 - sensed[NS - gt - 1];
      out[g[q + 2]] += p;
    }
    for (let a = 0; a < NA; a++) if (out[a] < 0 && !signed[a]) out[a] = 0;
    return out;
  }
  function step(out, sig) { for (let k = 0; k < NSIG; k++) { const x = out[NA + k]; sig[k] = x > 0 ? x * x / (x * x + 0.25) : 0; } }
  const placesFor = (g, acts) => { const o = []; for (let q = 0; q < g.length; q += LEN) if (acts.includes(g[q + 2])) o.push(q); return o; };

  const pick = (rnd, n) => Math.floor(rnd() * n);
  function randomGene(rnd) {
    const sig = () => 1 + pick(rnd, NSIG), sense = rnd() < 0.2 ? NS + sig() - 1 : rnd() < 0.3 ? 0 : pick(rnd, NS), act = rnd() < 0.15 ? NA + sig() - 1 : pick(rnd, NA);
    return [sense, rnd() < 0.7 ? 0 : sig() * (rnd() < 0.5 ? -1 : 1), act, clamp(rnd.normal() * 1.2, -LIMIT.w, LIMIT.w), sense ? rnd() : -0.3, (rnd() < 0.5 ? -1 : 1) * (4 + 16 * rnd()) * (sense ? 1 : 0) + (sense ? 0 : 20)];
  }
  /* A random genome. The first genes only make sure that something grows: tips grow, split, turn round and carry leaves, each by a random amount. */
  function random(rnd, extra) {
    const u = (a, b) => a + (b - a) * rnd(), l = [
      gene('always', 'grow', u(0.5, 2.5), -0.3, 20), gene('since', 'split', u(0.6, 2.2), u(0.05, 0.75), 20), gene('always', 'spread', u(0.2, 1.1), -0.3, 20), gene('always', 'twist', u(0.2, 1), -0.3, 20),
      gene('always', 'leaf', u(0.5, 3), -0.3, 20), gene('always', 'last', u(0.1, 1.5), -0.3, 20), gene('always', 'thick', u(0.5, 3), -0.3, 20), gene('always', 'dense', u(0.4, 1.5), -0.3, 20),
      gene('up', 'rise', u(0, 1.5), u(0.3, 1), -10), gene('always', 'send', u(0, 1.5), -0.3, 20), gene('sent', 'grow', u(-2, 0.3), u(0.1, 0.8), 10), gene('strain', 'thick', u(0, 4), u(0.1, 0.5), 10), gene('always', 'broad', u(0, 4), -0.3, 20)];
    const n = extra ?? 4 + pick(rnd, 14); for (let i = 0; i < n; i++) l.push(randomGene(rnd));
    return make(l);
  }
  /* A changed copy. force = how much stronger than the usual rates. */
  function mutate(g, rnd, force = 1, rates = RATES) {
    const out = []; let made = 0; const hit = r => rnd() < r * force && ++made;
    for (let q = 0; q < g.length; q += LEN) {
      const e = Array.from(g.subarray(q, q + LEN));
      if (g.length > LEN * 2 && hit(rates.lose)) continue;
      if (hit(rates.copy)) out.push(e.slice());                                  // a copy adds its push again, and then can drift: a new direction in the space
      if (hit(rates.tweak)) { const c = rnd(); if (c < 0.5) e[3] = clamp(e[3] + 0.4 * rnd.normal(), -LIMIT.w, LIMIT.w); else if (c < 0.8) e[4] = clamp(e[4] + 0.15 * rnd.normal(), LIMIT.t0, LIMIT.t1); else if (c < 0.97) e[5] = clamp(e[5] + 4 * rnd.normal(), -LIMIT.k, LIMIT.k); else e[5] = -e[5]; }
      if (hit(rates.sense)) e[0] = pick(rnd, NS + NSIG);
      if (hit(rates.act)) e[2] = pick(rnd, NA + NSIG);
      if (hit(rates.gate)) e[1] = rnd() < 0.5 ? 0 : (1 + pick(rnd, NSIG)) * (rnd() < 0.5 ? -1 : 1);
      out.push(e);
    }
    if (hit(rates.fresh)) out.push(randomGene(rnd));
    while (out.length > MAX_GENES) out.splice(pick(rnd, out.length), 1);
    return { genes: make(out), made };
  }
  /* Pairs up genes with the same sense, gate and act, nearest numbers first. Gives [a or null, b or null] for each. */
  function align(a, b) {
    const A1 = [], B1 = [], out = []; for (let q = 0; q < a.length; q += LEN) A1.push(Array.from(a.subarray(q, q + LEN))); for (let q = 0; q < b.length; q += LEN) B1.push(Array.from(b.subarray(q, q + LEN)));
    for (const e of A1) { let best = -1, d = 1e9; B1.forEach((f, i) => { if (f && f[0] === e[0] && f[1] === e[1] && f[2] === e[2]) { const v = Math.abs(f[3] - e[3]) + Math.abs(f[4] - e[4]) + Math.abs(f[5] - e[5]) / 20; if (v < d) { d = v; best = i; } } }); out.push([e, best < 0 ? null : B1[best]]); if (best >= 0) B1[best] = null; }
    for (const f of B1) if (f) out.push([null, f]); return out;
  }
  function cross(a, b, rnd) { const o = []; for (const [e, f] of align(a, b)) { const g = rnd() < 0.5 ? e : f; if (g) o.push(g); } return o.length > 1 ? make(o) : new Float64Array(a); }
  /* The straight line between two genomes. A gene that only one of them has fades to weight 0, which is the same as not having it. */
  function between(a, b, t) {
    if (t <= 0) return new Float64Array(a); if (t >= 1) return new Float64Array(b);
    return make(align(a, b).map(([e, f]) => e && f ? [e[0], e[1], e[2], e[3] + (f[3] - e[3]) * t, e[4] + (f[4] - e[4]) * t, e[5] + (f[5] - e[5]) * t] : e ? [e[0], e[1], e[2], e[3] * (1 - t), e[4], e[5]] : [f[0], f[1], f[2], f[3] * t, f[4], f[5]]));
  }
  /* a + x (b - a) + y (c - a), for a flat map through the space. x and y may leave 0 to 1. */
  function plane(a, b, c, x, y) {
    const keys = [], put = (g, w) => { for (let q = 0; q < g.length; q += LEN) keys.push([g[q], g[q + 1], g[q + 2], g[q + 3] * w, g[q + 4], g[q + 5]]); };
    const wa = 1 - x - y; if (Math.abs(wa) > 1e-6) put(a, wa); if (Math.abs(x) > 1e-6) put(b, x); if (Math.abs(y) > 1e-6) put(c, y); return make(keys);
  }
  const distance = (a, b) => Math.sqrt(align(a, b).reduce((s, [e, f]) => s + (e && f ? (e[3] - f[3]) ** 2 + (e[4] - f[4]) ** 2 + ((e[5] - f[5]) / 20) ** 2 : (e || f)[3] ** 2), 0));
  const text = g => { const o = []; for (let q = 0; q < g.length; q += LEN) o.push([g[q], g[q + 1], g[q + 2], +g[q + 3].toFixed(3), +g[q + 4].toFixed(3), +g[q + 5].toFixed(2)].join(',')); return o.join(';'); };
  function parse(t) {
    const l = String(t).trim().split(';').filter(Boolean).slice(0, MAX_GENES * 3).map(e => { const v = e.split(',').map(Number); if (v.length !== LEN || v.some(x => !isFinite(x))) throw Error('A gene needs six numbers'); const i = (x, a, b) => clamp(Math.round(x), a, b); return [i(v[0], 0, NS + NSIG - 1), i(v[1], -NSIG, NSIG), i(v[2], 0, NA + NSIG - 1), clamp(v[3], -LIMIT.w * 3, LIMIT.w * 3), clamp(v[4], -1, 2), clamp(v[5], -60, 60)]; });
    if (!l.length) throw Error('No genes'); return make(l);
  }
  const api = { SENSES, ACTS, SIGNED, S, A, NS, NA, NSIG, LEN, MAX_GENES, LIMIT, RATES, gene, make, count, express, step, placesFor, random, randomGene, mutate, align, cross, between, plane, distance, text, parse };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TreeGenome = api;
})(typeof self !== 'undefined' ? self : globalThis);
