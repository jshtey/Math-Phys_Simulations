/* Ready-made rockets, top to bottom. "Like" means built from published sizes and engines, not a copy. */
(function (root) {
'use strict';
const M = (typeof require !== 'undefined' ? require('./parts.js') : root.RocketParts).make;
const PRESETS = [
  { name: 'First hop', note: 'Up to space and back, like the first American in space.', parts: [M('chute', 1.8, { c: 19 }), M('capsule', 1.8), M('separator', 1.8), M('tank', 1.8, { l: 8, fill: .58 }), M('fins', 1.8, { span: 1.2 }), M('engine', 1.8, { type: 'redstone' })] },
  { name: 'Pocket rocket', note: 'Small, two stages, puts a satellite in orbit. Like Electron.', parts: [M('nose', 1.2, { l: 2.4 }), M('satellite', 1.2, { kg: 150 }), M('tank', 1.2, { l: 2.1 }), M('engine', 1.2, { type: 'rl10', n: 1, power: .25 }), M('separator', 1.2), M('tank', 1.2, { l: 10.5 }), M('engine', 1.2, { type: 'rutherford', n: 9 })] },
  { name: 'Workhorse', note: 'Two stages and a crew capsule. Like Falcon 9.', parts: [M('chute', 3.7, { c: 46 }), M('capsule', 3.7), M('separator', 3.7), M('tank', 3.7, { l: 10.5 }), M('engine', 3.7, { type: 'mvac' }), M('separator', 3.7), M('tank', 3.7, { l: 40 }), M('fins', 3.7, { span: 1.5 }), M('engine', 3.7, { type: 'merlin', n: 9 })] },
  { name: 'Booster beast', note: 'Hydrogen tank with two giant solid boosters. Like the Space Shuttle’s engines.', parts: [M('chute', 5, { c: 64 }), M('capsule', 5), M('separator', 5), M('tank', 8.4, { l: 41 }), M('booster', 8.4, { d: 3.7, l: 45, n: 2 }), M('engine', 8.4, { type: 'rs25', n: 3 })] },
  { name: 'Moon giant', note: 'Three stages and 2,900 tons. Like Saturn V.', parts: [M('nose', 3.9, { l: 6 }), M('satellite', 6.6, { kg: 45000 }), M('tank', 6.6, { l: 11 }), M('engine', 6.6, { type: 'j2' }), M('separator', 8), M('tank', 10, { l: 18.5 }), M('engine', 10, { type: 'j2', n: 5 }), M('separator', 10), M('tank', 10, { l: 28.5 }), M('fins', 10, { span: 3 }), M('engine', 10, { type: 'f1', n: 5 })] },
  { name: 'Giant stick', note: 'Too much engine. Hold on and see what gives.', parts: [M('nose', 1.5, { l: 3 }), M('tank', 1.5, { l: 28 }), M('engine', 1.5, { type: 'merlin', n: 6 })] },
  { name: 'Boomerang', note: 'Flies to space, then lands on its own engines. Watch the last second.', parts: [M('nose', 3.7, { l: 6, shape: 'curved' }), M('fins', 3.7, { shape: 'grid', span: 1.6 }), M('tank', 3.7, { l: 10 }), M('legs', 3.7), M('engine', 3.7, { type: 'merlin', n: 2 })] },
  { name: 'Kaboom', note: 'Its engine runs far too hot. Good thing the crew has an escape tower.', parts: [M('tower', 3.7), M('chute', 3.7, { c: 46 }), M('capsule', 3.7), M('separator', 3.7), M('tank', 3.7, { l: 20 }), M('fins', 3.7, { span: 2 }), M('engine', 3.7, { type: 'merlin', n: 4, rich: 1.45 })] },
  { name: 'Soda bottle', note: 'Runs on soda and mints. Lower your hopes.', parts: [M('nose', 2, { l: 3, shape: 'curved' }), M('tank', 2, { l: 6 }), M('fins', 2, { span: 1 }), M('engine', 2, { type: 'merlin', n: 9, fuelType: 'soda' })] },
  { name: 'Zoomium special', note: 'One stage to orbit on a made-up fuel. Nothing real can do this.', parts: [M('chute', 3.7, { c: 46 }), M('capsule', 3.7), M('separator', 3.7), M('tank', 3.7, { l: 8 }), M('fins', 3.7, { span: 2 }), M('engine', 3.7, { type: 'merlin', n: 1, fuelType: 'zoom' })] },
  { name: 'The brick', note: 'Far too heavy. Can you fix it?', parts: [M('satellite', 8, { kg: 60000 }), M('tank', 8, { l: 8 }), M('engine', 8, { type: 'merlin', n: 2 })] }
];
/* A random rocket. rnd: a function giving numbers from 0 to 1. Most fly, some are silly. */
function surprise(rnd = Math.random) {
  const pick = a => a[Math.floor(rnd() * a.length)], wild = rnd() < .35, d = +(1.2 * 8 ** rnd()).toFixed(1), E = (typeof require !== 'undefined' ? require('./parts.js') : root.RocketParts), out = [], n = pick([1, 2, 2, 2, 3]), crew = rnd() < .55;
  if (crew) out.push(M('chute', d, { c: +(11.5 * d).toFixed(1) }), M('capsule', d), M('separator', d)); else out.push(M('nose', d, { l: +(d * (1 + 2 * rnd())).toFixed(1) }), M('satellite', d));
  let above = E.build(out).stages.reduce((a, g) => a + g.dry + g.fuel, 0);
  for (let k = 0; k < n; k++) {
    if (k) out.push(M('separator', d)); const bottom = k === n - 1, type = pick(bottom ? ['merlin', 'raptor', 'rs25', 'rutherford', 'f1', 'redstone'] : ['j2', 'mvac', 'rl10']), e = E.ENGINES[type], l = +(d * (bottom ? 5 + 5 * rnd() : 1.4 + 1.6 * rnd())).toFixed(1), tank = M('tank', d, { l });
    const fuel = .92 * E.disk(d) * l * (1 + e.mix) / (e.mix / 1141 + 1 / E.FUELS[e.fuel].fuel), m = above + 1.08 * fuel, want = m * 9.81 * (wild ? .6 + 3.5 * rnd() : bottom ? 1.35 + .5 * rnd() : .8 + .4 * rnd()), count = Math.max(1, Math.min(37, Math.round(want / (bottom ? e.sl : e.vac)))), power = +Math.max(.05, Math.min(5, want / (count * (bottom ? e.sl : e.vac)))).toFixed(2);
    out.push(tank); if (bottom && rnd() < .7) out.push(M('fins', d, { span: +(d * (.4 + .7 * rnd())).toFixed(1), n: pick([3, 4, 4, 6]) })); if (bottom && rnd() < .35) out.push(M('booster', d, { l: +(l * .7).toFixed(1), d: +(d * .4).toFixed(1) })); out.push(M('engine', d, { type, n: count, power })); above = m + count * power * e.kg;
  }
  return out;
}
const api = { PRESETS, surprise };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RocketPresets = api;
})(typeof self !== 'undefined' ? self : this);
