/* Animals of the water and the sky. Only in worlds with opt.wild, and only where the land is in 3D (opt.solid).
   They live beside the land animals, in a list of their own, because they need a third number: how deep or how high.
   LAWS. A body pays for rest, for moving and for climbing, and what it burns goes back to the soil, so matter adds up. Height costs weight × height. Light fades with depth by the same share in every meter (Beer and Lambert). Meeting prey: a searcher that sees s meters far and moves L meters
     sweeps a tube of π s² L in water, or a strip of 2 s L on the ground, and finds what is in it. A soaring bird stays up without flapping only when warm air rises faster than the bird sinks.
   MEASURED OR FITTED.
     Swimming: 2.15 M^−0.25 J for each kg and meter, at the cheapest speed (Williams 1999, as quoted by Fish 2000). That speed goes with M^0.17 (Videler, as quoted).
     Fish at rest: ln R = 15.7 − 5020/T for a fish of 50 g, T in kelvin, R in mmol of oxygen an hour, and R goes with M^0.80 (Clarke and Johnston 1999).
     Flapping flight: a red knot of 128 g burned 13.5 W in a wind tunnel (Kvist and others 2001). Across birds the power goes with about M^0.81 (Swanson and Garland 2009, as quoted). The two together, 71 M^0.81 W, are my fit. Speed 15.9 M^0.13 m/s (Alerstam and others 2007, 138 species).
     Gliding: a Harris's hawk of 0.7 kg sinks at least 0.81 m/s, at an air speed of 8.8 m/s (Tucker and Heine 1990). Soaring costs about twice the resting energy. Diving: auks stay under for at most 3.61 M^0.735 minutes (a fit over 9 species).
     Clear water: k = 1.7 / Secchi depth.
   CHOSEN OR MADE UP: the kinds, their sizes, how often a strike works, how many young, how fast they grow and how old they get, how far one sees under water, the strength of the rising air, how fast water weed grows and dies, 0.45 MJ for each mole of oxygen, and that illness takes a few each year.
   LEFT OUT: heat and cold for birds, schools, eggs and nests, migration, salt or fresh water, water weed carried by currents, and that land animals could catch birds. */
