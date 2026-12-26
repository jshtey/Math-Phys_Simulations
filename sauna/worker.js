/* The engine in a worker: it runs the sauna and sends the page a small picture of it. No drawing here. */
importScripts('lib/moist-air.js', 'air-wasm.js', 'body.js', 'fart.js', 'room.js');
let room = null, speed = 1, running = true, last = 0, timer = 0, you = null;
const K0 = 273.15, R = 8.314462, P0 = 101325, CPM = 29.2;

function build(msg) {
  room = new Sauna.Room({ place: msg.place, start: msg.start || 'ready', seed: msg.seed || (Date.now() & 65535) });
  you = room.add({ you: true, traits: msg.you || {}, stay: 1e9, stretcher: true, elite: true, gut: msg.gut || {} });
  you.act = 'sit'; you.body.act = 'sit';
  const P = room.place, crowd = P.kind === 'public' ? P.crowd : 0, seats = room.seats().length;
  const n = Math.round(crowd * seats * (.6 + .6 * room.rnd()));
  for (let i = 0; i < n; i++) room.add({ stay: 900 + 1200 * room.rnd() });
  last = 0; post(true);
}
function post(full) {
  const a = room.a, { nx, ny, nz, pad, dx } = room, out = new Float32Array(nx * ny * nz * 3);
  let i = 0; for (let k = 1; k <= nz; k++) for (let j = 1; j <= ny; j++) for (let x = 1; x <= nx; x++) { const c = room.idx(x + pad, j, k), n = a.n[c];
    const air = a.kind[c] === 1; out[i++] = air ? a.en[c] / (n * CPM) - K0 : -999; out[i++] = air ? (a.l[c] * .018 * 1000 + Math.max(0, a.q[c] * R * (a.en[c] / (n * CPM)) / Math.max(1, SaunaBody.psat(a.en[c] / (n * CPM) - K0)) - .35) * 8) : 0; out[i++] = air ? a.f[c] / n : 0; }
  const s = room.summary(), ppl = room.people.map(p => ({ you: p.you, pos: p.pos, seat: p.seat, act: p.act, where: p.where, h: p.body.t.height, hat: p.body.hat, sex: p.body.t.sex,
    core: p.body.core, skin: p.body.skin.slice(), wet: p.body.wetness(), sweat: p.body.sweat, rate: p.body.rate * 3600, began: p.body.began, evap: p.body.evap, cond: p.body.cond,
    in: p.in, stay: p.stay, stand: Sauna.ROUTINE[p.act].stand, flow: p.body.flow, hatT: p.body.hatT }));
  const smell = room.smell(you), post = { kind: 'state', t: room.t, field: out.buffer, nx, ny, nz, dx, size: room.place.size, sum: s, people: ppl, smell,
    target: room.target, rock: room.rockT - K0, water: room.water, door: room.doorOpen, ice: room.ice, farts: room.farts.map(f => ({ at: f.at, t: f.t, vol: f.f.vol, left: f.left })), speed, real: room.realRate || 0 };
  if (full) { post.solid = room.solid; post.heater = room.heater; post.openings = room.openings.map(o => ({ what: o.what, wall: o.wall, rect: o.rect, open: o.open, w: o.w, h: o.h, at: o.at }));
    post.place = { ...room.place, benches: room.place.benches }; post.volume = room.volume; post.seats = room.seats(); post.you = { traits: you.body.t, gut: you.gut }; }
  self.postMessage(post, [out.buffer]);
}
function loop() {
  timer = 0; if (!room) return;
  const now = performance.now(), real = last ? Math.min(.25, (now - last) / 1000) : .02; last = now;
  if (running) { const want = real * speed, t0 = performance.now(); let did = 0;
    while (did < want && performance.now() - t0 < 60) { const d = Math.min(want - did, Math.max(.25, want / 4)); room.step(d); did += d; }
    room.realRate = did / real; }
  post(false); timer = setTimeout(loop, 33);
}
self.onmessage = e => {
  const m = e.data;
  try {
    if (m.cmd === 'init') { build(m); if (!timer) timer = setTimeout(loop, 16); }
    else if (m.cmd === 'speed') speed = m.v;
    else if (m.cmd === 'run') running = m.v;
    else if (m.cmd === 'door') room.setDoor(m.v);
    else if (m.cmd === 'pour') self.postMessage({ kind: 'said', text: room.pour(m.v).why || `${(m.v * 1000) | 0} ml on the stones` });
    else if (m.cmd === 'hat') { you.body.hat = m.v; you.body.t.hat = m.v; }
    else if (m.cmd === 'act') { you.act = m.v; you.body.act = m.v; you.until = 1e9; you.body.standing = Sauna.ROUTINE[m.v].stand;
      you.pos = you.body.standing ? [room.place.size[0] / 2, room.place.size[1] / 2, 0] : [you.seat.x, you.seat.y, you.seat.z]; }
    else if (m.cmd === 'seat') { you.seat = m.v; you.pos = [m.v.x, m.v.y, m.v.z]; }
    else if (m.cmd === 'fart') { const f = room.fart(you, m.opt || {}); self.postMessage({ kind: 'fart', vol: f.f.vol, gases: { h2: f.f.h2, ch4: f.f.ch4, co2: f.f.co2 }, umol: f.f.umol, at: f.at }); }
    else if (m.cmd === 'gut') { you.gut = Farts.person(room.rnd, m.v); }
    else if (m.cmd === 'ice') { room.plunge(you); }
    else if (m.cmd === 'back') { you.where = 'sauna'; you.until = 0; you.body.act = 'sit'; you.body.standing = false; }
    else if (m.cmd === 'target') { room.target = m.v; }
    else if (m.cmd === 'heater') { room.on = m.v; }
    else if (m.cmd === 'add') room.add({ stay: 900 + 1500 * room.rnd() });
    else if (m.cmd === 'profile') self.postMessage({ kind: 'profile', rows: room.profile(m.x, m.y).map(r => ({ z: r.z, T: r.T, rh: r.rh, fog: r.fog, v: Math.hypot(...r.v) })) });
  } catch (err) { self.postMessage({ kind: 'said', text: 'The engine stumbled: ' + err.message, bad: true }); }
};
