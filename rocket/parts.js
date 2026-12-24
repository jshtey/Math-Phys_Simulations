/* Rocket parts: real engines and fuels, and what a list of parts weighs, holds and looks like to the air. No page code.
   A rocket is a list of parts from the top down. A separator cuts it into stages; stages are numbered from the bottom, 0 first. */
(function (root) {
'use strict';
const P = typeof require !== 'undefined' ? require('./rocket-physics.js') : root.RocketPhysics;
const { G0 } = P, PI = Math.PI, disk = d => PI * d * d / 4;

// Liquid densities in kg/m^3 and the heat each kg of fuel gives when it burns in J (lower heating values)
const FUELS = {
  kerosene: { name: 'Kerosene + oxygen', fuel: 810, heat: 43.2e6, ink: [255, 176, 84] },
  methane: { name: 'Methane + oxygen', fuel: 423, heat: 50e6, ink: [150, 170, 255] },
  hydrogen: { name: 'Hydrogen + oxygen', fuel: 70.8, heat: 120e6, ink: [170, 205, 255] },
  alcohol: { name: 'Alcohol + oxygen', fuel: 860, heat: 20.1e6, ink: [255, 160, 90] }
};
const LOX = 1141;
// Published numbers for one engine. sl and vac: thrust in N at sea level and in space; isp: seconds, in space; mix: kg of oxygen per kg of fuel; d: nozzle width, m.
const ENGINES = {
  rutherford: { name: 'Rutherford', from: 'Electron', fuel: 'kerosene', sl: 24910, vac: 25800, isp: 322, kg: 35, mix: 2.33, d: .25 },
  redstone: { name: 'Redstone A-7', from: 'Mercury-Redstone', fuel: 'alcohol', sl: 346960, vac: 395900, isp: 245, kg: 658, mix: 1.24, d: 1.0 },
  merlin: { name: 'Merlin 1D', from: 'Falcon 9', fuel: 'kerosene', sl: 845000, vac: 981000, isp: 311, kg: 467, mix: 2.33, d: .92 },
  raptor: { name: 'Raptor 3', from: 'Starship', fuel: 'methane', sl: 2452000, vac: 2697000, isp: 350, kg: 1525, mix: 3.6, d: 1.3 },
  rs25: { name: 'RS-25', from: 'Space Shuttle', fuel: 'hydrogen', sl: 1860000, vac: 2279000, isp: 452.3, kg: 3177, mix: 6.03, d: 2.4 },
  f1: { name: 'F-1', from: 'Saturn V', fuel: 'kerosene', sl: 6770000, vac: 7770000, isp: 304, kg: 8391, mix: 2.27, d: 3.7 },
  j2: { name: 'J-2', from: 'Saturn V, upper stages', fuel: 'hydrogen', sl: 486200, vac: 1033100, isp: 421, kg: 1788, mix: 5.5, d: 2.07, space: true },
  mvac: { name: 'Merlin Vacuum', from: 'Falcon 9, upper stage', fuel: 'kerosene', vac: 934000, isp: 348, kg: 467, mix: 2.33, d: 3.3, space: true },
  rl10: { name: 'RL10', from: 'Delta and Centaur', fuel: 'hydrogen', vac: 110100, isp: 465.5, kg: 301, mix: 5.88, d: 2.15, space: true },
};
for (const e of Object.values(ENGINES)) { if (!e.sl) e.sl = Math.max(0, e.vac - 101325 * disk(e.d)); e.exit = (e.sl > 0 ? (e.vac - e.sl) / 101325 : disk(e.d)); e.flow = e.vac / (e.isp * G0); }
const mixDensity = e => (1 + e.mix) / (e.mix / LOX + 1 / FUELS[e.fuel].fuel);
// Space Shuttle solid booster: 499 t of propellant in 590 t, 3.71 m wide and 45.5 m long. Others are scaled from it by volume and burn just as long.
const SOLID = { fuel: 499000, full: 590000, d: 3.71, l: 45.46, isp: 268, slIsp: 242, burn: 124, heat: 5.9e6 };

const KINDS = {
  nose: { name: 'Nose cone', make: d => ({ d, l: 2 * d }) },
  chute: { name: 'Parachute', make: d => ({ d, c: 8 * d }) },
  capsule: { name: 'Crew capsule', make: d => ({ d }) },
  satellite: { name: 'Satellite', make: d => ({ d, kg: Math.round(150 * d ** 2.6 / 10) * 10 }) },
  tank: { name: 'Fuel tank', make: d => ({ d, l: 4 * d, fill: 1 }) },
  separator: { name: 'Stage separator', make: d => ({ d }) },
  booster: { name: 'Side boosters', make: d => ({ d: .45 * d, l: 5 * d, n: 2 }) },
  fins: { name: 'Fins', make: d => ({ span: .8 * d, n: 4 }) },
  engine: { name: 'Engine', make: () => ({ type: 'merlin', n: 1, power: 1 }) }
};
const make = (t, d = 2, more) => Object.assign({ t }, KINDS[t].make(+d.toFixed(2)), more);

/* Works out every part: place along the rocket (s, meters down from the tip), length, width, weight and fuel. */
function build(list) {
  const parts = list.map(p => Object.assign({}, p)), stages = [{ parts: [] }]; let s = 0;
  const widths = parts.map(p => p.d && p.t !== 'booster' ? p.d : 0), wide = i => { for (let k = i - 1; k >= 0; k--) if (widths[k]) return widths[k]; for (let k = i + 1; k < parts.length; k++) if (widths[k]) return widths[k]; return 2; };
  parts.forEach((p, i) => {
    p.at = i; p.w = widths[i] || wide(i); let l = 0, kg = 0; const d = p.w;
    if (p.t === 'nose') { l = p.l; kg = 14 * PI * d / 2 * Math.hypot(d / 2, l) * (.5 + d / 8); }
    else if (p.t === 'chute') { l = .35 * d; kg = .15 * disk(p.c) + 12 * d * d; }
    else if (p.t === 'capsule') { l = .95 * d; kg = 5560 * (d / 3.91) ** 1.94; }          // through Mercury (1,355 kg, 1.89 m wide) and Apollo (5,560 kg, 3.91 m)
    else if (p.t === 'satellite') { l = 1.1 * d; kg = p.kg; }
    else if (p.t === 'separator') { l = .45 * d; kg = 55 * d * d; }                        // Saturn V's S-II/S-IVB ring: 3,665 kg at 8.3 m
    else if (p.t === 'tank') l = p.l;
    else if (p.t === 'engine') { const e = p.e = ENGINES[p.type]; p.size = Math.sqrt(p.power); p.bell = e.d * p.size; l = Math.min(.5 * d, 1.2 * p.bell) + .12 * d; kg = e.kg * p.n * p.power; }
    else if (p.t === 'fins') { p.chord = 1.25 * p.span; p.area = .7 * p.span * p.chord; kg = 45 * p.area * p.n * Math.max(1, p.span / 2); }
    else if (p.t === 'booster') { const k = p.d ** 2 * p.l / (SOLID.d ** 2 * SOLID.l); p.fuel = p.n * k * SOLID.fuel; p.dry = p.n * k * (SOLID.full - SOLID.fuel); p.vac = p.fuel * SOLID.isp * G0 / SOLID.burn; p.exit = p.vac * (1 - SOLID.slIsp / SOLID.isp) / 101325; p.flow = p.fuel / SOLID.burn; kg = 0; }
    p.s = s; p.len = l; s += l; p.kg = p.dryKg ?? kg;
    if (p.t === 'separator') { stages[stages.length - 1].parts.push(p); stages.push({ parts: [] }); } else stages[stages.length - 1].parts.push(p);
  });
  // A separator travels with the stage below it, so what is left on top is clean
  for (let i = 0; i + 1 < stages.length; i++) { const q = stages[i].parts.pop(); stages[i + 1].parts.unshift(q); }
  stages.reverse();
  for (const g of stages) {
    const has = t => g.parts.filter(p => p.t === t); g.engines = has('engine'); g.tanks = has('tank'); g.boosters = has('booster');
    const e = g.engines[0]?.e, rho = e ? mixDensity(e) : mixDensity(ENGINES.merlin); g.fuelKind = e ? e.fuel : 'kerosene'; g.mix = e ? e.mix : 2.33; g.rho = rho;
    // Empty tank weight, a fit through two real stages: 12.2 kg per m^3 of tank plus 2.9% of the fuel (S-IC and S-II)
    for (const p of g.tanks) { p.vol = .92 * disk(p.d) * p.l; p.cap = p.cap ?? p.vol * rho; p.fuel = p.cap * p.fill; p.kg = p.dryKg ?? 12.2 * p.vol + .0289 * p.cap; }
    for (const p of has('fins').concat(g.boosters)) {                                         // they sit on whatever is above them in the same stage
      const k = g.parts.indexOf(p), host = g.parts.slice(0, k).reverse().find(q => q.t === 'tank') || g.parts.slice(k).find(q => q.t === 'tank') || g.parts[Math.max(0, k - 1)] || p;
      p.host = host.at; p.base = host.s + host.len; p.hostW = host.w || p.w; }
    g.fuel = g.tanks.reduce((a, p) => a + p.fuel, 0); g.dry = g.parts.reduce((a, p) => a + p.kg, 0);
    g.vac = g.engines.reduce((a, p) => a + p.n * p.power * p.e.vac, 0); g.exit = g.engines.reduce((a, p) => a + p.n * p.power * p.e.exit, 0); g.flow = g.engines.reduce((a, p) => a + p.n * p.power * p.e.flow, 0);
    const capsule = has('capsule')[0]; g.pod = !!capsule && !g.tanks.length && !g.engines.length;
    if (g.pod) {                                                                             // a small braking motor under the capsule, 0.6 g for about 25 s
      g.retro = true; g.dry -= .06 * capsule.kg; g.fuel = .06 * capsule.kg; g.retroPart = capsule; g.vac = .6 * G0 * g.dry; g.exit = 0; g.flow = g.vac / (290 * G0); g.fuelKind = 'alcohol'; g.mix = 1.6;
    }
    g.boostFuel = g.boosters.reduce((a, p) => a + p.fuel, 0); g.boostDry = g.boosters.reduce((a, p) => a + p.dry, 0); g.boostFlow = g.boosters.reduce((a, p) => a + p.flow, 0); g.boostVac = g.boosters.reduce((a, p) => a + p.vac, 0); g.boostExit = g.boosters.reduce((a, p) => a + p.exit, 0);
    const main = g.parts.filter(p => p.len > 0); g.top = Math.min(...g.parts.map(p => p.s)); g.bottom = Math.max(...g.parts.map(p => p.s + p.len)); g.main = main;
  }
  return { list, parts, stages, length: s, chutes: parts.filter(p => p.t === 'chute'), crew: parts.some(p => p.t === 'capsule') };
}

/* Weight, balance point and spin resistance (moment of inertia) of stages `from` and up. Liquids sit at the bottom of their tanks. */
function balance(r, from, fuel, boost, out = {}) {
  let m = 0, ms = 0, mss = 0; const add = (kg, s, len, d) => { m += kg; ms += kg * s; mss += kg * (s * s + len * len / 12 + d * d / 16); };
  for (let i = from; i < r.stages.length; i++) {
    const g = r.stages[i], share = g.fuel > 0 ? Math.max(0, fuel[i]) / g.fuel : 0;
    for (const p of g.parts) { if (p.t === 'fins') add(p.kg, p.base - p.chord / 2, p.chord, p.span); else if (p.kg) add(p === g.retroPart ? p.kg - g.fuel : p.kg, p.s + p.len / 2, p.len, p.w); }
    for (const p of g.tanks) { const f = p.fuel * share; if (f > 0) { const h = p.l * p.fill * share; add(f, p.s + p.l - h / 2, h, p.w); } }
    if (g.retro) add(Math.max(0, fuel[i]), g.retroPart.s + g.retroPart.len, 0, g.retroPart.w);
    if (boost[i] > 0 || (g.boosters.length && boost[i] === 0 && !boost.gone?.[i])) for (const p of g.boosters) { const f = g.boostFuel ? p.fuel * boost[i] / g.boostFuel : 0; add(p.dry + f, p.base - p.l / 2, p.l, p.hostW); }
  }
  out.m = m; out.cg = ms / m; out.I = Math.max(mss - ms * ms / m, 1e-3 * m); return out;
}

/* What the air sees when stages `from` and up fly nose first. */
function shape(r, from, boosters = true) {
  const on = r.stages.slice(from), body = on.flatMap(g => g.main).sort((a, b) => a.s - b.s), fins = on.flatMap(g => g.parts.filter(p => p.t === 'fins')), top = body[0];
  const o = { cones: [], fins, sides: [], flat: 0, wet: 0, S: 0, len: 0, top: top ? top.s : 0, bottom: body.length ? body[body.length - 1].s + body[body.length - 1].len : 0, boosters: [], pod: on.length === 1 && on[0].pod };
  let d = 0;
  for (const p of body) {
    const w = p.w; o.S = Math.max(o.S, disk(w)); o.sides.push({ s: p.s + p.len / 2, area: (p.t === 'nose' ? .5 : p.t === 'capsule' ? .7 : 1) * w * p.len });
    if (p === top) {
      if (p.t === 'nose') { o.cones.push({ A: disk(w), sin: Math.sin(Math.atan(w / 2 / p.len)), cp: p.s + p.len * 2 / 3 }); o.wet += PI * w / 2 * Math.hypot(w / 2, p.len); }
      else if (p.t === 'capsule') { o.cones.push({ A: disk(w), sin: .5, cp: p.s + p.len * 2 / 3 }); o.wet += PI * w / 2 * p.len; }
      else { o.flat = disk(w); o.cones.push({ A: disk(w), sin: 0, cp: p.s + .1 * w }); o.wet += PI * w * p.len; }
    } else {
      if (w > d) { if (p.t === 'capsule' || p.t === 'nose') o.cones.push({ A: disk(w) - disk(d), sin: .5, cp: p.s + p.len / 2 }); else o.cones.push({ A: disk(w) - disk(d), sin: .34, cp: p.s }); }   // a 20 degree collar joins narrow to wide
      else if (w < d) o.cones.push({ A: disk(w) - disk(d), sin: 0, cp: p.s });
      o.wet += PI * w * p.len;
    }
    d = w;
  }
  o.base = disk(d); o.width = d; o.len = Math.max(.1, o.bottom - o.top); o.maxW = Math.sqrt(4 * o.S / PI); o.nozzles = on[0] ? Math.min(disk(d), on[0].exit) : 0;
  o.finArea = fins.reduce((a, p) => a + p.n * p.area, 0); o.finFront = fins.reduce((a, p) => a + p.n * p.span * .03 * p.chord, 0);
  if (boosters) for (const g of on) for (const p of g.boosters) { o.boosters.push(p); o.sides.push({ s: p.base - p.l / 2, area: p.d * p.l * Math.min(2, p.n) }); }
  o.boostA = o.boosters.reduce((a, p) => a + p.n * disk(p.d), 0); o.boostWet = o.boosters.reduce((a, p) => a + p.n * PI * p.d * p.l, 0);
  o.tip = !top ? 1 : top.t === 'nose' ? .1 * top.w : top.t === 'capsule' ? .25 * top.w : .5 * top.w;
  return o;
}
/* Drag coefficient times area (m^2), flying nose first. Part by part, from published fits (Niskanen 2013). */
function dragArea(o, M, rho, v, mu, burning, boosting) {
  const Re = Math.max(1, rho * v * o.len / mu), Cf = P.friction(M, Re, 6e-5 / o.len), fine = o.len / o.maxW;
  let A = o.flat * P.flatFront(M); for (const c of o.cones) if (c.A > 0 && c.sin) A += c.A * P.coneDrag(M, c.sin); else if (c.A < 0) A -= c.A * P.baseDrag(M);
  A += Cf * (o.wet * (1 + 1 / (2 * Math.max(1, fine))) + 2 * o.finArea * 1.06) + (o.base - (burning ? o.nozzles : 0)) * P.baseDrag(M) + o.finFront * (P.finEdge(M) + P.baseDrag(M));
  if (o.boostA) A += o.boostA * (P.coneDrag(M, .3) + (boosting ? 0 : P.baseDrag(M))) + Cf * o.boostWet;
  return A;
}

/* Speed each stage can add in space with no gravity or air: Tsiolkovsky, with boosters and engine burning side by side at first. */
function deltaV(r) {
  let above = r.stages.map((g, i) => r.stages.slice(i + 1).reduce((a, q) => a + q.dry + q.fuel + q.boostDry + q.boostFuel, 0)), total = 0;
  const each = r.stages.map((g, i) => {
    let m = above[i] + g.dry + g.fuel + g.boostDry + g.boostFuel, f = g.fuel, dv = 0;
    if (g.boostFuel > 0) { const t = g.boostFuel / g.boostFlow, used = Math.min(f, g.flow * t), burn = g.boostFuel + used, F = g.boostVac + (g.flow ? g.vac * used / (g.flow * t) : 0); dv += F * t / burn * Math.log(m / (m - burn)); m -= burn + g.boostDry; f -= used; }
    if (g.flow > 0 && f > 0) dv += g.vac / g.flow * Math.log(m / (m - f));
    total += dv; return dv;
  });
  const g = r.stages[0], m0 = above[0] + g.dry + g.fuel + g.boostDry + g.boostFuel, up = P.thrustAt(g.retro || !g.fuel ? 0 : g.vac, g.exit, 101325) + P.thrustAt(g.boostVac, g.boostExit, 101325);
  return { total, each, mass: m0, thrust: up, ratio: up / (m0 * G0) };
}
// Energy in what is still in the tanks, in joules: only the fuel part gives heat, the oxygen burns it
function chemical(r, from, fuel, boost) { let E = 0; for (let i = from; i < r.stages.length; i++) { const g = r.stages[i]; E += Math.max(0, fuel[i]) / (1 + g.mix) * FUELS[g.fuelKind].heat + Math.max(0, boost[i] || 0) * SOLID.heat; } return E; }

const api = { FUELS, ENGINES, SOLID, KINDS, make, build, balance, shape, dragArea, deltaV, chemical, disk };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RocketParts = api;
})(typeof self !== 'undefined' ? self : this);
