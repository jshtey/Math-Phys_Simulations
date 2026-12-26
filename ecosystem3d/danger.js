/* What kills, and how surely: wind, blast, heat, shaking, water, ash, ice, lightning, cold and heat waves. Used by the disasters and by the weather that you call up.
   LAW marks physics, MEASURED a published number or curve with its source, CHOSEN a number picked for this model.
   The curves for people come mostly from Rumpf, Lewis and Atkinson, "Population vulnerability models for asteroid impact risk assessment" (2017, arXiv 1702.05798), who built them from tornado, earthquake and burn records.
   SIMPLIFIED: animals get the same curves as people in the open, changed only for their size, fur and age. */
(function (root) {
  'use strict';
  const Eco = root.Eco || require('./world.js');
  const clamp = v => Math.max(0, Math.min(1, v)), line = (pts, v) => { if (v <= pts[0][0]) return pts[0][1]; for (let k = 1; k < pts.length; k++) if (v <= pts[k][0]) { const [a, p] = pts[k - 1], [b, q] = pts[k]; return p + (q - p) * (v - a) / (b - a); } return pts[pts.length - 1][1]; };
  const either = (...p) => 1 - p.reduce((t, v) => t * (1 - clamp(v)), 1);

  /* WIND, in m/s gusts. MEASURED: the middle of each tornado class EF0 to EF5, and the share of people in the open and in ordinary homes who die in it (Rumpf and others 2017). CHOSEN: the last point of each, above EF5. */
  const OUT = [[29, 0], [33.5, 0.0005], [43.5, 0.005], [54.5, 0.04], [67, 0.24], [81.5, 0.36], [89, 0.475], [135, 0.85]], IN = [[38, 0], [43.5, 0.0005], [54.5, 0.005], [67, 0.06], [81.5, 0.12], [89, 0.2], [135, 0.35]];
  const windOut = v => line(OUT, v), windIn = v => line(IN, v);
  // The push of the wind goes with the area and v², the weight with the mass. So a smaller body is moved by a slower wind: v ~ m^(1/6). LAW (scaling), 70 kg as the measure.
  const windFor = (v, m) => v * Math.pow(70 / m, 1 / 6);

  /* BLAST. MEASURED: peak pressure in Pa at r meters from E joules on the ground (Collins, Melosh and Marcus 2005), and the wind behind it (the same). The share who die of the pressure is from Rumpf. */
  const kt = E => E / 4.184e12, blast = (r, E) => { const q = r / Math.cbrt(kt(E)); return 75000 * 290 / (4 * q) * (1 + 3 * Math.pow(290 / q, 1.3)); };
  const blastWind = p => 5 * p / (7 * 101325) * 340 / Math.sqrt(1 + 6 * p / (7 * 101325)), blastKills = p => p < 1e5 ? 0 : 1 / (1 + Math.exp(-2.424e-5 * (p - 4.404e5)));

  /* HEAT of a fireball. MEASURED: 0.3% of the energy leaves as heat rays from a fireball 0.002 E^(1/3) m in radius at 3,000 K; dry grass catches fire at 0.38 MJ/m² and skin burns through at 0.42 for a 1 megaton blast, and these limits go with the energy to the power 1/6 (Collins and others 2005, after Glasstone and Dolan 1977).
     The share who die of burns is from Rumpf. LAW: how hot the ground gets for a moment, 2φ/(e√(πt)) for a thick solid. CHOSEN: e = 1,000 J/(m² K √s), as for dry soil. */
  const ball = E => 0.002 * Math.cbrt(E), rays = (r, E) => 0.003 * E / (2 * Math.PI * Math.max(r, ball(E)) ** 2), less = E => Math.pow(kt(E) / 1000, 1 / 6), burnKills = (q, E) => { const x = q / less(E); return x < 1.3e5 ? 0 : 1 / (1 + Math.exp(-5.623e-6 * (x - 7.316e5))); };
  const flash = E => 0.003 * E / (2 * Math.PI * ball(E) ** 2 * 5.67e-8 * 3000 ** 4), ground = (r, E, T) => r <= ball(E) ? 2727 : Math.min(2727, T + 2 * rays(r, E) / (1000 * Math.sqrt(Math.PI * flash(E))));

  /* SHAKING. MEASURED: how strong a quake is felt close by, on the Mercalli scale, against its magnitude (Collins and others 2005, as a line by Rumpf), and the percent of people who die at each step, from Chinese earthquakes (Wu, Jin and Pan 2015, in Rumpf). */
  const felt = M => 1.4199 * M - 1.3787, quakeKills = i => i < 5 ? 0 : Math.min(1, 0.01 / (0.01 + 2.691e6 * Math.pow(0.17, i)));
  /* WATER, m deep. MEASURED: in New Orleans in 2005 the share who died levelled off at 34% above about 4 m (Boyd and others 2005), and it was about 1% of everybody in the flooded area, after warnings (Jonkman and others 2009). CHOSEN: the shape below 4 m, and that very fast water kills up to 34% more. */
  const waterKills = (h, fast = 0) => h < 0.3 ? 0 : (0.34 + 0.34 * fast) / (1 + Math.exp(-2.6 * (h - 2.4)));
  /* ASH on a roof, kPa. MEASURED: 10 cm of wet ash weighs 1 to 2 kPa (US Geological Survey), so 1.5 here; the share of roofs of middling strength that fall, and that 1 in 10 people under a fallen roof die (Pomonis and others 1999, in Rumpf). */
  const roofFalls = p => p < 0.3 ? 0 : Math.pow(1 + Math.exp(-1.37 * (p - 3.14)), -4.6), CRUSHED = 0.1;
  /* HAIL, stones of d cm. LAW: a ball falls so fast that drag balances its weight. MEASURED: a 5 kg object at 7 m/s, so 123 J, breaks nearly every skull (Glasstone and Dolan 1977). The heaviest known stone weighed 1.02 kg (WMO).
     CHOSEN: drag 0.5, a head of 0.03 m² on a 70 kg body, and that a bigger or smaller animal's head and strength go with its size. Returns the chance of a deadly hit when `kg` of ice falls on each m². */
  const stone = d => { const r = d / 200, m = 917 * 4 / 3 * Math.PI * r ** 3, v = Math.sqrt(8 / 3 * 917 / 1.2 * 9.81 * r / 0.5); return { m, v, J: 0.5 * m * v * v }; };
  const hailKills = (d, kg, m = 70) => { if (d < 1) return 0; const s = stone(d), need = 123 * m / 70; return (1 - Math.exp(-kg / s.m * 0.03 * Math.pow(m / 70, 2 / 3))) / (1 + Math.pow(need / s.J, 4)); };
  /* LIGHTNING. MEASURED: one storm killed 323 reindeer that stood close together (Norway, 2016), because the current runs through the ground. CHOSEN: it reaches 15 m, and kills half the animals and 1 in 10 people there. */
  const BOLT = 3, BOLT_ANIMAL = 0.5, BOLT_PERSON = 0.1;
  // COLD AIR AND WIND feel colder than the air is. MEASURED: the wind chill formula of the United States and Canada (2001), T in °C, wind in km/h.
  const chill = (T, v) => T > 10 || v < 5 ? T : 13.12 + 0.6215 * T - 11.37 * Math.pow(v, 0.16) + 0.3965 * T * Math.pow(v, 0.16);
  /* CHOSEN: the share that freezes or overheats in a day. It starts when a body burns 1.6 times (cold) or 1.2 times (heat) its resting energy only to keep its temperature. So genes for the right climate, a wide comfort range and thick fur save lives. */
  const freeze = (f, used = 1) => Math.min(0.5, 0.4 * Math.max(0, f - Math.max(1.6, used)) ** 1.5), swelter = (f, used = 1) => Math.min(0.5, 1.3 * Math.max(0, f - Math.max(1.2, used)) ** 2);        // used: the strain it lives with anyway

  /* What each age has against all this. The last 8 lie after today and are MADE UP. CHOSEN: every number, except that a warning makes tornado deaths about three times fewer (Simmons and Sutter 2005, in Rumpf), that 13% of a day is spent outdoors now (the same),
     and that burns kill half as many when they are treated (Rumpf, after the American Burn Association).
     wind: m/s at which half the homes fall. An ordinary home of the tables is 62. shake: steps on the Mercalli scale that a home is better (+) or worse (−) than those in the tables. Light tents and timber fall softly, stone does not. roof: how much ash it holds, against a middling one.
     burn: how easily homes burn. deep: m of water that wrecks a home. warn: 0 to 1, how well people are warned. help: 0 to 1, how good the care is. out: share of the time outdoors when nobody is warned. */
  const T = {
    wind: [50, 28, 38, 48, 38, 38, 40, 50, 40, 45, 50, 52, 54, 55, 57, 60, 66, 70, 74, 80, 90, 105, 130, 150, 170, 190, 220], shake: [0.5, 5, 2, -0.5, 1.5, 1.5, 1.5, -0.3, 1.5, 0, 0, 0, 0, 0, 0.2, 0.5, 1, 1.5, 2.2, 2.6, 3, 3.4, 3.8, 4.2, 4.8, 5.4, 6], roof: [8, 0.5, 0.7, 0.9, 0.7, 0.7, 0.7, 1, 0.7, 0.9, 1, 1, 1, 1.1, 1.2, 1.3, 1.6, 1.8, 2, 2.4, 3, 4, 8, 10, 12, 16, 20],
    burn: [0.15, 0.9, 0.9, 0.6, 0.9, 0.9, 0.9, 0.6, 0.9, 0.85, 0.75, 0.6, 0.5, 0.4, 0.35, 0.25, 0.15, 0.12, 0.08, 0.06, 0.05, 0.04, 0.02, 0.02, 0.01, 0.01, 0.005], deep: [3, 0.5, 1, 1.5, 1, 1, 1, 2, 1.2, 1.5, 2, 2.2, 2.4, 2.6, 2.8, 3, 3.6, 4, 4.5, 5, 5.5, 6.5, 9, 10, 12, 14, 18],
    warn: [0, 0, 0, 0, 0, 0, 0, 0.05, 0.05, 0.05, 0.05, 0.1, 0.1, 0.2, 0.3, 0.4, 0.7, 0.85, 1, 1, 1, 1, 1, 1, 1, 1, 1], help: [0, 0, 0, 0, 0, 0, 0.05, 0.1, 0.05, 0.05, 0.1, 0.15, 0.2, 0.25, 0.45, 0.6, 0.85, 0.95, 1, 1, 1, 1, 1, 1, 1, 1, 1], out: [0.6, 0.6, 0.55, 0.5, 0.5, 0.5, 0.5, 0.45, 0.5, 0.45, 0.42, 0.4, 0.35, 0.33, 0.3, 0.25, 0.2, 0.15, 0.13, 0.12, 0.11, 0.1, 0.08, 0.07, 0.06, 0.05, 0.05]
  };
  const HOMES = T.wind.map((_, k) => { const o = { age: k }; for (const q in T) o[q] = T[q][k]; return o; });
  const homeOf = level => HOMES[Math.max(0, Math.min(HOMES.length - 1, Math.floor(level)))];
  // How much of the danger is left after a warning. CHOSEN: worth is 1 for a storm, 4 for a flood or volcano, where people can leave, and near 0 for a quake or a meteor.
  const warned = (h, worth) => 1 / (1 + 2 * h.warn * worth), outside = (h, worth) => h.out * (1 - 0.8 * h.warn * Math.min(1, worth)), saved = h => 1 - 0.3 * h.help;
  const falls = (v, hold, soft = 5) => 1 / (1 + Math.exp((hold - v) / soft));

  /* The rules for each danger. s says how bad it is at one place. fall: chance that a home there falls. open: chance to die outdoors. home: chance to die indoors, down says whether the home fell. */
  const LAWS = {
    wind: { worth: 1, fall: (h, s) => s.v < 20 ? 0 : falls(s.v, h.wind), open: (h, s) => windOut(s.v), home: (h, s) => Math.min(windOut(s.v), windIn(s.v * 62 / h.wind)) },
    quake: { worth: 0.03, fall: (h, s) => Math.min(0.97, 10 * quakeKills(s.i - h.shake)), open: (h, s) => 0.02 * quakeKills(s.i), home: (h, s, down) => (down ? 1.4 : 0.1) * quakeKills(s.i - h.shake) },
    flood: { worth: 4, fall: (h, s) => s.h < 0.3 ? 0 : falls(s.h * (1 + 0.5 * s.fast), h.deep, 0.5), open: (h, s) => waterKills(s.h, s.fast), home: (h, s, down) => waterKills(s.h, s.fast) * (down ? 1 : 0.5) },
    volcano: { worth: 4, fall: (h, s) => s.hot ? 1 : roofFalls(s.p / h.roof), open: (h, s) => s.hot ? 1 : s.gas, home: (h, s, down) => s.hot ? 1 : either(down ? CRUSHED * 1.5 : 0, 0.5 * s.gas) },
    meteor: { worth: 0, fall: (h, s) => s.hot ? 1 : falls(blastWind(s.p), h.wind), open: (h, s) => s.hot ? 1 : either(blastKills(s.p), windOut(blastWind(s.p)), burnKills(s.q, s.E) * (1 - 0.5 * h.help)), home: (h, s, down) => s.hot ? 1 : either(blastKills(s.p), Math.min(windOut(blastWind(s.p)), windIn(blastWind(s.p) * 62 / h.wind)), burnKills(s.q, s.E) * (1 - 0.5 * h.help) * (down ? 0.6 : 0.33)) },
    hail: { worth: 1, fall: (h, s) => s.d < 6 ? 0 : 0.012 * s.d / Math.max(0.5, h.roof), open: (h, s) => hailKills(s.d, s.kg), home: (h, s) => hailKills(s.d, s.kg) * 0.15 / (1 + 4 * h.roof) }
  };
  // An animal has no home. Half of those under 10 kg are in a hole in the ground. CHOSEN. The young are hit 1.5 times as hard. CHOSEN
  const hide = m => m < 10 ? 0.5 : 1;
  const BEASTS = {
    wind: (s, m) => hide(m) * windOut(windFor(s.v, m)), quake: (s, m) => 0.02 * quakeKills(s.i) + s.slide, flood: (s, m) => waterKills(s.h * Math.pow(70 / m, 1 / 3), s.fast), volcano: s => s.hot ? 1 : s.gas,
    meteor: (s, m) => s.hot ? 1 : either(blastKills(s.p), hide(m) * windOut(windFor(blastWind(s.p), m)), hide(m) * burnKills(s.q, s.E)), hail: (s, m) => hide(m) * hailKills(s.d, s.kg, m)
  };

  function add(w) {
    const { W, H, N, rnd, a, height } = w;
    w.scorch = new Float64Array(N); w.ash = new Float64Array(N); w.bolts = []; w.hottest = 0;        // for the picture: burned ground, m of ash, where lightning struck today, and the hottest it got
    // Animals that shelter under trees die of wind, hail, cold and heat only 0.6 times as often. CHOSEN
    const cover = i => w.cave[w.cellOf(a.x[i], a.y[i])] ? 0 : w.ways && a.act[i] === 18 && w.canopy[w.cellOf(a.x[i], a.y[i])] >= 0.5 ? 0.6 : 1;
    /* One danger hits everything. at(x, y) says how bad it is there, or null. why is the cause that is written down. part makes it milder, for the later days of a long storm. */
    w.hit = (law, why, at, part = 1) => {
      let n = 0; const B = BEASTS[law], roof = law === 'wind' || law === 'hail';
      for (let i = 0; i < w.n; i++) if (!a.dead[i]) { const s = at(a.x[i], a.y[i]); if (!s) continue; const p = part * (roof ? cover(i) : 1) * B(s, a.m[i]) * (a.lean[i] < 0.5 * a.adult[i] ? 1.5 : 1); if (p > 0 && rnd() < p) { w.kill(i, why); n++; } else if (p > 0 && w.ways && rnd() < Math.min(0.5, 2 * p)) w.wound(i, 0.2 + 0.5 * rnd()); }        // CHOSEN: about as many are wounded as die, or up to twice as many
      return n + (w.people && w.people.camps.length ? w.people.face(LAWS[law], why, at, part) : 0);
    };

    /* The weather that you call up. Each day it is there it can kill by the wind, lightning, hail, cold, heat, thirst and high water that it really has. CHOSEN: after the first day the living have found cover, so wind and hail do a third as much. */
    let low = 0; const lowest = () => { const h = Array.from(height).sort((p, q) => p - q); low = h[(N * 0.02) | 0]; return h[(N * 0.35) | 0]; };
    w.extras.push(() => {
      w.bolts.length = 0; for (let i = 0; i < N; i++) { if (w.scorch[i]) w.scorch[i] = w.scorch[i] < 0.01 ? 0 : w.scorch[i] * 0.985; if (w.ash[i]) w.ash[i] = w.ash[i] < 0.0005 ? 0 : w.ash[i] * 0.99; }
      let cold = false;
      for (const e of w.sky3) {        // what each called-up weather is like today, from world.js
        const near = e.R ? (x, y) => Math.hypot(x - e.x, y - e.y) <= e.R : () => true, part = e.age > 1 ? 0.33 : 1, v = e.wind / 3.6; let dead = 0;
        if (v > 25) { dead += w.hit('wind', 'storm', (x, y) => near(x, y) ? { v } : null, part); if (v > 35) for (let i = 0; i < N; i++) if (near(i % W, (i / W) | 0)) { const s = 0.004 * (v - 35) * part * w.shrub[i]; w.shrub[i] -= s; w.litter[i] += s; if (w.tree[i] > 0) { const t = Math.min(0.5, 0.004 * (v - 35) * part) * w.tree[i]; w.tree[i] -= t; w.litter[i] += t; } } }
        if (e.hail >= 1) { dead += w.hit('hail', 'hail', (x, y) => near(x, y) ? { d: e.hail, kg: 2 + 16 * e.s } : null, part); if (e.hail > 2) { const g = Math.min(0.5, 0.05 * e.hail) * part; for (let i = 0; i < N; i++) if (near(i % W, (i / W) | 0)) { const q = g * Math.max(0, w.grass[i] - Eco.STUB); w.grass[i] -= q; w.litter[i] += q; } if (w.people) w.people.spoil(e.R ? e.x : W / 2, e.R ? e.y : H / 2, e.R || W, g); } }
        if (e.bolts > 0) {
          const area = (e.R ? Math.min(N, Math.PI * e.R * e.R) : N) * Eco.AREA / 1e6, mean = e.bolts * area; let k = Math.floor(mean) + (rnd() < mean % 1 ? 1 : 0);
          for (; k > 0; k--) {
            let x, y; if (e.R) { const r = e.R * Math.sqrt(rnd()), t = 2 * Math.PI * rnd(); x = e.x + r * Math.cos(t); y = e.y + r * Math.sin(t); if (x < 0 || y < 0 || x >= W || y >= H) continue; } else { x = rnd() * W; y = rnd() * H; }
            w.bolts.push([x, y]); w.near(x, y, BOLT, i => { if (w.cave[w.cellOf(a.x[i], a.y[i])]) return; if (rnd() < BOLT_ANIMAL * hide(a.m[i])) { w.kill(i, 'lightning'); dead++; } else if (w.ways) w.wound(i, 0.4); });
            if (w.people) dead += w.people.strike(x, y, BOLT, 'lightning', () => 0, c => 0.1 * homeOf(c.level).burn, h => BOLT_PERSON * outside(h, 1) * (1 - 0.5 * h.help));
            if (w.light && rnd() < 0.15) w.light(x, y, 1);        // it can start a fire where the land is dry
          }
        }
        if (e.kind === 'drought' && e.s > 0.25) { const p = 0.02 * (e.s - 0.25) * Math.min(1, e.age / 20), dry = Math.min(0.5, 0.06 * (e.s - 0.25)); for (let i = 0; i < N; i++) if (near(i % W, (i / W) | 0)) { const q = dry * Math.max(0, w.grass[i] - Eco.STUB); w.grass[i] -= q; w.litter[i] += q; } for (let i = 0; i < w.n; i++) if (!w.thirst && !a.dead[i] && near(a.x[i], a.y[i]) && w.water[w.cellOf(a.x[i], a.y[i])] < Eco.BUCKET * 0.4 && rnd() < p) { w.kill(i, 'thirst'); dead++; } }        // CHOSEN and simple. With thirst on, animals look for water by themselves and this is not used
        if (e.rain > 60) {        // CHOSEN: the lowest third of the land gathers the rain, 2 cm of water deep for each mm above 60 in a day
          const band = lowest() - low, deep = (e.rain - 60) * 0.02, fast = clamp(e.rain / 400); dead += w.hit('flood', 'flood', (x, y) => { const h = deep * (1 - (height[w.cellOf(x, y)] - low) / band); return h > 0.3 && near(x, y) ? { h, fast } : null; }, part);
        }
        if (e.kind === 'cold' || e.kind === 'blizzard' || e.kind === 'snow' || e.kind === 'heat' || e.kind === 'drought' || Math.abs(e.temp || 0) > 5) cold = true; e.dead = (e.dead || 0) + dead; w.toll = (w.toll || 0) + dead;
      }
      if (cold) {        // frost and heat, by what each body must do to keep its warmth
        const inside = (x, y) => w.sky3.find(e => !e.R || Math.hypot(x - e.x, y - e.y) <= e.R); let dead = 0;
        for (let i = 0; i < w.n; i++) {
          if (a.dead[i]) continue; const e = inside(a.x[i], a.y[i]); if (!e) continue; const T0 = w.tempAt(w.cellOf(a.x[i], a.y[i])), T = chill(T0, e.wind), lo = T < a.best[i], f = Eco.heatFactor(T, a.best[i], a.half[i], a.loss[i]), young = a.lean[i] < 0.5 * a.adult[i];
          const size = f => 1 + (f - 1) * (lo ? Math.pow(30 / a.m[i], 0.12) : Math.pow(a.m[i] / 30, 0.08)), Tu = T0 - w.T + w.usual - (w.dT ? w.dT[w.cellOf(a.x[i], a.y[i])] : 0), f0 = lo === (Tu < a.best[i]) ? Eco.heatFactor(Tu, a.best[i], a.half[i], a.loss[i]) : 1, p = (lo ? freeze : swelter)(size(f), size(f0));        // only what this weather adds to the usual strain. So an animal in the wrong climate is not killed twice
          if (p > 0 && rnd() < p * (young ? 1.5 : 1) * hide(a.m[i]) * cover(i)) { w.kill(i, lo ? 'cold' : 'heat'); dead++; }
        }
        if (w.people) dead += w.people.weatherKills(inside, (f, lo) => lo ? freeze(f) : swelter(f)); w.toll = (w.toll || 0) + dead;
      }
      if (w.toll && !w.sky3.length) { w.tell(`The weather has calmed down. It killed ${w.toll}.`); } if (!w.sky3.length) w.toll = 0;
    });
  }
  root.EcoDanger = { add, LAWS, BEASTS, HOMES, homeOf, windOut, windIn, windFor, blast, blastWind, blastKills, kt, ball, rays, less, burnKills, flash, ground, felt, quakeKills, waterKills, roofFalls, hailKills, stone, chill, freeze, swelter, warned, outside, saved, either, clamp };
  if (typeof module !== 'undefined') module.exports = root.EcoDanger;
})(typeof window !== 'undefined' ? window : globalThis);
