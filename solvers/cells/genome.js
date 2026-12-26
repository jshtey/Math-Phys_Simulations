/* The gene space of Cells. It knows nothing about the page, the drop or the units; world.js gives it senses and gets actions back.

   A gene is one rule: "when I sense S, do A, this strongly".
   It is five numbers: [sense, action, weight, threshold, slope]
     push = weight / (1 + exp(-slope * (sensed - threshold)))       sensed is always 0 to 1
   A negative weight holds the action back. A negative slope means "when I sense little of it".
   All pushes on one action add up; below zero counts as zero. That sum is the action's level.

   The list of senses and actions, this formula and every mutation rate are CHOSEN. */
(function (root) {
  'use strict';
  const SENSES = ['light', 'food', 'dead', 'touch', 'signal', 'energy', 'size'];
  const ACTIONS = ['catch', 'uptake', 'digest', 'attack', 'stick', 'divide', 'swim', 'turn', 'send', 'long', 'flat'];     // long and flat are the cell's form: how stretched and how flattened it grows
  const S = Object.fromEntries(SENSES.map((n, i) => [n, i])), A = Object.fromEntries(ACTIONS.map((n, i) => [n, i]));
  const NS = SENSES.length, NA = ACTIONS.length, LEN = 5;
  const MAX_GENES = 64;                       // CHOSEN: room for growth, only there to protect the computer
  const LIMIT = { w: 2, t0: -0.2, t1: 1.2, k: 20 };

  // CHOSEN: chance for each gene at each copy. Real cells mutate far less, but there are far more of them.
  const RATES = { tweak: 0.010, copy: 0.002, lose: 0.002, sense: 0.0015, action: 0.0015 };

  // The one kind of cell the drop starts with: it pumps in dissolved food, and divides once it is large.
  const ANCESTOR = () => new Float64Array([S.food, A.uptake, 0.6, 0.0, 4, S.size, A.divide, 1.0, 0.42, 20]);

  const count = g => g.length / LEN;
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

  /* Adds up the pushes. sensed: NS numbers 0 to 1. out: NA levels. turn: NS signed pushes, because where a cell turns depends on what it follows. */
  function express(g, sensed, out, turn) {
    for (let a = 0; a < NA; a++) out[a] = 0;
    for (let s = 0; s < NS; s++) turn[s] = 0;
    for (let q = 0; q < g.length; q += LEN) {
      const s = g[q], a = g[q + 1], p = g[q + 2] / (1 + Math.exp(-g[q + 4] * (sensed[s] - g[q + 3])));
      if (a === A.turn) { turn[s] += p; out[a] += Math.abs(p); } else out[a] += p;
    }
    for (let a = 0; a < NA; a++) if (out[a] < 0) out[a] = 0;
  }

  /* Returns the same genome and 0, or a changed copy and how many changes it has. can: which actions exist in this run. */
  function mutate(g, rnd, rates, can) {
    const r = rates || RATES, n = count(g), all = r.tweak + r.copy + r.lose + r.sense + r.action;
    let out = null, made = 0;
    for (let i = n - 1; i >= 0; i--) {        // from the end, so that places stay right while genes come and go
      const u = rnd(); if (u >= all) continue;
      if (!out) out = Array.from(g);
      const q = i * LEN; let v = u;
      if ((v -= r.tweak) < 0) {
        const c = rnd();
        if (c < 0.4) out[q + 2] = clamp(out[q + 2] + 0.25 * rnd.normal(), -LIMIT.w, LIMIT.w);
        else if (c < 0.7) out[q + 3] = clamp(out[q + 3] + 0.15 * rnd.normal(), LIMIT.t0, LIMIT.t1);
        else if (c < 0.95) out[q + 4] = clamp(out[q + 4] + 3 * rnd.normal(), -LIMIT.k, LIMIT.k);
        else out[q + 4] = -out[q + 4];
      } else if ((v -= r.copy) < 0) { if (out.length / LEN >= MAX_GENES) continue; out.splice(q, 0, ...out.slice(q, q + LEN)); }
      else if ((v -= r.lose) < 0) { if (out.length <= LEN) continue; out.splice(q, LEN); }
      else if ((v -= r.sense) < 0) out[q] = other(out[q], NS, rnd, null);
      else out[q + 1] = other(out[q + 1], NA, rnd, can);
      made++;
    }
    return made ? { genes: new Float64Array(out), made } : { genes: g, made: 0 };
  }
  function other(now, n, rnd, can) { for (;;) { const x = Math.floor(rnd() * n); if (x !== now && (!can || can[x])) return x; } }

  /* Which actions a genome can really reach, as bits. Used only to name kinds and draw the family tree, never by the simulation. */
  function mask(g) {
    const top = new Float64Array(NA);
    for (let q = 0; q < g.length; q += LEN) {
      const w = g[q + 2], lo = 1 / (1 + Math.exp(g[q + 4] * g[q + 3])), hi = 1 / (1 + Math.exp(-g[q + 4] * (1 - g[q + 3])));
      const m = Math.abs(w) * Math.max(lo, hi); if (g[q + 1] === A.turn || w > 0) top[g[q + 1]] += m;
    }
    let b = 0; for (let a = 0; a < NA; a++) if (top[a] > (a === A.divide ? 0.5 : 0.05)) b |= 1 << a;
    return b;
  }

  const api = { SENSES, ACTIONS, S, A, NS, NA, LEN, MAX_GENES, LIMIT, RATES, ANCESTOR, count, express, mutate, mask };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CellGenome = api;
})(typeof self !== 'undefined' ? self : globalThis);
