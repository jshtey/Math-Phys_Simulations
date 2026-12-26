/* One thing leads to another: disasters that set off others, ice on lakes, and what the giant hand can do. Only in worlds with ways of living.
   Known, without numbers: earthquakes and heavy rain set off landslides, rain on fresh volcanic ash makes mudflows (lahars), and burned slopes give mudflows when it rains (US Geological Survey). Shaking and falling rock make waves on lakes, and earthquakes start fires in towns.
   ICE. LAW: ice thickens with the root of the frost it has had (Stefan 1891): thickness = C √(degree days below 0). MEASURED: C is mostly 0.3 to 0.6 inch for each root of a °F day (US Army cold regions laboratory, TN 04-3), so 1.0 to 2.0 cm for each root of a °C day. 1.5 here.
   What it bears: P = 50 h², P in pounds and h in inches (Gold's formula, as the Minnesota DNR uses it), so 4.5 cm for a 70 kg person. In the model that is a sharp limit. Real ice is uneven, and this is no advice for real ice.
   CHOSEN: thaw melts 0.5 cm for each degree above 0 in a day. SIMPLIFIED: ice does not change how much water there is, and everybody can still drink through it.
   MADE UP: how often one disaster sets off another, how far slides run, how high waves are, and all that the hand does. Nothing is made or lost: soil, ash and plants only move. */
