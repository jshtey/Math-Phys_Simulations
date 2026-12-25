/* Kinds of plants: real ones, ones you make in the lab, and Sweetmaw, the plant that hunts. world.js grows them, lets animals eat them and lets them fight for ground. This file says what each kind is like.
   LAW, the same as for the wild plants: light, warmth, water and nutrients (Monteith, Beer-Lambert, Liebig), and that no matter is made.
   MEASURED: a cactus grows 2 to 6 times as much for each liter of water as an ordinary plant, and less when water is plenty (from the Photo3 model paper, arXiv 1804.10667). Clover takes nitrogen from the air, 10 to 300 kg per hectare a year (reviews of pastures).
   FROM THEORY: plants that grow fast have short-lived leaves (Wright and others 2004).
   CHOSEN: every other number of the real plants, set from how they are known to live. MADE UP: luring and hunting. Real plants that catch animals take insects, and at most something as small as a mouse. */
(function (root) {
  'use strict';
  const Eco = root.Eco || require('./world.js'), D = root.EcoDanger || require('./danger.js'), { AREA, YEAR, DRY } = Eco, NAME = 'Sweetmaw';
  const LAYERS = ['Low plant', 'Bush', 'Tree'];
  // key, name, ends, step, plain value, what it costs in growth at its top, what it does
  const TRAITS = [
    { key: 'pace', name: 'Growth', lo: 0.3, hi: 5, step: 0.1, plain: 1, price: 0, does: 'Faster growth, but leaves and stems also die back sooner.' },
    { key: 'best', name: 'Best warmth', lo: -5, hi: 38, step: 1, plain: 16, price: 0, does: 'Where it grows best.' },
    { key: 'half', name: 'Comfort range', lo: 5, hi: 30, step: 1, plain: 14, price: 0, does: 'A wide range costs growth.' },
    { key: 'hardy', name: 'Drought proof', lo: 0, hi: 1, step: 0.05, plain: 0, price: 0.3, does: 'Like a cactus: grows on little water, but slower when there is plenty.' },
    { key: 'wetfeet', name: 'Flood proof', lo: 0, hi: 1, step: 0.05, plain: 0, price: 0.1, does: 'Like reeds: grows in standing water.' },
    { key: 'food', name: 'Food value', lo: 0.2, hi: 1.7, step: 0.05, plain: 1, price: 0, does: 'How much an animal gets out of each bite.' },
    { key: 'thorns', name: 'Thorns', lo: 0, hi: 1, step: 0.05, plain: 0, price: 0.15, does: 'Animals get less in each bite.' },
    { key: 'poison', name: 'Poison', lo: 0, hi: 1, step: 0.05, plain: 0, price: 0.15, does: 'Those that eat a lot of it can die. They like it less.' },
    { key: 'berries', name: 'Fruit', lo: 0, hi: 1, step: 0.05, plain: 0, price: 0.12, does: 'Feeds grass eaters and people too. Those that eat it carry the seeds.' },
    { key: 'fix', name: 'Feeds the soil', lo: 0, hi: 1, step: 0.05, plain: 0, price: 0.08, does: 'Like clover: takes nitrogen from the air. Works for low plants.' },
    { key: 'spread', name: 'Spreading', lo: 0.2, hi: 8, step: 0.1, plain: 1, price: 0, does: 'How often it tries to take the ground next to it. Costs growth above 1×.' },
    { key: 'burn', name: 'Burns', lo: 0.2, hi: 2, step: 0.1, plain: 1, price: 0, does: 'How much of it a fire takes.' },
    { key: 'lure', name: 'Lure', lo: 0, hi: 1, step: 0.05, plain: 0, price: 0.3, does: 'Made up: draws animals and people from afar. Wary ones resist.' },
    { key: 'trap', name: 'Trap', lo: 0, hi: 1, step: 0.05, plain: 0, price: 0.35, does: 'Made up: kills those that stand in it. Their bodies feed its soil.' }
  ];
  const PLAIN = Object.fromEntries(TRAITS.map(t => [t.key, t.plain]));
  const BASE = 1.25;      // CHOSEN: so that a well-suited kind does about as well as the wild plant of its layer, which grows alike at any warmth
  const priced = p => { let g = BASE * Math.pow(p.pace, 0.7) * Math.min(1.1, Math.pow(14 / p.half, 0.25)) * Math.pow(Math.max(1, p.spread), -0.12) * Math.pow(Math.max(1, p.food), -0.4); for (const t of TRAITS) g *= 1 - t.price * p[t.key]; return g; };
  const REAL = [
    // name, layer, picture, traits, what it is
    ['Meadow grass', 0, 'grass', { pace: 1.1, best: 16, half: 15, spread: 1.4, burn: 1.1 }, 'The common grass of cool meadows. Grows back quickly after grazing.'],
    ['Clover', 0, 'clover', { pace: 0.9, best: 17, half: 13, food: 1.25, fix: 1, spread: 1.1 }, 'Takes nitrogen from the air and feeds the soil. Good food.'],
    ['Berry bush', 1, 'berry', { pace: 1.1, best: 14, half: 13, food: 1.15, thorns: 0.25, berries: 0.8, spread: 1.4 }, 'Sweet fruit for animals and people. They carry its seeds.'],
    ['Cactus', 1, 'cactus', { pace: 0.6, best: 24, half: 18, hardy: 0.95, food: 0.7, thorns: 0.85, spread: 0.6, burn: 0.3 }, 'Lives on very little water, and its spines keep most animals off.'],
    ['Poison ivy', 1, 'ivy', { pace: 1.3, best: 17, half: 13, food: 0.9, poison: 0.5, spread: 1.6 }, 'Here it makes those that eat much of it sick, and some die. That is harsher than the real one.'],
    ['Oak', 2, 'oak', { pace: 0.8, best: 15, half: 13, food: 1, spread: 0.8, burn: 0.8 }, 'A broad tree of mild lands. Slow, and hard to push out.'],
    ['Pine', 2, 'fir', { pace: 0.8, best: 7, half: 16, hardy: 0.4, food: 0.55, thorns: 0.3, spread: 1, burn: 1.5 }, 'Stands cold and poor, dry ground. Its needles are poor food and burn well.'],
    ['Bamboo', 2, 'bamboo', { pace: 3, best: 22, half: 13, wetfeet: 0.3, food: 0.75, spread: 2.5, burn: 1.2 }, 'Really a giant grass. Grows very fast and spreads by runners.'],
    ['Palm', 2, 'palm', { pace: 1, best: 27, half: 10, wetfeet: 0.2, hardy: 0.2, food: 0.8, berries: 0.3, spread: 0.8 }, 'A tree of hot lands. Frost kills it.'],
    ['Apple tree', 2, 'apple', { pace: 1, best: 14, half: 12, food: 1.1, berries: 0.9, spread: 0.7 }, 'Fruit that feeds many kinds of animals, and people.']
  ].map(([name, layer, look, t, says]) => ({ name, layer, look, says, traits: Object.assign({}, PLAIN, t) }));
  const BOSS = { name: NAME, layer: 1, look: 'maw', says: 'Made up. It smells sweeter than anything, and nothing that walks into it walks out.', traits: Object.assign({}, PLAIN, { pace: 3, best: 19, half: 13, hardy: 0.25, food: 0.6, thorns: 0.6, spread: 5, burn: 2, lure: 1, trap: 1 }) };
  const DRAWN = 0.5, DEADLY = 0.99;     // MADE UP: the share of people whom Sweetmaw draws in, and the share of those who die in it
  const GAIN = 6;       // MADE UP: how much better Sweetmaw grows than its traits would cost anything else

  function add(w) {
    const { W, H, N, rnd, a, grass, shrub, tree, litter, flesh, soil } = w, pools = [grass, shrub, tree], kinds = [w.kindG, w.kindS, w.kindT];
    w.maw = null;
    // Adds a kind, or finds it again. o: { name, layer, look, traits, says, real }
    w.newPlant = o => {
      const same = w.sorts.find(s => !s.plain && s.name === o.name && s.layer === o.layer && TRAITS.every(t => s[t.key] === o.traits[t.key])); if (same) return same.id;
      let id = w.sorts.length; if (id >= 200) { id = w.sorts.findIndex(s => !s.plain && !w.plantMass(s.id)); if (id < 0) return -1; for (let k = 0; k < 6; k++) w.kgs[6 * id + k] = 0; }
      let name = o.name; for (let k = 2; w.sorts.some(s => s.name === name && s.id !== id); k++) name = `${o.name} ${k}`;
      w.sorts[id] = Object.assign({ id, name, layer: o.layer, look: o.look || null, says: o.says || '', plain: false, real: !!o.real, boss: !!o.boss, kills: 0, folk: 0, by: {}, since: w.day }, o.traits); w.sorts[id].gain = priced(o.traits) * (o.boss ? GAIN : 1); return id;
    };
    w.plantMass = id => { const s = w.sorts[id], p = pools[s.layer], k = kinds[s.layer]; let t = 0; for (let i = 0; i < N; i++) if (k[i] === id) t += p[i]; return t; };
    // How much of each kind there is, in one pass: kg and squares.
    w.plantsNow = () => { const kg = new Float64Array(w.sorts.length), n = new Int32Array(w.sorts.length); for (let q = 0; q < 3; q++) for (let i = 0; i < N; i++) { const v = pools[q][i]; if (v > 0) { kg[kinds[q][i]] += v; if (v > 0.02 * AREA) n[kinds[q][i]]++; } } return { kg, n }; };
    // One square gets this kind instead of what grew in that layer. It comes from outside, so w.added records it.
    const put = (id, i, amount) => { const s = w.sorts[id], p = pools[s.layer], k = kinds[s.layer]; if (k[i] !== id) { litter[i] += p[i]; w.kgs[6 * k[i] + 4] += p[i]; p[i] = 0; k[i] = id; } const d = amount * AREA - p[i]; if (d > 0) { p[i] += d; w.added += d; } if (!s.plain) w.sown = true; if (s.layer === 2) w.landed = true; };
    const FULL = [0.4, 0.5, 0.9];
    w.plant = (id, x, y, R) => { const s = w.sorts[id]; if (!s) return; w.cellsNear(x, y, R, i => { if (w.water[i] < Eco.BUCKET + 60 + 200 * (s.wetfeet || 0)) put(id, i, FULL[s.layer] * (0.6 + 0.4 * rnd())); }); w.heights(); };
    w.uproot = id => { const s = w.sorts[id], p = pools[s.layer], k = kinds[s.layer]; let kg = 0; for (let i = 0; i < N; i++) if (k[i] === id) { kg += p[i]; litter[i] += p[i]; p[i] = 0; k[i] = s.layer; } if (w.maw && w.maw.id === id) wither('you'); return kg; };
    // Names the grass, bushes and trees of a new world with many kinds of land: each kind goes where the climate suits it. CHOSEN shares.
    w.plantMix = () => {
      const id = Object.fromEntries(REAL.map(r => [r.name, w.newPlant(Object.assign({ real: true }, r))])), c = w.climate, dot = Array.from({ length: 26 }, () => [rnd() * W, rnd() * H, 4 + 7 * rnd(), rnd()]);
      const spot = (i, from, to) => dot.some(([x, y, r, u], k) => k >= from && k < to && Math.hypot(x - i % W, y - ((i / W) | 0)) < r); let used = false;
      for (let i = 0; i < N; i++) {
        const T = c.temp + w.warm[i] - 6.5 * w.height[i], g = w.ground[i]; w.kindG[i] = T > -2 && spot(i, 0, 7) && g === 0 ? id.Clover : id['Meadow grass'];
        w.kindS[i] = g === 4 ? id.Cactus : g !== 0 ? 1 : spot(i, 7, 14) ? id['Berry bush'] : 1; if (g === 4 && rnd() < 0.5) { const d = 0.05 * AREA; shrub[i] += d; w.added += d; }
        w.kindT[i] = T > 20 ? (spot(i, 14, 20) ? id.Bamboo : id.Palm) : T < 7 || spot(i, 14, 20) ? id.Pine : spot(i, 20, 23) ? id['Apple tree'] : id.Oak; used = true;
      }
      if (used) w.sown = w.landed = true; w.heights();
    };

    // ---- Sweetmaw
    w.sprout = (x, y) => {
      if (w.maw) return null; if (x === undefined) { let top = -1; for (let k = 0; k < 40; k++) { const u = 8 + rnd() * (W - 16), v = 8 + rnd() * (H - 16), i = w.cellOf(u, v); if (w.water[i] > Eco.BUCKET + 20 || w.warm[i] < -3) continue; let n = 0; w.near(u, v, 15, () => n++); if (n > top) { top = n; x = u; y = v; } } if (top < 0) { x = W / 2; y = H / 2; } }
      const id = w.newPlant(Object.assign({ boss: true }, BOSS)); w.cellsNear(x, y, 2.5, i => put(id, i, 0.6)); w.maw = { id, x, y, since: w.day, k0: w.sorts[id].kills, f0: w.sorts[id].folk, cells: 0, kg: 0, ate: {}, angry: 0, big: 0, bigNext: 0, grab: 0, grabNext: 0, walks: false, goal: null, hold: 0, grip: 0, vines: [], spat: -9 }; w.tell && w.tell(`${NAME} has sprouted. It smells wonderful.`, x, y); return w.maw;
    };
    const HOW = { fire: 'has burned down to the root', cold: 'has frozen', cut: 'has been cut down by people', you: 'is gone. You pulled it out', dry: 'has withered', torn: 'has been torn apart by Vorrgash' };
    function wither(why) {
      const b = w.maw; if (!b) return; w.maw = null; const s = w.sorts[b.id], days = w.day - b.since, n = s.kills - b.k0, f = s.folk - b.f0; for (let i = 0; i < N; i++) if (w.kindS[i] === b.id) { litter[i] += shrub[i]; shrub[i] = 0; w.kindS[i] = 1; }
      w.mawEnd = { why, days, kills: n, folk: f, day: w.day }; w.tell && w.tell(`${NAME} ${HOW[why]}. It lived ${days} day${days === 1 ? '' : 's'} and killed ${n} animal${n === 1 ? '' : 's'} and ${f} ${f === 1 ? 'person' : 'people'}.`, b.x, b.y);
    }
    /* Moves the whole plant, with its roots and its count of kills. Each square changes places with the one it lands on, so no matter is made or lost. */
    w.moveMaw = (x, y, walk) => {
      const b = w.maw; if (!b) return false; const L = []; let x0 = W, x1 = 0, y0 = H, y1 = 0; for (let i = 0; i < N; i++) if (w.kindS[i] === b.id) { const u = i % W, v = (i / W) | 0; L.push([u, v, shrub[i]]); x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); } if (!L.length) return false;
      const dx = Math.max(-x0, Math.min(W - 1 - x1, Math.round(x - b.x))), dy = Math.max(-y0, Math.min(H - 1 - y1, Math.round(y - b.y))); if (!dx && !dy) return false;
      for (const [u, v] of L) { const i = v * W + u; shrub[i] = 0; w.kindS[i] = 1; } const out = []; for (const [u, v] of L) { const j = (v + dy) * W + u + dx; out.push([w.kindS[j], shrub[j]]); shrub[j] = 0; }
      for (const [u, v, kg] of L) { const j = (v + dy) * W + u + dx; w.kindS[j] = b.id; shrub[j] = kg; } const free = L.map(([u, v]) => v * W + u).filter(i => w.kindS[i] !== b.id); let k = 0;
      out.forEach(([kind, kg], n) => { const [u, v] = L[n], j = (v + dy) * W + u + dx, was = L.some(([p, q]) => p === u + dx && q === v + dy); if (!was) { const i = free[k++]; w.kindS[i] = kind; shrub[i] = kg; } });
      b.x += dx; b.y += dy; if (!walk) for (const p of w.people ? w.people.list : []) p.lured = p.smelt = null; w.heights(); return true;
    };
    /* What Sweetmaw can do. MADE UP, all of it.
       A strong scent reaches twice as far for 20 days, then it rests for 40. Vines catch animals up to 6 squares away for 8 days, then rest for 20. It also throws them by itself, about every two months. They leave people alone. And it can pull up its roots and walk, half a square a day, to where most animals and people are. */
    w.mawScent = () => { const b = w.maw; if (!b || w.day < b.bigNext) return false; b.big = w.day + 20; b.bigNext = w.day + 60; w.tell && w.tell(`${NAME} smells twice as strong.`, b.x, b.y); return true; };
    w.mawVines = () => { const b = w.maw; if (!b || w.day < b.grabNext) return false; b.grab = w.day + 8; b.grabNext = w.day + 28; w.tell && w.tell(`${NAME} throws out its vines.`, b.x, b.y); return true; };
    function mawDay(b) {
      b.vines = b.vines.filter(v => w.day - v.day < 2); if (w.day >= b.grabNext && rnd() < 1 / 40) w.mawVines(); const caught = new Set();
      if (w.day < b.grab) w.near(b.x, b.y, 6, i => { if (rnd() < 0.35 * (1 - 0.5 * a.wary[i]) * Math.min(1, Math.sqrt(300 / a.m[i]))) { b.vines.push({ x: a.x[i], y: a.y[i], day: w.day }); a.x[i] = b.x; a.y[i] = b.y; caught.add(i); } });
      if (b.walks && w.day % 2 === 0 && !(b.hold > 0)) {
        if (!b.goal || w.day > b.goal.day || Math.hypot(b.goal.x - b.x, b.goal.y - b.y) < 3) { let top = -1; for (let k = 0; k < 16; k++) { const P = w.people && !w.people.list.length ? null : w.people, p = P && k % 4 === 0 ? P.list[(rnd() * P.list.length) | 0] : null, i = (rnd() * w.n) | 0; if (!p && !w.n) continue; const x = p ? p.x : a.x[i], y = p ? p.y : a.y[i]; let n = 0; w.near(x, y, 12, () => n++); if (P) for (const q of P.list) if (Math.hypot(q.x - x, q.y - y) < 12) n++; n /= 20 + Math.hypot(x - b.x, y - b.y); if (n > top) { top = n; b.goal = { x, y, day: w.day + 40 }; } } }
        if (b.goal) { const dx = b.goal.x - b.x, dy = b.goal.y - b.y, d = Math.hypot(dx, dy) || 1, x = b.x + 1.2 * dx / d, y = b.y + 1.2 * dy / d; if (d < 2.5) b.goal.day = 0; else if (w.water[w.cellOf(Math.max(0, Math.min(W - 1, x)), Math.max(0, Math.min(H - 1, y)))] > Eco.BUCKET + 60 || !w.moveMaw(x, y, true)) b.goal = null; }
      }
      return caught;
    }
    w.unroot = () => w.maw ? w.uproot(w.maw.id) : 0;

    /* Where a kind is common, the insects and fungi that live on it are common too, so rare kinds have it easier (Janzen 1970, Connell 1971). CHOSEN: how much. world.js uses it where two kinds meet. */
    const crowd = () => { const { kg } = w.plantsNow(), all = [0, 0, 0]; w.sorts.forEach((s, k) => { all[s.layer] += kg[k]; }); w.sorts.forEach((s, k) => { s.pests = s.boss || !all[s.layer] ? 1 : 1 - 0.55 * Math.sqrt(kg[k] / all[s.layer]); }); };
    // Seeds blow in: about four times a year a small patch of one of the real plants that suits the climate. Only where new kinds may arrive at all, in a world that has them. CHOSEN
    const seeds = () => { const T = w.climate.temp, L = REAL.filter(r => Math.abs(r.traits.best - T) < r.traits.half * 0.9 && !r.traits.poison), r = L[(rnd() * L.length) | 0]; if (!r) return; for (let k = 0; k < 30; k++) { const x = rnd() * W, y = rnd() * H, i = w.cellOf(x, y), dry = w.ground[i] === 4; if (w.water[i] > Eco.BUCKET + 5 || w.warm[i] < -3 || dry !== (r.name === 'Cactus') || (r.layer === 2 && w.canopy[i] < 0.1 && rnd() < 0.7)) continue; const id = w.newPlant(Object.assign({ real: true }, r)); if (id < 0) return; w.cellsNear(x, y, 2, j => put(id, j, 0.12)); return; } };

    // Each day: poison works, traps shut, lures call, and people fight back.
    w.extras.push(() => {
      w.calls = []; if (!w.sown) return; if (w.day % 28 === 0) crowd(); if (w.opt.lands && w.arrivals && !w.still && rnd() < 4 / YEAR) seeds(); const S = w.sorts, P = w.people, sweet = w.maw, reach = sweet && w.day < sweet.big ? 2 : 1, caught = sweet ? mawDay(sweet) : null;
      if (S.some(s => s.poison > 0)) for (let i = 0; i < w.n; i++) if (a.dose[i] > 0) { if (!a.dead[i] && rnd() < 0.02 * a.dose[i]) { w.kill(i, 'poison'); S[a.by[i]].kills++; } a.dose[i] = 0; }       // CHOSEN: a day of eating nothing but the most poisonous plant kills 1 in 50
      const bad = S.filter(s => s.trap > 0 || s.lure > 0); if (!bad.length) return; const isBad = new Uint8Array(S.length); for (const s of bad) isBad[s.id] = 1;
      // Where they stand. A few of the thickest squares of each do the calling, and Sweetmaw calls from its heart as well.
      const where = bad.map(() => []), at = Object.fromEntries(bad.map((s, k) => [s.id, k])); let cells = 0, kg = 0; for (let q = 0; q < 3; q++) for (let i = 0; i < N; i++) if (isBad[kinds[q][i]] && pools[q][i] > 0.05 * AREA) { where[at[kinds[q][i]]].push(i); if (sweet && kinds[q][i] === sweet.id) { cells++; kg += shrub[i]; } }
      bad.forEach((s, k) => { const L = where[k]; if (!(s.lure > 0) || !L.length) return; const m = s.boss ? 3 : 6; for (let n = 0; n < m; n++) { const i = L[(rnd() * L.length) | 0]; w.calls.push({ x: i % W + 0.5, y: ((i / W) | 0) + 0.5, R: (3 + (s.boss ? 22 : 14) * s.lure) * (s.boss ? reach : 1), s: 0.5 * s.lure, id: s.id }); } });
      const thick = i => { for (let q = 0; q < 3; q++) if (isBad[kinds[q][i]] && S[kinds[q][i]].trap > 0 && pools[q][i] > 0.05 * AREA) return q; return -1; };
      // The trap. CHOSEN: at most 30% a day at full strength for an animal of up to 60 kg, less for bigger and for wary ones. A quarter of the body turns into nutrients at once, the rest rots where it fell.
      for (let i = 0; i < w.n; i++) { if (a.dead[i]) continue; const c = w.cellOf(a.x[i], a.y[i]), q = thick(c); if (q < 0) continue; const s = S[kinds[q][c]]; if (rnd() < (caught && caught.has(i) ? 0.8 : 0.3) * s.trap * Math.min(1, pools[q][c] / (0.2 * AREA)) * Math.min(1, Math.sqrt(60 / a.m[i])) * (1 - 0.7 * a.wary[i])) { const food = 0.25 * DRY * a.m[i]; a.m[i] *= 0.75; soil[c] += food; w.kill(i, 'trap'); s.kills++; if (sweet && s.id === sweet.id) sweet.ate[a.sp[i]] = (sweet.ate[a.sp[i]] || 0) + 1; } }
      let took = 0; if (P) {
        for (const p of P.list) {
          if (p.dead) continue; const c0 = w.cellOf(p.x, p.y), child = p.age < 12 * YEAR; let c = c0, q = thick(c); const wise = 1 / (1 + 0.25 * Math.floor(p.camp.level));       // CHOSEN: later ages have heard of it and stay away more
          /* Sweetmaw and people. MADE UP. The 50% and the 99% were chosen by the person this was made for. Its scent reaches people 250 m away. Each one who comes within reach is drawn or not, once per visit: half of them in the first age, somewhat fewer in later ages.
             Those who are drawn walk there step by step (people.js moves them), and 99 in 100 die when they step in. The others keep clear of it. Children under 3 stay at home, and those born since it sprouted grow up warned. A visit ends after 90 days out of reach. */
          if (sweet) {
            const d = Math.hypot(sweet.x - p.x, sweet.y - p.y); if (p.smelt && p.smelt.id !== sweet.id) p.smelt = null;
            if (p.smelt) { if (d < 50 * reach) p.smelt.day = w.day; else if (w.day - p.smelt.day > 90) p.smelt = null; }
            else if (d < 50 * reach && p.age > 3 * YEAR && rnd() < 0.2) { p.smelt = { id: sweet.id, day: w.day }; if (p.age > w.day - sweet.since && rnd() < DRAWN / (1 + 0.05 * Math.floor(p.camp.level))) p.lured = { x: sweet.x, y: sweet.y }; }
            if (p.lured) { p.lured.x = sweet.x; p.lured.y = sweet.y; if (d < 1) { p.lured = null; if (rnd() < DEADLY) { S[sweet.id].folk++; P.slay(p, 'trap'); took++; sweet.angry = 90; } } }
            if (q >= 0 && kinds[q][c] === sweet.id) continue;
          } else p.lured = null;
          if (q < 0) for (const k of w.calls) { if (sweet && k.id === sweet.id) continue; const d = Math.hypot(k.x - p.x, k.y - p.y); if (d < k.R && rnd() < 0.03 * k.s * wise * (child ? 2 : 1)) { p.x = k.x; p.y = k.y; c = w.cellOf(p.x, p.y); q = thick(c); break; } }
          if (q >= 0 && rnd() < 0.35 * S[kinds[q][c]].trap * wise) { S[kinds[q][c]].folk++; P.slay(p, 'trap'); took++; if (sweet) sweet.angry = 90; }
        }
        if (took) { P.sweep(); }
        // People cut it down once it has taken someone, or when it grows next to their homes. CHOSEN: kg that one worker clears in a day, more with better tools. Stone axes hardly keep up with it, and later ages send people from further away.
        for (const camp of P.camps) {
          const near = []; for (const L of where) for (const i of L) { const d = Math.hypot(i % W - camp.x, ((i / W) | 0) - camp.y); if (d < 20 + 7 * Math.floor(camp.level) && (d < 7 || (sweet && sweet.angry > 0) || took)) near.push([d, i]); } if (!near.length) continue; near.sort((p, q) => p[0] - q[0]);
          const hands = P.list.filter(p => p.camp === camp && !p.dead && p.age >= 12 * YEAR); let can = 0.5 * hands.length * 0.8 * (1 + 0.8 * Math.floor(camp.level)); for (const p of hands.slice(0, Math.ceil(hands.length / 2))) if (p.job === 'resting' || p.job === 'gathering') p.job = 'cutting back the deadly plant';
          for (const [, i] of near) { if (can <= 0) break; for (let q = 0; q < 3; q++) if (isBad[kinds[q][i]]) { const s = S[kinds[q][i]], d = Math.min(can, pools[q][i]); pools[q][i] -= d; litter[i] += d; can -= d; w.kgs[6 * s.id + 5] += d; if (sweet && s.id === sweet.id) sweet.cut = (sweet.cut || 0) + d; } }
        }
      }
      if (sweet) { if (sweet.angry > 0) sweet.angry--; const was = sweet.kg; sweet.kg = kg; sweet.cells = cells; sweet.most = Math.max(sweet.most || 0, kg);
        if (cells) { let x = 0, y = 0; for (const i of where[at[sweet.id]]) { x += i % W + 0.5; y += ((i / W) | 0) + 0.5; } sweet.x = x / cells; sweet.y = y / cells; const h = w.cellOf(sweet.x, sweet.y); if (w.kindS[h] !== sweet.id) { const i = where[at[sweet.id]].reduce((b, i) => Math.hypot(i % W - sweet.x, ((i / W) | 0) - sweet.y) < Math.hypot(b % W - sweet.x, ((b / W) | 0) - sweet.y) ? i : b); sweet.x = i % W + 0.5; sweet.y = ((i / W) | 0) + 0.5; } }
        if (!cells) wither(sweet.torn > w.day - 3 ? 'torn' : w.T < 3 ? 'cold' : w.burning && w.burning.size ? 'fire' : sweet.cut && sweet.angry > 0 ? 'cut' : 'dry'); }
    });
  }
  // How a kind would do at this temperature and share of full water, against the wild plant of the same layer. For the lab.
  const forecast = (p, T, wet) => { const q = (T - p.best) / p.half, mine = priced(p) * Math.exp(-q * q) * Math.min(1, wet / (1 - 0.85 * p.hardy)); return mine / Math.max(0.05, Math.min(1, wet)); };
  root.EcoPlants = { add, TRAITS, LAYERS, PLAIN, REAL, BOSS, NAME, priced, forecast };
  if (typeof module !== 'undefined') module.exports = root.EcoPlants;
})(typeof window !== 'undefined' ? window : globalThis);
