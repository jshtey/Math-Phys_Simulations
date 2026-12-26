/* Water simulation. Two grids, ground height z and water depth h, on 150 m cells.
   2D shallow-water equations, finite volumes with HLL fluxes. Depth, surface and speed are
   sloped inside each cell (minmod) with a centered bed term, as in Delestre et al., FullSWOF
   (arXiv 1204.3210, eqs 7 to 22), after Audusse et al. (2004), so slope keeps pushing thin
   water. At a step in the bed the face follows Chen and Noelle (2017). A lake at rest stays
   at rest. Manning friction is a backward Euler step solved exactly, the idea of Xia and
   Liang (2018). Each step first moves a cell half a step ahead from its own slopes
   (MUSCL-Hancock, van Leer; see Toro 2001): without it waves in deep water grow instead of
   dying down. Every cubic meter that leaves one cell enters another or the "left the map"
   count. No page code in here, so it also runs under Node. */
(function (root) {
'use strict';
const G = 9.81, FILM = 0.02, MANNING = 0.035, T = 10, CFL = 0.42, UMAX = 300,
  STILL = 0.005, LEVEL = 0.001; // a tile rests when it is slower than this (m/s) and its surface is level to this (m) from cell to cell

const half = (a, b) => a * b <= 0 ? 0 : 0.5 * (Math.abs(a) < Math.abs(b) ? a : b);

class Sim {
  // t: {nx, ny, dx, z: Float32Array (m), body: Uint8Array, levels, gates}  fine grid, row 0 = north
  constructor(t) {
    const nx = this.nx = t.nx >> 1, ny = this.ny = t.ny >> 1, n = nx * ny;
    this.dx = t.dx * 2; this.A = this.dx * this.dx;
    this.z = new Float64Array(n); this.h = new Float64Array(n);
    this.hu = new Float64Array(n); this.hv = new Float64Array(n);
    this.u = new Float64Array(n); this.v = new Float64Array(n);
    for (const k of ['hx', 'hy', 'sx', 'sy', 'ux', 'uy', 'vx', 'vy', 'out', 'h1', 'u1', 'v1']) this[k] = new Float64Array(n);
    this.face = new Int32Array(2 * n); this.flux = new Float64Array(6 * n); // faces that carry water this step
    this.dh = new Float64Array(n); this.dU = new Float64Array(n); this.dV = new Float64Array(n);
    this.fixed = new Uint8Array(n); this.body = new Uint8Array(n);
    this.sea = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { // lake outlines are already aligned to these 2 by 2 blocks
      const c = j * nx + i, k = 2 * j * t.nx + 2 * i, b = t.body[k];
      this.z[c] = (t.z[k] + t.z[k + 1] + t.z[k + t.nx] + t.z[k + t.nx + 1]) / 4;
      if (b) { this.body[c] = b; this.h[c] = Math.max(0, t.levels[b] - this.z[c]); }
    }
    // faces narrower than a cell: fraction of the 128 m face that is open
    this.wx = new Float32Array(n).fill(1); this.wy = new Float32Array(n).fill(1); this.gate = new Uint8Array(n);
    this.tx = Math.ceil(nx / T); this.ty = Math.ceil(ny / T);
    this.hot = new Uint8Array(this.tx * this.ty); this.act = new Uint8Array(this.tx * this.ty); this.list = [];
    this.time = 0; this.steps = 0; this.toSound = 0; this.left = 0; this.held = 0; this.clip = 0; this.rained = 0; this.dt = 0; this.open = true; this.manning = MANNING;
    this.peak = new Float32Array(n); this.falling = null;
    this.total0 = this.onMap();
    this.lake = this.volumeOf(1);
  }
  volumeOf(b) { let s = 0; for (let c = 0; c < this.h.length; c++) if (this.body[c] === b) s += this.h[c]; return s * this.A; }
  onMap() { let s = 0; const { h, fixed } = this; for (let c = 0; c < h.length; c++) if (!fixed[c]) s += h[c]; return s * this.A; }
  drift() { return this.onMap() + this.held + this.toSound + this.left - this.rained - this.total0; }
  rain(c, m) { this.h[c] += m; this.rained += m * this.A; this.poke(c); this.dirty = true; }
  // Rock has landed: t[c] meters on each cell. Water it lands on is pushed out sideways, none is lost.
  shove(t) {
    const { nx, ny, h, hu, hv } = this, n = h.length, near = new Int32Array(n).fill(-1), q = []; let any = false;
    for (let c = 0; c < n; c++) if (!(t[c] > 3)) { near[c] = c; } else if (h[c] > FILM) any = true;
    if (!any) return 0;
    const side = [-1, 1, -nx, nx], ok = (c, k) => k === 0 ? c % nx > 0 : k === 1 ? c % nx < nx - 1 : k === 2 ? c >= nx : c < n - nx;
    for (let c = 0; c < n; c++) if (near[c] < 0) for (let k = 0; k < 4; k++) if (ok(c, k) && !(t[c + side[k]] > 3)) { near[c] = c + side[k]; q.push(c); break; }
    for (let i = 0; i < q.length; i++) for (let k = 0; k < 4; k++) if (ok(q[i], k)) { const d = q[i] + side[k]; if (near[d] < 0) { near[d] = near[q[i]]; q.push(d); } }
    let add = new Float64Array(n), sum = 0; const seen = new Uint8Array(n), band = [];
    for (let c = 0; c < n; c++) if (t[c] > 3 && h[c] > FILM && h[c] < t[c] && near[c] >= 0) { const d = near[c]; add[d] += h[c]; sum += h[c]; h[c] = hu[c] = hv[c] = 0; this.poke(c); if (!seen[d]) { seen[d] = 1; band.push(d); } }
    const rounds = 14; let from = 0; // spread the heap over a band of open cells so it lands as a surge, not a spike
    for (let r = 0; r < rounds; r++) {
      const to = band.length; for (let i = from; i < to; i++) for (let k = 0; k < 4; k++) if (ok(band[i], k)) { const d = band[i] + side[k]; if (!seen[d] && !(t[d] > 3)) { seen[d] = 1; band.push(d); } } from = to;
      const nxt = add.slice(); for (const c of band) for (let k = 1; k < 4; k += 2) if (ok(c, k) && seen[c + side[k]]) { const f = (add[c] - add[c + side[k]]) * .22; nxt[c] -= f; nxt[c + side[k]] += f; } add = nxt;
    }
    for (const c of band) { h[c] += add[c]; this.poke(c); }
    this.dirty = true; return sum * this.A;
  }
  save() { const o = {}; for (const k of ['z', 'h', 'hu', 'hv']) o[k] = this[k].slice(); for (const k of ['time', 'left', 'rained', 'held']) o[k] = this[k]; return o; }
  restore(o) { for (const k of ['z', 'h', 'hu', 'hv']) this[k].set(o[k]); for (const k of ['time', 'left', 'rained', 'held']) this[k] = o[k]; this.falling = null; this.hot.fill(1); this.peak.fill(0); this.dirty = true; }
  poke(c) { const nx = this.nx; this.hot[((c / nx | 0) / T | 0) * this.tx + ((c % nx) / T | 0)] = 1; }
  spread() { // active tiles = moving tiles and their neighbors
    const { tx, ty, hot, act } = this; act.fill(0); this.list.length = 0;
    for (let b = 0; b < ty; b++) for (let a = 0; a < tx; a++) if (hot[b * tx + a])
      for (let q = Math.max(0, b - 1); q <= Math.min(ty - 1, b + 1); q++) for (let p = Math.max(0, a - 1); p <= Math.min(tx - 1, a + 1); p++) act[q * tx + p] = 1;
    for (let k = 0; k < act.length; k++) if (act[k]) this.list.push(k);
  }
  get moving() { return !!this.falling || this.list.length > 0 || this.hot.some(x => x); }

  step(dtMax) {
    const { nx, ny, dx, z, h, hu, hv, u, v, dh, dU, dV, fixed, wx, wy, act, hot, tx, hx, hy, sx, sy, ux, uy, vx, vy, out, face, flux, h1, u1, v1 } = this;
    if (this.falling) dtMax = this.landing(dtMax);
    if (this.steps % 4 === 0 || this.dirty) { this.dirty = false; this.spread(); }
    const L = this.list; if (!L.length) { this.time += dtMax; return dtMax; }
    let smax = 0.1;
    for (let k = 0; k < L.length; k++) {
      const a = L[k] % tx, b = L[k] / tx | 0, i1 = Math.min(nx, a * T + T), j1 = Math.min(ny, b * T + T);
      for (let j = b * T; j < j1; j++) for (let c = j * nx + a * T, e = j * nx + i1; c < e; c++) {
        dh[c] = dU[c] = dV[c] = out[c] = 0;
        const H = h[c];
        h1[c] = H; u1[c] = v1[c] = 0;
        if (fixed[c] || H <= FILM) { u[c] = v[c] = 0; if (!fixed[c]) hu[c] = hv[c] = 0; continue; }
        let U = hu[c] / H, V = hv[c] / H; const s = Math.sqrt(U * U + V * V);
        if (s > UMAX) { U *= UMAX / s; V *= UMAX / s; hu[c] = U * H; hv[c] = V * H; }
        u[c] = u1[c] = U; v[c] = v1[c] = V; const w = Math.min(s, UMAX) + Math.sqrt(G * H); if (w > smax) smax = w;
      }
    }
    const dt = Math.min(dtMax, CFL * dx / smax, 6), R = dt / dx, fh = dt / 2 * G * this.manning * this.manning;
    for (let k = 0; k < L.length; k++) {
      const a = L[k] % tx, b = L[k] / tx | 0, i1 = Math.min(nx, a * T + T), j1 = Math.min(ny, b * T + T);
      for (let j = b * T; j < j1; j++) for (let i = a * T; i < i1; i++) {
        const c = j * nx + i, H = h[c]; if (H <= FILM || fixed[c]) continue; // faces never read the slopes of a dry cell
        hx[c] = hy[c] = sx[c] = sy[c] = ux[c] = uy[c] = vx[c] = vy[c] = 0; const w = z[c] + H, U = u[c], V = v[c];
        // half the minmod-limited change across the cell, for depth, surface and speed
        if (i > 0 && i < nx - 1) {
          const l = c - 1, r = c + 1, hl = h[l] > FILM ? h[l] : 0, hr = h[r] > FILM ? h[r] : 0; hx[c] = half(H - hl, hr - H); sx[c] = half(w - z[l] - hl, z[r] + hr - w);
          if (hl && hr) { ux[c] = half(U - u[l], u[r] - U); vx[c] = half(V - v[l], v[r] - V); }
        }
        if (j > 0 && j < ny - 1) {
          const l = c - nx, r = c + nx, hl = h[l] > FILM ? h[l] : 0, hr = h[r] > FILM ? h[r] : 0; hy[c] = half(H - hl, hr - H); sy[c] = half(w - z[l] - hl, z[r] + hr - w);
          if (hl && hr) { uy[c] = half(U - u[l], u[r] - U); vy[c] = half(V - v[l], v[r] - V); }
        }
        { // Hancock's half step in time: the same equations from this cell's own slopes, friction included
          const a = H - R * (U * hx[c] + H * ux[c] + V * hy[c] + H * vy[c]);
          if (a > FILM && a > Math.abs(hx[c]) && a > Math.abs(hy[c])) {
            const p = U - R * (U * ux[c] + V * uy[c] + G * sx[c]), q = V - R * (U * vx[c] + V * vy[c] + G * sy[c]), f = 2 / (1 + Math.sqrt(1 + 4 * fh * Math.sqrt(p * p + q * q) / (a * Math.cbrt(a))));
            h1[c] = a; u1[c] = p * f; v1[c] = q * f;
          }
        }
        dU[c] = -2 * G * h1[c] * sx[c]; dV[c] = -2 * G * h1[c] * sy[c]; // centered bed term, measured from hydrostatic balance
      }
    }
    let gone = 0, sea = 0, m = 0, cut = false; const rim = [];
    for (let k = 0; k < L.length; k++) {
      const a = L[k] % tx, b = L[k] / tx | 0, i0 = a * T, j0 = b * T, i1 = Math.min(nx, i0 + T), j1 = Math.min(ny, j0 + T);
      const westOn = a > 0 && act[L[k] - 1], northOn = b > 0 && act[L[k] - tx];
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
        const c = j * nx + i;
        for (let d = 0; d < 2; d++) {
          let p;
          if (d === 0) { if (i === i0 && !westOn) continue; p = c - 1; } else { if (j === j0 && !northOn) continue; p = c - nx; }
          if (fixed[p] && fixed[c]) continue;
          const wp = h[p] > FILM, wc = h[c] > FILM, Hp = h1[p], Hc = h1[c]; if (!wp && !wc) continue;
          const A = d ? hy : hx, B = d ? sy : sx, N = d ? vy : ux;
          // depth, surface and bed at the two sides of the face
          const hp = wp ? Hp + A[p] : 0, hc = wc ? Hc - A[c] : 0, sp = wp ? z[p] + Hp + B[p] : z[p], sc = wc ? z[c] + Hc - B[c] : z[c], zp = sp - hp, zc = sc - hc;
          const zf = Math.min(Math.max(zp, zc), Math.min(sp, sc)), hl = Math.max(0, Math.min(sp - zf, hp)), hr = Math.max(0, Math.min(sc - zf, hc));
          if (hl <= 0 && hr <= 0) continue;
          const ul = wp ? (d ? v1[p] : u1[p]) + N[p] * (Hp - A[p]) / Hp : 0, ur = wc ? (d ? v1[c] : u1[c]) - N[c] * (Hc + A[c]) / Hc : 0, cl = Math.sqrt(G * hl), cr = Math.sqrt(G * hr);
          let sl, sr;
          if (hl <= 0) { sl = ur - 2 * cr; sr = ur + cr; }
          else if (hr <= 0) { sl = ul - cl; sr = ul + 2 * cl; }
          else { sl = Math.min(ul - cl, ur - cr); sr = Math.max(ul + cl, ur + cr); }
          const Pl = 0.5 * G * hl * hl, Pr = 0.5 * G * hr * hr, ql = hl * ul, qr = hr * ur;
          let F, M;
          if (sl >= 0) { F = ql; M = ql * ul + Pl; }
          else if (sr <= 0) { F = qr; M = qr * ur + Pr; }
          else { const w = 1 / (sr - sl); F = (sr * ql - sl * qr + sl * sr * (hr - hl)) * w; M = (sr * (ql * ul + Pl) - sl * (qr * ur + Pr) + sl * sr * (qr - ql)) * w; }
          const W = d ? wy[c] : wx[c]; F *= W; face[m] = 2 * c + d; flux[3 * m] = F;
          flux[3 * m + 1] = (M - 0.5 * G * ((hl + hp) * (zp - zf) + hp * hp)) * W; flux[3 * m + 2] = (M - 0.5 * G * ((hr + hc) * (zc - zf) + hc * hc)) * W; m++;
          if (F > 0) { if ((out[p] += F) * R > h[p] && !fixed[p]) cut = true; } else if ((out[c] -= F) * R > h[c] && !fixed[c]) cut = true;
        }
        // open map edge: free outfall
        if (this.open && (i === 0 || j === 0 || i === nx - 1 || j === ny - 1) && !fixed[c] && h[c] > FILM) {
          const q = h[c] * Math.sqrt(G * h[c]) * 0.3; rim.push(c, Math.min(q, 0.2 * h[c] / R)); if ((out[c] += rim[rim.length - 1]) * R > h[c]) cut = true;
        }
      }
    }
    // a cell can't give more water than it holds: scale what leaves it, and the momentum that water carried
    const share = g => fixed[g] || out[g] * R <= h[g] ? 1 : h[g] / (out[g] * R);
    for (let k = 0; k < rim.length; k += 2) { const q = rim[k + 1] * share(rim[k]); dh[rim[k]] -= q; gone += q; }
    for (let k = 0; k < m; k++) {
      const d = face[k] & 1, c = face[k] >> 1, p = d ? c - nx : c - 1; let F = flux[3 * k], mp = flux[3 * k + 1], mc = flux[3 * k + 2];
      const g = F > 0 ? p : c, e = F > 0 ? 1 : -1, wet = h[g] > FILM;
      if (cut) { const t = share(g); if (t < 1) { const q = (1 - t) * F * (d ? v1[g] : u1[g]); mp -= q; mc -= q; F *= t; } }
      const tr = wet ? F * (d ? u1[g] + e * uy[g] : v1[g] + e * vx[g]) : 0;
      if (fixed[p]) sea -= F; else { dh[p] -= F; if (d) { dV[p] -= mp; dU[p] -= tr; } else { dU[p] -= mp; dV[p] -= tr; } }
      if (fixed[c]) sea += F; else { dh[c] += F; if (d) { dV[c] += mc; dU[c] += tr; } else { dU[c] += mc; dV[c] += tr; } }
    }
    const fr = dt * G * this.manning * this.manning, look = this.steps % 4 === 3;
    if (look) hot.fill(0);
    for (let k = 0; k < L.length; k++) {
      const a = L[k] % tx, b = L[k] / tx | 0, i1 = Math.min(nx, a * T + T), j1 = Math.min(ny, b * T + T); let busy = 0;
      for (let j = b * T; j < j1; j++) for (let c = j * nx + a * T, e = j * nx + i1; c < e; c++) {
        if (fixed[c]) continue;
        let H = h[c] + R * dh[c];
        if (H < 0) { this.clip += H * this.A; H = 0; }
        h[c] = H; if (H > this.peak[c]) this.peak[c] = H;
        if (H <= FILM) { hu[c] = hv[c] = 0; continue; }
        const U = hu[c] + R * dU[c], V = hv[c] + R * dV[c];
        // new speed s solves s + k s^2 = s*, with k = dt g n^2 / H^(4/3)
        const s = Math.sqrt(U * U + V * V) / H, f = 2 / (1 + Math.sqrt(1 + 4 * fr * s / (H * Math.cbrt(H))));
        hu[c] = U * f; hv[c] = V * f; if (s * f > STILL) busy = 1;
      }
      if (look && busy) hot[L[k]] = 1;
    }
    this.toSound += sea * R * this.A; this.left += gone * R * this.A;
    this.time += dt; this.steps++; this.dt = dt;
    if (look) { this.tilted(); this.spread(); }
    return dt;
  }
  // Slow water isn't resting water: a wave stops for a moment at each turn. Keep a tile awake
  // while its surface still stands higher than a neighbor it can run into.
  tilted() {
    const { nx, ny, tx, z, h, fixed, hot, list } = this;
    for (const k of list) {
      if (hot[k]) continue; const a = k % tx, b = k / tx | 0, i1 = Math.min(nx, a * T + T), j1 = Math.min(ny, b * T + T); let on = 0;
      for (let j = b * T; j < j1 && !on; j++) for (let i = a * T; i < i1 && !on; i++) {
        const c = j * nx + i; if (h[c] <= FILM || fixed[c]) continue; const w = z[c] + h[c];
        for (let d = 0; d < 4; d++) { if (d === 0 ? !i : d === 1 ? i === nx - 1 : d === 2 ? !j : j === ny - 1) continue; const p = d === 0 ? c - 1 : d === 1 ? c + 1 : d === 2 ? c - nx : c + nx; if (w - (h[p] > FILM ? z[p] + h[p] : z[p]) > LEVEL) { on = 1; break; } }
      }
      if (on) hot[k] = 1;
    }
  }

  // the connected body of water under a cell, without taking it
  pool(c0, min = 0.5) {
    const { nx, ny, h, fixed, gate } = this; if (fixed[c0] || h[c0] < min) return null;
    const seen = new Uint8Array(h.length), q = [c0]; seen[c0] = 1;
    for (let k = 0; k < q.length; k++) {
      const c = q[k], i = c % nx, j = c / nx | 0;
      const go = (d, wall) => { if (!wall && !seen[d] && !fixed[d] && h[d] >= min) { seen[d] = 1; q.push(d); } };
      if (i > 0) go(c - 1, gate[c]); if (i < nx - 1) go(c + 1, gate[c + 1]); if (j > 0) go(c - nx, 0); if (j < ny - 1) go(c + nx, 0);
    }
    return q;
  }
  biggestPool() {
    const { h, fixed } = this, done = new Uint8Array(h.length); let best = null, bv = 0;
    for (let c = 0; c < h.length; c++) if (!done[c] && !fixed[c] && h[c] > 1) {
      const p = this.pool(c); let s = 0; for (const k of p) { done[k] = 1; s += h[k]; } if (s > bv) { bv = s; best = p; }
    }
    return best;
  }
  // cells: where from. take: meters off each, or nothing for all of it. What stays keeps its speed
  lift(cells, take) {
    const { nx, h, hu, hv, z } = this, H = new Float64Array(cells.length), Z = new Float32Array(cells.length);
    let s = 0, m = 0, was = 0, si = 0, sj = 0, i0 = 1e9, i1 = 0, j0 = 1e9, j1 = 0;
    cells.forEach((c, k) => {
      const d = take ? Math.min(h[c], take[k]) : h[c], stay = h[c] - d; H[k] = d; Z[k] = z[c]; const i = c % nx, j = c / nx | 0;
      s += H[k]; m = Math.max(m, d); if (this.body[c] === 1) was += d; si += i * d; sj += j * d;
      i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j);
      hu[c] *= stay / (h[c] || 1); hv[c] *= stay / (h[c] || 1); h[c] = stay; this.poke(c);
    });
    const volume = s * this.A; this.held = volume; this.dirty = true;
    return { cells, h: H, z: Z, volume, max: m, ci: si / s, cj: sj / s, box: [i0, j0, i1, j1], isLake: was / s > 0.7 };
  }
  /* Let a body of water fall freely. p: {cells, d: meters in each column, gap: how far each column's foot
     is above the surface below it, out: m^3 past the map edge}. Water joins the ground layer as it passes the
     level the surface had at the start, with no sideways speed, like very hard rain. What it had downward is lost. */
  release(p) { this.falling = Object.assign({ t0: this.time, got: new Float64Array(p.cells.length), first: Math.max(0, Math.min(...p.gap)) }, p); this.dirty = true; }
  landing(dtMax) {
    const f = this.falling, t = this.time - f.t0, S = G / 2 * t * t, hit = Math.sqrt(2 * f.first / G); if (t < hit - 1e-9) return Math.min(dtMax, Math.max(1e-6, hit - t)); let on = false;
    for (let k = 0; k < f.cells.length; k++) { const c = f.cells[k], all = f.d[k], a = Math.min(all, Math.max(0, S - f.gap[k])) - f.got[k]; if (f.got[k] + a < all) on = true; if (a <= 0) continue; this.h[c] += a; f.got[k] += a; this.held -= a * this.A; if (this.h[c] > this.peak[c]) this.peak[c] = this.h[c]; this.poke(c); }
    this.dirty = true; if (!on) { this.left += f.out; this.held -= f.out; if (Math.abs(this.held) < .01) this.held = 0; this.falling = null; }
    return Math.min(dtMax, .1);
  }
  drop(b, di, dj) {
    const { nx, ny, h, fixed } = this; let onLand = 0;
    for (let k = 0; k < b.cells.length; k++) {
      const c = b.cells[k], i = c % nx + di, j = (c / nx | 0) + dj, V = b.h[k];
      if (i < 0 || j < 0 || i >= nx || j >= ny) { this.left += V * this.A; continue; }
      const d = j * nx + i; if (fixed[d]) { this.toSound += V * this.A; continue; }
      h[d] += V; onLand += V; if (h[d] > this.peak[d]) this.peak[d] = h[d]; this.poke(d);
    }
    this.held = 0; this.dirty = true; return onLand * this.A;
  }
}
Sim.FILM = FILM;
root.Sim = Sim; if (typeof module !== 'undefined') module.exports = Sim;
})(typeof self !== 'undefined' ? self : globalThis);