(function (root) {
  'use strict';
  const Eco = root.Eco || require('./world.js'), D = root.EcoDanger || require('./danger.js'), { BUCKET, AREA, DRY, E_WET, STARVE, CELL } = Eco, DAY = 86400, G = 9.81;
  const swimCost = (m, metres) => 2.15 * Math.pow(m, 0.75) * metres / 1e6, swimSpeed = m => 0.6 * Math.pow(m, 0.17);        // MJ, m/s. CHOSEN: 0.6 m/s for 1 kg
  const fishRest = (m, T) => Math.exp(15.7 - 5020 / (T + 273.15)) * Math.pow(m / 0.05, 0.8) * 24 * 0.45 / 1000;        // MJ a day
  const flyPower = m => 13.5 * Math.pow(m / 0.128, 0.81), flySpeed = m => 15.9 * Math.pow(m, 0.13), sink = m => 0.81 * Math.pow(m / 0.702, 1 / 6), glide = m => 8.8 * Math.pow(m / 0.702, 1 / 6);        // W, m/s. A body of the same shape glides and sinks faster with the root of its wing load, so with M^(1/6)
  const breath = m => 60 * 3.612 * Math.pow(m, 0.735);        // s
  const lift = (m, up) => m * G * Math.max(0, up) / 0.25 / 1e6;
  const CLEAR = 10, K = 1.7 / CLEAR, SEE = 10;        // m: how deep a white plate stays in view, and how far a fish sees. CHOSEN
  const RUE = 1.4e-3, N_HALF = 0.08 * AREA, WEED = 0.6 * AREA, OLD = 0.012, RIPE = 0.5;
  /* m: kg grown. food: 0 weed, 1 grass and leaves, 2 meat. young: how many, and their share of the mother's weight. gap: days between broods. life: years. win: chance that a strike works. grow: most that the lean body gains in a day. first, most: how many at the start and at most. */
  const KINDS = [
    { key: 'fish', name: 'Silver fish', many: 'Silver fish', m: 0.3, water: 1, food: 0, young: 10, share: 0.028, gap: 90, life: 5, grow: 0.02, first: 400, most: 800, says: 'Eats water weed and hides in it.' },
    { key: 'shark', name: 'Big hunter fish', many: 'Big hunter fish', m: 10, water: 1, food: 2, young: 2, share: 0.05, gap: 330, life: 18, grow: 0.007, first: 4, most: 10, win: 0.02, prey: 0, each: 130, says: 'Eats smaller fish.' },
    { key: 'pigeon', name: 'Meadow dove', many: 'Meadow doves', m: 0.35, water: 0, food: 1, young: 2, share: 0.05, gap: 75, life: 7, grow: 0.05, first: 200, most: 450, says: 'Eats grass and young leaves, and flies to where they are thick.' },
    { key: 'hawk', name: 'Red hawk', many: 'Red hawks', m: 0.9, water: 0, food: 2, young: 2, share: 0.05, gap: 300, life: 14, grow: 0.04, first: 4, most: 14, win: 0.02, prey: 2, each: 70, says: 'Circles on warm rising air and hunts doves and small land animals. Eats meat it finds too.' },
    { key: 'puffin', name: 'Diver bird', many: 'Diver birds', m: 0.5, water: 0, dive: 1, food: 2, young: 1, share: 0.09, gap: 120, life: 16, grow: 0.04, first: 12, most: 16, win: 0.2, prey: 0, each: 60, says: 'Flies out to sea and dives for young fish on one breath.' }];
  const NG = 4;        // genes: size, speed, sight, how early it breeds. 1 is usual
  function add(w) {
    w.wild = []; w.wildMass = 0; w.wildDeaths = {}; w.wildNext = 1; w.wildDead = []; w.wildKinds = KINDS;
    if (!w.opt.wild || !w.opt.solid) return; const { W, H, N, rnd, a, height, water, soil, litter, flesh, grass, shrub } = w;
    const weed = w.weed = new Float64Array(N); let weedKg = 0; w.waterT = w.T;
    const cell = q => w.cellOf(q.x, q.y), depth = i => w.dug[i] > 0.002 ? Math.max(0, (water[i] - BUCKET) / 1000) : 0, bed = i => height[i] * 1000, top = i => bed(i) + Math.max(0, water[i] - BUCKET) / 1000, wet = i => depth(i) > 0.8;
    const weigh = () => { let t = 0; for (const q of w.wild) t += DRY * q.m; w.wildMass = t + weedKg; };
    // Waters: squares that hang together and are deep enough to swim in. vol: m³.
    const body = w.bodyOf = new Int16Array(N); let waters = []; const list = [];
    function map() {
      body.fill(0); waters = [null]; for (let s = 0; s < N; s++) if (!body[s] && wet(s) && waters.length < 30000) { const id = waters.length, b = { id, vol: 0, cells: [] }; list.length = 0; list.push(s); body[s] = id; while (list.length) { const i = list.pop(), x = i % W; b.cells.push(i); b.vol += depth(i) * AREA; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < N && !body[j] && wet(j)) { body[j] = id; list.push(j); } } waters.push(b); }
    }
    const biggest = () => waters.reduce((p, b) => b && (!p || b.vol > p.vol) ? b : p, null);
    // Water weed grows with the light that reaches the bed and with what the bed holds, and spreads to the next squares.
    function grow() {
      const light = RUE * w.sun * AREA * Math.max(0, Math.min(1, w.waterT / 15)), old = OLD * Math.pow(2, (w.waterT - 15) / 10); weedKg = 0;
      for (let i = 0; i < N; i++) { const d = depth(i); if (d > 0.5 && w.ice[i] < 20) { const v = weed[i], g = Math.min(0.2 * soil[i], light * Math.exp(-K * d) * (1 - Math.exp(-(v + 0.002 * AREA) / (0.15 * AREA))) * Math.max(0, 1 - v / WEED) * soil[i] / (soil[i] + N_HALF)); soil[i] -= g; weed[i] += g; const l = Math.min(0.5, old) * weed[i]; weed[i] -= l; litter[i] += l; } else if (weed[i]) { litter[i] += weed[i]; weed[i] = 0; } weedKg += weed[i]; }
      if (w.day % 4 === 0) for (let i = 0; i < N - W; i++) for (const j of [i + 1, i + W]) if (weed[i] !== weed[j] && depth(i) > 0.5 && depth(j) > 0.5 && (j !== i + 1 || j % W)) { const f = 0.02 * (weed[i] - weed[j]); weed[i] -= f; weed[j] += f; }
    }
    const express = q => { const k = KINDS[q.k]; q.adult = k.m * q.g[0]; };
    function make(k, x, y, mass, g, gen) { const q = { id: w.wildNext++, k, g, gen, x, y, z: 0, px: x, py: y, pz: 0, m: mass, L: mass / 1.1, adult: 0, age: 0, gap: 0, act: 'rest', sick: 0, sex: rnd() < 0.5 ? 0 : 1, kills: 0, kids: 0, trail: [], day: 0 }; express(q); w.wild.push(q); w.wildMass += DRY * mass; return q; }
    const count = w.countWild = k => { let n = 0; for (const q of w.wild) if (q.k === k && !q.dead) n++; return n; };
    w.landHeight = (x, y) => bed(w.cellOf(x, y));
    /* Let some go. Their bodies come from outside, which w.added records. Fish need water: false when there is none. */
    const begin = () => { if (w.wildOn) return; w.wildOn = true; for (let i = 0; i < N; i++) { const d = depth(i); if (d > 0.8) { const v = Math.min(0.5 * soil[i], 0.3 * AREA * Math.exp(-0.12 * d) * (0.4 + 0.6 * rnd())); soil[i] -= v; weed[i] += v; } } weedKg = weed.reduce((t, v) => t + v, 0); weigh(); };
    w.addWild = (k, n, x, y) => {
      map(); begin(); const K_ = KINDS[k]; let done = 0; for (let j = 0; j < n && count(k) < K_.most; j++) {
        let X, Y; if (K_.water) { const b = x === undefined ? biggest() : waters[body[w.cellOf(x, y)]]; if (!b || b.vol < 300 * K_.m) return done; const near = x === undefined ? b.cells : b.cells.filter(i => Math.hypot(i % W + 0.5 - x, ((i / W) | 0) + 0.5 - y) < 8), i = (near.length ? near : b.cells)[(rnd() * (near.length || b.cells.length)) | 0]; X = i % W + rnd(); Y = ((i / W) | 0) + rnd(); }
        else { X = w.foldX((x === undefined ? rnd() * W : x + 5 * (rnd() - 0.5))); Y = w.foldY((y === undefined ? rnd() * H : y + 5 * (rnd() - 0.5))); }
        const q = make(k, X, Y, 0.1, Array.from({ length: NG }, () => 1 + 0.06 * rnd.normal()), 0); w.wildMass -= DRY * 0.1; const young = rnd() < 0.3 ? 0.4 : 1; q.L = young * q.adult; q.m = 1.1 * q.L; q.age = 365 * K_.life * (young < 1 ? 0.05 : 0.1 + 0.4 * rnd()); q.gap = K_.gap * rnd(); q.sex = j & 1; w.wildMass += DRY * q.m; w.added += DRY * q.m; const i = cell(q); q.z = q.pz = K_.water ? bed(i) + depth(i) * 0.5 : top(i); done++;
      } return done;
    };
    w.startWild = () => { map(); begin(); KINDS.forEach((k, j) => w.addWild(j, Math.round(k.first * (k.water || k.dive ? Math.min(1, ((biggest() || { vol: 0 }).vol) / 4e5) : 1)))); };
    const die = w.killWild = (q, why) => { if (q.dead) return; q.dead = why; w.wildDeaths[why] = (w.wildDeaths[why] || 0) + 1; if (q.m > 0) flesh[cell(q)] += DRY * q.m; w.wildMass -= DRY * q.m; q.m = 0; w.wildDead.push([q.x, q.y, q.z, w.day, q.k, why]); if (w.wildDead.length > 40) w.wildDead.shift(); };
    const room = q => Math.max(0, 1.3 * q.L - q.m), hungry = q => q.m < 1.18 * q.L;
    // Meat from a body that lies there. What it cannot use stays as dead matter.
    const gut = Eco.uptake(0.5)[1], leaf = Eco.uptake(0)[0];
    function meat(q, kg, i) { const use = Math.min(kg, room(q) / gut); q.m += use * gut; w.wildMass += DRY * use * gut; litter[i] += DRY * use * (1 - gut); flesh[i] += DRY * (kg - use); if (kg > use * 1.05) q.left = i; q.got = (q.got || 0) + use * gut; return use; }
    // What is left of a kill feeds it on the next days.
    function leftovers(q) { const i = q.left; if (i === undefined || !hungry(q)) return; const kg = Math.min(flesh[i] / DRY, room(q) / gut); q.left = undefined; if (kg < 0.005) return; flesh[i] -= DRY * kg; meat(q, kg, i); q.left = i; }
    // Few prey hide better, and hunters stop looking for them: the third shape of Holling (1959). CHOSEN: half as good at 80 left.
    const rare = n => n / (n + 80), feeds = k => k.prey === undefined || count(k.prey) >= k.each * (count(KINDS.indexOf(k)) + 1);        // and a hunter breeds only when there is enough prey for one more. CHOSEN
    const poisson = t => { let n = 0, p = Math.exp(-Math.min(30, t)), s = rnd(); while (s > p && n < 60) { n++; s *= rnd(); } return n; };
    /* A day in the water. It swims for some hours. The way that is drawn has a few of its turns, and the cost counts all of it. */
    function swim(q, k) {
      const i0 = cell(q), b = waters[body[i0]]; if (!b) { q.act = 'gasp'; q.dry = (q.dry || 0) + 1; if (q.dry > 1 || rnd() < 0.8) die(q, 'air'); return 0; } q.dry = 0; const v = swimSpeed(q.m) * q.g[1], hours = k.food === 2 ? hungry(q) ? 5 : 2 : 3, L = v * 3600 * hours, way = [[q.x, q.y, q.z]];
      let best = -1, x = q.x, y = q.y; for (let t = 0; t < 5; t++) { let to = null; for (let j = 0; j < 5; j++) { const u = 6.2832 * rnd(), r = (k.food ? 12 : 6) * Math.sqrt(rnd()), X = w.foldX(x + r * Math.cos(u)), Y = w.foldY(y + r * Math.sin(u)), i = w.cellOf(X, Y); if (body[i] !== b.id || body[w.cellOf((x + X) / 2, (y + Y) / 2)] !== b.id) continue; const s = k.food ? rnd() : weed[i] * (0.6 + 0.4 * rnd()); if (!to || s > to[2]) to = [X, Y, s, i]; } if (!to) continue; x = to[0]; y = to[1]; const d = depth(to[3]); way.push([x, y, bed(to[3]) + d * (k.food ? 0.25 + 0.55 * rnd() : 0.15 + 0.5 * rnd())]); if (to[2] > best) best = to[2]; }
      const e = way[way.length - 1]; q.x = e[0]; q.y = e[1]; q.z = e[2]; q.trail = way; q.act = 'swim'; let cost = swimCost(q.m, L) * q.g[1] ** 2;        // SIMPLIFIED: faster than the cheapest speed costs with the square, as drag does
      if (!k.food) { let want = Math.min(room(q) / leaf, 6 * q.rest / (leaf * E_WET)) * DRY; for (let t = way.length - 1; t >= 0 && want > 1e-6; t--) { const i = w.cellOf(way[t][0], way[t][1]), kg = Math.min(want, 0.3 * weed[i]); if (kg <= 0) continue; weed[i] -= kg; weedKg -= kg; q.m += kg / DRY * leaf; litter[i] += kg * (1 - leaf); w.wildMass -= kg * (1 - leaf); want -= kg; q.act = 'graze'; } }
      else if (leftovers(q), hungry(q)) chase(q, k, b, Math.PI * (SEE * q.g[2]) ** 2 * L, 0.6 * q.m); return cost;
    }
    // Every fish it meets gives one chance. In thick weed few strikes work. LAW for the meeting, MADE UP for the strike.
    function chase(q, k, b, tube, big) {
      const prey = fishes.filter(p => !p.dead && p !== q && p.k === 0 && p.m < big && body[cell(p)] === b.id); let n = poisson(k.win * rare(prey.length) * q.g[1] * prey.length * tube / Math.max(b.vol, tube)), won = 0; for (; n > 0 && hungry(q) && prey.length; n--) { const p = prey[(rnd() * prey.length) | 0], i = cell(p); if (p.dead || rnd() < 0.8 * Math.min(1, weed[i] / (0.3 * AREA))) continue; const kg = p.m; w.wildMass -= DRY * kg; p.m = 0; die(p, 'eaten'); meat(q, kg, i); won++; q.kills++; q.act = 'hunt'; q.trail.push([p.x, p.y, p.z]); q.x = p.x; q.y = p.y; q.z = p.z; } return won;
    }
    function fly(q, k) {
      const i0 = cell(q), wind = w.now ? w.now.wind || 0 : 0, storm = wind > 60 || w.sky3.some(e => e.wind >= 75 && (!e.R || Math.hypot(e.x - q.x, e.y - q.y) < e.R)); if (depth(i0) > 0.5) q.z = top(i0); if (storm) { q.act = 'shelter'; q.trail = [[q.x, q.y, top(i0)]]; q.z = top(i0); return 0; }
      const v = flySpeed(q.m) * q.g[1], hop = (x, y, up) => { const d = Math.hypot(x - q.x, y - q.y) * CELL, z0 = top(cell(q)), z1 = top(w.cellOf(x, y)), h = Math.max(z0, z1) + up; q.trail.push([(q.x + x) / 2, (q.y + y) / 2, h], [x, y, z1]); q.x = x; q.y = y; q.z = z1; return flyPower(q.m) * q.g[1] ** 2 * d / v / 1e6 + lift(q.m, h - z0); }; q.trail = [[q.x, q.y, q.z]]; let cost = 0; q.act = 'rest';
      if (k.food === 1) {        // it looks from the air for the best of some squares, eats there, and moves on when that is not enough
        let want = Math.min(room(q) / leaf, 3.5 * q.rest / (leaf * E_WET)) * DRY; for (let t = 0; t < 4 && want > 1e-4; t++) { let to = null; for (let j = 0; j < 8 * q.g[2]; j++) { const u = 6.2832 * rnd(), r = 45 * rnd(), x = w.foldX(q.x + r * Math.cos(u)), y = w.foldY(q.y + r * Math.sin(u)), i = w.cellOf(x, y); if (water[i] > BUCKET + 60) continue; const s = Math.max(0, grass[i] - Eco.STUB) + 0.3 * shrub[i]; if (!to || s > to[2]) to = [x, y, s, i]; } if (!to || to[2] <= 0) { cost += flyPower(q.m) * 600 / 1e6; continue; } cost += hop(to[0], to[1], 12 + 25 * rnd()); const i = to[3], kg = Math.min(want, 0.5 * to[2]), g = Math.min(kg, Math.max(0, grass[i] - Eco.STUB)), s = Math.min(kg - g, 0.3 * shrub[i]); grass[i] -= g; shrub[i] -= s; const got = g + s; q.m += got / DRY * leaf; w.wildMass += got * leaf; litter[i] += got * (1 - leaf); want -= got; q.act = 'graze'; }
        return cost;
      }
      if (k.dive) return cost + dives(q, k, hop);
      // The hawk. Warm air rises at up to 2.5 m/s on a clear warm day. MADE UP: that number. If it rises faster than the bird sinks, height is free.
      leftovers(q); const rise = 2.5 * Math.max(0, 1 - 1.2 * (w.now ? w.now.cloud || 0 : 0)) * Math.max(0, Math.min(1, (w.T + 5) / 20)), soar = rise > sink(q.m), full = !hungry(q), hours = soar ? full ? 3 : 5 : 1.5, h = 45 + 50 * rnd(), speed = soar ? glide(q.m) : v; if (full && !soar) return 0; cost += soar ? q.rest * hours / 24 : flyPower(q.m) * hours * 3600 / 1e6 + lift(q.m, h); q.act = soar ? 'soar' : 'fly';
      const cx = w.foldX(q.x + 30 * (rnd() - 0.5) * 2), cy = w.foldY(q.y + 30 * (rnd() - 0.5) * 2), up = top(w.cellOf(cx, cy)) + h, R = 7 + 5 * rnd(); for (let t = 0; t <= 8; t++) q.trail.push([Math.max(0.1, Math.min(W - 0.1, cx + R * Math.cos(t * 0.9))), Math.max(0.1, Math.min(H - 0.1, cy + R * Math.sin(t * 0.9))), up]); let [x, y] = q.trail[q.trail.length - 1]; q.x = x; q.y = y; q.z = up; if (full) return cost;        // on good days it circles over its land even when it is full
      const strip = 2 * 60 * q.g[2] * speed * 3600 * hours, share = Math.min(1, strip / (N * AREA)), open = i => 1 - 0.8 * Math.min(1, w.canopy[i] + (w.cave[i] ? 1 : 0)); let tries = poisson(k.win * rare(birds.length) * q.g[1] * birds.length * strip / Math.max(strip, N * AREA));
      const land = (x, y) => { q.trail.push([x, y, top(w.cellOf(x, y))]); q.x = x; q.y = y; q.z = top(w.cellOf(x, y)); q.act = 'hunt'; };
      for (; tries > 0 && hungry(q) && birds.length; tries--) { const p = birds[(rnd() * birds.length) | 0], i = cell(p); if (p.dead || p.m > 1.2 * q.m || rnd() > open(i)) continue; const kg = p.m; w.wildMass -= DRY * kg; p.m = 0; die(p, 'eaten'); meat(q, kg, i); q.kills++; land(p.x, p.y); }
      if (hungry(q)) for (let t = 0; t < 40 && hungry(q) && w.n; t++) { const i = (rnd() * w.n) | 0; if (a.dead[i] || a.m[i] > 1.2 * q.m || a.nap[i]) continue; const c = w.cellOf(a.x[i], a.y[i]); if (rnd() > share * 8 * k.win * open(c) / (1 + a.speed[i] ** 2)) continue; const kg = a.m[i]; a.m[i] = 0; w.kill(i, 'eaten'); meat(q, kg, c); q.kills++; land(a.x[i], a.y[i]); }
      if (hungry(q)) { let c = -1; for (let t = 0; t < 60 * share; t++) { const i = (rnd() * N) | 0; if (flesh[i] > 0.02 && depth(i) < 0.3 && (c < 0 || flesh[i] > flesh[c])) c = i; } if (c >= 0) { const kg = Math.min(flesh[c] / DRY, 0.25 * q.m); flesh[c] -= DRY * kg; meat(q, kg, c); land(c % W + 0.5, ((c / W) | 0) + 0.5); } }
      return cost;
    }
    /* Dives. One breath lasts 3.61 M^0.735 minutes at most, and it uses half of that. So it gets down to a quarter of the way it swims in that time, and stays there for as long as is left. */
    function dives(q, k, hop) {
      leftovers(q); if (!hungry(q)) return 0; const b = biggest(); if (!b || b.vol < 3000) return 0; let cost = 0, to = null; for (let j = 0; j < 6; j++) { const i = b.cells[(rnd() * b.cells.length) | 0], d = Math.hypot(i % W - q.x, ((i / W) | 0) - q.y); if (!to || d < to[1]) to = [i, d]; } const x = to[0] % W + 0.5, y = ((to[0] / W) | 0) + 0.5; cost += hop(x, y, 8 + 10 * rnd());
      const v = swimSpeed(q.m) * 2 * q.g[1], air = breath(q.m) * 0.5, deep = Math.min(depth(to[0]), v * air / 4), stay = air - 2 * deep / v, n = 60; q.deep = deep; const L = v * air * n; cost += swimCost(q.m, L) * 4;        // CHOSEN: it swims twice as fast as is cheapest, which costs 4 times as much for each meter, and makes 60 dives
      for (let t = 0; t < 3; t++) q.trail.push([x + t * 0.8, y, top(to[0]) - deep], [x + t * 0.8 + 0.4, y, top(to[0])]); q.act = 'dive'; const won = chase(q, k, b, Math.PI * (SEE * q.g[2] * 0.5) ** 2 * v * stay * n, 0.35 * q.m); if (won) { q.act = 'dive'; } q.z = top(cell(q)); return cost;
    }
    let fishes = [], birds = [];
    w.wildFree = q => { q.dry = 0; };
    w.extras.push(() => {
      if (!w.wildOn) return;
      w.waterT = Math.max(0, w.waterT + (w.T - w.waterT) / 40); if (w.day % 5 === 1 || waters.length < 2) map(); grow(); if (w.preset && w.preset.sides) { weigh(); return; } if (!w.wild.length) { newcomers(); weigh(); return; }
      fishes = w.wild.filter(q => q.k === 0 && !q.dead); birds = w.wild.filter(q => q.k === 2 && !q.dead); const born = [], n = w.wild.length, first = (rnd() * n) | 0, many = KINDS.map(() => 0); for (const q of w.wild) many[q.k]++;
      for (let j = 0; j < n; j++) {
        const q = w.wild[(first + j) % n], k = KINDS[q.k]; if (q.dead) continue; q.px = q.x; q.py = q.y; q.pz = q.z; q.age++; q.day = w.day; q.rest = (k.water ? fishRest(q.m, w.waterT) : Eco.resting(q.m)) * (1 + 0.1 * (q.g[2] - 1) + 0.05 * Math.max(0, q.g[1] - 1)); const i = cell(q), spent = q.rest + (k.water ? swim(q, k) : fly(q, k)); if (q.dead) continue;
        const lost = Math.min(q.m, spent / E_WET), c = cell(q); q.m -= lost; w.wildMass -= DRY * lost; soil[c] += DRY * lost; q.spent = spent;
        if (q.L < q.adult && q.m > 1.05 * q.L) q.L = Math.min(q.adult, q.L * (1 + Math.min(k.grow, (q.m / q.L - 1.05) * 0.5)));
        if (q.m < STARVE * q.L) { die(q, 'hunger'); continue; } if (q.age > 365 * k.life || rnd() < 0.15 / 365) { die(q, q.age > 365 * k.life ? 'age' : 'illness'); continue; }
        if (++q.gap > k.gap / q.g[3] && q.sex && q.L > 0.9 * q.adult && q.m > 1.12 * q.L && many[q.k] < k.most && w.T > 6 && feeds(k)) { const kg = k.share * q.m, no = Math.min(k.young, k.most - many[q.k]); q.gap = 0; q.kids += no; many[q.k] += no; q.m -= no * kg; w.wildMass -= DRY * no * kg; for (let t = 0; t < no; t++) born.push([q, kg]); }
      }
      for (const [q, kg] of born) { const p = make(q.k, q.x, q.y, kg, q.g.map(v => Math.max(0.5, Math.min(2, v * (1 + 0.03 * rnd.normal())))), q.gen + 1); p.z = p.pz = q.z; p.trail = [[q.x, q.y, q.z]]; }
      if (w.wild.some(q => q.dead)) w.wild = w.wild.filter(q => !q.dead); newcomers(); weigh();
    });
    // The sea and the sky go on beyond the map: when fewer than 4 of a kind are left, a few more may come in, once in about 200 days.
    function newcomers() { if (w.arrivals && !w.still) KINDS.forEach((k, j) => { const n = count(j); if (n < 4 && rnd() < 1 / 200 && feeds(k)) { const got = w.addWild(j, k.food === 2 ? 2 : 20); if (got && w.tell && !n) { const q = w.wild[w.wild.length - 1]; w.tell(`${k.many} came from outside.`, q.x, q.y); } } }); }
    // Dangers. Birds in the air and fish do not mind a flood. Water over it shields a fish from heat and wind, not from falling rock or from a blast.
    const hit = w.hit; w.hit = (law, why, at, part = 1) => { let n = hit(law, why, at, part); if (law === 'flood' || law === 'quake') return n; for (const q of w.wild) { if (q.dead) continue; const s = at(q.x, q.y); if (!s) continue; const under = KINDS[q.k].water; if (under && (law === 'wind' || law === 'hail')) continue; const p = part * D.BEASTS[law](s, Math.max(0.05, q.m)) * (under ? 0.5 : 1); if (p > 0 && rnd() < p) { die(q, why); n++; } } w.wild = w.wild.filter(q => !q.dead); weigh(); return n; };
    const all = w.killAll; w.killAll = () => { const r = all(); r[0] += w.wild.length; for (const q of w.wild) die(q, 'you'); w.wild = []; weigh(); return r; };
    const load = w.load; w.load = s => { load(s); map(); weedKg = weed.reduce((t, v) => t + v, 0); weigh(); };
  }
  root.EcoWater = { add, KINDS, swimCost, swimSpeed, fishRest, flyPower, flySpeed, sink, glide, breath, lift, CLEAR };
  if (typeof module !== 'undefined') module.exports = root.EcoWater;
})(typeof window !== 'undefined' ? window : globalThis);