(function (root) {
  'use strict';
  const Eco = root.Eco || require('./world.js'), D = root.EcoDanger || require('./danger.js'), { BUCKET, AREA } = Eco, clamp = D.clamp;
  const C = 1.5, MELT = 0.5, bears = m => Math.sqrt(m * 2.2046 / 50) * 2.54;      // cm of ice for a body of m kg
  function add(w) {
    if (!w.ways) return; const { W, H, N, rnd, a, height, soil, litter, grass, shrub, tree, water } = w; w.links = 0; w.pending = []; w.slidAt = -99;
    const tell = (t, x, y) => w.tell && w.tell(t, x, y), next = i => { const x = i % W; let to = i; for (const j of [x ? i - 1 : i, x < W - 1 ? i + 1 : i, i >= W ? i - W : i, i < N - W ? i + W : i, x && i >= W ? i - W - 1 : i, x < W - 1 && i >= W ? i - W + 1 : i, x && i < N - W ? i + W - 1 : i, x < W - 1 && i < N - W ? i + W + 1 : i]) if (height[j] < height[to]) to = j; return to; };
    const slope = i => { const x = i % W, y = (i / W) | 0; return Math.max(Math.abs(height[y * W + Math.min(W - 1, x + 1)] - height[y * W + Math.max(0, x - 1)]), Math.abs(height[Math.min(H - 1, y + 1) * W + x] - height[Math.max(0, y - 1) * W + x])) * 1000 / (2 * Eco.CELL); };

    /* A slide of soil or ash that runs downhill from square i. It carries soil, dead matter and part of the plants with it, and leaves mud. deep: m of it at the start. */
    w.slide = (i, deep, what) => {
      const path = []; let c = i, load = 0, ash = 0; const on = new Set();
      for (let k = 0; k < 40; k++) { path.push(c); const to = next(c); if (to === c) break; c = to; }
      path.forEach((p, k) => w.cellsNear(p % W + 0.5, ((p / W) | 0) + 0.5, 1.5, q => {
        if (on.has(q)) return; on.add(q); const part = 0.5 * (1 - k / path.length);
        for (const P of [grass, shrub, tree]) { const d = 0.7 * P[q]; P[q] -= d; litter[q] += d; }
        const s = part * soil[q]; soil[q] -= s; load += s; if (w.ash[q] > 0) { const d = 0.6 * w.ash[q]; w.ash[q] -= d; ash += d; } w.mud[q] = Math.max(w.mud[q], 0.7); w.muddy = true;
      }));
      const end = []; w.cellsNear(c % W + 0.5, ((c / W) | 0) + 0.5, 3, q => end.push(q)); for (const q of end) { soil[q] += load / end.length; w.ash[q] = Math.min(2, w.ash[q] + ash / end.length); w.mud[q] = 1; on.add(q); }
      const dead = w.hit('flood', what, (x, y) => on.has(w.cellOf(x, y)) ? { h: deep, fast: 1 } : null); return { dead, x: c % W + 0.5, y: ((c / W) | 0) + 0.5, path };
    };
    // A wave on a lake: it runs up to 4 squares inland, over ground less than `high` m above the shore.
    w.wave = (high, x, y, R = 1e9) => {
      const reach = new Map(); let q = []; for (let i = 0; i < N; i++) if (w.dug[i] > 0.002 && water[i] > BUCKET + 300 && Math.hypot(i % W - x, ((i / W) | 0) - y) <= R) q.push(i); if (q.length < 20) return -1; const lake = new Set(q);
      for (let r = 0; r < 4; r++) { const nx = []; for (const i of q) { const X = i % W, Y = (i / W) | 0; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const p = X + u, o = Y + v; if (p < 0 || o < 0 || p >= W || o >= H) continue; const j = o * W + p; if (lake.has(j) || reach.has(j)) continue; reach.set(j, high * (1 - r / 4)); nx.push(j); } } q = nx; }
      const n = w.hit('flood', 'flood', (u, v) => { const h = reach.get(w.cellOf(u, v)); return h ? { h, fast: 0.6 } : null; }); for (const [j] of reach) { const add = Math.max(0, BUCKET - water[j]); water[j] += add; w.waterIn += add; w.mud[j] = Math.max(w.mud[j], 0.5); w.muddy = true; } w.marks.push({ kind: 'flood', x, y, R: Math.min(R, 30), from: w.day, days: 1 }); return n;
    };
    const steepest = (f, tries = 300) => { let best = -1, bs = 0.12; for (let k = 0; k < tries; k++) { const i = (rnd() * N) | 0, s = slope(i) * f(i); if (s > bs) { bs = s; best = i; } } return best; };
    const lakeAt = (x, y, R) => { let hit = null; w.cellsNear(x, y, R, i => { if (!hit && w.dug[i] > 0.002 && water[i] > BUCKET + 300) hit = [i % W, (i / W) | 0]; }); return hit; };
    const dead_ = n => n ? ` It killed ${n}.` : '';
    const landslide = (deep, why) => { const i = steepest(j => w.lava[j] > 0 ? 0 : 1); if (i < 0) return; const s = w.slide(i, deep, 'slide'); w.links++; tell(`${why} set off a landslide.${dead_(s.dead)}`, s.x, s.y); const l = lakeAt(s.x, s.y, 3); if (l) { const n = w.wave(1.5, l[0], l[1], 30); if (n >= 0) { w.links++; tell(`The landslide fell into a lake and made a wave.${dead_(n)}`, l[0], l[1]); } } };

    // What each disaster can set off. The things that it sets off are done here and do not go through w.disaster again, so no chain runs on forever.
    /* PUSHING A METEOR AWAY, from the Fusion Age on. A craft hits it long before it arrives, as NASA's DART did to the small moon Dimorphos in 2022.
       LAW: conservation of momentum. The meteor of mass m changes its speed by β M V / m. MEASURED: V = 6.14 km/s (DART), β = 3.6 (Cheng and others 2023: the thrown-out rock adds to the push). SIMPLIFIED: it then drifts off by that speed times the days left, and must miss the middle of the Earth by one Earth radius, 6,371 km. An iron ball, as everywhere here. Beyond 100 m/s it is simply counted as off course.
       MADE UP: how heavy a craft each age can send, and how many days before the fall such a small meteor is found, on average. So a big one that is found late still gets through. No force field: nothing stops it in the air. */
    const CRAFT = { 21: [1e3, 6], 22: [1e4, 12], 23: [1e5, 30], 24: [1e6, 60], 25: [1e7, 120], 26: [1e8, 250] };
    w.guard = (L, level) => {
      const c = CRAFT[Math.min(26, Math.floor(level))]; if (!c) return null; const m = 7800 * Math.PI / 6 * L ** 3, push = Math.min(100, 3.6 * c[0] * 6140 / m), days = -c[1] * Math.sqrt(L / 2) * Math.log(1 - rnd()), fly = Math.max(0, days - 2), km = push * fly * 86.4;        // two days to launch
      return { push, days, km, ok: km > 6371 };
    };
    w.passed = null; w.pushed = 0;
    const strike = w.disaster; w.disaster = (kind, size = 0.5, x, y, o = {}) => {
      if (kind === 'meteor' && !o.sure && w.people && w.people.camps.length) {
        const c = w.people.camps.reduce((a, b) => b.level > a.level ? b : a), L = o.wide || 0.5 * Math.pow(16, clamp(size)), g = w.guard(L, c.level);
        if (g) {
          if (g.ok) { w.pushed++; w.passed = { day: w.day, x: c.x, y: c.y }; tell(`A meteor ${L.toFixed(1)} m wide was on its way here. ${Math.round(g.days)} days ahead, a spacecraft hit it and changed its speed by ${g.push < 1 ? (100 * g.push).toFixed(0) + ' cm/s' : g.push.toFixed(0) + ' m/s'}. It missed the Earth.`, c.x, c.y); return 0; }
          tell(`A meteor ${L.toFixed(1)} m wide was found only ${g.days < 1 ? 'hours' : Math.round(g.days) + (Math.round(g.days) === 1 ? ' day' : ' days')} ahead, too late to push it away.`, c.x, c.y);
        }
      }
      const down = new Set(); if (w.people) for (const c of w.people.camps) for (const h of c.houses) if (h.down) down.add(h);
      if (x === undefined && (kind === 'flood' || kind === 'meteor' || kind === 'volcano')) { x = rnd() * W; y = rnd() * H; } const dead = strike(kind, size, x, y, o), s = o.strong === undefined ? clamp(size) : clamp(o.strong);
      if (o.alone) return dead;
      if (kind === 'quake') {
        const M = o.M || 4.5 + 4.5 * s; let lit = 0, at = null;
        if (w.people) for (const c of w.people.camps) for (const h of c.houses) if (h.down && !down.has(h) && rnd() < 0.25 * D.homeOf(c.level).burn) { const u = w.foldX(c.x + h.x), v = w.foldY(c.y + h.y), n0 = w.burning.size; w.light(u, v, 2); if (w.burning.size > n0) { lit++; at = [u, v]; } }
        if (lit) { w.blaze = { s: 0.4, wind: null, dir: 0 }; w.links++; tell('The earthquake threw over hearths and lamps, and now the land burns.', at[0], at[1]); }
        if (M > 6 && rnd() < (M - 5.5) / 3) landslide(1 + (M - 6), 'The earthquake');
        if (M > 6.5) { const l = Array.from({ length: 200 }, () => (rnd() * N) | 0).find(i => w.dug[i] > 0.002 && water[i] > BUCKET + 300); if (l !== undefined) { const n = w.wave(0.6 * (M - 6), l % W, (l / W) | 0); if (n >= 0) { w.links++; tell(`The shaking made waves on the lakes that ran ashore.${dead_(n)}`, l % W, (l / W) | 0); } } }
      }
      if ((kind === 'meteor' || kind === 'volcano') && x !== undefined) { const l = lakeAt(x, y, 4 + 6 * clamp(size)); if (l) { const n = w.wave(1 + 3 * clamp(size), l[0], l[1], 45); if (n >= 0) { w.links++; tell(`The ${kind === 'meteor' ? 'meteor' : 'eruption'} threw a wave over the shore of the lake.${dead_(n)}`, l[0], l[1]); } } }
      if (kind === 'flood' && w.people && x !== undefined) for (const c of w.people.camps) if (Math.hypot(c.x - x, c.y - y) < 14 + 70 * clamp(size) && water[w.cellOf(c.x, c.y)] > BUCKET + 30) w.pending.push({ day: w.day + 6 + ((rnd() * 7) | 0), kind: 'foul', x: c.x, y: c.y, p: 0.5 * (1 - 0.9 * D.homeOf(c.level).help) });
      return dead;
    };

    w.cut = new Float64Array(N); w.sparks = []; w.jumps = 0; w.jumpAt = -99;        // firebreaks, and sparks in the wind
    w.extras.push(() => {
      // Ice
      if (w.T < 12 || w.iced) { let any = false; for (let i = 0; i < N; i++) { if (water[i] <= BUCKET + 60) { if (w.ice[i]) w.ice[i] = 0; continue; } const T = w.tempAt(i), h = w.ice[i]; if (T < 0) w.ice[i] = Math.sqrt(h * h - C * C * T); else if (h > 0) w.ice[i] = Math.max(0, h - MELT * T); if (w.ice[i] > 0) any = true; } w.iced = any; }
      // Chains that take a while
      if (w.pending.length) { const now = w.pending.filter(q => q.day <= w.day); w.pending = w.pending.filter(q => q.day > w.day); for (const q of now) if (q.kind === 'foul' && w.people && rnd() < q.p) { const n = w.people.infectNear(q.x, q.y, 0.1); if (n) { w.links++; tell(`The flood fouled the drinking water. ${n} ${n === 1 ? 'person is' : 'people are'} ill.`, q.x, q.y); } } }
      const rain = w.now ? w.now.rain : 0;
      if (rain >= 15 && w.day - w.slidAt > 25) {
        const ash = steepest(i => w.ash[i] > 0.05 ? 1 + 5 * w.ash[i] : 0), burnt = ash < 0 ? steepest(i => w.scorch[i] > 0.4 ? 1 : 0) : -1, i = ash >= 0 ? ash : burnt;
        if (i >= 0) { const s = w.slide(i, 1 + rain / 40, 'slide'); w.slidAt = w.day; w.links++; tell(`${ash >= 0 ? 'Rain on fresh ash made a mudflow, a lahar.' : 'Rain washed a burned slope down as a mudflow.'}${dead_(s.dead)}`, s.x, s.y); }
        else if (rain >= 50 && rnd() < 0.3) { w.slidAt = w.day; landslide(1.2, 'Heavy rain'); }
      }
      for (const e of w.sky3) {
        if ((e.kind === 'drought' || e.kind === 'heat') && e.age > 10 && !w.burning.size && rnd() < 0.03 * e.s) { const u = e.R ? e.x + (rnd() - 0.5) * e.R : rnd() * W, v = e.R ? e.y + (rnd() - 0.5) * e.R : rnd() * H; if (u > 0 && v > 0 && u < W && v < H) { w.light(u, v, 1.5); if (w.burning.size) { w.blaze = { s: 0.3 + 0.4 * e.s, wind: null, dir: 0 }; w.links++; tell(`The land is so dry from the ${e.kind === 'heat' ? 'heat' : 'drought'} that it has caught fire.`, u, v); } } }
        if (e.kind === 'storm' && e.s > 0.7 && rnd() < 0.05) { const u = e.R ? e.x : rnd() * W, v = e.R ? e.y : rnd() * H; w.links++; tell('The thunderstorm has grown a tornado.', u, v); w.disaster('tornado', 0.25 * e.s, Math.max(1, Math.min(W - 1, u)), Math.max(1, Math.min(H - 1, v)), { alone: true }); }
      }
    });

    /* THE GIANT HAND. MADE UP. */
    // Whoever lands after a flight of d squares. A big body falls harder than a small one. Deep water breaks the fall, and then it must swim.
    w.landed_ = (ids, folk, d) => {
      let dead = 0, hurt = 0; const out = [], soft = (x, y, m) => w.tooDeep(w.cellOf(x, y), m), p = m => Math.min(0.9, Math.max(0, (d - 6) / 70) * Math.pow(m / 70, 0.25));
      for (const i of ids) if (!a.dead[i] && !soft(a.x[i], a.y[i], a.m[i])) { const q = p(a.m[i]); if (rnd() < q) { w.kill(i, 'fall'); dead++; } else if (rnd() < 3 * q) { w.wound(i, 0.2 + 0.6 * rnd()); hurt++; } }
      for (const f of folk) if (!f.dead && !soft(f.x, f.y, f.m)) { const q = p(f.m); if (rnd() < q) { w.people.slay(f, 'fall'); dead++; } else if (rnd() < 3 * q) { w.people.wound(f, 0.2 + 0.6 * rnd()); hurt++; } }
      if (dead) { w.bury(); if (w.people) w.people.sweep(); } return { dead, hurt };
    };
    /* A FALL IN 3D: h meters down, landing at v m/s (without air). LAW: gravity, and air drag that grows with the square of the speed. MEASURED: half of the people who fall 48 feet (14.6 m) die, and nine in ten at 84 feet (25.6 m); a falling person ends near 54 m/s (120 mph). FIT: the smooth curve through those two heights. SIMPLIFIED: animals get the numbers of people, and a small body ends slower because its drag is larger for its weight, so its top speed goes with weight to the 1/6. Deep water breaks the fall. CHOSEN: wounds are as likely as death from a fall 2.5 times as high. */
    const TOPV = 53.6; w.fallRisk = (m, v) => { const t = TOPV * Math.pow(m / 70, 1 / 6), hit = t * Math.sqrt(1 - Math.exp(-v * v / t / t)), h = hit * hit / 2 / 9.81, die = q => q < 0.5 ? 0 : 1 / (1 + Math.pow(14.6 / q, 3.93)); return { hit, die: die(h), hurt: die(2.5 * h) }; };
    w.crash = (ids, folk, h, v) => {
      let dead = 0, hurt = 0, sum = 0, n = 0; const soft = (x, y, m) => w.tooDeep(w.cellOf(x, y), m), one = (o, m, kill, wound) => { const r = w.fallRisk(m, v), q = rnd(); sum += r.hit; n++; if (soft(o[0], o[1], m)) return; if (q < r.die) { kill(); dead++; } else if (rnd() < r.hurt) { wound(0.2 + 0.6 * rnd()); hurt++; } };
      for (const i of ids) if (!a.dead[i]) one([a.x[i], a.y[i]], a.m[i], () => w.kill(i, 'fall'), q => w.wound(i, q)); for (const f of folk) if (!f.dead) one([f.x, f.y], f.m, () => w.people.slay(f, 'fall'), q => w.people.wound(f, q));
      if (dead) { w.bury(); if (w.people) w.people.sweep(); } return { dead, hurt, v: n ? sum / n : v };
    };
    // Shaking the trees: a tenth of the leaves and twigs comes down. Hungry plant eaters within 8 squares come and eat, and the rest lies there as dead matter.
    w.shake = (x, y, R = 2.5) => {
      let kg = 0; const at = []; w.cellsNear(x, y, R, i => { if (tree[i] > 0.02 * AREA) { const d = 0.1 * tree[i]; tree[i] -= d; kg += d; at.push(i); } }); if (!at.length) return null; const all = kg; let fed = 0;
      const who = []; w.near(x, y, 8, i => { if (a.ep[i] > 0.05 && !a.nap[i] && a.m[i] < a.fat[i] * a.lean[i]) who.push(i); });
      for (const i of who) { const want = Math.min((a.fat[i] * a.lean[i] - a.m[i]) * Eco.E_WET, 3 * Eco.resting(a.m[i])) / (Eco.E_DRY * a.ep[i]), q = Math.min(want, kg); if (!(q > 0)) continue; const e = q * Eco.E_DRY * a.ep[i]; a.got[i] += e; a.m[i] += e / Eco.E_WET; litter[w.cellOf(x, y)] += q * (1 - a.ep[i]); kg -= q; fed++; const t = 6.2832 * rnd(), X = w.foldX(x + 1.5 * Math.cos(t)), Y = w.foldY(y + 1.5 * Math.sin(t)); if (!w.tooDeep(w.cellOf(X, Y), a.lean[i])) { a.x[i] = X; a.y[i] = Y; } a.act[i] = 1; }
      for (const i of at) litter[i] += kg / at.length; return { kg: all, fed };
    };
    // A handful of water, taken here and poured out there. It puts out fire. Returns liters, 1 mm on 1 m² is 1 liter. What does not fit goes back.
    w.scoop = (x0, y0, x, y, R = 3) => {
      const from = [], to = []; w.cellsNear(x0, y0, R, i => { if (water[i] > BUCKET + 5) from.push([i, 0.6 * (water[i] - BUCKET)]); }); w.cellsNear(x, y, R, i => to.push(i)); let mm = Math.min(from.reduce((t, q) => t + q[1], 0), 150 * to.length); const all = from.reduce((t, q) => t + q[1], 0); if (!(all > 0)) return 0;
      for (const [i, q] of from) water[i] -= q * mm / all; let out = 0; for (const i of to) { water[i] += mm / to.length; if (w.burning.delete(i)) out++; } w.doused = out; return mm * AREA;
    };
  }
  root.EcoNature = { add, bears, C }; if (typeof module !== 'undefined') module.exports = root.EcoNature;
})(typeof window !== 'undefined' ? window : globalThis);
