/* coast.js: what waves do to a shore. No page code, no libraries.

     const k = new Coast({ n, cell, z, loose });            // z: ground, m above the sea; loose: sand and soil on the rock, m (part of z)
     k.setWaves(1.5, 8, [{ from: 270, share: 1 }]);         // height m, period s, where they come from
     k.advance(10);                                         // years. Changes z and loose

   1. SAND ALONG THE SHORE. Waves that meet the shore at an angle push sand along it: the CERC formula (a fit), Q = K' Hb^2.5 sin a cos a at the breakers.
      Put in terms of deep water with two laws, energy along a wave ray and Snell's law of bending, it is  Q = K2 H^(12/5) T^(1/5) cos^(6/5) a sin a,
      the form used by Ashton and Murray (2006; the paper was not open, the form is derived again in deepWater()). It has its maximum at 42 degrees: waves that come in
      flatter than that make bumps on the shore grow, which is how capes and spits begin.
   2. CLIFFS. Waves cut rock at the waterline and what stands above falls. FIT: the median rates of 1,680 cliffs (GlobR2C2, Premaillon et al. 2018, from the abstract):
      2.9, 10 and 23 cm a year in hard, medium and weak rock, scaled by the waves' power. A wide shallow shelf or a beach in front takes the force out (choices).
   3. ACROSS THE SHORE sand settles to a slope the waves keep: FIT, one slope for sand (choice, 0.02).
   LAWS: sand adds up; refraction over even contours. SIMPLIFIED: no tides, storms, currents or river jets; islands shade the shore with straight
   shadows, so waves do not bend round them; the zone that waves stir ends at a fixed depth.   UNITS: meters, years; seconds for T. */
