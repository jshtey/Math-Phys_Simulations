/* Ready-made worlds. Each one only sets the start: the climate, the land, and who is there. After that the same rules run as everywhere else, with new chance every time, so nobody is meant to win.
   The score only counts who is alive. CHOSEN: how many of each there are at the start. The number is given in every card. */
(function (root) {
  'use strict';
  const Eco = root.Eco || require('./world.js'), Z = root.EcoAnimals || require('./animals.js'), P = root.EcoPeople || require('./people.js'), { YEAR } = Eco;
  const MILD = { temp: 11, swing: 9, rain: 2.4, cloud: 0.45 }, SAVANNA = { temp: 24, swing: 4, rain: 1.8, cloud: 0.3 }, JUNGLE = { temp: 25, swing: 2, rain: 6, cloud: 0.65 }, ICE = { temp: -1, swing: 11, rain: 0.9, cloud: 0.55 }, DRY = { temp: 24, swing: 7, rain: 0.7, cloud: 0.15 };
  const KIND = Object.fromEntries(P.KINDS.map(k => [k.name, k])), REAL = Object.fromEntries(Z.LIST.map(a => [a.name, a]));
  // The steps of a start. An animal: ['Lion', 24]. People: ['people', number, age, kind]. Monsters: ['vorrgash', target], ['sweetmaw'].
  const PREY = [['Rabbit', 160], ['White-tailed deer', 60]], HERDS = [['Zebra', 50], ['Rabbit', 120], ['White-tailed deer', 40]], COLD = [['Elk', 30], ['Moose', 14], ['Mountain goat', 40]];
  const LIST = [
    // group, name, picture (left, right, ground), what it is, climate, who is there, sides for the score
    { g: 'Peaceful', name: 'Balanced valley', pic: ['Elk', 'Red fox', 'forest'], says: 'Many plant eaters and a few hunters in a mild valley.', c: MILD, who: [['Rabbit', 160], ['White-tailed deer', 50], ['Elk', 24], ['Bison', 12], ['Red fox', 14], ['Wolf', 6], ['Raccoon', 20]] },
    { g: 'Peaceful', name: 'Deer meadow', pic: ['White-tailed deer', 'Rabbit', 'meadow'], says: 'Nobody hunts here. What stops the herds from growing?', c: MILD, who: [['Rabbit', 80], ['White-tailed deer', 40], ['Mountain goat', 30]] },
    { g: 'Peaceful', name: 'Savanna', pic: ['Giraffe', 'Zebra', 'desert'], says: 'Zebras, giraffes and elephants, with a few lions.', c: SAVANNA, who: [['Zebra', 60], ['Giraffe', 14], ['African elephant', 10], ['Rabbit', 80], ['Lion', 8]] },
    { g: 'Peaceful', name: 'Rainforest', pic: ['Jaguar', 'Palm', 'forest'], says: 'Warm and wet, with thick trees and hidden cats.', c: JUNGLE, who: [['Wild boar', 50], ['White-tailed deer', 50], ['Rabbit', 100], ['Jaguar', 8], ['Raccoon', 20]], plant: ['Bamboo', 'Palm'] },
    { g: 'Peaceful', name: 'Farm village', pic: ['people:2', 'home:2', 'meadow'], says: 'The first farmers, deer and rabbits.', c: MILD, who: [['people', 40, 2, 'Farmers'], ['Rabbit', 100], ['White-tailed deer', 40]] },
    { g: 'Peaceful', name: 'Human world', pic: ['people:17', 'home:17', 'meadow'], says: 'Computer-age towns share the valley with what wild life is left.', c: MILD, who: [['people', 160, 17], ['Rabbit', 100], ['White-tailed deer', 30], ['Red fox', 8], ['Raccoon', 20]] },
    { g: 'Survival', name: 'Ice age', pic: ['Bison', 'people:0', 'snowy'], says: 'Cave people and big game in the cold.', c: ICE, who: [['Bison', 30], ['Moose', 14], ['Elk', 30], ['Wolf', 10], ['people', 30, 0, 'Ice people']] },
    { g: 'Survival', name: 'The long drought', pic: ['Camel', 'Kangaroo', 'desert'], says: 'Hardly any rain. Who finds water?', c: DRY, who: [['Camel', 20], ['Kangaroo', 40], ['Zebra', 30], ['Rabbit', 100], ['Lion', 6]], plant: ['Cactus'] },
    { g: 'Survival', name: 'The last rabbits', pic: ['Rabbit', 'Red fox', 'meadow'], says: '40 rabbits and 6 hungry foxes, all in one corner of an empty valley.', near: true, c: MILD, who: [['Rabbit', 40], ['Red fox', 6]], sides: ['Rabbit', 'Red fox'] },
    { g: 'Survival', name: 'Among the beasts', pic: ['people:0', 'Lion', 'forest'], says: 'Thirty cave people among lions, wolves and bears.', c: MILD, who: [...PREY, ['Lion', 12], ['Wolf', 14], ['Grizzly bear', 8], ['people', 30, 0]], sides: ['people', 'Lion', 'Wolf', 'Grizzly bear'] },
    { g: 'Survival', name: 'Poison garden', pic: ['Poison ivy', 'White-tailed deer', 'forest'], says: 'Most of what grows here is poisonous.', c: MILD, who: [['White-tailed deer', 60], ['Rabbit', 100], ['Mountain goat', 30]], plant: ['Poison ivy', 'Poison ivy', 'Poison ivy'] },
    { g: 'Survival', name: 'After the volcano', pic: ['lava', 'Mountain goat', 'rocky'], says: 'Lava and ash over the whole valley, and a few that got away.', c: MILD, who: [['Mountain goat', 24], ['Rabbit', 40], ['Red fox', 4]], stuff: [['lava', 5, 5], ['dust', 14, 9]] },
    { g: 'Versus', name: 'Lions against wolves', pic: ['Lion', 'Wolf', 'meadow', 1], says: '5 lions and 90 wolves, with the same prey for both. Both hunt in packs.', c: MILD, who: [...HERDS, ['Lion', 5], ['Wolf', 90]], sides: ['Lion', 'Wolf'] },
    { g: 'Versus', name: 'Bears against tigers', pic: ['Grizzly bear', 'Tiger', 'forest', 1], says: '8 grizzly bears and 30 tigers.', c: MILD, who: [...PREY, ['Elk', 30], ['Grizzly bear', 8], ['Tiger', 30]], sides: ['Grizzly bear', 'Tiger'] },
    { g: 'Versus', name: 'Polar bears against grizzly bears', pic: ['Polar bear', 'Grizzly bear', 'snowy', 1], says: '12 of each, where the cold land meets the mild one.', c: { temp: 5, swing: 10, rain: 2, cloud: 0.5 }, who: [['Elk', 40], ['White-tailed deer', 50], ['Rabbit', 120], ['Polar bear', 12], ['Grizzly bear', 12]], sides: ['Polar bear', 'Grizzly bear'] },
    { g: 'Versus', name: 'Elephants against lions', pic: ['African elephant', 'Lion', 'desert', 1], says: '8 elephants and 60 hungry lions, with few zebras.', c: SAVANNA, who: [['African elephant', 8], ['Zebra', 24], ['Lion', 60]], sides: ['African elephant', 'Lion'] },
    { g: 'Versus', name: 'Cheetahs against leopards', pic: ['Cheetah', 'Leopard', 'meadow', 1], says: 'Speed against stealth, 20 of each.', c: SAVANNA, who: [...HERDS, ['Cheetah', 20], ['Leopard', 20]], sides: ['Cheetah', 'Leopard'] },
    { g: 'Versus', name: 'Giants against tiny people', pic: ['kind:Giants', 'kind:Tiny people', 'meadow', 1], says: '40 giants and 40 tiny people. They do not fight, but they need the same food.', c: MILD, who: [...PREY, ['Elk', 30], ['people', 40, 0, 'Giants'], ['people', 40, 0, 'Tiny people']], sides: ['kind:Giants', 'kind:Tiny people'] },
    { g: 'Versus', name: 'People against Sweetmaw', pic: ['people:0', 'maw', 'forest', 1], says: '60 cave people live next to the plant that smells so sweet.', c: MILD, who: [...PREY, ['people', 60, 0], ['sweetmaw', 'people']], sides: ['people', 'sweetmaw'] },
    { g: 'Versus', name: 'Vorrgash against cave people', pic: ['vorrgash', 'people:0', 'meadow', 1], says: '120 cave people, and it hunts only them.', c: MILD, who: [...PREY, ['people', 120, 0], ['vorrgash', 'people']], sides: ['vorrgash', 'people'] },
    { g: 'Versus', name: 'Vorrgash against the computer age', pic: ['vorrgash', 'people:17', 'meadow', 1], says: '250 people with modern weapons, and it hunts only them.', c: MILD, who: [...PREY, ['people', 250, 17], ['vorrgash', 'people']], sides: ['vorrgash', 'people'] },
    { g: 'Versus', name: 'Vorrgash against monster hunters', pic: ['vorrgash', 'kind:Monster hunters', 'rocky', 1], says: '300 monster hunters. It is close.', c: MILD, who: [...PREY, ['people', 300, 0, 'Monster hunters'], ['vorrgash', null]], sides: ['vorrgash', 'people'] },
    { g: 'Versus', name: 'Vorrgash against the big cats', pic: ['vorrgash', 'Tiger', 'forest', 1], says: 'Lions, tigers, jaguars and leopards. Can any of them stay away from it?', c: MILD, who: [...HERDS, ['Lion', 16], ['Tiger', 14], ['Jaguar', 14], ['Leopard', 16], ['vorrgash', null]], sides: ['vorrgash', 'Lion', 'Tiger', 'Jaguar', 'Leopard'] },
    { g: 'Versus', name: 'Vorrgash against elephants', pic: ['vorrgash', 'African elephant', 'desert', 1], says: '40 elephants, and it hunts only them. They cannot hurt it.', c: SAVANNA, who: [['African elephant', 40], ['Zebra', 30], ['vorrgash', 'African elephant']], sides: ['vorrgash', 'African elephant'] },
    { g: 'Versus', name: 'Vorrgash against Vorrgash', pic: ['vorrgash', 'vorrgash', 'rocky', 1], says: 'Two of them, and only one valley.', c: MILD, who: [...HERDS, ['vorrgash', null, 0.12], ['vorrgash', null, 0.88]], sides: ['vorrgash', 'vorrgash:2'] },
    { g: 'Versus', name: 'Vorrgash against Sweetmaw', pic: ['vorrgash', 'maw', 'forest', 1], says: 'The beast that eats everything meets the plant that eats everything.', c: MILD, who: [...HERDS, ['sweetmaw', 'big'], ['vorrgash', 'maw']], sides: ['vorrgash', 'sweetmaw'] },
    { g: 'Chaos', name: 'Everybody at once', pic: ['Polar bear', 'Giraffe', 'meadow'], says: 'All 24 real animals, people, Vorrgash and Sweetmaw.', c: MILD, who: [...Z.LIST.map(a => [a.name, 0]), ['people', 40, 0], ['sweetmaw', null], ['vorrgash', null]] },
    { g: 'Chaos', name: 'Disaster valley', pic: ['fire', 'lava', 'rocky'], says: 'Something goes wrong every two months or so.', c: MILD, who: [...HERDS, ['Wolf', 8], ['people', 60, 5]], woe: 60 },
    { g: 'Chaos', name: 'Rampage in the Middle Ages', pic: ['vorrgash', 'home:9', 'meadow'], says: '200 people in the age of castles, and Vorrgash in a rage.', c: MILD, who: [...PREY, ['people', 200, 9], ['vorrgash', null]], rage: true, sides: ['vorrgash', 'people'] },
    { g: 'Chaos', name: 'Summer of fire', pic: ['fire', 'Zebra', 'desert'], says: 'Hot and dry, with a new fire every month or so.', c: { temp: 22, swing: 9, rain: 1.1, cloud: 0.2 }, who: [...HERDS, ['Lion', 8], ['people', 40, 1]], woe: 35, only: ['fire'] }
  ];
  const GROUPS = ['Peaceful', 'Survival', 'Versus', 'Chaos'], NAMES = { people: 'People', vorrgash: 'Vorrgash', 'vorrgash:2': 'The other Vorrgash', sweetmaw: 'Sweetmaw' }, sideName = s => NAMES[s] || (s.startsWith('kind:') ? s.slice(5) : s + 's').replace('Wolfs', 'Wolves').replace('foxs', 'foxes');
  /* A surprise: a climate, one to three duels or crowds, and sometimes a monster, a plant or bad luck. u() gives chance from 0 to 1. */
  function surprise(u) {
    const pick = L => L[(u() * L.length) | 0], climates = [['a mild valley', MILD, 'forest'], ['the savanna', SAVANNA, 'desert'], ['the rainforest', JUNGLE, 'forest'], ['an ice age', ICE, 'snowy'], ['a drought', DRY, 'desert']], [place, c, ground] = pick(climates), hunters = Z.LIST.filter(a => Eco.GENES[3].to(a.genes[3]) > 0.35).map(a => a.name), eaters = Z.LIST.map(a => a.name).filter(n => !hunters.includes(n));
    const out = [], one = () => { const r = u(); if (r < 0.45) { const n = pick(hunters); return [n, [n, 10 + ((u() * 14) | 0)], n]; } if (r < 0.75) { const k = pick(P.KINDS).name; return ['kind:' + k, ['people', 30 + ((u() * 60) | 0), (u() * 19) | 0, k], 'kind:' + k]; } if (r < 0.88) return ['vorrgash', ['vorrgash', null], 'vorrgash']; return ['sweetmaw', ['sweetmaw', null], 'maw']; };
    while (out.length < 2) { const q = one(); if (!out.some(p => p[0] === q[0])) out.push(q); } const food = [pick(eaters), pick(eaters), 'Rabbit'].filter((n, k, L) => L.indexOf(n) === k), woe = u() < 0.3 ? 25 + ((u() * 40) | 0) : 0;
    return { g: 'Surprise', name: `${sideName(out[0][0])} against ${sideName(out[1][0]).replace(/^People$/, 'people')}`, pic: [out[0][2], out[1][2], ground, 1], says: `In ${place}${woe ? ', with a disaster every month or so' : ''}. Nobody has tried this one before.`, c, who: [...food.map(n => [n, 0]), out[0][1], out[1][1]], sides: [out[0][0], out[1][0]], woe };
  }
  // Fills an empty world. Give the world this first: { lands: true, arrivals: false }.
  function build(w, p) {
    const { W, H, rnd } = w, scale = Math.min(1, W * H / 16000) ** 0.5, spots = [], place = far => { for (let k = 0; ; k++) { const x = W * (0.12 + 0.76 * rnd()), y = H * (0.14 + 0.72 * rnd()); if (k > 80 || (w.water[w.cellOf(x, y)] < Eco.BUCKET + 40 && w.warm[w.cellOf(x, y)] > -3 && !spots.some(s => Math.hypot(s[0] - x, s[1] - y) < far * (1 - k / 90)))) { spots.push([x, y]); return [x, y]; } } };
    w.climate = Object.assign({}, p.c); w.start(0); const homes = [];
    for (const n of p.plant || []) for (let k = 0; k < 9; k++) w.plant(w.newPlant(Object.assign({ real: true }, root.EcoPlants.REAL.find(r => r.name === n))), W * rnd(), H * rnd(), 5 + 6 * rnd());
    for (const [k, R, many] of p.stuff || []) for (let q = 0; q < many; q++) w.paint(k, W * rnd(), H * rnd(), R, 0.6);
    for (const q of p.who) {
      if (q[0] === 'people') { const total = Math.min(w.people.cap - w.people.list.length, q[1]), tr = q[3] ? Object.assign({}, KIND[q[3]].tr, { kind: q[3] }) : null, groups = Math.max(1, Math.round(total / (q[2] > 4 ? 60 : q[3] === 'Monster hunters' ? 400 : 20))); for (let k = 0; k < groups; k++) { const [x, y] = place(26), before = w.people.best; w.people.best = 0; const c = w.people.release(tr, x, y, Math.floor((total + k) / groups), q[2]); w.people.best = before; homes.push(c); } }
      else if (q[0] === 'vorrgash') { const t = q[1] === 'people' ? { type: 'people' } : q[1] === 'maw' ? { type: 'maw' } : q[1] ? { type: 'species', id: w.species.find(s => s.real === q[1]).id } : null, b = w.unleash(q[2] ? W * q[2] : W * (rnd() < 0.5 ? 0.06 : 0.94), H * (0.2 + 0.6 * rnd()), 2, t); if (b && w.beasts.length > 1) b.side = 2; if (p.rage) w.rampage(b); }
      else if (q[0] === 'sweetmaw') { if (q[1] === 'people' && homes.length) w.sprout(Math.min(W - 6, homes[0].x + 11), homes[0].y); else { const [x, y] = place(20); w.sprout(x, y); if (q[1] === 'big') w.plant(w.maw.id, x, y, 3.2); } }
      else { const a = REAL[q[0]], n = q[1] || w.groupSize(a.genes), total = Math.max(2, Math.round(n * (q[1] ? 1 : scale))), groups = total > 40 ? 3 : total > 16 ? 2 : 1; w.squeeze = true; for (let k = 0; k < groups; k++) { const [x, y] = p.near && spots.length ? [spots[0][0] + 6 * (rnd() - 0.5), spots[0][1] + 6 * (rnd() - 0.5)] : place(14); Z.release(w, a, Math.floor((total + k) / groups), x, y); } w.squeeze = false; }
    }
    w.woe = p.woe ? { every: p.woe, only: p.only || null } : null; w.match = p.sides ? { sides: p.sides, since: w.day, most: [], over: null, left: null } : null; if (w.match) score(w); return w;
  }
  // How many of each side are alive. A species that grew out of a side still counts for it.
  function score(w) {
    const m = w.match, of = s => { while (s && !s.real && s.split && s.parent) s = typeof s.parent === 'object' ? s.parent : w.species[s.parent]; return s ? s.real || s.was : null; };
    const heads = {}; for (let i = 0; i < w.n; i++) if (!w.a.dead[i]) heads[w.a.sp[i]] = (heads[w.a.sp[i]] || 0) + 1; const folk = w.people.list.filter(p => !p.dead);
    const n = m.sides.map(q => q === 'people' ? folk.length : q.startsWith('kind:') ? folk.filter(p => p.tr && p.tr.kind === q.slice(5)).length : q === 'vorrgash' ? (m.sides.includes('vorrgash:2') ? w.beasts.filter(b => b === w.beasts.find(x => x.side !== 2)).length : w.beasts.length) : q === 'vorrgash:2' ? w.beasts.filter(b => b.side === 2).length : q === 'sweetmaw' ? (w.maw ? 1 : 0) : w.species.reduce((t, s) => t + (heads[s.id] && of(s) === q ? heads[s.id] : 0), 0));
    n.forEach((v, k) => { m.most[k] = Math.max(m.most[k] || 0, v); }); m.now = n; return n;
  }
  function add(w) {
    w.match = null; w.woe = null;
    w.extras.push(() => {
      if (w.woe && w.rnd() < 1 / w.woe.every) { const L = w.woe.only || ['fire', 'flood', 'quake', 'tornado', 'volcano', 'meteor'], k = L[(w.rnd() * L.length) | 0]; w.disaster(k, 0.15 + 0.5 * w.rnd()); }
      const m = w.match; if (!m || m.over) return; const n = score(w), alive = m.sides.filter((q, k) => n[k] > 0); if (alive.length > 1) return;
      m.over = w.day; m.left = alive[0] || (m.sides.includes('vorrgash') && w.beastEnd && w.beastEnd.day === w.day && w.beastEnd.why === 'done' ? 'vorrgash' : null); const y = (w.day - m.since) / YEAR, after = y < 0.25 ? Math.max(1, w.day - m.since) + ' days' : y.toFixed(1) + ' years'; if (w.tell) w.tell(m.left ? `Only one side is left after ${after}: ${sideName(m.left).toLowerCase().replace('vorrgash', 'Vorrgash').replace('sweetmaw', 'Sweetmaw')}.` : `Nobody is left after ${after}.`);
    });
  }
  root.EcoPresets = { add, build, score, surprise, sideName, LIST, GROUPS }; if (typeof module !== 'undefined') module.exports = root.EcoPresets;
})(typeof window !== 'undefined' ? window : globalThis);
