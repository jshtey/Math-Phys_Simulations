/* Things you can put on the map: lava, fire, snow, rock, sand, mud, ash, salt, fertilizer and meat. Each one works through the rules that are there already: nothing here says who lives or dies in the end.
   MEASURED: lava on open ground mostly comes slower than a person walks (US Geological Survey, Volcano Watch), so it kills those that are asleep, slow or shut in, not everybody. It comes out at 1,100 to 1,250 °C.
   MEASURED, only the shape: plants bear a little salt, and above that they grow less in a straight line (Maas and Hoffman 1977).
   CHOSEN: all amounts, how far lava runs, how long mud lasts, and that rain washes salt out in some years. */
(function (root) {
  'use strict';
  const Eco = root.Eco || require('./world.js'), D = root.EcoDanger || require('./danger.js'), { AREA, YEAR } = Eco;
  const KINDS = { lava: ['Lava', 'Runs downhill, burns what it meets and sets the land on fire.'], fire: ['Fire', 'Spreads over dry plants. Wet ground stops it.'], ice: ['Snow', 'Covers the plants until it melts.'], rock: ['Rock', 'Raises the ground and crushes the plants. They creep back where it rains enough.'], sand: ['Sand', 'Buries plants and holds little water, so a little less grows there in dry lands.'], mud: ['Mud', 'Slows everybody, most of all the heavy ones.'], dust: ['Ash', 'Buries low plants.'], salt: ['Salt', 'Plants grow badly until rain has washed it out.'], feed: ['Fertilizer', 'More nutrients, so more plants where there is water.'], meat: ['Meat', 'Food for hunters and those that eat the dead.'] };
  const HOT = 12;                          // days on which fresh lava still kills
  function add(w) {
    const { W, H, N, rnd, a, grass, shrub, tree, litter, flesh, soil, water, snow } = w;
    w.melt = new Float64Array(N); w.glow = new Uint8Array(N); w.flowing = 0; let told = {};
    const burnAll = i => { for (const p of [grass, shrub, tree, litter, flesh]) { soil[i] += p[i]; p[i] = 0; } w.waterOut += water[i] + snow[i]; water[i] = snow[i] = 0; };
    const pour = (i, thick) => { if (!w.glow[i]) { burnAll(i); w.mud[i] = w.salt[i] = 0; } w.melt[i] += thick; w.glow[i] = HOT; w.lava[i] = Math.max(w.lava[i], 180 + 120 * rnd()); };
    const cut = (i, share) => { for (const p of [grass, shrub, tree]) { const d = share * p[i]; p[i] -= d; litter[i] += d; } };
    const tell = (kind, t, x, y) => { if (told[kind] === w.day || !w.tell) return; told[kind] = w.day; w.tell(t, x, y); };
    // s runs from 0 to 1, how much of it.
    w.put = (kind, x, y, R, s = 0.5) => {
      if (kind === 'fire') { w.blaze = { s: 0.1 + 0.9 * s, wind: null, dir: 0 }; w.light(x, y, R); if (w.burning.size) tell(kind, 'You set the land on fire.', x, y); return w.burning.size > 0; }
      w.cellsNear(x, y, R, (i, d) => {
        if (kind === 'lava') pour(i, 0.5 + 5 * s);        // m thick
        else if (kind === 'ice') { const q = 20 + 280 * s; snow[i] += q; w.waterIn += q; }
        else if (kind === 'rock') { const up = (0.02 + 0.28 * s) * (1 - (d / (R + 0.5)) ** 2); w.ground[i] = 2; w.warm[i] = 0; if (up > w.lift[i]) { w.height[i] += up - w.lift[i]; w.lift[i] = up; } cut(i, 0.95); w.landed = true; }
        else if (kind === 'sand') { w.ground[i] = 1; cut(i, 0.3 + 0.7 * s); w.landed = true; }
        else if (kind === 'mud') { w.mud[i] = Math.max(w.mud[i], 0.2 + 0.8 * s); w.muddy = true; cut(i, 0.6 * s); const q = Math.max(0, Eco.BUCKET - water[i]); water[i] += q; w.waterIn += q; }
        else if (kind === 'dust') { const t = 0.01 + 0.25 * s; w.ash[i] = Math.min(2, w.ash[i] + t); for (const [p, bear] of [[grass, 0.1], [shrub, 0.4], [tree, 0.8]]) { const q = Math.min(0.95, t / bear) * p[i]; p[i] -= q; litter[i] += q; } }
        else if (kind === 'salt') { w.salt[i] = Math.min(1.5, Math.max(w.salt[i], 0.2 + 1.3 * s)); w.salted = true; }
        else if (kind === 'feed') { const q = (0.05 + 0.6 * s) * AREA; soil[i] += q; w.added += q; }
        else if (kind === 'meat') { const q = (0.05 + 0.75 * s) * AREA; flesh[i] += q; w.added += q; }
      });
      if (kind === 'rock') w.heights(); if (kind === 'lava') { w.flowing = 1; tell(kind, 'You poured out lava. It runs downhill.', x, y); }
    };
    const paint = w.paint; w.paint = (kind, x, y, R, s) => { if (KINDS[kind]) return w.put(kind, x, y, R, s); if (kind === 'clear') w.cellsNear(x, y, R, i => { w.lava[i] = w.glow[i] = w.melt[i] = w.ash[i] = w.scorch[i] = w.mud[i] = w.salt[i] = 0; w.burning.delete(i); }); return paint(kind, x, y, R); };

    /* Rock and snow that fall on somebody. Only in worlds with ways of living. MEASURED: of the people whom an avalanche buried whole, 47% lived (Haegeli and others 2011). It holds here for everybody. CHOSEN: fresh snow is ten times as deep as its water, a body is 0.43 m × kg^(1/3) high (1.7 m for a person), and falling rock kills 4 to 9 in 10. */
    const fall = (x, y, R, why, chance, homes) => {
      let n = 0; for (let i = 0; i < w.n; i++) if (!a.dead[i] && Math.hypot(a.x[i] - x, a.y[i] - y) <= R && rnd() < chance(w.cellOf(a.x[i], a.y[i]), a.m[i])) { w.kill(i, why); n++; }
      if (w.people) { for (const p of w.people.list) if (!p.dead && Math.hypot(p.x - x, p.y - y) <= R && rnd() < chance(w.cellOf(p.x, p.y), p.m)) { if (w.people.slay(p, why)) n++; } if (homes) n += w.people.strike(x, y, R, why, () => 0, homes, () => 0); w.people.sweep(); }
      if (n) tell(why, why === 'rock' ? `Falling rock killed ${n}.` : `Snow buried ${n} for good.`, x, y); return n;
    };
    const plop = w.put; w.put = (kind, x, y, R, s = 0.5) => {
      if (!w.ways || (kind !== 'rock' && kind !== 'ice')) return plop(kind, x, y, R, s); const was = new Map(); w.cellsNear(x, y, R + 1, i => was.set(i, kind === 'rock' ? w.lift[i] : snow[i])); const r = plop(kind, x, y, R, s);
      if (kind === 'rock') { let any = false; w.cellsNear(x, y, R, i => { if (w.lift[i] > was.get(i) + 0.002) any = true; }); fall(x, y, R, 'rock', c => was.has(c) && w.lift[c] > was.get(c) + 0.002 ? 0.4 + 0.5 * s : 0, any ? 0.4 + 0.5 * s : 0); }
      else fall(x, y, R, 'buried', (c, m) => { const h = 43 * Math.cbrt(m); return was.has(c) && was.get(c) < h && snow[c] >= h ? 0.53 : 0; }); return r;
    };

    let slain = 0;
    w.extras.push(() => {
      if (w.flowing) {
        // Half of a thick square runs on to its lowest neighbor each day, several squares in a day. It gets thinner as it cools.
        const h = i => w.height[i] + w.melt[i] / 1000; let live = 0;
        for (let k = 0; k < 4; k++) for (let i = 0; i < N; i++) { if (w.melt[i] < 0.6 || w.glow[i] < 3) continue; const x = i % W, y = (i / W) | 0; let low = -1, best = h(i) - 0.0003; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const j = Y * W + X; if (h(j) < best) { best = h(j); low = j; } } if (low >= 0) { const d = 0.4 * w.melt[i]; w.melt[i] -= d; pour(low, d); w.glow[low] = Math.min(w.glow[low], w.glow[i]); } }
        for (let i = 0; i < N; i++) if (w.glow[i]) {
          live++; w.melt[i] *= 0.9; const x = i % W, y = (i / W) | 0; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (x + u >= 0 && y + v >= 0 && x + u < W && y + v < H && rnd() < 0.15) w.light(x + u + 0.5, y + v + 0.5, 0.4);
          if (w.people) { if (w.people.field[i]) w.people.spoil(x + 0.5, y + 0.5, 0.5, 1); slain += w.people.strike(x + 0.5, y + 0.5, 1, 'lava', () => 0, () => 0.9, p => 0.12 * D.warned(p, 1) * D.saved(p)); }
          if (!--w.glow[i]) { w.height[i] += w.melt[i] / 1000; w.lift[i] += w.melt[i] / 1000; w.melt[i] = 0; w.ground[i] = 2; w.landed = true; }
        }
        // Whoever stands on it. CHOSEN: 1 in 4 a day dies, slow ones more often, and the rest walk off to the nearest free ground.
        for (let i = 0; i < w.n; i++) if (!a.dead[i] && w.glow[w.cellOf(a.x[i], a.y[i])]) {
          if (rnd() < Math.min(0.8, 0.25 / Math.sqrt(a.speed[i]))) { w.kill(i, 'lava'); slain++; continue; }
          for (let r = 1; r < 14; r++) { let ok = false; for (let k = 0; k < 10 && !ok; k++) { const t = 6.2832 * rnd(), X = a.x[i] + r * Math.cos(t), Y = a.y[i] + r * Math.sin(t); if (X >= 0 && Y >= 0 && X < W && Y < H && !w.glow[w.cellOf(X, Y)]) { a.x[i] = X; a.y[i] = Y; ok = true; } } if (ok) break; }
        }
        if (!live) { w.flowing = 0; w.heights(); if (w.people) w.people.sweep(); if (w.tell) w.tell(`The lava has gone hard. It killed ${slain}.`, W / 2, H / 2); slain = 0; }
      }
      /* What bad weather leaves behind. CHOSEN: all the numbers.
         Heavy rain turns full ground to mud, and washes a little soil from each square to the lowest one beside it, so hollows get richer and slopes poorer. Wind blows snow east, and it stays where the ground is lower or trees stand. Nothing is made or lost: it only moves. */
      if (w.ways && w.sky3) for (const e of w.sky3) {
        const wet = e.rain >= 20, white = e.wind >= 50 && (e.kind === 'blizzard' || e.kind === 'snow'); if (!wet && !white) continue;
        const blow = Math.min(0.4, (e.wind - 40) / 200), wash = Math.min(0.02, e.rain / 10000), all = i => {
          if (wet && water[i] >= 0.8 * Eco.BUCKET && water[i] < Eco.BUCKET + 60) { w.mud[i] = Math.max(w.mud[i], Math.min(0.8, 0.15 + e.rain / 250)); w.muddy = true; }
          if (wet) { const x = i % W; let to = i; for (const j of [x ? i - 1 : i, x < W - 1 ? i + 1 : i, i >= W ? i - W : i, i < N - W ? i + W : i]) if (w.height[j] < w.height[to]) to = j; if (to !== i) { const q = wash * w.soil[i]; w.soil[i] -= q; w.soil[to] += q; } }
          if (white && w.snow[i] > 3 && i % W < W - 1) { const j = i + 1; if (w.height[j] < w.height[i] || w.canopy[j] > 0.5 && w.canopy[i] < 0.5) { const q = blow * w.snow[i]; w.snow[i] -= q; w.snow[j] += q; } }
        };
        if (e.R) w.cellsNear(e.x, e.y, e.R, all); else for (let i = N - 1; i >= 0; i--) all(i);
      }
      if (w.muddy) { let left = 0; for (let i = 0; i < N; i++) if (w.mud[i] > 0) { w.mud[i] -= 0.004 + 0.02 * Math.max(0, 1 - water[i] / Eco.BUCKET); if (w.mud[i] <= 0) w.mud[i] = 0; else left++; } if (!left) w.muddy = false; }
      // Rain that a full square cannot hold washes salt away.
      if (w.salted) { let left = 0; const rain = w.now ? w.now.rain : 0; for (let i = 0; i < N; i++) if (w.salt[i] > 0) { w.salt[i] -= Math.min(w.salt[i], 0.0012 * rain * Math.min(1, water[i] / Eco.BUCKET) / 2); if (w.salt[i] < 0.02) w.salt[i] = 0; else left++; } if (!left) w.salted = false; }
    });
  }
  root.EcoStuff = { add, KINDS }; if (typeof module !== 'undefined') module.exports = root.EcoStuff;
})(typeof window !== 'undefined' ? window : globalThis);
