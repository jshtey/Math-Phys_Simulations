/* worker.js: runs the air in the background and sends pictures of it. No physics here. */
'use strict';
importScripts('moist-air.js');
importScripts('air3d-wasm.js', 'air3d.js', 'scenes.js', 'cut.js');
let a = null, s = null, id = 0, on = false, pace = Infinity, waiting = false, clock = 0, simAt = 0, busy = false, speed = 0, geo = null;
const EMAX = .25;                                         // brightest cloud the picture can hold, light met per meter
/* flat: null for the 3D air, or where the 2D slice stands (CUT.slice). line: the cross section to send along, or null */
let flat = null, line = null; const PLACES = 180;
onmessage = e => { const m = e.data; try {
  if (m.type === 'start') { id = m.id; s = m.scene; on = false; line = m.line; const g = m.grid, W = g.nx * g.dx, rim = W * .16, n = 320, land = Air3D.landFor(m.land, { x: m.x, y: m.y, nx: g.nx, ny: g.ny, dx: g.dx, rim }), fine = Air3D.landFor(m.land, { x: m.x, y: m.y, nx: n, ny: n, dx: W / n, rim, level: land.low });
    for (let i = 0; i < fine.ground.length; i++) fine.ground[i] += fine.low - land.low; const h = Float32Array.from(fine.ground);
    if (m.flat) { const at = (x, y) => { const u = Math.min(n - 1.001, Math.max(0, (x / W + .5) * n - .5)), v = Math.min(n - 1.001, Math.max(0, (y / W + .5) * n - .5)), i = u | 0, j = v | 0, a = u - i, b = v - j, p = j * n + i; return (h[p] * (1 - a) + h[p + 1] * a) * (1 - b) + (h[p + n] * (1 - a) + h[p + n + 1] * a) * b; };
      flat = CUT.slice(line, W, m.flat, W * .375, at); const o = SCENES3D.options(Air3D, s, { ground: flat.ground }, { nx: m.flat, ny: 1, nz: g.nz, dx: flat.dx, top: g.top, thin: g.thin }), wind = o.wind, c = Math.cos(flat.turn), d = Math.sin(flat.turn); o.wind = z => { const v = wind(z); return [v[0] * c + v[1] * d, 0]; }; o.day.turn = flat.turn; o.sponge.side = W * .32; a = new Air3D(o); }
    else { flat = null; a = new Air3D(SCENES3D.options(Air3D, s, land, g)); }
    SCENES3D.stir(a, s, m.seed || 1); geo = { nx: flat ? 8 : g.nx, ny: flat ? 8 : g.ny, nz: g.nz, W, top: a.top, thin: a.dz[0], ratio: a.dz[1] / a.dz[0], n, flat: !!flat, rho: Array.from(a.rho).slice(0, g.nz) };
    postMessage({ type: 'land', id, geo, heights: h, peak: a.peak, slope: a.slope }, [h.buffer]); waiting = false; clock = 0; send(); }
  if (m.type === 'line') { line = m.line; if (a && line && !flat) postMessage({ type: 'cut', id, cut: section() }); }
  if (m.type === 'run') { on = m.on; pace = m.pace || Infinity; simAt = a ? a.time : 0; clock = performance.now(); if (on && !busy) { busy = true; tick(); } }
  if (m.type === 'ack') waiting = false;
  if (m.type === 'budget' && a) postMessage({ type: 'budget', id, b: a.budget() });
} catch (err) { on = false; postMessage({ type: 'error', id, text: String(err.message || err) }); } };
const hop = new MessageChannel(); hop.port1.onmessage = tick; let last = 0, lastSim = 0;
function tick() { if (!on || !a) { busy = false; return; } const now = performance.now(), due = simAt + (now - clock) / 1000 * pace;
  if (a.time >= due || waiting) { setTimeout(tick, 8); return; }
  try { const t0 = performance.now(); do { a.step(); } while (performance.now() - t0 < 45 && a.time < due); if (a.time < due - pace) { simAt = a.time; clock = performance.now(); }
    if (!isFinite(a.x.total(5) + a.x.total(6))) throw new Error('The air blew up: the numbers are no longer finite');
    const d = performance.now() - last; if (last && d < 2000) speed = speed ? speed * .9 + .1 * (a.time - lastSim) / d * 1000 : (a.time - lastSim) / d * 1000; last = performance.now(); lastSim = a.time; send(); } catch (err) { on = false; busy = false; postMessage({ type: 'error', id, text: err.message }); return; }
  hop.port2.postMessage(0); }
