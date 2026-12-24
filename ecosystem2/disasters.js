/* Natural disasters, and the buttons that end or restart life. Adds functions to a world made by world.js.
   Matter is only moved, never made or lost: what burns becomes nutrients in the soil, what dies becomes remains.
   MEASURED marks a published law or number, with its source. CHOSEN marks a number picked for this model. */
(function (root) {
  'use strict';
  const Eco = root.Eco || require('./world.js'), A2 = Eco.AREA;

  /* MEASURED: the hole made by a meteor, in meters, for rock (Collins, Melosh and Marcus 2005):
     1.161 (ρi/ρt)^(1/3) L^0.78 v^0.44 g^−0.22 sin^(1/3)θ, times 1.25 for the final crater.
     CHOSEN: an iron meteor of 7,800 kg/m³ into rock of 2,500 kg/m³ at 45°, still moving at 12 km/s. The law is meant for larger craters than most here. */
  const crater = L => 1.25 * 1.161 * Math.cbrt(7800 / 2500) * Math.pow(L, 0.78) * Math.pow(12000, 0.44) * Math.pow(9.81, -0.22) * Math.cbrt(Math.SQRT1_2);

  const KINDS = {        // name, whether it has a place, what the size slider means
    fire: ['Wildfire', true], flood: ['Flood', true], tornado: ['Tornado', true], quake: ['Earthquake', false], volcano: ['Volcano', true], meteor: ['Meteor', true],
    winter: ['Asteroid winter', false], plague: ['Plague', true], locusts: ['Locusts', true]
  };

  function add(w) {
    const { W, H, N, rnd, a, grass, shrub, litter, flesh, fungi, soil, water, snow, height } = w, out = (x, y) => x < 0 || y < 0 || x >= W || y >= H;
    w.news = []; w.marks = []; w.burning = new Set(); w.lava = new Float64Array(N); w.auto = false; w.sickNow = 0;
    const tell = w.tell = (text, x, y) => { w.news.push({ day: w.day, text, x, y }); if (w.news.length > 200) w.news.shift(); };
    const strike = (x, y, R, why, chance, houses = 1) => {      // some of the animals, people and houses within R cells
      let n = 0; w.near(x, y, R, (i, d) => { if (rnd() < chance(d / R, i)) { w.kill(i, why); n++; } });
      if (w.people) n += w.people.strike(x, y, R, why, chance, houses);
      return n;
    };

    // CHOSEN: how a fire spreads, how much it eats and whom it catches. Wet ground, water and snow stop it, as they do real fires.
    const fuel = i => (grass[i] + shrub[i] + litter[i]) / A2, dryness = i => snow[i] > 1 || water[i] > Eco.BUCKET + 5 ? 0 : Math.max(0, 1 - water[i] / (0.85 * Eco.BUCKET));
    const burn = i => {
      const g = 0.85 * grass[i], s = 0.5 * shrub[i], l = 0.7 * litter[i], f = 0.3 * flesh[i];
      grass[i] -= g; shrub[i] -= s; litter[i] -= l; flesh[i] -= f; soil[i] += g + s + l + f;
    };
    const AROUND = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 0.5], [1, -1, 0.5], [-1, 1, 0.5], [-1, -1, 0.5]];       // the same on all sides, so only wind (from the west) gives a fire a direction. CHOSEN: corners catch half as easily
    let fireDead = 0, fireDays = 0;
    function spreadFire() {
      const wind = Math.min(1, (w.now ? w.now.wind : 15) / 80), rain = w.now ? w.now.rain : 0; fireDays++;
      for (let k = 0; k < 6 && w.burning.size; k++) {
        const next = new Set();
        for (const i of w.burning) {
          const x = i % W, y = (i / W) | 0; burn(i); if (w.people && w.people.field[i]) w.people.spoil(x + 0.5, y + 0.5, 0.5, 0.8);
          if (w.people) fireDead += w.people.strike(x + 0.5, y + 0.5, 1, 'fire', () => 0.02, 0.25);
          for (const [dx, dy, near] of AROUND) {
            if (out(x + dx, y + dy)) continue; const j = (y + dy) * W + x + dx; if (w.burning.has(j) || fuel(j) < 0.08) continue;
            const p = (0.12 + 0.75 * dryness(j)) * Math.min(1, fuel(j) / 0.3) * near * (1 + wind * dx) * (rain > 8 ? 0.35 : 1) * (dryness(j) > 0 ? 1 : 0);
            if (rnd() < p) next.add(j);
          }
        }
        for (let n = 0; n < w.n; n++) if (!a.dead[n] && next.has(w.cellOf(a.x[n], a.y[n])) && rnd() < 0.12) { w.kill(n, 'fire'); fireDead++; }     // most get away
        w.burning = next;
      }
      if (!w.burning.size) { tell(`The fire is out after ${fireDays} day${fireDays > 1 ? 's' : ''}. It killed ${fireDead}.`); fireDead = fireDays = 0; }
    }
    const light = (x, y, r) => { w.cellsNear(x, y, r, i => { if (fuel(i) > 0.04 && snow[i] < 1 && water[i] < Eco.BUCKET + 5) w.burning.add(i); }); };

    // CHOSEN: each day a sick animal can pass the illness to each of its own kind nearby. The scheme is Kermack and McKendrick's (1927): can catch it, has it, had it.
    const ILL = 12, CATCH = 0.12, DIES = 0.45, NEAR = 3;
    function illness() {
      const S = []; for (let i = 0; i < w.n; i++) if (a.sick[i] > 0 && !a.dead[i]) S.push(i);
      w.sickNow = S.length;
      for (const i of S) {
        w.near(a.x[i], a.y[i], NEAR, j => { if (a.sick[j] === 0 && a.sp[j] === a.sp[i] && rnd() < CATCH) a.sick[j] = ILL; });
        if (--a.sick[i] === 0) { if (rnd() < DIES) w.kill(i, 'plague'); else a.sick[i] = -1; }     // the survivors cannot catch it again
      }
      if (S.length && !w.a.sick.subarray(0, w.n).some(v => v > 0)) tell('The plague is over.');
    }

    /* Start a disaster. size runs from 0 to 1. x and y may be left out for a random place. */
    w.disaster = (kind, size = 0.5, x, y) => {
      const u = Math.max(0, Math.min(1, size)), here = x !== undefined; if (!here) { x = rnd() * W; y = rnd() * H; }
      const mark = (R, days) => w.marks.push({ kind, x, y, R, from: w.day, days });
      let dead = 0; const homes0 = w.people ? w.people.wrecked : 0, folk0 = w.people ? w.people.list.length : 0;
      if (kind === 'fire') {
        if (!here) for (let k = 0; k < 40 && dryness(w.cellOf(x, y)) * fuel(w.cellOf(x, y)) <= 0.01; k++) { x = rnd() * W; y = rnd() * H; }
        light(x, y, 1 + 3 * u); if (w.people && (w.now ? w.now.rain : 0) < 8) dead = w.people.strike(x, y, 3 + 4 * u, 'fire', () => 0, 0.35 + 0.6 * u);      // CHOSEN: thatch and hides burn, even on damp ground
        tell(w.burning.size || w.people && w.people.wrecked > homes0 ? 'A fire has started.' : 'It is too wet or bare for a fire to catch. A drought or heat wave dries the land.', x, y); if (w.burning.size) mark(2, 1);
      } else if (kind === 'flood') {
        const R = 14 + 30 * u, top = 0.03 + 0.12 * u, base = height[w.cellOf(x, y)];
        w.cellsNear(x, y, R, i => { if (height[i] < base + top * 0.5) { const add = Math.max(0, Eco.BUCKET + Eco.POND_MAX - water[i]); water[i] += add; w.waterIn += add; } });
        dead = strike(x, y, R, 'flood', (d, i) => { const c = i === null ? 0 : w.cellOf(a.x[i], a.y[i]); return i === null ? 0.02 + 0.06 * u : water[c] > Eco.BUCKET + 200 ? 0.35 / (1 + a.m[i] / 40) : 0; }, 0.3 + 0.65 * u);
        if (w.people) w.people.spoil(x, y, R, 0.4 + 0.5 * u);
        if (w.people) for (const c of w.people.camps) for (const f of c.fields) if (water[f] > Eco.BUCKET + 100) { const g = 0.9 * Math.max(0, grass[f] - Eco.STUB); grass[f] -= g; litter[f] += g; }       // a flood spoils the crop
        tell(`A flood has covered the low ground. ${dead} drowned.`, x, y); mark(R, 3);
      } else if (kind === 'tornado') {
        const R = 2 + 4 * u; let dir = rnd() * 2 * Math.PI; const path = [];
        for (let k = 0; k < 30 + 60 * u; k++) {
          path.push([x, y]); dead += strike(x, y, R, 'tornado', () => 0.03, 0.2 + 0.3 * u);
          w.cellsNear(x, y, R, i => { const s = 0.35 * shrub[i], g = 0.1 * grass[i]; shrub[i] -= s; grass[i] -= g; litter[i] += s + g; });
          dir += 0.25 * rnd.normal(); x += Math.cos(dir) * 1.5; y += Math.sin(dir) * 1.5; if (out(x, y)) { x = w.foldX(x); y = w.foldY(y); break; }      // it leaves the map
        }
        w.marks.push({ kind, path, R, from: w.day, days: 3 }); tell(`A tornado crossed the land. It killed ${dead}.`, x, y);
      } else if (kind === 'quake') {
        for (let i = 0; i < N; i++) { const s = 0.3 * u * shrub[i]; shrub[i] -= s; litter[i] += s; }
        for (let i = 0; i < w.n; i++) if (!a.dead[i] && rnd() < 0.02 * u) { w.kill(i, 'quake'); dead++; }        // in the open there is little to fall on you
        if (w.people) dead += w.people.strike(W / 2, H / 2, W, 'quake', () => 0, 0.15 + 0.8 * u);
        w.marks.push({ kind, from: w.day, days: 2 }); tell(`An earthquake shook the land and killed ${dead}. Most of the danger is to people in houses.`);
      } else if (kind === 'volcano') {
        const R = 5 + 12 * u, ash = R * 2.6;
        dead = strike(x, y, R, 'volcano', () => 1) + strike(x, y, ash, 'volcano', d => 0.35 * (1 - d), 0.3);
        w.cellsNear(x, y, ash, (i, d) => {
          const lava = d <= R * (0.75 + 0.25 * rnd());
          for (const p of [grass, shrub]) { const v = (lava ? 1 : 0.6 * (1 - d / ash)) * p[i]; p[i] -= v; if (lava) soil[i] += v; else litter[i] += v; }
          if (lava) { const v = litter[i] + flesh[i]; litter[i] = flesh[i] = 0; soil[i] += v; w.lava[i] = 120 + 240 * rnd(); height[i] += 0.04 * (1 - d / (R * 1.1)); }
        });
        w.reliefChanged = true; w.heights();
        // MEASURED: Pinatubo (1991) cooled the ground by about 0.5 °C, and its haze faded by about 63% in a year (Parker and others 1996; Robock 2000).
        // SIMPLIFIED: it is coldest at once here. Really the cooling peaks about a year after the eruption and lasts 2 to 3 years (Robock 2000).
        // CHOSEN: a bigger size cools up to six times as much, and dims the sun by 4% for each 0.5 °C.
        if (w.people) w.people.spoil(x, y, ash, 0.8);
        const cool = 0.5 + 2.5 * u; w.chill += cool; w.haze += 0.08 * cool;
        tell(`A volcano has erupted and killed ${dead}. Its haze cools the land by ${cool.toFixed(1)} °C at first.`, x, y); mark(ash, 25);
      } else if (kind === 'meteor') {
        const L = 0.5 * Math.pow(12, u), D = crater(L), R = D / 2 / Eco.CELL, blast = R * 2.5;       // 0.5 to 6 m across
        dead = strike(x, y, R, 'meteor', () => 1) + strike(x, y, blast, 'meteor', d => 0.8 * (1 - d), 0.8);
        w.cellsNear(x, y, R, (i, d) => {       // dug out and mixed into the ground. CHOSEN: a hole up to 12 m deep
          soil[i] += grass[i] + shrub[i] + litter[i] + flesh[i] + 0.95 * fungi[i]; grass[i] = shrub[i] = litter[i] = flesh[i] = 0; fungi[i] *= 0.05;
          height[i] = Math.max(0, height[i] - 0.012 * (1 - (d / R) * (d / R)));
        });
        w.reliefChanged = true; w.heights();
        w.cellsNear(x, y, blast, (i, d) => { if (d > R && rnd() < 0.5 * (1 - d / blast) && fuel(i) > 0.05 && snow[i] < 1) w.burning.add(i); });
        tell(`A meteor ${L.toFixed(1)} m across made a crater ${Math.round(D)} m wide and killed ${dead}.`, x, y); mark(blast, 4);
      } else if (kind === 'winter') {
        /* MEASURED: in a climate model of the soot after the dinosaur-killing asteroid, land cooled by up to 28 °C and
           plants could not grow for over a year (Bardeen and others 2017). CHOSEN: the size sets the share of that. At full size
           the sky lets under 1% of the light through for 14 months, and soot and cold both fade like volcanic haze. */
        w.chill = Math.max(w.chill, 28 * u); w.haze = Math.max(w.haze, 15 * u);
        w.marks.push({ kind, from: w.day, days: 3 }); tell('An asteroid has hit somewhere far away. Soot hides the sun.');
      } else if (kind === 'plague') {
        let sp = -1, bd = 1e9; const alive = w.species.filter(s => s.n > 0);
        if (here) for (let i = 0; i < w.n; i++) { const d = Math.hypot(w.apart(x, a.x[i], W), w.apart(y, a.y[i], H)); if (!a.dead[i] && d < bd) { bd = d; sp = a.sp[i]; } }
        else if (alive.length) sp = alive.reduce((p, s) => s.n > p.n ? s : p).id;
        let got = 0; const want = Math.ceil(3 + 12 * u);
        const crowd = []; for (let i = 0; i < w.n; i++) if (a.sp[i] === sp && a.sick[i] === 0) crowd.push(i);
        crowd.sort((i, j) => Math.hypot(w.apart(x, a.x[i], W), w.apart(y, a.y[i], H)) - Math.hypot(w.apart(x, a.x[j], W), w.apart(y, a.y[j], H)));
        for (const i of crowd.slice(0, want)) { a.sick[i] = ILL; got++; }
        const ill = w.people ? (here && w.people.infectNear(x, y, u)) || w.people.infect(u) : 0;
        tell(got || ill ? `A plague has broken out among ${[got ? w.species[sp].name : '', ill ? 'the people' : ''].filter(Boolean).join(' and ')}.` : 'There is nobody to fall ill.', got ? a.x[crowd[0]] : undefined, got ? a.y[crowd[0]] : undefined);
      } else if (kind === 'locusts') {
        const R = 5 + 9 * u, dir = rnd() * 2 * Math.PI, path = [];
        for (let k = 0; k < 40 + 60 * u; k++) { path.push([x, y]); if (w.people) w.people.spoil(x, y, R, 0.15 + 0.15 * u); w.cellsNear(x, y, R, i => { const g = 0.12 * Math.max(0, grass[i] - Eco.STUB), s = 0.03 * shrub[i]; grass[i] -= g; shrub[i] -= s; litter[i] += g + s; }); x += 2 * Math.cos(dir); y += 2 * Math.sin(dir); if (out(x, y)) { x = w.foldX(x); y = w.foldY(y); break; } }
        w.marks.push({ kind, path, R, from: w.day, days: 5 }); tell('Locusts have eaten a path through the plants.', x, y);
      }
      if (w.people) { const homes = w.people.wrecked - homes0, lost = folk0 - w.people.list.filter(p => !p.dead).length; if (homes || lost) w.news[w.news.length - 1].text += ` ${homes ? `${homes} home${homes > 1 ? 's' : ''} wrecked` : 'No homes wrecked'}, ${lost} ${lost === 1 ? 'person' : 'people'} killed.`; }
      return dead;
    };
    // Weather for some days. Kinds are in Eco.SKY.
    w.callWeather = (kind, days) => { w.events = w.events.filter(e => e.kind !== kind); w.events.push({ kind, days }); };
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
      if (w.burning.size) spreadFire();
      illness(); hunterComes();
      if (w.marks.length) w.marks = w.marks.filter(m => w.day - m.from <= m.days);
      for (let i = 0; i < N; i++) if (w.lava[i] > 0) { w.lava[i]--; const v = grass[i] + shrub[i]; if (v > 0 && w.lava[i] > 60) { soil[i] += v; grass[i] = shrub[i] = 0; } }      // nothing grows on hot rock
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