(function (root) {
'use strict';
const YEAR = 365.25 * 86400;
const C = { K: 0.39, breaks: 0.78, water: 1025, quartz: 2650, pores: 0.4, g: 9.81,   // CERC's constant for the significant height; breaking height over depth (usual values, from memory)
  beach: 0.02, berm: 2,                      // slope the waves keep sand at, and how high they throw it, m (choices)
  busy: 0.1,                                 // share of the year with waves as high as the one given (choice)
  rates: [[0.3, 0.23], [1, 0.10], [3, 0.029]],   // hardness and retreat, m a year, in waves of 1.5 m. Which hardness is which class is a choice
  shelf: 400, cover: 3, sandy: 0.25 };      // m of shelf and m of sand that cut the attack to a third; share of eroded rock that stays as sand (choices)
class Coast {
  constructor(o) { this.n = o.n; this.cell = o.cell; this.z = o.z; this.loose = o.loose; this.soft = o.soft || null; this.hardness = o.hardness || 1; this.c = Object.assign({}, C, o.constants); const N = o.n * o.n; this.year = 0; this.lost = 0; this.cut = 0; this.out = 0; this.moved = 0;
    for (const k of ['p', 'nx', 'ny', 'qx', 'qy', 't', 'att']) this[k] = new Float32Array(N); this.band = new Int32Array(N); this.age = 1e9; this.wrap = o.wrap || false; this.setWaves(1.5, 8, [{ from: 270, share: 1 }]); }
  setWaves(H, T, dirs) { const s = dirs.reduce((a, w) => a + w.share, 0) || 1; this.H = H; this.T = T; this.dirs = dirs.map(w => ({ x: -Math.sin(w.from * Math.PI / 180), y: Math.cos(w.from * Math.PI / 180), share: w.share / s })); this.closure = Math.max(3, 6.75 * H * 0.7); this.K2 = Coast.deepWater(this.c) * Math.pow(H, 2.4) * Math.pow(T, 0.2) * YEAR * this.c.busy; this.age = 1e9; return this; }   // closure: depth where waves stop moving sand (after Birkemeier, 1.57 times the storm height; with storms three times the usual, less a share: choice)
  // Where the shore is, which way it faces, and how much of each wave reaches it. p runs from 0 at the depth waves reach to 1 on top of the beach
  look() { const { n, cell, z, p, nx, ny, t, band, att, dirs, c } = this, fresh = !this.sees || this.age >= 25, S = dirs.length, sees = this.sees && this.sees.length === n * n * S ? this.sees : (this.sees = new Uint8Array(n * n * S), this.force = new Float32Array(n * n * S), this.sees), force = this.force; if (fresh) sees.fill(2); // 2: not looked yet. The shadows are worked out again every 25 rounds
    const D = this.closure, B = c.berm, N = n * n; let m = 0;
    for (let i = 0; i < N; i++) t[i] = Math.max(0, Math.min(1, (z[i] + D) / (D + B)));
    // smooth twice over three cells, so that the facing is not that of single cells
    for (let r = 0; r < 2; r++) { const a = r ? p : t, b = r ? t : p; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const e = this.wrap ? (x + 1) % n : Math.min(n - 1, x + 1), w = this.wrap ? (x + n - 1) % n : Math.max(0, x - 1), s = Math.min(n - 1, y + 1), u = Math.max(0, y - 1); b[y * n + x] = (4 * a[y * n + x] + 2 * (a[y * n + e] + a[y * n + w] + a[s * n + x] + a[u * n + x]) + a[s * n + e] + a[s * n + w] + a[u * n + e] + a[u * n + w]) / 16; } } p.set(t);
    for (let y = 1; y < n - 1; y++) for (let x = 0; x < n; x++) { if (!this.wrap && (x === 0 || x === n - 1)) continue; const i = y * n + x, e = y * n + (x + 1) % n, w = y * n + (x + n - 1) % n, gx = (p[e] - p[w]) / (2 * cell), gy = (p[i + n] - p[i - n]) / (2 * cell), g = Math.hypot(gx, gy); if (fresh) att[i] = 0; this.qx[i] = this.qy[i] = 0;
      if (g * cell < 1e-3 || z[i] > B + 60 && z[i] > cell) { if (!(z[i] > -D && z[i] < B)) continue; } band[m++] = i; const ax = g > 0 ? gx / g : 0, ay = g > 0 ? gy / g : 0; nx[i] = ax; ny[i] = ay; let along = 0, hit = 0;
      for (let r = 0; r < S; r++) { const w0 = dirs[r], cs = w0.x * ax + w0.y * ay, at = i * S + r; if (cs <= 0) continue; if (sees[at] === 2) { const o = this.ray(x, y, w0); sees[at] = o.free; force[at] = o.force; } if (!sees[at]) continue; const open = { free: 1, force: force[at] }; const sn = ax * w0.y - ay * w0.x; along += w0.share * open.free * Math.pow(cs, 1.2) * sn; hit += w0.share * open.free * cs * open.force; }
      const q = this.K2 * along * g; this.qx[i] = -ay * q; this.qy[i] = ax * q; att[i] = hit; } this.m = m; this.age = fresh ? 1 : this.age + 1; }
  // Back along the wave to the open sea: land in the way stops it. Counts the shelf it has to cross
  ray(x, y, w) { const { n, cell, z } = this, D = 1.3 * this.H, s = Math.max(Math.abs(w.x), Math.abs(w.y)), dx = -w.x / s, dy = -w.y / s; let X = x, Y = y, shelf = 0, wet = 0; for (let k = 1; k < 3 * n; k++) { X += dx; Y += dy; let a = Math.round(X); const b = Math.round(Y); if (this.wrap) a = (a % n + n) % n; else if (a < 0 || a >= n) break; if (b < 0 || b >= n) break; const h = z[b * n + a]; if (h > 0.5) { if (wet > 2 || k > 6) return { free: 0, force: 0 }; continue; } wet++; if (h > -D) shelf += cell / s; if (this.wrap && k > n && wet > n) break; }
    return { free: 1, force: Math.exp(-Math.max(0, shelf - cell) / this.c.shelf) }; }
  rate() { const r = this.c.rates, x = Math.log(this.hardness), a = r.map(q => [Math.log(q[0]), Math.log(q[1])]); const k = x < a[1][0] ? 0 : 1, s = (a[k + 1][1] - a[k][1]) / (a[k + 1][0] - a[k][0]); return Math.exp(a[k][1] + s * (x - a[k][0])) * (this.H / 1.5) ** 2 * (this.T / 8); }   // power of deep-water waves goes as H^2 T
  /* sandYears: how many of these years the sand along the shore moves (all, if left out). A shore finds its shape in years, cliffs take centuries, so a long run may move sand for a part only */
  advance(years, budget, sandYears) { const { n, cell, z, loose, qx, qy, band, t, c } = this, D = this.closure, B = c.berm, t0 = Date.now(), area = cell * cell; let left = years, sands = sandYears === undefined ? years : sandYears; const far = Math.max(5, 0.3 * cell / Math.max(0.01, this.rate())); if (!(this.H > 0)) { this.year += years; return years; }
    const spread = 2 * this.K2 / (D + B), dt0 = Math.min(20, 0.2 * cell * cell / Math.max(1e-9, spread)), kx = 0.12 * cell * cell; const right = i => i % n === n - 1 ? (this.wrap ? i - n + 1 : -1) : i + 1;
    while (left > 1e-9) { this.look(); const m = this.m; t.fill(0); let sandy = false; for (let k = 0; k < m && !sandy; k++) sandy = loose[band[k]] > 0.05 && (qx[band[k]] !== 0 || qy[band[k]] !== 0); if (sandy && sands <= 1e-9) { sandy = false; qx.fill(0); qy.fill(0); } if (!sandy) this.age = 99;
      const dt = Math.min(left, sandy ? dt0 : far); if (sandy) sands -= dt;
      // along the shore: each cell passes sand on through the faces its flow points at, never more than it has
      for (let k = 0; k < m; k++) { const i = band[k], ex = qx[i], ey = qy[i]; let want = (Math.abs(ex) + Math.abs(ey)) * dt / cell; if (!(want > 0) || !(loose[i] > 0)) continue; const f = Math.min(1, 0.5 * loose[i] / want), a = ex * dt / cell * f, b = ey * dt / cell * f, x = i % n, put = (j, v, off) => { t[i] -= v; this.moved += v * area; if (!off && z[j] > B && z[j] > z[i]) { let l = j; for (const q of [j - 1, j + 1, j - n, j + n]) if (q % n > 0 && q % n < n - 1 && q >= n && q < n * (n - 1) && z[q] < z[l]) l = q; j = l; }   // waves do not lift sand onto ground above the beach: it stays at the foot
         if (off || j < n || j >= n * (n - 1)) this.out += v * area; else t[j] += v; }, y = i / n | 0; if (!this.wrap && (x === 1 && a > 0 || x === n - 2 && a < 0)) { t[i] += Math.abs(a); this.out -= Math.abs(a) * area; } if (y === 1 && b > 0 || y === n - 2 && b < 0) { t[i] += Math.abs(b); this.out -= Math.abs(b) * area; }   // the shore goes on past the map: as much comes in there as moves on
        if (a > 0) { const j = right(i); put(j, a, j < 0 || (!this.wrap && x === n - 2)); } else if (a < 0) put(x === 0 ? i + n - 1 : i - 1, -a, !this.wrap && x <= 1); if (b > 0) put(i + n, b); else if (b < 0) put(i - n, -b); }
      for (let k = 0; k < n * n; k++) if (t[k]) { loose[k] = Math.max(0, loose[k] + t[k]); z[k] += t[k]; }
      // across the shore: sand steeper than the waves keep it moves down, flatter moves up, inside the stirred zone
      const s0 = c.beach * cell, near = i => z[i] > -D && z[i] < B; for (let r = 0; r < 4; r++) { t.fill(0); for (let k = 0; k < m; k++) { const i = band[k]; for (const j of [right(i), i + n]) { if (j < 0 || j >= n * (n - 1) || (!this.wrap && j % n === n - 1) || !(near(i) || near(j)) || z[i] < -D || z[j] < -D || z[i] > B + 1 || z[j] > B + 1) continue; const ax = j === i + n ? this.ny[i] : this.nx[i], want = s0 * ax, d = z[j] - z[i] - want; let q = 0.12 * d; q = q > 0 ? Math.min(q, 0.2 * loose[j]) : Math.max(q, -0.2 * loose[i]); t[j] -= q; t[i] += q; } } for (let k = 0; k < n * n; k++) if (t[k]) { loose[k] = Math.max(0, loose[k] + t[k]); z[k] += t[k]; } }
      this.cliffs(dt); left -= dt; this.year += dt; if (budget && Date.now() - t0 > budget) break; }
    return years - left; }
  // The foot of a cliff wears back at the rate above. A cell loses height in proportion, so a face moves its width in cell / rate years
  cliffs(dt) { const { n, cell, z, loose, att, band, c, soft } = this, R = this.rate(), plat = -0.5 * this.H; for (let k = 0; k < this.m; k++) { const i = band[k]; if (!(att[i] > 0) || z[i] <= plat) continue; let sea = -1, low = 0, beach = 0, sides = 0; for (const j of [i - 1, i + 1, i - n, i + n]) if (z[j] < 0 && j >= n && j < n * (n - 1) && (this.wrap || j % n > 0 && j % n < n - 1)) { sides++; if (z[j] < low) { low = z[j]; sea = j; } beach = Math.max(beach, loose[j]); } if (sea < 0) continue;
      const wear = R * att[i] * Math.exp(-Math.max(loose[i] > z[i] - plat ? loose[i] : 0, beach) / c.cover) * (soft ? soft[i] : 1), was = this.top && this.top.has(i) ? this.top.get(i) : z[i] - plat; if (!this.top) this.top = new Map(); if (!this.top.has(i)) this.top.set(i, was);
      let d = Math.min(z[i] - plat, was * wear * dt / cell); if (!(d > 0)) continue; const l = Math.min(loose[i], d), rock = d - l; z[i] -= d; loose[i] -= l; this.cut += rock * cell * cell; const keep = l + rock * c.sandy; z[sea] += keep; loose[sea] += keep; this.lost += (rock - rock * c.sandy) * cell * cell; if (z[i] <= plat + 1e-6) this.top.delete(i); } }
}
/* K2 of Q = K2 H^2.4 T^0.2 cos^1.2 a sin a, m3 of bulk sand a second, from CERC's formula at the breakers.
   CERC: Q = K rho sqrt(g / b) / (16 (rho_s - rho) (1 - pores)) Hb^2.5 sin 2a_b.   Energy: H^2 (g T / 4 pi) cos a = Hb^2 sqrt(g Hb / b) cos a_b.   Snell: sin a_b / sin a = sqrt(g Hb / b) / (g T / 2 pi).
   With cos a_b taken as 1, Hb^2.5 = H^2 T cos a sqrt(g b) / 4 pi, and the rest follows. */
Coast.deepWater = function (c) { const { K, breaks: b, g } = c, cerc = K * c.water * Math.sqrt(g / b) / (16 * (c.quartz - c.water) * (1 - c.pores)) * 2, e = Math.sqrt(g * b) / (4 * Math.PI); return cerc * e * Math.pow(e, 0.2) * Math.sqrt(g / b) * 2 * Math.PI / g; };
Coast.C = C;
if (typeof module !== 'undefined' && module.exports) module.exports = Coast; else root.Coast = Coast;
})(typeof self !== 'undefined' ? self : this);