const section = () => line && { ...CUT.cut(a, line, PLACES, flat), line };
function send() { if (flat) sendFlat(); else sendAir(); }
function sendAir() { const { nx, ny, nz, f } = a, N = nx * ny, v = new Uint8Array(N * nz * 4), w = new Int8Array(N * nz * 4), g = new Float32Array(N * 4), m = a.m, NX = a.NX, NXY = a.NXY; let top = 0, base = 1e9, wmax = 0, cloud = 0, umax = 0;
  const code = x => x > 0 ? Math.min(255, Math.ceil(255 * Math.sqrt(x / EMAX))) : 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = j * nx + i, k0 = a.kf[o]; for (let k = k0; k < nz; k++) { const c = a.c(i, j, k), q = 4 * (k * N + o), rho = a.rho[k], l = f.ql[c] * rho, ic = f.I[c] * rho, r = f.R[c] * rho, sn = f.S[c] * rho;
      if (l > 1e-7) { const e = CUT.drops(l); v[q] = code(e); if (e > .003) { cloud++; top = Math.max(top, a.zf[k + 1]); base = Math.min(base, a.zf[k] - m.ground[o] > 0 ? a.zf[k] : m.ground[o]); } }
      if (ic > 1e-8) { const e = CUT.ice(ic); v[q + 1] = code(e); if (e > .0015) top = Math.max(top, a.zf[k + 1]); }
      if (r > 1e-7) v[q + 2] = code(CUT.rain(r));
      if (sn > 1e-7) v[q + 3] = code(CUT.snow(sn, f.T[c]));
      const W = .5 * (f.w[c] * (f.az[c] > 0) + f.w[c + NXY]), U = f.ax[c] > 0 && f.ax[c + 1] > 0 ? .5 * (f.u[c] + f.u[c + 1]) : f.ax[c] > 0 ? f.u[c] : f.u[c + 1] * (f.ax[c + 1] > 0), V = f.ay[c] > 0 && f.ay[c + NX] > 0 ? .5 * (f.v[c] + f.v[c + NX]) : f.ay[c] > 0 ? f.v[c] : f.v[c + NX] * (f.ay[c + NX] > 0);
      w[q] = Math.max(-127, Math.min(127, U * 2)); w[q + 1] = Math.max(-127, Math.min(127, V * 2)); w[q + 2] = Math.max(-127, Math.min(127, W * 4)); if (Math.abs(W) > wmax) wmax = Math.abs(W); if (k < nz * .7) umax = Math.max(umax, U * U + V * V); }
    const q0 = 4 * (k0 * N + o); for (let k = 0; k < k0; k++) { const q = 4 * (k * N + o); for (let p = 0; p < 4; p++) v[q + p] = v[q0 + p]; }      // rock holds what lies on it, so that fog meets the ground without a gap
    g[4 * o] = m.Tg[o] - 273.15; g[4 * o + 1] = m.pack[o]; g[4 * o + 2] = m.rain[o] + m.snow[o]; g[4 * o + 3] = m.sun[o]; }
  const { rain, snow, line: snowLine, hi, lo } = fallen(0, N);
  const sun = a.sunNow(); waiting = true; postMessage({ type: 'frame', id, time: a.time, hour: (s.day.hour + a.time / 3600) % 24, sun, v, w, g, speed, steps: a.steps, stats: { top, base: base < 1e9 ? base : null, wmax, umax: Math.sqrt(umax), rain, snow, line: snowLine, hi, lo }, cut: section() }, [v.buffer, w.buffer, g.buffer]); }
/* The most rain and snow, the snow line and the warmth of the ground over columns from..to */
function fallen(from, to) { const m = a.m; let rain = 0, snow = 0, hi = -99, lo = 99, line = null; const bin = []; for (let o = from; o < to; o++) { const T = m.Tg[o] - 273.15; rain = Math.max(rain, m.rain[o]); snow = Math.max(snow, m.snow[o]); hi = Math.max(hi, T); lo = Math.min(lo, T); const b = m.ground[o] / 150 | 0, y = bin[b] || (bin[b] = [0, 0]); y[0] += m.snow[o]; y[1] += m.rain[o]; }
  for (let b = 0; b < bin.length; b++) if (bin[b] && bin[b][0] + bin[b][1] > .05 && bin[b][0] > bin[b][1]) { line = b * 150; break; } if (snow < .1) line = null; return { rain, snow, line, hi, lo }; }
/* A 2D slice has no 3D air to draw: the 3D picture gets an empty box, and the cut holds everything */
function sendFlat() { const { nz, f } = a, [from, to] = flat.edge, N = 64, v = new Uint8Array(N * nz * 4), w = new Int8Array(N * nz * 4), g = new Float32Array(N * 4), sun = a.sunNow(); let top = 0, wmax = 0; for (let i = from; i <= to; i++) for (let k = a.kf[i]; k < nz; k++) { const c = a.c(i, 0, k), rho = a.rho[k]; if (CUT.drops(f.ql[c] * rho) > .003 || CUT.ice(f.I[c] * rho) > .0015) top = Math.max(top, a.zf[k + 1]); wmax = Math.max(wmax, Math.abs(.5 * (f.w[c] * (f.az[c] > 0) + f.w[c + a.NXY]))); }
  for (let o = 0; o < N; o++) g[4 * o + 3] = 1000 * Math.max(0, sun.z); waiting = true; postMessage({ type: 'frame', id, time: a.time, hour: (s.day.hour + a.time / 3600) % 24, sun, v, w, g, speed, steps: a.steps, stats: { top, wmax, ...fallen(from, to + 1) }, cut: section() }, [v.buffer, w.buffer, g.buffer]); }
