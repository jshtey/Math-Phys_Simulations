/* Dirt you can dig: a thin sheet of soil cells behind glass, with loose dirt on the ground above.
   No drawing, no libraries. Works in a page (window.AntSoil) and in Node.

   Units: one cell is 4 mm. A full cell holds 4 loads of dirt, and dirt is only ever moved in whole loads, so the total is exact.
   x runs along the glass, y up (H - 1 is the top row of soil), z away from the glass.

   LAW   Roof strength: a block of roof as wide as the gap hangs on its two sides. It holds while 2 c >= weight per volume x width.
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

  class Soil {
    constructor(o = {}) {
      const W = this.W = o.W || 120, H = this.H = o.H || 68, D = this.D = o.D || 4, Z = this.Z = o.Z || 56;
      this.rnd = o.rnd || Math.random; this.N = W * H * D;
      this.fill = new Uint8Array(this.N).fill(FULL);          // loads in each cell of soil
      this.heap = new Int16Array(W * Z);                      // loads lying on the ground
      this.wet = new Float32Array(W * H).fill(o.wet ?? 0.35); // part of the pores filled with water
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
    span(x, y, z) { let a = x, b = x; const open = q => q >= 0 && q < this.W && this.fill[this.i(q, y, z)] <= 1 && y + 1 < this.H && this.fill[this.i(q, y + 1, z)] >= FULL; if (!open(x)) return 0; while (open(a - 1)) a--; while (open(b + 1)) b++; return b - a + 1; }
    holds(x, y, z) { const n = this.span(x, y, z); return !n || n * CELL <= safeSpan(this.wet[x + this.W * (y + 1)]); }
    caveIns(tries) {
      const o = this.open; if (this.opened !== this.version) this.listOpen(); if (!o.length) return 0; let n = 0;
      for (let t = 0; t < tries; t++) { const [x, y, z] = this.xyz(o[this.rnd() * o.length | 0]); if (y + 1 >= this.H || this.holds(x, y, z)) continue;
        const up = this.i(x, y + 1, z); if (this.fill[up] < FULL) continue; this.fill[up] = 0; this.fallInto(x, y + 1, z, FULL); if (y + 2 === this.H) this.sink(x, z); this.touch(); n++; this.falls++; this.fell.push([x, y, z]); }
      return n; }

    // The player's shovel and bag. Dug dirt goes on the pile; a plug is made from the pile, or from a bag, which is counted.
    shovel(x, y, z) { if (!this.inside(x, y, z)) return 0; const k = this.take(this.i(x, y, z)); if (k) { const a = Math.min(this.W - 2, Math.max(1, x + (this.rnd() * 16 - 8 | 0))), b = 14 + this.rnd() * 14 | 0; this.drop(a, b, k); } return k; }
    plug(x, y, z) {
      if (!this.inside(x, y, z)) return 0; const i = this.i(x, y, z), need = FULL - this.fill[i]; if (!need) return 0; let got = 0;
      for (let t = 0; t < 400 && got < need; t++) got += this.takeHeap(this.rnd() * this.heap.length | 0, need - got);
      this.added += need - got; this.fill[i] = FULL; this.touch(); return need; }

    pour(x, z, cells) { x = Math.max(0, Math.min(this.W - 1, Math.round(x))); this.rain = this.rain || []; for (let d = -3; d <= 3; d++) { const a = x + d; if (a < 0 || a >= this.W) continue; this.rain.push([a, cells / 7]); } }
    // Water: dt in days for the soil, secs for water running in the tunnels.
    wetting(dt, secs) {
      const { W, H, D, wet, water, fill } = this;
      if (this.rain && this.rain.length) { this.rain = this.rain.filter(r => { const q = Math.min(r[1], 0.6 * secs), a = r[0]; let holeZ = -1; for (let z = 0; z < D; z++) if (this.hole(a, z)) holeZ = z;
        if (holeZ >= 0) { water[this.i(a, H - 1, holeZ)] += q; this.pools = 1; } else { const s = a + W * (H - 1); wet[s] += q / (PORE * D); } r[1] -= q; return r[1] > 1e-3; }); this.version++; }
      if (this.pools) { let sum = 0;
        for (const i of (this.opened !== this.version ? this.listOpen() : this.open)) { let w = water[i]; if (w <= 1e-4) { water[i] = 0; continue; } const x = i % W, r = (i - x) / W, y = r % H, z = (r - y) / H;
          if (y > 0 && fill[i - W] <= 1 && water[i - W] < 1) { const m = Math.min(w, 1 - water[i - W]); water[i - W] += m; w -= m; }
          if (w > 0) { for (const [dx, dz, j] of [[-1, 0, i - 1], [1, 0, i + 1], [0, -1, i - W * H], [0, 1, i + W * H]]) { if (x + dx < 0 || x + dx >= W || z + dz < 0 || z + dz >= D || fill[j] > 1) continue; const m = (w - water[j]) * 0.2; if (m > 0) { water[j] += m; w -= m; } }
            if (w > 1 && y < H - 1 && fill[i + W] <= 1) { water[i + W] += w - 1; w = 1; }
            const s = x + W * y, soak = Math.min(w, 0.03 * secs * (1 - Math.min(1, wet[s]))); w -= soak; wet[s] += soak / (PORE * D); if (y > 0) { const q = Math.min(w, 0.02 * secs * (1 - Math.min(1, wet[s - W]))); w -= q; wet[s - W] += q / (PORE * D); } }
          water[i] = w; sum += w; }
        for (let i = 0; i < this.N; i++) if (water[i] && fill[i] > 1) { wet[i % (W * H)] += water[i] / (PORE * D); water[i] = 0; }
        this.pools = sum > 0.01 ? sum : 0; }
      const k = Math.min(0.24, 4 * dt), dn = Math.min(0.5, 12 * dt), keep = Math.min(1, 0.25 * dt);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = x + W * y; let w = wet[s];
        if (y > 0) { const over = Math.max(0, w - 0.45), m = Math.min(over * dn, Math.max(0, 1 - wet[s - W])); w -= m; wet[s - W] += m; }
        if (w > 1 && y < H - 1) { wet[s + W] += w - 1; w = 1; }
        if (x > 0) { const m = (w - wet[s - 1]) * k * 0.5; w -= m; wet[s - 1] += m; } if (y > 0) { const m = (w - wet[s - W]) * k * 0.15; w -= m; wet[s - W] += m; }
        wet[s] = Math.max(0, Math.min(1, w + (this.damp - w) * keep)); }
    }
    save() { return { W: this.W, H: this.H, D: this.D, Z: this.Z, fill: Array.from(this.fill), heap: Array.from(this.heap), wet: Array.from(this.wet, v => Math.round(v * 1000) / 1000), water: this.pools ? Array.from(this.water, v => Math.round(v * 1e3) / 1e3) : null, damp: this.damp, added: this.added, start: this.start, falls: this.falls }; }
    static load(s, rnd) { const q = new Soil({ W: s.W, H: s.H, D: s.D, Z: s.Z, rnd }); q.fill.set(s.fill); q.heap.set(s.heap); q.wet.set(s.wet); if (s.water) { q.water.set(s.water); q.pools = 1; } q.damp = s.damp; q.added = s.added; q.start = s.start; q.falls = s.falls; q.busy = 40; q.listOpen(); return q; }
  }
  Object.assign(Soil, { CELL, FULL, stick, suction, safeSpan });
  if (typeof module !== 'undefined') module.exports = Soil; else root.AntSoil = Soil;
})(typeof self !== 'undefined' ? self : this);
