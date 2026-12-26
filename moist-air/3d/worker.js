/* worker.js: runs the air in the background and sends pictures of it. No physics here. */
'use strict';
try { importScripts('moist-air.js'); } catch (e) { importScripts('../moist-air.js'); }
importScripts('air3d-wasm.js', 'air3d.js', 'scenes.js');
let a = null, s = null, id = 0, on = false, pace = Infinity, waiting = false, clock = 0, simAt = 0, busy = false, speed = 0, geo = null;
const EMAX = .25;                                         // brightest cloud the picture can hold, light met per meter
onmessage = e => { const m = e.data; try {
  if (m.type === 'start') { id = m.id; s = m.scene; on = false; const g = m.grid, land = Air3D.landFor(m.land, { x: m.x, y: m.y, nx: g.nx, ny: g.ny, dx: g.dx, rim: g.nx * g.dx * .16 }), n = 320, W = g.nx * g.dx, fine = Air3D.landFor(m.land, { x: m.x, y: m.y, nx: n, ny: n, dx: W / n, rim: W * .16, level: land.low });
    for (let i = 0; i < fine.ground.length; i++) fine.ground[i] += fine.low - land.low; a = SCENES3D.stir(new Air3D(SCENES3D.options(Air3D, s, land, g)), s, m.seed || 1); geo = { nx: g.nx, ny: g.ny, nz: g.nz, W, top: a.top, thin: a.dz[0], ratio: a.dz[1] / a.dz[0], n, rho: Array.from(a.rho).slice(0, g.nz) };
    const h = Float32Array.from(fine.ground), coarse = a.map('ground'); postMessage({ type: 'land', id, geo, heights: h, coarse, peak: a.peak, slope: a.slope }, [h.buffer]); waiting = false; clock = 0; send(); }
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
/* How much light water meets, per meter, from the sizes the ice scheme itself assumes: droplets 3e8 to the cubic meter, ice crystals by their number, rain and snow by their spread of sizes. Things much larger than light's waves block twice their shadow. */
function send() { const { nx, ny, nz, f } = a, N = nx * ny, v = new Uint8Array(N * nz * 4), w = new Int8Array(N * nz * 4), g = new Float32Array(N * 4), m = a.m, P = Math.PI, NX = a.NX, NXY = a.NXY; let top = 0, base = 1e9, wmax = 0, cloud = 0, umax = 0;
  const code = x => x > 0 ? Math.min(255, Math.ceil(255 * Math.sqrt(x / EMAX))) : 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = j * nx + i, k0 = a.kf[o]; for (let k = k0; k < nz; k++) { const c = a.c(i, j, k), q = 4 * (k * N + o), rho = a.rho[k], l = f.ql[c] * rho, ic = f.I[c] * rho, r = f.R[c] * rho, sn = f.S[c] * rho;
      if (l > 1e-7) { const e = 2 * P * Math.pow(3 * l / (4 * P * 1000 * 3e8), 2 / 3) * 3e8; v[q] = code(e); if (e > .003) { cloud++; top = Math.max(top, a.zf[k + 1]); base = Math.min(base, a.zf[k] - m.ground[o] > 0 ? a.zf[k] : m.ground[o]); } }
      if (ic > 1e-8) { const n = Math.min(Math.max(5.38e7 * Math.pow(ic, .75), 1e3), 1e6), e = 2 * n * P / 4 * 141.6 * ic / n; v[q + 1] = code(e); if (e > .0015) top = Math.max(top, a.zf[k + 1]); }
      if (r > 1e-7) v[q + 2] = code(P * 8e6 * Math.pow(r / (P * 1000 * 8e6), .75));
      if (sn > 1e-7) { const n = 2e6 * Math.max(1, Math.min(Math.exp(.12 * (273.15 - f.T[c])), 5e4)); v[q + 3] = code(P * n * Math.pow(sn / (P * 100 * n), .75)); }
      const W = .5 * (f.w[c] * (f.az[c] > 0) + f.w[c + NXY]), U = f.ax[c] > 0 && f.ax[c + 1] > 0 ? .5 * (f.u[c] + f.u[c + 1]) : f.ax[c] > 0 ? f.u[c] : f.u[c + 1] * (f.ax[c + 1] > 0), V = f.ay[c] > 0 && f.ay[c + NX] > 0 ? .5 * (f.v[c] + f.v[c + NX]) : f.ay[c] > 0 ? f.v[c] : f.v[c + NX] * (f.ay[c + NX] > 0);
      w[q] = Math.max(-127, Math.min(127, U * 2)); w[q + 1] = Math.max(-127, Math.min(127, V * 2)); w[q + 2] = Math.max(-127, Math.min(127, W * 4)); if (Math.abs(W) > wmax) wmax = Math.abs(W); if (k < nz * .7) umax = Math.max(umax, U * U + V * V); }
    const q0 = 4 * (k0 * N + o); for (let k = 0; k < k0; k++) { const q = 4 * (k * N + o); for (let p = 0; p < 4; p++) v[q + p] = v[q0 + p]; }      // rock holds what lies on it, so that fog meets the ground without a gap
    g[4 * o] = m.Tg[o] - 273.15; g[4 * o + 1] = m.pack[o]; g[4 * o + 2] = m.rain[o] + m.snow[o]; g[4 * o + 3] = m.sun[o]; }
  let rain = 0, snow = 0, hi = -99, lo = 99; const bin = []; for (let o = 0; o < N; o++) { rain = Math.max(rain, m.rain[o]); snow = Math.max(snow, m.snow[o]); hi = Math.max(hi, g[4 * o]); lo = Math.min(lo, g[4 * o]); const b = m.ground[o] / 150 | 0, y = bin[b] || (bin[b] = [0, 0]); y[0] += m.snow[o]; y[1] += m.rain[o]; }
  let line = null; for (let b = 0; b < bin.length; b++) if (bin[b] && bin[b][0] + bin[b][1] > .05 && bin[b][0] > bin[b][1]) { line = b * 150; break; } if (snow < .1) line = null;
  const sun = a.sunNow(); waiting = true; postMessage({ type: 'frame', id, time: a.time, hour: (s.day.hour + a.time / 3600) % 24, sun, v, w, g, speed, steps: a.steps, stats: { top, base: base < 1e9 ? base : null, wmax, umax: Math.sqrt(umax), rain, snow, line, hi, lo } }, [v.buffer, w.buffer, g.buffer]); }
