/* Natural disasters, and the buttons that end or restart life. Adds functions to a world made by world.js.
   Matter is only moved, never made or lost: what burns becomes nutrients in the soil, what dies becomes remains.
   MEASURED marks a published law or number, with its source. CHOSEN marks a number picked for this model. */
(function (root) {
  'use strict';
  const Eco = root.Eco || require('./world.js'), D = root.EcoDanger || require('./danger.js'), A2 = Eco.AREA;

  /* MEASURED: the hole made by a meteor, in meters, for rock (Collins, Melosh and Marcus 2005):
     1.161 (ρi/ρt)^(1/3) L^0.78 v^0.44 g^−0.22 sin^(1/3)θ, times 1.25 for the final crater.
     CHOSEN: an iron meteor of 7,800 kg/m³ into rock of 2,500 kg/m³ at 45°, still moving at 12 km/s unless you choose another speed. The law is meant for larger craters than most here. */
  const crater = (L, v = 12000) => 1.25 * 1.161 * Math.cbrt(7800 / 2500) * Math.pow(L, 0.78) * Math.pow(v, 0.44) * Math.pow(9.81, -0.22) * Math.cbrt(Math.SQRT1_2);

  const KINDS = {        // name, whether it has a place, what the size slider means
    fire: ['Wildfire', true], flood: ['Flood', true], tornado: ['Tornado', true], quake: ['Earthquake', false], volcano: ['Volcano', true], meteor: ['Meteor', true],
    winter: ['Asteroid winter', false], plague: ['Plague', true], locusts: ['Locusts', true]
  };

  function add(w) {
    const { W, H, N, rnd, a, grass, shrub, tree, litter, flesh, fungi, soil, water, snow, height } = w, out = (x, y) => x < 0 || y < 0 || x >= W || y >= H;
    w.news = []; w.marks = []; w.burning = new Set(); w.lava = new Float64Array(N); w.auto = false; w.sickNow = 0; w.going = []; D.add(w);        // going: disasters that last more than one day
    const tell = w.tell = (text, x, y) => { w.news.push({ day: w.day, text, x, y }); if (w.news.length > 200) w.news.shift(); if (w.onNews) w.onNews(text); };
    const strike = (x, y, R, why, chance, houses = 1) => {      // some of the animals, people and houses within R cells
      let n = 0; w.near(x, y, R, (i, d) => { if (rnd() < chance(d / R, i)) { w.kill(i, why); n++; } });
      if (w.people) n += w.people.strike(x, y, R, why, chance, houses);
      return n;
    };

    // CHOSEN: how a fire spreads, how much it eats and whom it catches. Wet ground, water and snow stop it, as they do real fires.
    const fell = (i, q, burnt) => { if (tree[i] > 0) { const d = q * tree[i]; tree[i] -= d; (burnt ? soil : litter)[i] += d; } };        // trees that fall become litter, and those that burn become ash in the soil
    const fuel = i => (grass[i] + shrub[i] + litter[i] + 0.3 * tree[i]) / A2, dryness = i => snow[i] > 1 || water[i] > Eco.BUCKET + 5 ? 0 : Math.max(0, 1 - water[i] / (0.85 * Eco.BUCKET));
    const burn = i => {
      const hot = w.sown ? [w.sorts[w.kindG[i]].burn, w.sorts[w.kindS[i]].burn, w.sorts[w.kindT[i]].burn] : null, g = (hot ? Math.min(0.98, 0.85 * hot[0]) : 0.85) * grass[i], s = (hot ? Math.min(0.98, 0.5 * hot[1]) : 0.5) * shrub[i], l = 0.7 * litter[i], f = 0.3 * flesh[i]; const t0 = tree[i]; fell(i, Math.min(0.95, (0.25 + 0.4 * w.blaze.s) * (hot ? hot[2] : 1)), true); w.kgs[6 * w.kindG[i] + 3] += g; w.kgs[6 * w.kindS[i] + 3] += s; w.kgs[6 * w.kindT[i] + 3] += t0 - tree[i];
      grass[i] -= g; shrub[i] -= s; litter[i] -= l; flesh[i] -= f; soil[i] += g + s + l + f;
    };
    const AROUND = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 0.5], [1, -1, 0.5], [-1, 1, 0.5], [-1, -1, 0.5]];       // the same on all sides, so only wind (from the west) gives a fire a direction. CHOSEN: corners catch half as easily
    let fireDead = 0, fireDays = 0; w.blaze = { s: 0.25, wind: null, dir: 0 };        // how fierce the fire is, and its wind if you set one
    function spreadFire() {
      const hot = w.blaze.s, wind = Math.min(1, (w.blaze.wind !== null ? w.blaze.wind : w.now ? w.now.wind : 15) / 80), wx = Math.cos(w.blaze.dir), wy = Math.sin(w.blaze.dir), rain = w.now ? w.now.rain : 0; fireDays++; if (w.ways && w.people && w.people.readyFire) w.people.readyFire();
      for (let k = 0; k < 4 + 8 * hot && w.burning.size; k++) {
        const next = new Set();
        for (const i of w.burning) {
          const x = i % W, y = (i / W) | 0; burn(i); if (w.people && w.people.field[i]) w.people.spoil(x + 0.5, y + 0.5, 0.5, 0.8);
          if (w.people) fireDead += w.people.strike(x + 0.5, y + 0.5, 1, 'fire', () => 0, c => Math.min(1, (0.4 + 1.2 * hot)) * 0.4 * D.homeOf(c.level).burn, h => (0.02 + 0.1 * hot) * D.outside(h, 1) * D.warned(h, 1) * D.saved(h)); w.scorch[i] = 1;
          for (const [dx, dy, near] of AROUND) {
            if (out(x + dx, y + dy)) continue; const j = (y + dy) * W + x + dx; if (w.burning.has(j) || fuel(j) < 0.08) continue;
            const p = (0.12 + 0.75 * dryness(j)) * Math.min(1, fuel(j) / 0.3) * near * (0.8 + 0.8 * hot) * Math.max(0, 1 + wind * (dx * wx + dy * wy)) * (rain > 8 ? 0.35 : 1) * (dryness(j) > 0 ? 1 : 0);
            if (rnd() < p * (w.cut && w.cut[j] > w.day ? 0 : 1)) next.add(j);
          }
          /* SPARKS. Published: wind carries burning bits ahead of a fire, which light new fires there, called spotting (National Wildfire Coordinating Group). CHOSEN: how often, that they fly 3 to 9 squares, and that water under them does not stop them. */
          if (w.ways && wind > 0.25 && rnd() < 0.02 * wind * (0.5 + hot)) {
            const far = 3 + 6 * rnd() * wind, q = (rnd() - 0.5) * 0.6, X = x + far * (wx * Math.cos(q) - wy * Math.sin(q)), Y = y + far * (wy * Math.cos(q) + wx * Math.sin(q)), j = out(X | 0, Y | 0) || X < 0 || Y < 0 ? -1 : (Y | 0) * W + (X | 0);
            if (j >= 0 && !w.burning.has(j) && fuel(j) >= 0.08 && rnd() < dryness(j) * (w.cut[j] > w.day ? 0 : 1)) { next.add(j); let wet = 0; for (let s = 1; s < 8; s++) if (water[w.cellOf(x + (X - x) * s / 8, y + (Y - y) * s / 8)] > Eco.BUCKET + 5) wet = 1; w.sparks.push({ x: x + 0.5, y: y + 0.5, X, Y, day: w.day }); if (w.sparks.length > 12) w.sparks.shift(); if (wet) { w.jumps++; if (w.day - w.jumpAt > 20) { w.jumpAt = w.day; tell('Wind carried sparks over the water, and the fire goes on there.', X, Y); } } }
          }
        }
        for (let n = 0; n < w.n; n++) if (!a.dead[n] && next.has(w.cellOf(a.x[n], a.y[n])) && rnd() < Math.min(0.6, (0.06 + 0.28 * hot) * (a.lean[n] < 0.5 * a.adult[n] ? 1.5 : 1) * Math.min(2, Math.pow(a.speed[n], -0.5)))) { w.kill(n, 'fire'); fireDead++; } else if (w.ways && !a.dead[n] && next.has(w.cellOf(a.x[n], a.y[n])) && rnd() < 0.25 * hot) w.wound(n, 0.2 + 0.4 * rnd());     // CHOSEN: most get away from a small fire, and the slow and the young least often
        if (w.ways && w.people && w.people.quench) w.people.quench(next);
        w.burning = next;
      }
      if (!w.burning.size) { tell(`The fire is out after ${fireDays} day${fireDays > 1 ? 's' : ''}. It killed ${fireDead}.`); fireDead = fireDays = 0; }
    }
    const light = (x, y, r) => { w.cellsNear(x, y, r, i => { if (fuel(i) > 0.04 && snow[i] < 1 && water[i] < Eco.BUCKET + 5) w.burning.add(i); }); };

    w.light = light;
    // CHOSEN: each day a sick animal can pass the illness to each of its own kind nearby. The scheme is Kermack and McKendrick's (1927): can catch it, has it, had it.
    const ILL = 12, CATCH = 0.12, NEAR = 3; w.germ = { dies: 0.45, spread: 1 };
    function illness() {
      const S = []; for (let i = 0; i < w.n; i++) if (a.sick[i] > 0 && !a.dead[i]) S.push(i);
      w.sickNow = S.length;
      for (const i of S) {
        w.near(a.x[i], a.y[i], NEAR, j => { if (a.sick[j] === 0 && a.sp[j] === a.sp[i] && rnd() < CATCH * w.germ.spread) a.sick[j] = ILL; });
        if (--a.sick[i] === 0) { if (rnd() < w.germ.dies) w.kill(i, 'plague'); else a.sick[i] = -1; }     // the survivors cannot catch it again
      }
      if (S.length && !w.a.sick.subarray(0, w.n).some(v => v > 0)) tell('The plague is over.');
    }

    // What one day of each lasting disaster does. Each entry of w.going has the days left.
    const RUN = {
      flood: g => { const { x, y, R, deep, band, base } = g; if (w.ways) {        // as deep as the news says. w.high: how much of it has not run off yet
          if (!w.high) w.high = new Float64Array(N); w.cellsNear(x, y, R, i => { if (w.seaIn && w.seaIn[i]) return; const mm = 1000 * deep * Math.min(1, 1 - (height[i] - base) / band); if (mm > 50) { const add = Math.max(0, Eco.BUCKET + mm - water[i]); water[i] += add; w.waterIn += add; w.high[i] = Math.max(w.high[i], mm); } }); w.sound && w.sound(); return; }
        w.cellsNear(x, y, R, i => { if (deep * (1 - (height[i] - base) / band) > 0.05) { const add = Math.max(0, Eco.BUCKET + Eco.POND_MAX - water[i]); water[i] += add; w.waterIn += add; } }); },
      volcano: g => { if (g.left % 3 === 0) erupt(g, 0.35, false); },
      quake: g => { shake(g, true); }, locusts: g => { const l = swarm(g); g.x = l[0]; g.y = l[1]; }, tornado: g => { twist(g); }
    };
    const lost = () => w.people ? [w.people.wrecked, w.people.list.filter(p => !p.dead).length] : [0, 0];
    const tally2 = was => { if (!w.people) return ''; const now = lost(), homes = now[0] - was[0], folk = was[1] - now[1]; return homes || folk ? ` ${homes ? `${homes} home${homes > 1 ? 's' : ''} wrecked` : 'No homes wrecked'}, ${folk} ${folk === 1 ? 'person' : 'people'} killed.` : ''; };

    /* TORNADO. Inside the core the wind is at its strongest, outside it falls as 1/r. LAW: Rankine's vortex (1882). Each home, animal and person gets the strongest wind that passed them, once. */
    function twist(g) {
      const R = g.R; let x = g.x, y = g.y, dir = g.dir === undefined ? rnd() * 2 * Math.PI : g.dir; const path = [];
      for (let k = 0; k < g.steps; k++) { path.push([x, y]); dir += (g.dir === undefined ? 0.25 : 0.08) * rnd.normal(); x += Math.cos(dir) * 1.5; y += Math.sin(dir) * 1.5; if (out(x, y)) break; }
      const far = R * g.v / 28, near = (u, v) => { let b = 1e18; for (const [p, q] of path) { const d = (p - u) * (p - u) + (q - v) * (q - v); if (d < b) b = d; } return Math.sqrt(b); }, at = (u, v) => { const d = near(u, v); return d > far ? null : { v: d <= R ? g.v : g.v * R / d }; };
      const dead = w.hit('wind', 'tornado', at);
      for (let i = 0; i < N; i++) { const s = at(i % W + 0.5, ((i / W) | 0) + 0.5); if (!s) continue; const p = D.clamp((s.v - 30) / 60), q = 0.7 * p * shrub[i], h = 0.3 * p * grass[i]; shrub[i] -= q; grass[i] -= h; litter[i] += q + h; fell(i, 0.9 * p); if (p > 0.4) w.scorch[i] = Math.max(w.scorch[i], 0.35 * p); }
      if (w.people) for (const [p, q] of path.filter((_, k) => k % 4 === 0)) w.people.spoil(p, q, R, 0.1 * D.clamp((g.v - 30) / 40));
      w.marks.push({ kind: 'tornado', path, R, v: g.v, from: w.day, days: 3 }); g.x = rnd() * W; g.y = rnd() * H; return [dead, path[path.length - 1]];
    }
    /* EARTHQUAKE. The whole map shakes alike, for a quake reaches much farther than 800 m. CHOSEN: on steep ground a strong one sets off landslides, which kill up to 1 in 4 animals there. MEASURED: the biggest aftershock is about 1.2 magnitudes weaker (Båth's law, 1965). */
    function shake(g, after) {
      const M = after ? g.M - 1.2 - 1.2 * rnd() : g.M, i0 = D.felt(M), slide = (x, y) => { const i = w.cellOf(x, y), c = i % W, r = (i / W) | 0, s = Math.max(Math.abs(height[r * W + Math.min(W - 1, c + 1)] - height[r * W + Math.max(0, c - 1)]), Math.abs(height[Math.min(H - 1, r + 1) * W + c] - height[Math.max(0, r - 1) * W + c])) * 1000 / (2 * Eco.CELL); return 0.25 * D.clamp((i0 - 8) / 3) * D.clamp((s - 0.15) / 0.35); };
      for (let i = 0; i < N; i++) { const q = 0.3 * D.clamp((i0 - 6) / 6) + 0.4 * 4 * slide(i % W, (i / W) | 0), s = Math.min(0.8, q) * shrub[i]; shrub[i] -= s; litter[i] += s; fell(i, Math.min(0.8, q)); }
      const was = lost(), dead = w.hit('quake', 'quake', (x, y) => ({ i: i0, slide: slide(x, y) })); if (after && dead) tell(`An aftershock of magnitude ${M.toFixed(1)} killed ${dead}.${tally2(was)}`); w.marks.push({ kind: 'quake', from: w.day, days: 1, M }); return [dead, i0];
    }
    /* VOLCANO. Within R there is lava and hot gas, and nothing lives. MEASURED: basalt lava comes out at 1,100 to 1,250 °C (US Geological Survey). Ash gets thinner as e^(−distance), as measured around real volcanoes (Pyle 1989). CHOSEN: the sizes, and how many die of falling rock and gas in the open.
       Real volcanoes are far bigger than this map. */
    function erupt(g, part, first) {
      const { x, y, R, s } = g, ash = g.ash, blow = g.dir, thick = d => part * g.T0 * Math.exp(-Math.max(0, d - R) / (ash / 3)), dist = (u, v) => { const dx = u - x, dy = v - y, d = Math.hypot(dx, dy); if (blow === undefined || d < R) return d; const c = (dx * Math.cos(blow) + dy * Math.sin(blow)) / (d || 1); return R + (d - R) * (1 - 0.55 * c); };      // the wind carries the ash
      const at = (u, v) => { const d0 = Math.hypot(u - x, v - y), d = dist(u, v); return first && d0 <= R ? { hot: 1 } : d > ash * 1.6 ? null : { p: 15 * thick(d), gas: part * (0.15 + 0.75 * s) * Math.pow(D.clamp(1 - (d - R) / ash), 1.5) }; };
      const dead = w.hit('volcano', 'volcano', at, 1);
      for (let i = 0; i < N; i++) {
        const u = i % W + 0.5, v = ((i / W) | 0) + 0.5, d0 = Math.hypot(u - x, v - y), d = dist(u, v), lava = first && d0 <= R * (0.75 + 0.25 * rnd()); if (!lava && d > ash * 1.6) continue; const t = thick(d); w.ash[i] = Math.min(2, w.ash[i] + t);
        fell(i, lava ? 1 : Math.min(0.9, t / 0.8), lava); for (const p of [grass, shrub]) { const q = (lava ? 1 : Math.min(0.95, t / (p === grass ? 0.1 : 0.4))) * p[i]; p[i] -= q; if (lava) soil[i] += q; else litter[i] += q; }
        if (lava) { const q = litter[i] + flesh[i]; litter[i] = flesh[i] = 0; soil[i] += q; w.lava[i] = 120 + 240 * rnd(); height[i] += 0.04 * Math.max(0, 1 - d0 / (R * 1.1)); }
        else if (first && d0 < R * 1.5 && rnd() < 0.3 && fuel(i) > 0.05 && snow[i] < 1 && dryness(i) > 0) w.burning.add(i);
      }
      if (first) { w.reliefChanged = true; w.heights(); w.hottest = Math.max(w.hottest, 1150); } if (w.people) w.people.spoil(x, y, ash, D.clamp(part * (0.4 + 0.6 * s))); w.marks.push({ kind: 'volcano', x, y, R: ash, core: R, from: w.day, days: 3 }); return dead;
    }
    function swarm(g) {
      const u = g.s, R = g.R, dir = g.dir === undefined ? rnd() * 2 * Math.PI : g.dir, path = []; let { x, y } = g;
      for (let k = 0; k < 40 + 60 * u; k++) { path.push([x, y]); if (w.people) w.people.spoil(x, y, R, 0.1 + 0.3 * u); w.cellsNear(x, y, R, i => { const q = (0.06 + 0.16 * u) * Math.max(0, grass[i] - Eco.STUB), s = (0.01 + 0.05 * u) * shrub[i]; grass[i] -= q; shrub[i] -= s; litter[i] += q + s; fell(i, 0.02 + 0.06 * u); }); x += 2 * Math.cos(dir); y += 2 * Math.sin(dir); if (out(x, y)) { x = w.foldX(x); y = w.foldY(y); break; } }
      w.marks.push({ kind: 'locusts', path, R, from: w.day, days: 3 }); return [x, y];
    }

    /* Start a disaster. size runs from 0 to 1. x and y may be left out for a random place. o may set: strong (0 to 1, else as size), days, dir (radians, 0 is east), and for each kind its own numbers: see SET. */
    w.disaster = (kind, size = 0.5, x, y, o = {}) => {
      const u = D.clamp(size), s = o.strong === undefined ? u : D.clamp(o.strong), here = x !== undefined; if (!here) { x = rnd() * W; y = rnd() * H; }
      const mark = (R, days, more) => w.marks.push(Object.assign({ kind, x, y, R, from: w.day, days }, more)), days = o.days || 1, last = g => { if (days > 1) w.going.push(Object.assign({ kind, left: days - 1 }, g)); };
      let dead = 0; const was = lost();
      if (kind === 'fire') {
        if (!here) for (let k = 0; k < 40 && dryness(w.cellOf(x, y)) * fuel(w.cellOf(x, y)) <= 0.01; k++) { x = rnd() * W; y = rnd() * H; }
        w.blaze = { s, wind: o.wind === undefined ? null : o.wind, dir: o.dir || 0 }; const R = 1 + 7 * u;
        if (s > 0.6) w.cellsNear(x, y, R * 1.5, i => { water[i] > Eco.BUCKET * 0.5 && water[i] <= Eco.BUCKET + 5 && (w.waterOut += water[i] - Eco.BUCKET * 0.5, water[i] = Eco.BUCKET * 0.5); });        // CHOSEN: a fierce fire dries the ground where it starts
        light(x, y, R); if (w.people && (w.now ? w.now.rain : 0) < 8 + 30 * s) dead = w.people.strike(x, y, R + 2, 'fire', () => 0, c => Math.min(1, (0.5 + 1.2 * s) * D.homeOf(c.level).burn), h => (0.02 + 0.25 * s) * D.outside(h, 1) * D.warned(h, 1) * D.saved(h));      // CHOSEN: thatch and hides burn, even on damp ground
        tell(w.burning.size || w.people && w.people.wrecked > was[0] ? 'A fire has started.' : 'It is too wet or bare for a fire to catch. A drought or heat wave dries the land.', x, y); if (w.burning.size) mark(R, 1);
      } else if (kind === 'flood') {
        // SIMPLIFIED: the land up to `band` above the place you choose fills, and the water is deepest at the bottom. In the 3D world band is the depth itself, so the top of the flood is level.
        const R = 14 + 70 * u, base = height[w.cellOf(x, y)], deep = o.deep || 0.5 + 6.5 * s, band = w.opt.solid ? deep / 1000 : 0.02 + 0.07 * u, fast = D.clamp(s), g = { x, y, R, deep, band, base };
        RUN.flood(g); const at = (p, q) => { if (Math.hypot(p - x, q - y) > R) return null; const h = deep * Math.min(1, 1 - (height[w.cellOf(p, q)] - base) / band); return h > 0.3 ? { h, fast } : null; };
        dead = w.hit('flood', 'flood', at);
        if (w.people) { w.people.spoil(x, y, R, 0.4 + 0.5 * s); for (const c of w.people.camps) for (const f of c.fields) if (water[f] > Eco.BUCKET + 100) { const q = 0.9 * Math.max(0, grass[f] - Eco.STUB); grass[f] -= q; litter[f] += q; } }       // a flood spoils the crop
        last(g); tell(`A flood up to ${deep.toFixed(1)} m deep has covered the low ground. ${dead} drowned.`, x, y); mark(R, 3);
      } else if (kind === 'tornado') {
        const v = o.wind ? o.wind / 3.6 : 35 + 70 * s, g = { x, y, R: 2 + 12 * u * u + 2 * u, v, dir: o.dir, steps: 40 + 90 * u }, [n, end] = twist(g); dead = n; last(Object.assign({}, g, { x: rnd() * W, y: rnd() * H }));
        const ef = v < 38 ? 0 : v < 49 ? 1 : v < 60 ? 2 : v < 74 ? 3 : v < 89 ? 4 : 5; tell(`A tornado crossed the land: EF${ef}, ${Math.round(v * 3.6)} km/h, ${Math.round(g.R * 2 * Eco.CELL)} m wide. It killed ${dead}.`, end[0], end[1]);
      } else if (kind === 'quake') {
        const M = o.M || 4.5 + 4.5 * s, [n, i0] = shake({ M }, false); dead = n; if (days > 1 || M > 6.5) w.going.push({ kind, M, left: Math.max(days - 1, 3), every: 4 });
        tell(`An earthquake of magnitude ${M.toFixed(1)} shook the land and killed ${dead}. Most of the danger is to people in houses.`);
      } else if (kind === 'volcano') {
        const R = 5 + 14 * u, g = { x, y, R, ash: R * (2 + 2.5 * s), T0: 0.05 + 1.15 * s, s, dir: o.dir };
        dead = erupt(g, 1, true); last(g);
        // MEASURED: Pinatubo (1991) cooled the ground by about 0.5 °C, and its haze faded by about 63% in a year (Parker and others 1996; Robock 2000).
        // SIMPLIFIED: it is coldest at once here. Really the cooling peaks about a year after the eruption and lasts 2 to 3 years (Robock 2000).
        // CHOSEN: a bigger size cools up to six times as much, and dims the sun by 4% for each 0.5 °C.
        const cool = 0.5 + 2.5 * u; w.chill += cool; w.haze += 0.08 * cool;
        tell(`A volcano has erupted and killed ${dead}. Its lava is about 1,150 °C, and its ash is up to ${Math.round(100 * g.T0)} cm deep. Its haze cools the land by ${cool.toFixed(1)} °C at first.`, x, y);
      } else if (kind === 'meteor') {
        /* Everything follows from the energy of the fall, ½mv². The laws are in danger.js. The fireball is taken as 3,000 K, so about 2,700 °C. Really, iron of this size loses most of its speed in the air. CHOSEN: this one does not. */
        const L = o.wide || 0.5 * Math.pow(16, u), V = (o.fast || 12 + 8 * Math.max(0, s - 0.5) * 2) * 1000, E = 0.5 * 7800 * Math.PI / 6 * L ** 3 * V * V, C = crater(L, V), R = C / 2 / Eco.CELL, fireball = D.ball(E), here1 = Math.max(C / 2, fireball);
        const at = (p, q) => { const r = Math.hypot(p - x, q - y) * Eco.CELL; if (r <= here1) return { hot: 1 }; const pr = D.blast(r, E); return pr < 3000 ? null : { p: pr, q: D.rays(r, E), E }; };
        dead = w.hit('meteor', 'meteor', at);
        w.cellsNear(x, y, R, (i, d) => {       // dug out and mixed into the ground. CHOSEN: a hole up to 12 m deep
          fell(i, 1, true); soil[i] += grass[i] + shrub[i] + litter[i] + flesh[i] + 0.95 * fungi[i]; grass[i] = shrub[i] = litter[i] = flesh[i] = 0; fungi[i] *= 0.05;
          height[i] = Math.max(0, height[i] - 0.012 * (1 - (d / R) * (d / R))); if (d < R * 0.35) w.lava[i] = 70 + 60 * rnd();        // CHOSEN: melted rock glows at the bottom for some weeks
        });
        w.reliefChanged = true; w.heights(); const grassFire = 3.8e5 * D.less(E), T = w.T; let burnt = 0, broken = 0;
        for (let i = 0; i < N; i++) {
          const r = Math.hypot(i % W + 0.5 - x, ((i / W) | 0) + 0.5 - y) * Eco.CELL; if (r <= C / 2) { w.scorch[i] = 1; continue; } const q = D.rays(r, E), g = D.ground(r, E, T); w.scorch[i] = Math.max(w.scorch[i], D.clamp((g - 100) / 500));
          const v = D.blastWind(D.blast(r, E)), b = 0.8 * D.clamp((v - 30) / 60), k = b * shrub[i], m = 0.3 * b * grass[i]; shrub[i] -= k; grass[i] -= m; litter[i] += k + m; fell(i, b); if (v > 60) broken = Math.max(broken, r);
          if (r <= here1) { water[i] > Eco.BUCKET * 0.3 && water[i] <= Eco.BUCKET && (w.waterOut += water[i] - Eco.BUCKET * 0.3, water[i] = Eco.BUCKET * 0.3); if (snow[i] > 0) { w.waterOut += snow[i]; snow[i] = 0; } }
          if (q > grassFire && fuel(i) > 0.05 && snow[i] < 1 && water[i] < Eco.BUCKET + 5) { w.burning.add(i); burnt = Math.max(burnt, r); }
        }
        w.blaze = { s: Math.max(0.3, s), wind: null, dir: 0 }; if (w.people) w.people.spoil(x, y, Math.max(R, burnt / Eco.CELL), 0.8);
        w.haze += 0.02 * Math.min(1, D.kt(E) / 15); const hot = Math.round(D.ground(fireball * 1.5, E, T) / 10) * 10; w.hottest = Math.max(w.hottest, 2727);
        w.last = { L, E, kt: D.kt(E), crater: C, fireball, burnt, broken, hot };
        tell(`A meteor ${L.toFixed(1)} m wide hit at ${(V / 1000).toFixed(0)} km/s, like ${D.kt(E) < 1 ? Math.round(D.kt(E) * 1000) + ' tons' : D.kt(E).toFixed(0) + ' thousand tons'} of TNT. Its fireball was about 2,700 °C, the ground beside it ${hot.toLocaleString('en-US')} °C. The crater is ${Math.round(C)} m wide. It killed ${dead}.`, x, y); mark(Math.max(R * 2.5, burnt / Eco.CELL), 4, { core: fireball / Eco.CELL, reach: broken / Eco.CELL });
      } else if (kind === 'winter') {
        /* MEASURED: in a climate model of the soot after the dinosaur-killing asteroid, land cooled by up to 28 °C and
           plants could not grow for over a year (Bardeen and others 2017). CHOSEN: the size sets the share of that. At full size
           the sky lets under 1% of the light through for 14 months, and soot and cold both fade like volcanic haze. */
        w.chill = Math.max(w.chill, 28 * s); w.haze = Math.max(w.haze, 15 * s);
        w.marks.push({ kind, from: w.day, days: 3 }); tell('An asteroid has hit somewhere far away. Soot hides the sun.');
      } else if (kind === 'plague') {
        let sp = -1, bd = 1e9; const alive = w.species.filter(s => s.n > 0);
        if (here) for (let i = 0; i < w.n; i++) { const d = Math.hypot(w.apart(x, a.x[i], W), w.apart(y, a.y[i], H)); if (!a.dead[i] && d < bd) { bd = d; sp = a.sp[i]; } }
        else if (alive.length) sp = alive.reduce((p, s) => s.n > p.n ? s : p).id;
        let got = 0; const want = Math.ceil(3 + 12 * u); w.germ = { dies: 0.15 + 0.6 * s, spread: 0.6 + 0.8 * s };
        const crowd = []; for (let i = 0; i < w.n; i++) if (a.sp[i] === sp && a.sick[i] === 0) crowd.push(i);
        crowd.sort((i, j) => Math.hypot(w.apart(x, a.x[i], W), w.apart(y, a.y[i], H)) - Math.hypot(w.apart(x, a.x[j], W), w.apart(y, a.y[j], H)));
        for (const i of crowd.slice(0, want)) { a.sick[i] = ILL; got++; }
        const ill = w.people ? (here && w.people.infectNear(x, y, u)) || w.people.infect(u) : 0;
        tell(got || ill ? `A plague has broken out among ${[got ? w.species[sp].name : '', ill ? 'the people' : ''].filter(Boolean).join(' and ')}.` : 'There is nobody to fall ill.', got ? a.x[crowd[0]] : undefined, got ? a.y[crowd[0]] : undefined);
      } else if (kind === 'locusts') {
        const g = { x, y, R: 5 + 14 * u, s, dir: o.dir }, [x1, y1] = swarm(g); last(Object.assign(g, { x: x1, y: y1 })); tell('Locusts have eaten a path through the plants.', x1, y1);
      }
      w.news[w.news.length - 1].text += tally2(was);
      return dead;
    };
    // Weather for some days. Kinds are in Eco.SKY.
    w.callWeather = (kind, days, o) => { w.events = w.events.filter(e => e.kind !== kind); w.events.push(Object.assign({ kind, days }, o)); };        // o: s how strong, R, x and y a place, go and dir how it travels, set what you fixed by hand
    // Everything alive that moves dies. Bodies become remains, which fungi turn back into nutrients.
    w.killAll = () => { let n = 0; w.later = null; w.still = true; for (let i = 0; i < w.n; i++) if (!a.dead[i]) { w.kill(i, 'you'); n++; } w.bury(); const p = w.people ? w.people.killAll() : 0; if (w.slay) w.slay(); w.sickNow = 0; return [n, p]; };

    /* Put life back. The genes come from the climate now, and test.js checks that they last. CHOSEN, by trial. */
    /* MEASURED: 10,000 kg of prey feed about 90 kg of one kind of hunter (Carbone and Gittleman 2002). The hunter comes when that is enough for a group of at least FEW,
       and the group has the size that the rule gives. CHOSEN: FEW. */
    const FEW = 6, preyMass = () => { let t = 0; for (let i = 0; i < w.n; i++) if (a.em[i] < 0.2) t += a.m[i]; return t; };
    const hunterComes = () => {
      if (!w.later || w.day % 10) return; const kg = Eco.GENES[0].to(w.later[1][0]) * 0.7, n = Math.floor(0.009 * preyMass() / kg); if (n < FEW) return;
      const i = (rnd() * w.n) | 0; w.release(w.later[1], n, a.x[i], a.y[i], w.later[0]); w.tell(`There is enough prey now, so ${n} of the ${w.later[0]} have come.`, a.x[i], a.y[i]); w.later = null;
    };
    w.restart = () => {
      w.still = false;
      const made = [], n0 = w.n, good = far => { let best = [W / 2, H / 2], bv = -1; for (let k = 0; k < 60; k++) { const x = rnd() * W, y = rnd() * H; if (made.some(p => Math.hypot(w.apart(x, p[0], W), w.apart(y, p[1], H)) < far)) continue; let v = 0; w.cellsNear(x, y, 5, i => { v += Math.max(0, grass[i] - Eco.STUB) + 0.1 * shrub[i] - (water[i] > Eco.BUCKET + 60 ? 5 : 0); }); if (v > bv) { bv = v; best = [x, y]; } } made.push(best); return best; };
      const kinds = suited(w, rnd);
      for (const [, genes, share] of kinds.slice(0, 3)) w.release(genes, Math.max(6, Math.round(w.groupSize(genes) * share)), ...good(14));
      w.later = kinds[3];      // the hunter waits for enough prey, or it would eat the last of them
      const P = w.people, back = P && !P.list.length ? (P.arrive(), P.list.length) : 0;        // people come back too, at the stage they had reached
      const text = w.n === n0 ? 'The world is full.' : `Life is back: ${w.n - n0} animals of ${kinds.length - 1} species that suit the weather more or less${back ? `, and ${back} people` : ''}. A hunter comes when there is enough prey.` + (w.climate.temp < 3 || w.climate.rain < 0.8 ? ' It is so cold or dry that they may not last.' : '');
      w.tell(text); return { text, n: w.n - n0 };
    };
    /* The hunter that would do best here now. It tries sizes and speeds, and keeps the one that gets the most meat for the energy it uses, by the same rules of attack and cost that every animal follows.
       Its other genes come from the hunter of Restart, tuned to the average weather. No bigger than the prey here could feed two of (Carbone and Gittleman 2002): without that limit it ate whole worlds empty.
       CHOSEN, by trial: two, and a group of FEW. */
    w.bestHunter = () => {
      const base = suited(w)[3][1], prey = []; for (let i = 0; i < w.n; i++) if (a.em[i] < 0.2) prey.push(i); const step = Math.max(1, Math.floor(prey.length / 300)), some = prey.filter((_, k) => k % step === 0); let best = base, most = -1; const food = 0.009 * preyMass();
      for (let z = 0.2; z <= 1.001; z += 0.05) for (let v = 0.5; v <= 1.001; v += 0.1) {
        if (z > 0.2 && food / (0.7 * Eco.GENES[0].to(Math.min(1, z))) < 2) break; const g = base.slice(); g[0] = Math.min(1, z); g[1] = Math.min(1, v); const b = Eco.budget(g, w.climate.temp), m = Eco.GENES[0].to(g[0]), s = Eco.GENES[1].to(g[1]); let t = 0;
        for (const j of some) if (a.m[j] < 1.5 * m) t += (1 - 0.75 * a.armour[j]) * Eco.catchChance(m, s, a.m[j], a.speed[j]) * Math.min(b.limit, a.m[j] * Eco.E_WET * b.uptake[1]);
        if (t / b.total > most) { most = t / b.total; best = g; }
      }
      return { genes: best, prey };
    };
    w.predator = () => {
      const { genes, prey } = w.bestHunter(), i = prey.length ? prey[(rnd() * prey.length) | 0] : -1, x = i < 0 ? rnd() * W : a.x[i], y = i < 0 ? rnd() * H : a.y[i], n0 = w.n; const beast = w.newName(genes).split(' ').slice(1).join(' ').replace(/ \d+$/, '');
      let name = 'Perfect ' + beast; for (let k = 2; w.species.some(s => s.name === name); k++) name = 'Perfect ' + beast + ' ' + k;
      const s = w.release(genes, FEW, x, y, name), n = w.n - n0; if (!n) return { text: 'The world is full', s };
      const text = `${n} of the ${s.name} are here, about ${Math.round(Eco.GENES[0].to(genes[0]))} kg each, made for the prey and the weather here now.` + (Eco.GENES[0].to(genes[0]) < 22 ? ' There is little prey here, so they may not last.' : ' They will eat many animals, and may starve afterwards.'); w.tell(text, x, y); return { text, s };
    };
    // CHOSEN: when disasters come by themselves, each kind has this chance a year. Real rates for so small a patch are far lower.
    const YEARLY = { fire: 0.25, flood: 0.15, tornado: 0.08, quake: 0.08, volcano: 0.02, meteor: 0.02, plague: 0.15, locusts: 0.1 };
    w.extras.push(() => {
      if (w.auto) for (const k in YEARLY) if (rnd() < YEARLY[k] / Eco.YEAR) w.disaster(k, rnd() * rnd());
      for (const g of w.going) { g.left--; if (!g.every || g.left % g.every === 0) RUN[g.kind](g); } if (w.going.length) w.going = w.going.filter(g => g.left > 0);
      if (w.burning.size) spreadFire();
      illness(); hunterComes();
      if (w.marks.length) w.marks = w.marks.filter(m => w.day - m.from <= m.days);
      for (let i = 0; i < N; i++) if (w.lava[i] > 0) { w.lava[i]--; if (w.lava[i] > 60) fell(i, 1, true); const v = grass[i] + shrub[i]; if (v > 0 && w.lava[i] > 60) { soil[i] += v; grass[i] = shrub[i] = 0; } }      // nothing grows on hot rock
    });
  }
  /* Species that suit the average weather: name, genes, share of a normal group. The plant eaters suit it only roughly: every gene is moved by chance, so each Restart gives others, and some do badly.
     The bigger an animal, the fewer the land can feed (Damuth's rule follows from the energy each one needs), so most of them are big. CHOSEN, by trial: the sizes, ROUGH, WARM (typical moves of a gene) and SHARE (of a normal group). */
  const ROUGH = 0.12, WARM = 0.1, SHARE = 0.8;
  function suited(w, rnd = () => 0.5) {
    const c = w.climate, hard = c.temp < 4 || c.rain < 0.8 /* where little grows, one small kind and a small hunter do better */, at = d => Math.max(0, Math.min(1, (c.temp + d + 15) / 45)), make = o => { const g = Eco.PLAIN.slice(); g[16] = c.temp < 4 ? 0.7 : 0.252; g[17] = c.temp < 4 || c.rain < 0.8 ? 0.7 : 0; for (const k in o) g[k] = o[k]; return g; };
    const near = g => g.map((v, k) => k === 3 ? v : k === 7 ? rnd() : Math.max(0, Math.min(1, v + (rnd() + rnd() - 1) * 2.45 * (k === 0 ? 0.04 : k === 4 ? WARM : ROUGH))));
    return [
      [null, near(make({ 0: hard ? 0.3 : 0.5, 4: at(2), 9: 0.7, 6: 0.6 })), SHARE],
      [null, near(make({ 0: 0.7, 1: 0.6, 4: at(-2), 9: 0.7, 13: 0.4 })), SHARE],
      [null, near(make({ 0: 0.9, 4: at(1), 9: 0.7, 15: 0.75 })), SHARE],
      ['Shadow fox', make({ 0: hard ? 0.3 : 0.47, 1: 0.84, 2: 0.69, 3: 0.59, 4: at(0), 5: 0.75, 8: 0.66, 9: 0.7, 7: 0.45, 10: 0.13, 11: 0.38, 12: 0.81 }), 0]
    ];
  }
  Eco.suited = suited;
  root.EcoDisasters = { add, crater, KINDS };
  if (typeof module !== 'undefined') module.exports = root.EcoDisasters;
})(typeof window !== 'undefined' ? window : globalThis);
