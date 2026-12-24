/* Rocket parts: real engines and fuels, and what a list of parts weighs, holds and looks like to the air. No page code.
   A rocket is a list of parts from the top down. A separator cuts it into stages; stages are numbered from the bottom, 0 first. */
(function (root) {
'use strict';
const P = typeof require !== 'undefined' ? require('./rocket-physics.js') : root.RocketPhysics;
const { G0 } = P, PI = Math.PI, disk = d => PI * d * d / 4;

/* Fuels. fuel, ox: density of the two liquids in kg/m^3 (one liquid only: rho). heat: J per kg of the fuel part (lower heating values).
   best: exhaust speed in space, m/s, and hot: burning temperature in deg C, both for ideal engines at 68 atm (JANNAF table on Wikipedia, "Liquid rocket propellant"). They say how an engine
   changes when it burns something else. mix: kg of oxygen per kg of fuel in that table. speed: exhaust speed of the odd ones, whatever engine they sit in. */
const FUELS = {
  kerosene: { name: 'Kerosene + oxygen', short: 'Kerosene', fuel: 810, ox: 1141, mix: 2.77, best: 3510, hot: 3428, heat: 43.2e6, ink: [255, 176, 84], note: 'Dense and simple, so tanks stay small.' },
  methane: { name: 'Methane + oxygen', short: 'Methane', fuel: 423, ox: 1141, mix: 3.45, best: 3615, hot: 3290, heat: 50e6, ink: [150, 170, 255], note: 'A bit better than kerosene, and burns clean.' },
  hydrogen: { name: 'Hydrogen + oxygen', short: 'Hydrogen', fuel: 70.8, ox: 1141, mix: 4.83, best: 4462, hot: 2978, heat: 120e6, ink: [170, 205, 255], note: 'The best real one here, but so light that it needs huge tanks.' },
  alcohol: { name: 'Alcohol + oxygen', short: 'Alcohol', fuel: 860, ox: 1141, mix: 1.4, best: 3260, hot: 3100, heat: 20.1e6, ink: [255, 160, 90], note: 'What the first big rockets burned. A little weak.' },
  storable: { name: 'Storable (MMH + N2O4)', short: 'Storable', fuel: 874, ox: 1443, mix: 2.37, best: 3347, hot: 3125, heat: 28e6, ink: [255, 150, 120], note: 'Keeps for years and lights by itself. Used by small thrusters.' },
  solid: { name: 'Solid fuel', short: 'Solid', rho: 1760, heat: 5.9e6, ink: [255, 190, 110], only: true, note: 'Once lit, it can’t be turned off.' },
  xenon: { name: 'Xenon', short: 'Xenon', rho: 1800, heat: 0, ink: [110, 170, 255], only: true, note: 'The gas for ion engines. It doesn’t burn.' },
  soda: { name: 'Soda and mints', short: 'Soda + mints', rho: 1000, speed: 13.3, heat: 0, ink: [150, 90, 50], silly: true, note: 'A fountain 9 m high means 13 m/s of exhaust. Fuel for a table, not for space.' },
  steam: { name: 'Hot water steam', short: 'Steam', rho: 790, speed: 510, heat: 1e6, ink: [235, 240, 250], silly: true, note: 'Water at 262 °C shoots out at 1,140 mph. It really works, a little.' },
  zoom: { name: 'Zoomium (made up)', short: 'Zoomium', rho: 1000, speed: 19620, heat: 2e8, ink: [120, 255, 170], silly: true, fake: true, note: 'Made up! Six times better than anything that burns.' }
};
// Published numbers for one engine. sl and vac: thrust in N at sea level and in space; isp: seconds, in space; mix: kg of oxygen per kg of fuel; d: nozzle width, m.
const ENGINES = {
  // where: what it is good for
  rutherford: { name: 'Rutherford', from: 'Electron', fuel: 'kerosene', sl: 24910, vac: 25800, isp: 322, kg: 35, mix: 2.33, d: .25 },
  redstone: { name: 'Redstone A-7', from: 'Mercury-Redstone', fuel: 'alcohol', sl: 346960, vac: 395900, isp: 245, kg: 658, mix: 1.24, d: 1.0 },
  merlin: { name: 'Merlin 1D', from: 'Falcon 9', fuel: 'kerosene', sl: 845000, vac: 981000, isp: 311, kg: 467, mix: 2.33, d: .92 },
  raptor: { name: 'Raptor 3', from: 'Starship', fuel: 'methane', sl: 2452000, vac: 2697000, isp: 350, kg: 1525, mix: 3.6, d: 1.3 },
  rs25: { name: 'RS-25', from: 'Space Shuttle', fuel: 'hydrogen', sl: 1860000, vac: 2279000, isp: 452.3, kg: 3177, mix: 6.03, d: 2.4 },
  f1: { name: 'F-1', from: 'Saturn V', fuel: 'kerosene', sl: 6770000, vac: 7770000, isp: 304, kg: 8391, mix: 2.27, d: 3.7 },
  j2: { name: 'J-2', from: 'Saturn V, upper stages', fuel: 'hydrogen', sl: 486200, vac: 1033100, isp: 421, kg: 1788, mix: 5.5, d: 2.07, space: true },
  mvac: { name: 'Merlin Vacuum', from: 'Falcon 9, upper stage', fuel: 'kerosene', vac: 934000, isp: 348, kg: 467, mix: 2.33, d: 3.3, space: true },
  rl10: { name: 'RL10', from: 'Delta and Centaur', fuel: 'hydrogen', vac: 110100, isp: 465.5, kg: 301, mix: 5.88, d: 2.15, space: true },
  srm: { name: 'Shuttle motor', from: 'Space Shuttle booster', fuel: 'solid', sl: 9550000, vac: 10580000, isp: 268, kg: 10000, mix: 0, d: 3.8, solid: true },
  r4d: { name: 'R-4D thruster', from: 'Apollo', fuel: 'storable', vac: 490, isp: 312, kg: 3.63, mix: 1.65, d: .152, space: true, tiny: true },
  ion: { name: 'NSTAR ion engine', from: 'Deep Space 1 and Dawn', fuel: 'xenon', vac: .092, isp: 3100, kg: 8.2, mix: 0, d: .3, space: true, tiny: true, electric: true }
};
const GOOD = { rutherford: 'Tiny. Use a bunch of them on a small rocket.', redstone: 'Old and gentle. It carried the first American to space.', merlin: 'A light all-rounder for liftoff.', raptor: 'Strong for its size. Burns methane.', rs25: 'Burns hydrogen, so a little fuel goes far.', f1: 'The giant. Five of them lifted the Moon rocket.', srm: 'Huge push from solid fuel. Nobody can turn it off.', j2: 'For upper stages. Burns hydrogen.', mvac: 'For upper stages. Burns kerosene.', rl10: 'Weak but the thriftiest burner. Best in space.', r4d: 'A tiny thruster that nudges satellites around.', ion: 'Super thrifty, but it pushes like a sheet of paper. It can never lift off.' };
for (const e of Object.values(ENGINES)) { if (!e.sl) e.sl = Math.max(0, e.vac - 101325 * disk(e.d)); e.exit = (e.sl > 0 ? (e.vac - e.sl) / 101325 : e.electric ? 0 : disk(e.d)); e.flow = e.vac / (e.isp * G0); }
const mixDensity = (fuel, mix) => { const f = FUELS[fuel]; return f.rho || (1 + mix) / (mix / f.ox + 1 / f.fuel); };
/* What an engine does with its sliders: fuel (what it burns), rich (oxygen against its best mix, 1 is right), pc (pressure inside, 1 is as built), eff, heavy, tough, power (size). All multiples of the real engine.
   Laws: push = pressure x throat x a nozzle number, so a new fuel at the same pressure pushes the same and burns faster or slower; flow = push / exhaust speed. A pump that moves the same flow pushes less when the mix is bad.
   Made up: how fast a bad mix loses speed (35% x ln^2), how hot it gets, and when the engine gives up. Heating grows as pressure^0.8 (Bartz). */
function engineWith(p) {
  const e = ENGINES[p.type], own = FUELS[e.fuel], fuel = FUELS[p.fuelType] && !FUELS[p.fuelType].only && !own.only ? p.fuelType : e.fuel, f = FUELS[fuel], pc = p.pc ?? 1, eff = p.eff ?? 1, rich = f.fuel ? p.rich ?? 1 : 1, same = fuel === e.fuel;
  const L = Math.log(rich), burn = Math.max(.05, 1 - .35 * L * L), out = burn < .62; let isp = e.isp * eff, vac = e.vac * pc, mix = e.mix;
  if (f.speed) { isp = f.speed * eff / G0; vac = e.flow * pc * isp * G0; mix = 0; } else if (!same) { isp *= f.best / own.best; mix = f.mix * e.mix / own.mix; }
  const flow = vac / (isp * G0); vac *= burn; mix *= rich;
  const heat = pc ** .8 * (f.speed ? (f.fake ? 1 : .2) : same || !f.hot ? 1 : (f.hot + 273) / (own.hot + 273)) * (rich > 1 ? 1 + .9 * (rich - 1) : 1 - .4 * (1 - rich));   // too much oxygen burns hot metal, extra fuel cools it
  const k = p.power ?? 1; return { e, fuel, mix, isp: isp * burn, vac: out ? 0 : vac * k, exit: out ? 0 : e.exit * k * Math.min(1, pc * (f.speed ? vac / e.vac / pc : 1)), flow: out ? 0 : flow * k, heat: heat / (p.tough ?? 1), press: pc / (p.tough ?? 1), out, burn, solid: !!e.solid };
}
// Space Shuttle solid booster: 499 t of propellant in 590 t, 3.71 m wide and 45.5 m long. Others are scaled from it by volume and burn just as long.
const SOLID = { fuel: 499000, full: 590000, d: 3.71, l: 45.46, isp: 268, slIsp: 242, burn: 124, heat: 5.9e6 };

const KINDS = {
  nose: { name: 'Nose cone', make: d => ({ d, l: 2 * d, shape: 'pointed' }) },
  tower: { name: 'Escape tower', make: d => ({ d }) },
  chute: { name: 'Parachute', make: d => ({ d, c: 8 * d }) },
  capsule: { name: 'Crew capsule', make: d => ({ d }) },
  satellite: { name: 'Satellite', make: d => ({ d, kg: Math.round(150 * d ** 2.6 / 10) * 10 }) },
  tank: { name: 'Fuel tank', make: d => ({ d, l: 4 * d, fill: 1 }) },
  adapter: { name: 'Adapter', make: d => ({ d, l: +(.6 * d).toFixed(1) }) },
  struts: { name: 'Struts', make: () => ({ n: 4 }) },
  wheel: { name: 'Steering wheels', make: d => ({ d, turn: 1 }) },
  shield: { name: 'Heat shield', make: d => ({ d }) },
  legs: { name: 'Landing legs', make: d => ({ span: d, n: 4 }) },
  separator: { name: 'Stage separator', make: d => ({ d }) },
  booster: { name: 'Side boosters', make: d => ({ d: .45 * d, l: 5 * d, n: 2 }) },
  fins: { name: 'Fins', make: d => ({ span: .8 * d, n: 4, shape: 'swept' }) },
  engine: { name: 'Engine', make: () => ({ type: 'merlin', n: 1, power: 1 }) }
};
const make = (t, d = 2, more) => Object.assign({ t }, KINDS[t].make(+d.toFixed(2)), more);

/* Works out every part: place along the rocket (s, meters down from the tip), length, width, weight and fuel. */
function build(list) {
  const parts = list.map(p => Object.assign({}, p)), stages = [{ parts: [] }]; let s = 0;
  const widths = parts.map(p => p.d && p.t !== 'booster' ? (p.t === 'tower' ? .22 * p.d : p.d) : 0), wide = i => { for (let k = i - 1; k >= 0; k--) if (widths[k]) return widths[k]; for (let k = i + 1; k < parts.length; k++) if (widths[k]) return widths[k]; return 2; };
  parts.forEach((p, i) => {
    p.at = i; p.w = widths[i] || wide(i); let l = 0, kg = 0; const d = p.w;
    if (p.t === 'nose') { l = p.shape === 'round' ? .5 * d : p.shape === 'flat' ? .12 * d : p.l; kg = 14 * PI * d / 2 * Math.hypot(d / 2, l) * (.5 + d / 8); }
    else if (p.t === 'tower') { l = 1.6 * p.d; kg = 4042 * (p.d / 3.91) ** 2.5; }                    // Apollo's tower, 4,042 kg on a 3.91 m capsule; the scaling is a guess
    else if (p.t === 'adapter') { l = p.l; kg = 40 * PI * d * l * .8; }
    else if (p.t === 'shield') { l = .12 * d; kg = 70 * disk(d); }                                   // Apollo: 848 kg of shield behind 12 m^2
    else if (p.t === 'wheel') { l = .15 * d; kg = 272 * p.turn; p.torque = 258 * p.turn; }           // the Space Station's spinning wheels: 258 N m from 272 kg
    else if (p.t === 'chute') { l = .35 * d; kg = .15 * disk(p.c) + 12 * d * d; }
    else if (p.t === 'capsule') { l = .95 * d; kg = 5560 * (d / 3.91) ** 1.94; }          // through Mercury (1,355 kg, 1.89 m wide) and Apollo (5,560 kg, 3.91 m)
    else if (p.t === 'satellite') { l = 1.1 * d; kg = p.kg; }
    else if (p.t === 'separator') { l = .45 * d; kg = 55 * d * d; }                        // Saturn V's S-II/S-IVB ring: 3,665 kg at 8.3 m
    else if (p.t === 'tank') l = p.l;
    else if (p.t === 'engine') { const e = p.e = ENGINES[p.type]; p.q = engineWith(p); p.size = Math.sqrt(p.power); p.bell = e.d * p.size; l = Math.min(.5 * d, 1.2 * p.bell) + .12 * d; kg = e.kg * p.n * p.power; }
    else if (p.t === 'fins') { const grid = p.shape === 'grid'; p.chord = (grid ? .25 : p.shape === 'square' ? 1 : 1.25) * p.span; p.area = (grid ? 1 : p.shape === 'square' ? 1 : p.shape === 'triangle' ? .5 : .7) * p.span * p.chord * (grid ? 3 : 1); kg = 45 * p.area * p.n * Math.max(1, p.span / 2); }
    else if (p.t === 'legs') { p.chord = 2.2 * p.span; kg = 130 * p.span ** 1.6 * p.n; }
    else if (p.t === 'struts') { kg = 6 * p.w * p.w * p.n; }
    else if (p.t === 'booster') { const k = p.d ** 2 * p.l / (SOLID.d ** 2 * SOLID.l); p.fuel = p.n * k * SOLID.fuel; p.dry = p.n * k * (SOLID.full - SOLID.fuel); const fast = p.pc ?? 1; p.vac = p.fuel * SOLID.isp * (p.eff ?? 1) * G0 / SOLID.burn * fast; p.heavy != null && (p.dry *= p.heavy); p.exit = p.vac * (1 - SOLID.slIsp / SOLID.isp) / 101325; p.flow = p.fuel / SOLID.burn * fast; p.heat = fast ** .8 / (p.tough ?? 1); p.press = fast / (p.tough ?? 1); kg = 0; }
    p.s = s; p.len = l; s += l; p.kg = p.dryKg ?? kg * (p.heavy ?? 1);
    if (p.t === 'separator') { stages[stages.length - 1].parts.push(p); stages.push({ parts: [] }); } else stages[stages.length - 1].parts.push(p);
  });
  // A separator travels with the stage below it, so what is left on top is clean
  for (let i = 0; i + 1 < stages.length; i++) { const q = stages[i].parts.pop(); stages[i + 1].parts.unshift(q); }
  stages.reverse();
  for (const g of stages) {
    const has = t => g.parts.filter(p => p.t === t); g.engines = has('engine'); g.tanks = has('tank'); g.boosters = has('booster');
    const q = g.engines[0]?.q, rho = q ? mixDensity(q.fuel, q.mix) : mixDensity('kerosene', 2.33); g.fuelKind = q ? q.fuel : 'kerosene'; g.mix = q ? q.mix : 2.33; g.rho = rho; g.solid = !!q?.solid;
    for (const p of g.engines) p.wrong = p.q.fuel !== g.fuelKind; const use = g.engines.filter(p => !p.wrong), most = k => use.reduce((a, p) => Math.max(a, p.q[k]), 0); g.heat = most('heat'); g.press = most('press');
    // Empty tank weight, a fit through two real stages: 12.2 kg per m^3 of tank plus 2.9% of the fuel (S-IC and S-II)
    for (const p of g.tanks) { p.vol = .92 * disk(p.d) * p.l; p.cap = p.cap ?? p.vol * rho; p.fuel = p.cap * p.fill; p.kg = p.dryKg ?? (12.2 * p.vol + (g.solid ? .155 : .0289) * p.cap) * (p.heavy ?? 1); }   // a solid motor's case holds the full pressure: 15.5% makes the Shuttle booster come out at its 91 t
    for (const p of has('fins').concat(g.boosters, has('struts'), has('legs'))) {                                         // they sit on whatever is above them in the same stage
      const k = g.parts.indexOf(p), host = g.parts.slice(0, k).reverse().find(q => q.t === 'tank') || g.parts.slice(k).find(q => q.t === 'tank') || g.parts[Math.max(0, k - 1)] || p;
      p.host = host.at; p.base = p.shape === 'grid' ? host.s + 1.3 * p.chord : host.s + host.len; p.hostW = host.w || p.w; if (p.t === 'struts') { p.chord = .9 * host.len; p.base -= .05 * host.len; p.span = .06 * p.hostW; } }
    g.fuel = g.tanks.reduce((a, p) => a + p.fuel, 0); g.dry = g.parts.reduce((a, p) => a + p.kg, 0);
    g.vac = use.reduce((a, p) => a + p.n * p.q.vac, 0); g.exit = use.reduce((a, p) => a + p.n * p.q.exit, 0); g.flow = use.reduce((a, p) => a + p.n * p.q.flow, 0);
    const capsule = has('capsule')[0]; g.pod = !!(capsule || has('shield')[0]) && !g.tanks.length && !g.engines.length; g.torque = g.parts.reduce((a, p) => a + (p.torque || 0), 0);
    if (g.pod && capsule) {                                                                             // a small braking motor under the capsule, 0.6 g for about 25 s
      g.retro = true; g.dry -= .06 * capsule.kg; g.fuel = .06 * capsule.kg; g.retroPart = capsule; g.vac = .6 * G0 * g.dry; g.exit = 0; g.flow = g.vac / (290 * G0); g.fuelKind = 'alcohol'; g.mix = 1.6;
    }
    g.boostFuel = g.boosters.reduce((a, p) => a + p.fuel, 0); g.boostDry = g.boosters.reduce((a, p) => a + p.dry, 0); g.boostFlow = g.boosters.reduce((a, p) => a + p.flow, 0); g.boostVac = g.boosters.reduce((a, p) => a + p.vac, 0); g.boostExit = g.boosters.reduce((a, p) => a + p.exit, 0);
    const main = g.parts.filter(p => p.len > 0); g.top = Math.min(...g.parts.map(p => p.s)); g.bottom = Math.max(...g.parts.map(p => p.s + p.len)); g.main = main;
  }
  return { list, parts, stages, length: s, chutes: parts.filter(p => p.t === 'chute'), legs: parts.some(p => p.t === 'legs'), crew: parts.some(p => p.t === 'capsule') };
}

/* Weight, balance point and spin resistance (moment of inertia) of stages `from` and up. Liquids sit at the bottom of their tanks. */
function balance(r, from, fuel, boost, out = {}) {
  let m = 0, ms = 0, mss = 0; const add = (kg, s, len, d) => { m += kg; ms += kg * s; mss += kg * (s * s + len * len / 12 + d * d / 16); };
  for (let i = from; i < r.stages.length; i++) {
    const g = r.stages[i], share = g.fuel > 0 ? Math.max(0, fuel[i]) / g.fuel : 0;
    for (const p of g.parts) { if (p.chord) add(p.kg, p.base - p.chord / 2, p.chord, p.span + p.hostW); else if (p.kg) add(p === g.retroPart ? p.kg - g.fuel : p.kg, p.s + p.len / 2, p.len, p.w); }
    for (const p of g.tanks) { const f = p.fuel * share; if (f > 0) { const h = p.l * p.fill * share; add(f, p.s + p.l - h / 2, h, p.w); } }
    if (g.retro) add(Math.max(0, fuel[i]), g.retroPart.s + g.retroPart.len, 0, g.retroPart.w);
    if (boost[i] > 0 || (g.boosters.length && boost[i] === 0 && !boost.gone?.[i])) for (const p of g.boosters) { const f = g.boostFuel ? p.fuel * boost[i] / g.boostFuel : 0; add(p.dry + f, p.base - p.l / 2, p.l, p.hostW); }
  }
  out.m = m; out.cg = ms / m; out.I = Math.max(mss - ms * ms / m, 1e-3 * m); return out;
}

/* What the air sees when stages `from` and up fly nose first. */
function shape(r, from, boosters = true) {
  const on = r.stages.slice(from), body = on.flatMap(g => g.main).filter(p => !p.gone).sort((a, b) => a.s - b.s), side = on.flatMap(g => g.parts.filter(p => p.t === 'struts' || p.t === 'legs')), fins = on.flatMap(g => g.parts.filter(p => p.t === 'fins')), top = body[0];
  const o = { cones: [], fins, sides: [], flat: 0, wet: 0, S: 0, len: 0, top: top ? top.s : 0, bottom: body.length ? body[body.length - 1].s + body[body.length - 1].len : 0, boosters: [], pod: on.length === 1 && on[0].pod };
  // strength and drag sliders: the weakest part of the body decides, struts stiffen it, drag is shared by surface
  o.tough = body.reduce((a, p) => Math.min(a, p.tough ?? 1), 20); o.stiff = 1 + side.reduce((a, p) => a + (p.t === 'struts' ? .15 * p.n * (p.tough ?? 1) : 0), 0); o.shield = !!body.length && body[body.length - 1].t === 'shield' || on.length === 1 && on[0].parts.some(p => p.t === 'capsule'); o.shieldTough = Math.min(...body.filter(p => p.t === 'capsule' || p.t === 'shield').map(p => p.tough ?? 1), 20); o.torque = on.reduce((a, g) => a + g.torque, 0); { let a = 0, b = 0; for (const p of body.concat(fins, side, on.flatMap(g => g.boosters))) { const w = (p.w || p.d) * Math.max(p.len || p.chord || p.l || .1, .1); a += w; b += w * (p.drag ?? 1); } o.dragK = a ? b / a : 1; }
  o.legs = side.some(p => p.t === 'legs'); o.extra = side.reduce((a, p) => a + (p.t === 'legs' ? .05 * p.n * p.span ** 2 : .012 * p.n * p.hostW * p.hostW), 0);
  let d = 0, prev = null;
  for (const p of body) {
    const w = p.w; o.S = Math.max(o.S, disk(w)); o.sides.push({ s: p.s + p.len / 2, area: (p.t === 'nose' ? .5 : p.t === 'capsule' ? .7 : 1) * w * p.len });
    if (p === top) {
      if (p.t === 'nose' && p.shape === 'flat') { o.flat = disk(w); o.cones.push({ A: disk(w), sin: 0, cp: p.s + .1 * w }); }
      else if (p.t === 'nose') { o.cones.push({ A: disk(w), k: p.shape === 'curved' ? .82 : 1, sin: Math.sin(Math.atan(w / 2 / p.len)), cp: p.s + p.len * 2 / 3 }); o.wet += PI * w / 2 * Math.hypot(w / 2, p.len); }
      else if (p.t === 'capsule') { o.cones.push({ A: disk(w), sin: .5, cp: p.s + p.len * 2 / 3 }); o.wet += PI * w / 2 * p.len; }
      else { o.flat = disk(w); o.cones.push({ A: disk(w), sin: 0, cp: p.s + .1 * w }); o.wet += PI * w * p.len; }
    } else {
      if (w > d) { if (p.t === 'capsule' || p.t === 'nose') o.cones.push({ A: disk(w) - disk(d), sin: .5, cp: p.s + p.len / 2 }); else o.cones.push({ A: disk(w) - disk(d), sin: prev?.t === 'adapter' ? Math.sin(Math.atan((w - d) / 2 / prev.len)) : .34, cp: p.s }); }   // a 20 degree collar joins narrow to wide
      else if (w < d) o.cones.push({ A: disk(w) - disk(d), sin: 0, k: prev?.t === 'adapter' ? P.clamp((3 - prev.len / (d - w)) / 2, 0, 1) : 1, cp: p.s });   // a tapered tail has less suction (Niskanen)
      o.wet += PI * w * p.len;
    }
    d = w; prev = p;
  }
  o.base = disk(d); o.width = d; o.len = Math.max(.1, o.bottom - o.top); o.maxW = Math.sqrt(4 * o.S / PI); o.nozzles = on[0] ? Math.min(disk(d), on[0].exit) : 0;
  o.finArea = fins.reduce((a, p) => a + p.n * p.area, 0); o.finFront = fins.reduce((a, p) => a + p.n * p.span * (p.shape === 'grid' ? .35 : .03) * p.chord, 0); o.grid = fins.filter(p => p.shape === 'grid').reduce((a, p) => a + p.n * p.area, 0); o.gridAt = fins.find(p => p.shape === 'grid')?.base ?? 0;
  if (boosters) for (const g of on) for (const p of g.boosters) { o.boosters.push(p); o.sides.push({ s: p.base - p.l / 2, area: p.d * p.l * Math.min(2, p.n) }); }
  o.boostA = o.boosters.reduce((a, p) => a + p.n * disk(p.d), 0); o.boostWet = o.boosters.reduce((a, p) => a + p.n * PI * p.d * p.l, 0);
  o.tip = !top ? 1 : top.t === 'nose' ? (top.shape === 'round' ? .5 : top.shape === 'flat' ? 1 : top.shape === 'curved' ? .14 : .1) * top.w : top.t === 'capsule' ? .25 * top.w : .5 * top.w;
  return o;
}
/* Drag coefficient times area (m^2), flying nose first. Part by part, from published fits (Niskanen 2013). */
function dragArea(o, M, rho, v, mu, burning, boosting) {
  const Re = Math.max(1, rho * v * o.len / mu), Cf = P.friction(M, Re, 6e-5 / o.len), fine = o.len / o.maxW;
  let A = o.flat * P.flatFront(M); for (const c of o.cones) if (c.A > 0 && c.sin) A += c.A * P.coneDrag(M, c.sin) * (c.k ?? 1); else if (c.A < 0) A -= c.A * P.baseDrag(M) * (c.k ?? 1);
  A += Cf * (o.wet * (1 + 1 / (2 * Math.max(1, fine))) + 2 * o.finArea * 1.06) + (o.base - (burning ? o.nozzles : 0)) * P.baseDrag(M) + o.finFront * (P.finEdge(M) + P.baseDrag(M));
  if (o.boostA) A += o.boostA * (P.coneDrag(M, .3) + (boosting ? 0 : P.baseDrag(M))) + Cf * o.boostWet;
  return (A + o.extra * (.6 + P.baseDrag(M))) * o.dragK;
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

const api = { FUELS, ENGINES, GOOD, engineWith, SOLID, KINDS, make, build, balance, shape, dragArea, deltaV, chemical, disk };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RocketParts = api;
})(typeof self !== 'undefined' ? self : this);
