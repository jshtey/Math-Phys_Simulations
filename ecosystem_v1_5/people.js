/* People. They live in camps, eat what the land gives, have children, grow old, and learn.
   Their food, energy and matter follow the same accounts as the animals'. How they learn has no law of nature behind it:
   the ages, and when they come, are made up for this model.
   MEASURED marks a published law or number, with its source. CHOSEN marks a number picked for this model. */
(function (root) {
  'use strict';
  const Eco = root.Eco || require('./world.js'), { E_WET, E_DRY, DRY, YEAR } = Eco;

  const GROWN = 55, BABY = 3.3;             // CHOSEN: kg of an adult and of a newborn
  const PAL = 2.02;                         // MEASURED: a day's energy as a multiple of resting, mean of Hadza women (1.78) and men (2.26) (Pontzer and others 2012)
  const BAND = 28;                          // CHOSEN: people who start a camp. Foraging groups are often given as 25 to 50
  const WOMB = 18, LAST = 42;               // CHOSEN: years of age between which women have children
  const RARE = 25;                          // CHOSEN: hunters leave a species alone when fewer than this are left. Real hunters often did not
  /* The ages. CHOSEN: everything here except children per woman and the lengths of life that `ill` is fitted to.
     gather: kg dry a worker can bring in a day; share: part of the plants in a cell that people can eat; hunt: chance of a kill for a hunter each day;
     big: kg of the largest prey; range: cells walked from camp; cook: part of the food that the body can use; half: °C either side of 24 that clothes and homes cover;
     field: cells farmed for each person; crop: part of the harvest that is food; ill: illness and accidents, against foragers; kids: children per woman who lives through all her fertile years;
     camp: people before a camp splits. */
  const AGES = [
    { name: 'Cave people', gather: 1.9, share: 0.02, hunt: 0.012, big: 150, range: 26, cook: 0.72, half: 22, field: 0, crop: 0, ill: 1, kids: 5.6, camp: 45, does: 'live in caves, keep a fire, gather plants and hunt with stone and spear' },
    { name: 'Hunters', gather: 2, share: 0.022, hunt: 0.014, big: 800, range: 32, cook: 0.8, half: 27, field: 0, crop: 0, ill: 1, kids: 5.6, camp: 55, does: 'have bows, tents and sewn clothes, and hunt big animals' },
    { name: 'First farmers', gather: 1.8, share: 0.02, hunt: 0.01, big: 800, range: 26, cook: 0.85, half: 29, field: 24, crop: 0.32, ill: 1, kids: 6.6, camp: 130, does: 'clear shrubs, sow fields and store the harvest' },
    { name: 'First metal', gather: 1.8, share: 0.02, hunt: 0.008, big: 800, range: 26, cook: 0.87, half: 31, field: 20, crop: 0.38, ill: 1, kids: 6.6, camp: 130, water: true, does: 'melt copper for tools, build stone houses and water their fields. This is as far as they go' }
  ];
  /* Chance of dying in a year at age y, in three parts (the shape is Siler's, 1979): dangerous first years, a steady risk, and old age that doubles about every 7.5 years.
     FITTED: the steady risk, so that a forager aged 15 has 37.7 more years on average (Gurven and Kaplan 2007). See test2.js. */
  const risk = (y, ill) => ill * (0.22 * Math.exp(-y / 1.4) + 0.0174) + 0.00004 * Math.exp(0.092 * y);
  function expect(from, ill) { let l = 1, t = 0; for (let y = from; y < 115; y += 0.05) { t += l * 0.05; l *= Math.exp(-risk(y, ill) * 0.05); } return t; }

  function add(w, opt) {
    const { W, H, N, rnd, a, grass, shrub, litter, flesh, soil, water, snow, height } = w, wx = x => (x % W + W) % W, wy = y => (y % H + H) % H;
    const P = { list: [], camps: [], cap: (opt && opt.cap) || 800, learn: 1, hunting: 1, join: 1, land: 0.1, back: 0, returns: 0, births: 0, deaths: {}, best: 0, blocked: 0, onDeath: null, field: new Uint8Array(N), peak: 0 };
    w.people = P; let nextId = 1, nextCamp = 1;
    P.ids = v => { if (v) [nextId, nextCamp] = v; return [nextId, nextCamp]; };
    const ageOf = c => AGES[Math.min(AGES.length - 1, Math.floor(c.level))]; P.ageOf = ageOf;
    const target = y => BABY + (GROWN - BABY) * Math.min(1, y / 18);
    function person(c, years, sex) {
      const m = target(years), t = 2 * Math.PI * rnd(), r = 3 * rnd(), x = wx(c.x + r * Math.cos(t)), y = wy(c.y + r * Math.sin(t));
      const p = { id: nextId++, x, y, px: x, py: y, tx: x, ty: y, m, age: Math.round(years * YEAR), sex, camp: c, wait: 0, got: m * E_WET, spent: 0, given: 0, sick: 0, kids: 0, dead: false };
      P.list.push(p); w.peopleMass += DRY * m; return p;
    }
    // Moves matter between a camp's store and the ground.
    const put = (c, kg) => { c.store += kg; w.store += kg; }, spill = (p, kg) => { litter[w.cellOf(p.x, p.y)] += kg; };

    P.found = (x, y, n = BAND, level = 0, from) => {
      if (P.list.length + (from ? 0 : n) > P.cap) n = Math.max(0, P.cap - P.list.length);
      const c = { id: nextCamp++, x, y, level, store: 0, n: 0, since: w.day, houses: [], fields: [], fieldAge: -1, told: Math.floor(level), goal: null, hungry: 0 };
      P.camps.push(c);
      if (!from) {
        for (let k = 0; k < n; k++) { w.added += DRY * target(0); const p = person(c, rnd() < 0.42 ? 15 * rnd() : 15 + 35 * rnd(), k & 1); w.added += DRY * (p.m - BABY); p.wait = 900 * rnd(); }
        const food = n * 12; w.added += food; put(c, food);
      }
      count(); build(c); return c;
    };
    const count = () => { for (const c of P.camps) c.n = 0; for (const p of P.list) p.camp.n++; P.peak = Math.max(P.peak, P.list.length); };
    function bury(p, why) {
      if (p.dead) return; p.dead = true; if (P.onDeath) P.onDeath(p, why);
      flesh[w.cellOf(p.x, p.y)] += DRY * p.m; w.peopleMass -= DRY * p.m; P.deaths[why] = (P.deaths[why] || 0) + 1; p.camp.n--;
    }
    const sweep = () => { if (P.list.some(p => p.dead)) P.list = P.list.filter(p => !p.dead); if (!P.list.length) w.peopleMass = 0; };
    function abandon(c) { litter[w.cellOf(c.x, c.y)] += c.store; w.store -= c.store; c.store = 0; P.camps.splice(P.camps.indexOf(c), 1); if (!P.camps.length) w.store = 0; markFields(); w.tell && w.tell('A camp stands empty. Its people are gone.', c.x, c.y); }

    // What disasters do. chance gets the distance as a share of R, and null in place of an animal.
    P.strike = (x, y, R, why, chance, houses) => {
      let n = 0;
      for (const p of P.list) { const d = Math.hypot(w.apart(x, p.x, W), w.apart(y, p.y, H)); if (!p.dead && d <= R && rnd() < chance(d / R, null)) { bury(p, why); n++; } }
      for (const c of P.camps) for (const h of c.houses) if (!h.down && Math.hypot(w.apart(x, c.x + h.x, W), w.apart(y, c.y + h.y, H)) <= R && rnd() < houses) h.down = 60 + 200 * rnd();
      return n;
    };
    P.killAll = () => { let n = 0; for (const p of P.list) if (!p.dead) { bury(p, 'you'); n++; } sweep(); for (const c of P.camps.slice()) abandon(c); P.back = 0; return n; };
    P.infect = u => { const well = P.list.filter(p => !p.sick); let n = 0; for (let k = 0; k < Math.ceil(2 + 6 * u) && well.length; k++) { well.splice((rnd() * well.length) | 0, 1)[0].sick = 12; n++; } return n; };

    // ---- Homes and fields
    function build(c) {
      const want = Math.max(1, Math.ceil(c.n / 5)), dry = c.houses.length;
      while (c.houses.length < want) { const k = c.houses.length, r = k ? 1.5 * Math.sqrt(k) + 0.6 : 0, t = k * 2.39996; c.houses.push({ x: r * Math.cos(t), y: r * Math.sin(t), down: 0, kind: k }); }       // DESIGN: a spiral, so that homes do not overlap
      if (dry > want + 2) c.houses.length = want;
    }
    function markFields() { P.field.fill(0); for (const c of P.camps) for (const f of c.fields) P.field[f] = 1; }
    // CHOSEN: hunters begin with gardens over the second half of their age, so that farming does not start overnight.
    // CHOSEN: nobody farms where the year is colder than 4 °C on average or drier than 0.8 mm a day. There they go on hunting and gathering.
    const garden = c => w.climate.temp - w.chill < 4 || w.climate.rain < 0.8 ? 0 : c.level >= 2 ? ageOf(c).field : 24 * Math.max(0, Math.min(1, (c.level - 1.4) / 0.4));
    function sow(c) {
      const want = Math.min(Math.round(garden(c) * c.n * 1.15), Math.round(P.land * N / P.camps.length));
      if (c.fields.length === want || (Math.abs(c.fields.length - want) < 6 && want)) return;
      if (c.fields.length > want) { c.fields.length = want; markFields(); return; }
      const near = []; const R = Math.min(W / 2 - 1, 5 + Math.sqrt(want / 2));
      w.cellsNear(c.x, c.y, Math.min(H / 2 - 1, R), (i, d) => { if (d > 2.5 && !P.field[i] && water[i] < Eco.BUCKET + 40) near.push([d + 60 * Math.abs(height[i] - height[w.cellOf(c.x, c.y)]), i]); });
      near.sort((p, q) => p[0] - q[0]); for (const [, i] of near.slice(0, want - c.fields.length)) c.fields.push(i); markFields();
    }

    /* How much room is left, from 1 to 0. Births and newcomers slow down as the land fills (the idea is Verhulst's logistic law, 1838).
       CHOSEN: a forager needs 330 cells. Farmers may turn 10% of the land into fields and leave the rest wild. */
    P.roomFor = c => Math.max(1, garden(c) > 0 ? P.land * N / 24 : N / 330);
    const spare = c => Math.max(0, 1 - P.list.length / P.roomFor(c));

    // How much food lies in reach of a place.
    const worth = (x, y, A) => { let t = 0; for (let k = 0; k < 40; k++) { const r = A.range * Math.sqrt(rnd()), q = 2 * Math.PI * rnd(), i = w.cellOf(wx(x + r * Math.cos(q)), wy(y + r * Math.sin(q))); t += (Math.max(0, grass[i] - Eco.STUB) + shrub[i]) * (water[i] > Eco.BUCKET + 20 ? 0 : 1) * (1 - Math.min(1, snow[i] / Eco.SNOW_DIG)); } return t; };
    const place = (A, x0, y0, far) => { let best = null, bv = -1; for (let k = 0; k < 14; k++) { const x = rnd() * W, y = rnd() * H, d = x0 === undefined ? 0 : Math.hypot(w.apart(x0, x, W), w.apart(y0, y, H)); if (d < far) continue; const crowd = P.camps.some(c => Math.hypot(w.apart(c.x, x, W), w.apart(c.y, y, H)) < 24), wet = water[w.cellOf(x, y)] > Eco.BUCKET + 5, v = worth(x, y, A) * (crowd ? 0.2 : 1) * (wet ? 0.3 : 1); if (v > bv) { bv = v; best = [x, y]; } } return best; };
    /* For the jump. The number of people after so many years, and how far they have come. FITTED: the share of the room that they fill, and its spread, from the exact runs.
       If nobody lives here now, nobody will, unless a group was on its way. */
    P.leap = (years, fit) => {
      const n0 = P.list.length; if (!n0 && !(P.back && P.join > 0)) return { n: 0, level: 0 };
      const l0 = P.camps.reduce((m, c) => Math.max(m, c.level), Math.floor(P.best)), level = Math.min(AGES.length - 1, l0 + P.learn * years * Math.sqrt(Math.max(10, n0) / BAND) / 9);
      const [m1, s1, m2, s2, stay, near, tau] = garden({ level: 3 }) > 0 ? fit.farm : fit.wild, mean = level < 3 ? m1 : m2, sd = level < 3 ? s1 : s2, k = stay + (near - stay) * Math.exp(-years / tau), z = Math.max(-2.5, Math.min(2.5, (n0 / P.roomFor({ level: l0 }) - mean) / sd));
      return { n: Math.max(6, Math.min(P.cap, Math.round(P.roomFor({ level }) * Math.max(0.15, Math.min(1.02, mean + sd * (z * k + Math.sqrt(1 - k * k) * rnd.normal())))))), level };
    };
    // Everyone alive then is new. Their ages follow from the risk of dying at each age, for a group that neither grows nor shrinks.
    P.renew = (n, level) => {
      for (const c of P.camps) { litter[w.cellOf(c.x, c.y)] += c.store; w.store -= c.store; } for (const p of P.list) litter[w.cellOf(p.x, p.y)] += DRY * p.m;
      P.list = []; P.camps = []; P.field.fill(0); w.peopleMass = 0; w.store = 0; P.back = 0; if (!n) return;
      const A = AGES[Math.min(AGES.length - 1, Math.floor(level))], groups = n > 0.8 * A.camp ? 2 : 1, alive = []; let l = 1, all = 0; for (let y = 0; y < 90; y++) { all += l; alive.push(all); l *= Math.exp(-risk(y + 0.5, A.ill)); }
      for (let g = 0; g < groups; g++) {
        const s = place(A, ...(g ? [P.camps[0].x, P.camps[0].y, 25] : [])) || place(A), c = P.found(s[0], s[1], g ? n - Math.ceil(n / 2) : Math.ceil(n / groups), level), mine = P.list.filter(p => p.camp === c);
        for (const p of mine) { const u = rnd() * all, y = alive.findIndex(v => v >= u) + rnd(), m = target(y); w.peopleMass += DRY * (m - p.m); p.age = Math.round(y * YEAR); p.m = m; p.got = m * E_WET; }
        const need = mine.reduce((t, p) => t + Eco.resting(p.m) * PAL / (E_DRY * A.cook), 0), keep = need * (garden(c) > 0 ? 220 : 20); put(c, keep - c.store); sow(c);
      }
    };
    P.arrive = (x, y) => { const s = x === undefined ? place(AGES[0]) : [x, y]; const c = P.found(s[0], s[1]); w.tell && w.tell(`${c.n} cave people have arrived.`, c.x, c.y); return c; };

    function campDay(c) {
      const A = ageOf(c), g = garden(c), farm = g > 0; let need = 0, workers = 0;
      const mine = P.list.filter(p => p.camp === c && !p.dead);
      const T = w.tempAt(w.cellOf(c.x, c.y)), cold = Eco.heatFactor(T, 24, A.half);
      for (const p of mine) { const y = p.age / YEAR; if (y >= 12 && y < 65 && p.sick <= 0) workers++; need += Eco.resting(p.m) * PAL * cold / (E_DRY * A.cook); }
      // What each one did today, for the map.
      const able = mine.filter(p => { const y = p.age / YEAR; return y >= 12 && y < 65 && p.sick <= 0; }); for (const p of mine) p.job = p.sick > 0 ? 'sick' : p.age < 6 * YEAR ? 'playing' : p.age < 12 * YEAR ? 'learning' : 'resting';
      c.need = need; const keep = need * (farm ? 300 : c.level >= 1 ? 25 : 8);
      const homeWet = snow[w.cellOf(c.x, c.y)];

      // Gather wild plants.
      if (c.store < keep) for (let k = 0; k < workers; k++) {
        let got = 0; for (let q = 0; q < 45 && got < A.gather; q++) {
          const r = A.range * Math.sqrt(rnd()), t = 2 * Math.PI * rnd(), i = w.cellOf(wx(c.x + r * Math.cos(t)), wy(c.y + r * Math.sin(t))); if (P.field[i]) continue;
          const open = 1 - Math.min(1, snow[i] / Eco.SNOW_DIG), g = Math.min(A.gather - got, A.share * open * Math.max(0, grass[i] - Eco.STUB)), s = Math.min(A.gather - got - g, A.share * open * shrub[i]);
          grass[i] -= g; shrub[i] -= s; got += g + s;
        }
        put(c, got); if (got > 0) able[k].job = 'gathering';
      }
      // Hunt.
      if (c.store < keep * 1.3 && P.hunting > 0 && workers) {
        const prey = []; w.near(c.x, c.y, A.range, i => { if (a.m[i] <= A.big && a.m[i] > 0.3 && w.species[a.sp[i]].n >= RARE) prey.push(i); });
        const hunters = Math.ceil(workers / 2), chance = Math.min(0.9, A.hunt * P.hunting * prey.length ** 2 / (prey.length ** 2 + 100 ** 2));       // Holling's type III response (1959): rare prey is mostly left alone. CHOSEN: half as good at 100 in reach
        for (let k = 0; k < hunters && prey.length; k++) { if (able[k].job !== 'brought meat home') able[k].job = 'hunting'; if (rnd() < chance) {
          able[k].job = 'brought meat home';
          const i = prey.splice((rnd() * prey.length) | 0, 1)[0]; w.kill(i, 'people');
          const meat = 0.6 * DRY * a.m[i]; a.m[i] *= 0.4; put(c, meat); c.kills = (c.kills || 0) + 1;       // CHOSEN: 60% of the body is carried home, the rest stays
        } }
      }
      // Farm: a tenth of the fields each day.
      if (farm) {
        const n = c.fields.length; if (n) for (const p of able) if (p.job === 'resting') p.job = c.watered === w.day - 1 ? 'watering fields' : 'farming';
        for (let k = (w.day + c.id) % 10; k < n; k += 10) {
          const i = c.fields[k], s = 0.25 * shrub[i]; shrub[i] -= s; litter[i] += s;
          const cut = 0.22 * Math.max(0, grass[i] - 2 * Eco.STUB), food = c.store < keep ? cut * (A.crop || 0.3) : 0; if (food > 0) { grass[i] -= cut; put(c, food); litter[i] += cut - food; }
          if (A.water && water[i] < 0.6 * Eco.BUCKET && T > 0) { const d = 0.75 * Eco.BUCKET - water[i]; water[i] += d; w.waterIn += d; c.watered = w.day; }
        }
      }
      // Eat, burn, grow. What is burned or not digested goes back to the ground near the camp.
      const part = Math.min(1, c.store / Math.max(1e-9, need));
      for (const p of mine) {
        const y = p.age / YEAR, rest = Eco.resting(p.m), cost = rest * PAL * cold, aim = target(y) * 1.06, want = Math.max(0, Math.min(cost * 1.25, cost + (aim - p.m) * E_WET * 0.1));
        const kg = Math.min(c.store, part * want / (E_DRY * A.cook)), got = kg * E_DRY * A.cook; put(c, -kg);
        const m0 = p.m; p.got += got; p.spent += cost; p.m += (got - cost) / E_WET; w.peopleMass += DRY * (p.m - m0);
        const k = w.cellOf(wx(c.x + 6 * rnd.normal()), wy(c.y + 6 * rnd.normal())); soil[k] += cost / E_DRY; litter[k] += kg * (1 - A.cook);
        p.age++;
        if (p.m < Eco.STARVE * target(y)) { bury(p, 'hunger'); continue; }
        if (rnd() < risk(y, A.ill) / YEAR) { bury(p, y > 60 ? 'age' : 'illness'); continue; }
        if (p.sick > 0) { if (rnd() < 0.03 * c.n / (c.n + 20)) { const q = mine[(rnd() * mine.length) | 0]; if (!q.dead && q.sick === 0) q.sick = 12; }
          for (let z = 0; z < 2; z++) { const q = mine[(rnd() * mine.length) | 0]; if (!q.dead && q.sick === 0 && rnd() < 0.12) q.sick = 12; }
          if (--p.sick === 0) { if (rnd() < 0.4) { bury(p, 'plague'); continue; } p.sick = -1; } }
        // Children. The time between births is what gives the children per woman of this age.
        if (p.wait > 0) p.wait--;
        else if (p.sex === 0 && y >= WOMB && y < LAST && c.store > need * (farm ? 120 : 3) && p.m > 0.95 * target(y) + BABY) {
          if (P.list.length >= P.cap) P.blocked++;
          else if (rnd() < 0.01 * spare(c)) { const b = person(c, 0, rnd() < 0.5 ? 0 : 1); p.m -= BABY; p.given += BABY * E_WET; w.peopleMass -= DRY * BABY; p.kids++; P.births++; p.wait = Math.max(300, (LAST - WOMB) * YEAR / A.kids - 100) * (0.7 + 0.6 * rnd()); b.x = b.px = p.x; b.y = b.py = p.y; }
        }
      }
      // Old food rots. CHOSEN: 0.2% a day
      const rot = 0.002 * c.store; put(c, -rot); litter[w.cellOf(c.x, c.y)] += rot;

      /* Learning. CHOSEN. More people have more ideas (the idea is Kremer's, 1993), and a very small group forgets (Henrich 2004).
         One age is one level. The last age is where they stop. */
      const n = mine.length; if (!n) return;
      let top = c; for (const o of P.camps) if (o.level > top.level) top = o;
      c.level += P.learn * (n < 10 ? -1 / (12 * YEAR) : Math.sqrt(n / BAND) / (9 * YEAR));
      if (top !== c) c.level += P.learn * (top.level - c.level) / (6 * YEAR);
      c.level = Math.max(0, Math.min(AGES.length - 1, c.level));
      if (Math.floor(c.level) > c.told) { c.told = Math.floor(c.level); w.tell && w.tell(`A new age: ${AGES[c.told].name}. They ${AGES[c.told].does}.`, c.x, c.y); c.newAge = w.day; }
      P.best = Math.max(P.best, c.level);
      // Wanderers join a camp that has food. CHOSEN. Their bodies are new matter, which w.added records.
      if (P.join > 0 && c.store > need * (farm ? 200 : 4) && n < A.camp && (c.level >= 2 || P.list.length < 70) && rnd() < P.join * spare(c) * Math.sqrt(n / BAND) / (farm ? 70 : 150) && P.list.length + 3 <= P.cap)
        for (let k = 0; k < 3; k++) { const p = person(c, k < 2 ? 18 + 14 * rnd() : 8 * rnd(), k & 1); w.added += DRY * p.m; p.wait = 500 * rnd(); }

      // Move on, or split.
      c.hungry = part < 1 || c.store < need * 0.5 ? c.hungry + 1 : Math.max(0, c.hungry - 1);
      if (c.goal) {
        const dx = w.apart(c.x, c.goal[0], W), dy = w.apart(c.y, c.goal[1], H), d = Math.hypot(dx, dy), f = Math.min(1, 4 / d); c.x = wx(c.x + dx * f); c.y = wy(c.y + dy * f); if (d <= 4) c.goal = null;
      } else if (c.hungry > (farm ? 150 : 3)) { c.goal = place(A, c.x, c.y, 12); c.hungry = 0; if (farm) { c.fields = []; markFields(); } }
      if (n > A.camp && (!farm || c.store > need * 200) && P.camps.length < 3) {
        const s = place(A, c.x, c.y, 25);
        if (s) { const d = P.found(c.x, c.y, 0, c.level, c); d.goal = s; const go = mine.filter(p => !p.dead); for (let k = 0; k < go.length * 0.4; k++) go[k].camp = d; const share = 0.4 * c.store; c.store -= share; d.store += share; count(); w.tell && w.tell('Some people set off to found a new camp.', c.x, c.y); }
      }
      if (w.day % 5 === 0) { build(c); sow(c); }
      for (const h of c.houses) if (h.down > 0) h.down--; if (homeWet > 1e9) c.goal = null;
    }

    // Where each person walks is only for show: food is gathered by the camp as a whole.
    function stroll(p) {
      const c = p.camp, A = ageOf(c), y = p.age / YEAR, R = y < 6 ? 1.5 : y < 12 ? 4 : c.level < 2 ? 0.55 * A.range : 5 + Math.sqrt(c.fields.length / 4);
      p.px = p.x; p.py = p.y;
      let dx = w.apart(p.x, p.tx, W), dy = w.apart(p.y, p.ty, H), d = Math.hypot(dx, dy);
      if (d < 0.6 || c.goal) { const away = rnd() < 0.5 && !c.goal, r = (away ? R : 2.2) * Math.sqrt(rnd()), t = 2 * Math.PI * rnd(); p.tx = wx(c.x + r * Math.cos(t)); p.ty = wy(c.y + r * Math.sin(t)); dx = w.apart(p.x, p.tx, W); dy = w.apart(p.y, p.ty, H); d = Math.hypot(dx, dy) || 1; }
      const f = Math.min(1, 4.5 / d); p.x = wx(p.x + dx * f); p.y = wy(p.y + dy * f);
    }

    w.extras.push(() => {
      if (!P.list.length && !P.camps.length) {        // CHOSEN: if they die out, others come after a year, unless you killed them or turned newcomers off
        if (P.back && P.join > 0 && w.day - P.back > YEAR) { P.back = 0; const s = place(AGES[0]), c = P.found(s[0], s[1], BAND, Math.floor(P.best)); P.returns++; w.tell && w.tell('New people have come to the empty land.', c.x, c.y); }
        return;
      }
      const today = P.list; for (const p of today) stroll(p);
      for (const c of P.camps.slice()) campDay(c);
      sweep(); count();
      for (const c of P.camps.slice()) if (!c.n) abandon(c);
      if (!P.list.length) P.back = w.day;
    });
    P.mass = () => P.list.reduce((t, p) => t + DRY * p.m, 0);
  }
  root.EcoPeople = { add, AGES, risk, expect, GROWN, PAL };
  if (typeof module !== 'undefined') module.exports = root.EcoPeople;
})(typeof window !== 'undefined' ? window : globalThis);
