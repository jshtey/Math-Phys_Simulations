/* Dirt you can dig: a block of soil cells, with loose dirt on the ground above.
   No drawing, no libraries. Works in a page (window.AntSoil) and in Node.

   Units: one cell is 4 mm. A full cell holds 4 loads of dirt, and dirt is only ever moved in whole loads, so the total is exact.
   x runs left to right, y up (H - 1 is the top row of soil), z front to back. D is how far back the soil can be dug.

   LAW   Roof strength: a block of roof as wide as the gap hangs on its two sides (the narrower way across counts). It holds while 2 c >= weight per volume x width.
         c is the soil's stickiness from water: suction stress x tan(friction angle), with suction stress = wetness x suction (Lu and Likos 2006).
   FIT   Suction against wetness: van Genuchten's curve with n = 4, scaled so that the largest suction stress is 1.4 kPa,
         the measured peak for a fine sand (Lu and others 2009: 1,416 Pa).
   MADE  Water moves by a simple rule: it drains down, evens out sideways and dries at the top. Not Darcy's law. */
(function (root) {
  'use strict';
  const CELL = 0.004, FULL = 4, PHI = 33 * Math.PI / 180, RHO = 1600, PORE = 0.4, G = 9.81, PEAK = 1400;
  const curve = s => s <= 0 || s >= 1 ? 0 : s * Math.pow(Math.pow(s, -4 / 3) - 1, 0.25);
  let top = 0; for (let s = 0.001; s < 1; s += 0.001) top = Math.max(top, curve(s));
  const suction = s => PEAK * curve(s) / top;                                            // Pa
  const stick = s => suction(s) * Math.tan(PHI);                                         // Pa
  const safeSpan = s => 2 * stick(s) / ((RHO + 1000 * PORE * Math.min(1, s)) * G);       // m

  const runs = (A, k) => { const o = []; let v = null, n = 0; for (const x of A) { const q = Math.round(x * k); if (q === v) n++; else { if (n) o.push(n, v); v = q; n = 1; } } if (n) o.push(n, v); return o; };

  class Soil {
    constructor(o = {}) {
      const W = this.W = o.W || 120, H = this.H = o.H || 68, D = this.D = o.D || 48, Z = this.Z = o.Z || 48;
      this.rnd = o.rnd || Math.random; this.N = W * H * D;
      this.fill = new Uint8Array(this.N).fill(FULL);          // loads in each cell of soil
      this.heap = new Int16Array(W * Z);                      // loads lying on the ground
      this.wet = new Float32Array(this.N).fill(o.wet ?? 0.35); // part of the pores filled with water
      this.water = new Float32Array(this.N); this.pools = 0;  // water standing in tunnels: part of a cell
      this.damp = o.wet ?? 0.35;                              // what the bottom wick keeps the soil at
      this.added = 0; this.start = this.total(); this.version = 1; this.surface = 1; this.falls = 0; this.fell = [];
      this.open = []; this.listOpen();
    }
    i(x, y, z) { return x + this.W * (y + this.H * z); }
    xyz(i) { const { W, H } = this, x = i % W, r = (i - x) / W, y = r % H; return [x, y, (r - y) / H]; }
    inside(x, y, z) { return x >= 0 && y >= 0 && z >= 0 && x < this.W && y < this.H && z < this.D; }
    free(i) { return this.fill[i] <= 1; }                     // an ant fits through
    total() { let s = 0; for (const f of this.fill) s += f; for (const h of this.heap) s += h; return s; }
    listOpen() { const o = this.open; o.length = 0; for (let i = 0; i < this.N; i++) if (this.fill[i] <= 1) o.push(i); this.opened = this.version; return o; }
    touch(surfaceOnly) { if (surfaceOnly) this.surface++; else { this.version++; this.surface++; } }
    hole(x, z) { return z < this.D && x >= 0 && x < this.W && this.heap[x + this.W * z] === 0 && this.fill[this.i(x, this.H - 1, z)] <= 1; }
    height(x, z) { const s = x + this.W * z; return this.H + this.heap[s] / FULL; }

    take(i, most = FULL) { const k = Math.min(most, this.fill[i]); this.fill[i] -= k; if (k) this.touch(); return k; }
    takeHeap(s, most = FULL) { const k = Math.min(most, this.heap[s]); this.heap[s] -= k; if (k) this.touch(true); return k; }
    // Put loads on the ground. They fall down a hole if there is one.
    drop(x, z, k) { x = Math.max(0, Math.min(this.W - 1, x | 0)); z = Math.max(0, Math.min(this.Z - 1, z | 0)); this.heap[x + this.W * z] += k; this.sink(x, z); this.touch(true); this.busy = 40; }
    sink(x, z) {
      const s = x + this.W * z; if (z >= this.D || !this.heap[s] || this.fill[this.i(x, this.H - 1, z)] >= FULL) return;
      this.heap[s] -= this.fallInto(x, this.H - 1, z, this.heap[s]); this.touch(); }
    // Let k loads fall down the open column under (x, y, z). Returns how many found room.
    fallInto(x, y, z, k) {
      const k0 = k; while (k > 0) { let q = y; if (this.fill[this.i(x, q, z)] >= FULL) break; while (q > 0 && this.fill[this.i(x, q - 1, z)] < FULL) q--; const i = this.i(x, q, z), m = Math.min(k, FULL - this.fill[i]); this.fill[i] += m; k -= m; }
      return k0 - k; }

    // Dirt slides when the step to the next cell is steeper than sand can hold: 3 loads is 37 degrees, 2 loads 27.
    slump() {
      if (!this.busy) return; this.busy--; const { W, Z, heap } = this; let moved = 0;
      for (let q = 0; q < W * Z; q++) { const s = q, h = heap[s]; if (h < 3) continue; const x = s % W, z = (s - x) / W;
        let best = -1, low = h; const r = this.rnd() * 4 | 0;
        for (let k = 0; k < 4; k++) { const d = (k + r) & 3, a = x + (d === 0) - (d === 1), b = z + (d === 2) - (d === 3); if (a < 0 || b < 0 || a >= W || b >= Z) continue; if (heap[a + W * b] < low) { low = heap[a + W * b]; best = a + W * b; } }
        if (best >= 0 && (h - low > 3 || (h - low === 3 && this.rnd() < 0.3))) { heap[s]--; heap[best]++; moved++; this.sink(best % W, best / W | 0); } }
      if (moved) { this.touch(true); this.busy = Math.max(this.busy, 6); } }

    // Is the roof over this open cell too wide for how sticky the soil is?
    span(x, y, z) { if (y + 1 >= this.H) return 0; const f = this.fill, W = this.W, open = (a, c) => { if (a < 0 || a >= W || c < 0 || c >= this.D) return false; const i = this.i(a, y, c); return f[i] <= 1 && f[i + W] >= FULL; }; if (!open(x, z)) return 0;
      let n = 1, m = 1; for (let q = x - 1; open(q, z); q--) n++; for (let q = x + 1; open(q, z); q++) n++; for (let q = z - 1; m < n && open(x, q); q--) m++; for (let q = z + 1; m < n && open(x, q); q++) m++; return Math.min(n, m); }
    holds(x, y, z) { const n = this.span(x, y, z); return !n || n * CELL <= safeSpan(this.wet[this.i(x, y + 1, z)]); }
    caveIns(tries) {
      const o = this.open; if (this.opened !== this.version) this.listOpen(); if (!o.length) return 0; let n = 0;
      for (let t = 0; t < tries; t++) { const [x, y, z] = this.xyz(o[this.rnd() * o.length | 0]); if (y + 1 >= this.H || this.holds(x, y, z)) continue;
        const up = this.i(x, y + 1, z); if (this.fill[up] < FULL) continue; this.fill[up] = 0; this.fallInto(x, y + 1, z, FULL); if (y + 2 === this.H) this.sink(x, z); this.touch(); n++; this.falls++; this.fell.push([x, y, z]); }
      return n; }

    // The player's shovel and bag. Dug dirt goes on the pile; a plug is made from the pile, or from a bag, which is counted.
    shovel(x, y, z) { if (!this.inside(x, y, z)) return 0; const k = this.take(this.i(x, y, z)); if (k) { const a = Math.min(this.W - 2, Math.max(1, x + (this.rnd() * 16 - 8 | 0))), b = Math.min(this.Z - 2, Math.max(1, z + (this.rnd() < 0.5 ? -1 : 1) * (7 + this.rnd() * 8) | 0)); this.drop(a, b, k); } return k; }
    plug(x, y, z) {
      if (!this.inside(x, y, z)) return 0; const i = this.i(x, y, z), need = FULL - this.fill[i]; if (!need) return 0; let got = 0;
      for (let t = 0; t < 400 && got < need; t++) got += this.takeHeap(this.rnd() * this.heap.length | 0, need - got);
      this.added += need - got; this.fill[i] = FULL; this.touch(); return need; }

    pour(x, z, cells) { x = Math.round(x); z = Math.round(z); this.rain = this.rain || []; const L = []; for (let c = -2; c <= 2; c++) for (let d = -2; d <= 2; d++) if (c * c + d * d < 6 && x + d >= 0 && x + d < this.W && z + c >= 0 && z + c < this.Z) L.push([x + d, z + c]); for (const [a, b] of L) this.rain.push([a, b, cells / L.length]); }
    // Water: dt in days for the soil, secs for water running in the tunnels. The soil is done a quarter of its slices at a time.
    wetting(dt, secs) {
      const { W, H, D, wet, water, fill } = this, back = W * H;
      if (this.rain && this.rain.length) { this.rain = this.rain.filter(r => { const q = Math.min(r[2], 0.6 * secs), [a, b] = r; if (b >= D) return false; const s = this.i(a, H - 1, b);
        if (this.hole(a, b)) { water[s] += q; this.pools = 1; } else wet[s] += q / PORE; r[2] -= q; return r[2] > 1e-3; }); this.version++; }
      if (this.pools) { let sum = 0;
        for (const i of (this.opened !== this.version ? this.listOpen() : this.open)) { let w = water[i]; if (w <= 1e-4) { water[i] = 0; continue; } const x = i % W, r = (i - x) / W, y = r % H, z = (r - y) / H;
          if (y > 0 && fill[i - W] <= 1 && water[i - W] < 1) { const m = Math.min(w, 1 - water[i - W]); water[i - W] += m; w -= m; }
          if (w > 0) { for (const [dx, dz, j] of [[-1, 0, i - 1], [1, 0, i + 1], [0, -1, i - back], [0, 1, i + back]]) { if (x + dx < 0 || x + dx >= W || z + dz < 0 || z + dz >= D) continue; if (fill[j] > 1) { const q = Math.min(w, 0.01 * secs * (1 - Math.min(1, wet[j]))); w -= q; wet[j] += q / PORE; continue; } const m = (w - water[j]) * 0.2; if (m > 0) { water[j] += m; w -= m; } }
            if (w > 1 && y < H - 1 && fill[i + W] <= 1) { water[i + W] += w - 1; w = 1; }
            if (y > 0 && fill[i - W] > 1) { const q = Math.min(w, 0.02 * secs * (1 - Math.min(1, wet[i - W]))); w -= q; wet[i - W] += q / PORE; } }
          water[i] = w; sum += w; }
        for (let i = 0; i < this.N; i++) if (water[i] && fill[i] > 1) { wet[i] += water[i] / PORE; water[i] = 0; }
        this.pools = sum > 0.01 ? sum : 0; }
      const n = Math.min(4, D), p = this.phase = ((this.phase || 0) + 1) % n; dt *= n; const k = Math.min(0.24, 4 * dt), dn = Math.min(0.5, 12 * dt), keep = Math.min(1, 0.25 * dt), damp = this.damp; if (this.pools || (this.rain && this.rain.length) || this.wasDamp !== damp) { this.still = null; this.wasDamp = damp; } const still = this.still = this.still || new Uint8Array(D);
      for (let z = p; z < D; z += n) { if (still[z] && !(z && !still[z - 1]) && !(z < D - 1 && !still[z + 1])) continue; let off = 0; for (let s = z * back, y = 0; y < H; y++) for (let x = 0; x < W; x++, s++) { let w = wet[s];
        if (y > 0) { const over = w - 0.45; if (over > 0) { const m = Math.min(over * dn, Math.max(0, 1 - wet[s - W])); w -= m; wet[s - W] += m; } }
        if (w > 1 && y < H - 1) { wet[s + W] += w - 1; w = 1; }
        if (x > 0) { const m = (w - wet[s - 1]) * k * 0.5; w -= m; wet[s - 1] += m; } if (y > 0) { const m = (w - wet[s - W]) * k * 0.15; w -= m; wet[s - W] += m; } if (z > 0) { const m = (w - wet[s - back]) * k * 0.5; w -= m; wet[s - back] += m; }
        w += (damp - w) * keep; wet[s] = w < 0 ? 0 : w > 1 ? 1 : w; const q = Math.abs(w - damp); if (q > off) off = q; } still[z] = off < 0.002 ? 1 : 0; }   // slices at rest are skipped
    }
    // Saves write runs of equal values as [how many, value, ...]: most of the ground is alike
    save() { return { W: this.W, H: this.H, D: this.D, Z: this.Z, runs: 1, fill: runs(this.fill, 1), heap: runs(this.heap, 1), wet: runs(this.wet, 50), water: this.pools ? runs(this.water, 100) : null, damp: this.damp, added: this.added, start: this.start, falls: this.falls }; }
    static load(s, rnd) { const q = new Soil({ W: s.W, H: s.H, D: s.D, Z: s.Z, rnd }), put = (to, v, k) => { if (!s.runs) { for (let i = 0; i < to.length; i++) to[i] = v[i % v.length]; return; } let i = 0; for (let j = 0; j < v.length; j += 2) { to.fill(v[j + 1] / k, i, i + v[j]); i += v[j]; } };
      put(q.fill, s.fill, 1); put(q.heap, s.heap, 1); put(q.wet, s.wet, 50); if (s.water) { put(q.water, s.water, 100); q.pools = 1; } q.damp = s.damp; q.added = s.added; q.start = s.start; q.falls = s.falls; q.busy = 40; q.listOpen(); return q; }
  }
  Object.assign(Soil, { CELL, FULL, stick, suction, safeSpan });
  if (typeof module !== 'undefined') module.exports = Soil; else root.AntSoil = Soil;
})(typeof self !== 'undefined' ? self : this);
