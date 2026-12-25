/* Runs the engine away from the page, so sliders and drawing stay smooth. Sends one frame for each time step and waits when the page has enough. */
importScripts('moist-air.js');
let a = null, id = 0, left = 0, busy = false;
const pause = new MessageChannel(); pause.port1.onmessage = () => { busy = false; go(); };
onmessage = e => { const m = e.data;
  if (m.type === 'start') { id = m.id; a = null; left = 10;
    try { const c = m.c, L = 120000, H = 16000, x0 = 52000;
      a = new MoistAir({ nx: c.nx, nz: c.nz, dx: L / c.nx, dz: H / c.nz, ground: x => c.height / (1 + ((x - x0) / c.half) ** 2), air: MoistAir.standardAir({ T: c.T, RH: c.RH, lapse: c.lapse }), wind: c.wind, sponge: { side: 15000, top: 5000, time: 100 }, maxStep: 20, rain: c.rain });
      postMessage({ type: 'ready', id, nx: a.nx, nz: a.nz, dx: a.dx, dz: a.dz, ground: Float32Array.from(a.ground), floor: a.floor, lcl: a.th.lcl(c.T, 101325, c.RH), slope: a.slope }); send(0); }
    catch (err) { postMessage({ type: 'error', id, text: err.message }); a = null; } }
  else if (m.type === 'more' && m.id === id) left += m.n;
  go(); };
function send(ms) { const f = a.fields(), k = v => Float32Array.from(v), rains = !!a.kessler, b = a.budget(), o = { type: 'frame', id, time: a.time, ms, T: k(f.T), qv: k(f.qv), ql: k(f.ql), u: k(f.u), w: k(f.w), qr: rains ? k(f.qr) : null, mm: rains ? k(a.rainfall()) : null, rate: rains ? k(a.rainRate()) : null, base: a.cloudBase(), cloud: b.cloud, water: b.waterError / b.water, energy: b.energyError / b.energy }; left--; postMessage(o, [o.T.buffer, o.qv.buffer, o.ql.buffer, o.u.buffer, o.w.buffer, ...(rains ? [o.qr.buffer, o.mm.buffer, o.rate.buffer] : [])]); }
function go() { if (busy || !a || left <= 0) return; busy = true; const s = performance.now();
  try { a.step(); if (!isFinite(a.u[a.S * 20 + 20]) || !isFinite(a.T[a.S * 20 + 20 + a.floor[20]])) throw new Error('The air blew up. Reset, or try less wind or a lower mountain.'); send(performance.now() - s); } catch (err) { postMessage({ type: 'error', id, text: err.message }); a = null; }
  pause.port2.postMessage(0); }
