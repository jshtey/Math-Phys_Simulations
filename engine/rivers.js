/* rivers.js: rivers that drop sediment as well as cut, over years to millions of years. An add-on beside mountain.js,
   which stays as it is. No page code, no libraries. Load mountain.js first.

     const m = new Mountain({ n: 200, cell: 320, seed: 7 });
     const r = Rivers.attach(m, { G: 1 });    // from now on m.step(dt) also moves sediment
     m.step(10000);
     r.load       Float32Array  sediment leaving each cell, m3 of rock a year
     r.fill       Float32Array  thickness of what rivers laid down and have not cut again, m
     r.detach()                 back to mountain.js as it was

   THE LAW (Davy and Lague 2009, in the form of Yuan, Braun, Guerit, Rouby and Cordonnier 2019):
     dz/dt = U - K Q^m S + (G p0 / Q) * (sediment coming through)
   The river cuts as in mountain.js and drops a share of its load; the more water, the smaller the share. G has no unit.
   p0 is the mean rain of the map, so with even rain G p0 / Q is G / (drained area). G = 0 is mountain.js itself.
   SOLVED backwards in time, so long steps are stable: add up the load from the peaks down with the last guess of the
   heights, solve the heights from the river mouths up with that load, and repeat until nothing moves (Yuan et al. 2019).
   CHOSEN: lakes keep all sediment until they are full to the brim, then it passes on. Rock that slides and glaciers
   loosened since the last step joins the load (mountain.js alone lets it leave the map). Laid-down sediment is as hard as rock. */
(function (root) {
'use strict';
const TOL = 1e-3, TURNS = 200;     // stop when no height changes by more than this (m), or after this many turns: chosen

function attach(m, o) {
  o = Object.assign({ G: 1, trap: true, debris: true }, o); const N = m.z.length, plain = m.rivers, area = m.cell * m.cell;
  const r = { G: o.G, m, load: new Float32Array(N), fill: new Float32Array(N), turns: 0, left: 0, supply: 0, short: 0 }, b = new Float64Array(N), z = new Float64Array(N), was = new Float64Array(N), qs = new Float64Array(N), f = new Float64Array(N), g = new Float64Array(N), add = new Float64Array(N), level = new Float64Array(N), cut0 = Float64Array.from(m.cut);
  m.rivers = function (dt) {
    // mountain.js lifts the ground itself: with endlessly hard rock its river step does that and cuts nothing
    const hard = this.hardness, river = this.books.river; this.hardness = Infinity; try { plain.call(this, dt); } finally { this.hardness = hard; } if (this.books.river !== river) throw new Error('rivers.js: this version of mountain.js cuts rock that is endlessly hard');
    const { ice, flow, soft, water, cut, router, books, c } = this, { order, to, dist } = router, K = c.K / hard * dt, half = c.m === 0.5; let rain = 0; for (let i = 0; i < N; i++) rain += this.rainfall[i]; rain /= N;
    for (let i = 0; i < N; i++) { b[i] = z[i] = this.z[i]; const own = to[i] === i, iced = ice[i] > c.iceOnLand; f[i] = own || iced ? 0 : K * soft[i] * (half ? Math.sqrt(flow[i]) : Math.pow(flow[i], c.m)) / dist[i]; g[i] = own || iced ? 0 : r.G * rain * area / Math.max(1e-9, flow[i]); const loose = Math.max(0, cut[i] - cut0[i]); add[i] = o.debris ? loose : 0; r.fill[i] = Math.max(0, r.fill[i] - loose); r.supply += add[i] * area; }
    const gather = () => { for (let i = 0; i < N; i++) qs[i] = 0; };       // qs: what arrives from upstream, m of rock over one cell
    let turn = 0, move = Infinity;
    while (move > TOL && turn < TURNS) { turn++; gather(); for (let k = N - 1; k >= 0; k--) { const i = order[k]; if (to[i] !== i) qs[to[i]] += Math.max(0, qs[i] + add[i] + b[i] - z[i]); }
      move = 0; for (let k = 0; k < N; k++) { const i = order[k], q = to[i]; if (q === i) { level[i] = z[i] + ice[i]; continue; } const w = level[q], come = qs[i] + add[i]; let v = b[i];
        if (f[i] > 0) { if (b[i] + ice[i] <= w) { if (o.trap && r.G > 0) v = Math.min(Math.max(b[i], w), b[i] + come); else v = Math.min(Math.max(b[i], w), b[i] + g[i] * come / (1 + g[i])); }
          else { v = (b[i] * (1 + g[i]) + g[i] * come + f[i] * w) / (1 + g[i] + f[i]); if (v < w) v = Math.min(w, b[i]); } }    // the cell's own rock counts in its load too
        const d = Math.abs(v - z[i]); if (d > move) move = d; z[i] = v; level[i] = Math.max(w, v + ice[i]); } }
    // last pass, from the peaks down: no cell may drop more than really arrives, so the books close exactly
    gather(); let gone = 0; for (let k = N - 1; k >= 0; k--) { const i = order[k]; if (to[i] === i) { r.left += (qs[i] + add[i]) * area; r.load[i] = (qs[i] + add[i]) * area / dt; continue; } let d = b[i] - z[i]; const come = qs[i] + add[i]; if (come + d < 0) { r.short += -(come + d) * area; d = -come; }
      z[i] = b[i] - d; qs[to[i]] += come + d; r.load[i] = (come + d) * area / dt; gone += d; if (d > 0) { const loose = Math.min(r.fill[i], d); r.fill[i] -= loose; cut[i] += d - loose; } else r.fill[i] -= d; }
    for (let k = 0; k < N; k++) { const i = order[k]; this.z[i] = z[i]; water[i] = to[i] === i ? z[i] : Math.max(water[to[i]], z[i] + ice[i]); cut0[i] = cut[i]; }
    books.river += gone; r.turns = turn; r.stuck = move > TOL; };
  r.waiting = () => { let s = 0; for (let i = 0; i < N; i++) s += Math.max(0, m.cut[i] - cut0[i]); return s * area; };   // m3 loosened by slides and ice that joins the rivers in the next step
  r.detach = () => { delete m.rivers; return m; };
  return r;
}
const Rivers = { attach, TOL, TURNS };
if (typeof module !== 'undefined' && module.exports) module.exports = Rivers; else root.Rivers = Rivers;
})(typeof self !== 'undefined' ? self : this);
