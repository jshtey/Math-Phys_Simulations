/* People. They live in camps, eat what the land gives, have children, grow old, and learn.
   Their food, energy and matter follow the same accounts as the animals'. How they learn has no law of nature behind it:
   the ages, and when they come, are made up for this model.
   MEASURED marks a published law or number, with its source. CHOSEN marks a number picked for this model. */
(function (root) {
  'use strict';
  const Eco = root.Eco || require('./world.js'), DANGER = root.EcoDanger || require('./danger.js'), { E_WET, E_DRY, DRY, YEAR } = Eco;

  const GROWN = 55, BABY = 3.3;             // CHOSEN: kg of an adult and of a newborn
  const PAL = 2.02;                         // MEASURED: a day's energy as a multiple of resting, mean of Hadza women (1.78) and men (2.26) (Pontzer and others 2012)
  const BAND = 30;                          // CHOSEN: people who arrive together, about 6 to a camp. Fewer come where little grows. Foraging bands are often given as 25 to 50, so one camp here is more like a few families
  const WOMB = 18, LAST = 42;               // CHOSEN: years of age between which women have children
  /* What a home that is hit does to the people in it. LETHAL: share of those inside who die when it falls. CHOSEN: the rest. LOSS: share of its food that is lost. Half the people are at home. WORK: days one person needs to build a home again. */
  const LETHAL = { quake: 0.1, tornado: 0.1, fire: 0.05, flood: 0.05, volcano: 0.3, meteor: 0.3 }, LOSS = { storm: 0.5, lightning: 0.4, hail: 0.2, quake: 0.3, tornado: 0.6, fire: 0.9, flood: 0.8, volcano: 0.9, meteor: 0.9 }, INSIDE = 0.5, WORK = 60;
  const BIRTH = 0.012;                      // MEASURED: about 1.2 mothers died in 100 births in England before 1800 (Cambridge Group for the History of Population)
  const HARVEST = 0.3, SPARE = 1.2, WILD = 0.27;        // CHOSEN: spread of harvests from year to year, as a share of a normal one, and how much more than a year's food a normal one gives. WILD: farmers have little time to gather, so they bring this share of what foragers do. Two bad years in a row are what brings famine, as in medieval England (Campbell and Ó Gráda 2011)
  const DEADLY = 0.18;                      // CHOSEN: the share of a camp that a fever kills. How often one comes is in the ages, below. That crowded, settled people have more of it is well known; the numbers are mine
  const RARE = 25;                          // CHOSEN: hunters leave a species alone when fewer than this are left. Real hunters often did not
  /* The ages, with real dates for Britain, in years (BC below zero). MEASURED: when each began.
     Cave people: people back in Gough's Cave about 14,700 years ago (radiocarbon dates published in 2009). Stone Age hunters: after the ice, 9500 BC; farming 4000 BC (Wessex Archaeology). Stone villages: Skara Brae, about 3180 BC. Copper about 2450 BC, bronze about 2200 BC. Iron 800 BC, Romans AD 43 to about 410 (English Heritage).
     Castles: 1066. Renaissance: the Tudors, 1485. Age of Sail: Drake sets out around the world, 1577. First factories: Cromford Mill, 1771. Steam: Liverpool and Manchester Railway, 1830. Electric: Godalming's public supply, 1881. Cars: Ford at Trafford Park, 1911. Jets: the Comet, 1952. Computers: the BBC Micro, 1981. Internet: the first website, 1991. Other lands had other dates.
     life: old: FITTED together with ill, so that a newborn can expect 35 to 40 years in 1600 to 1800 (Cambridge Group), about 40 in 1841 (Office for National Statistics), 50 in 1901 to 1910 and 69 in 1950 to 1952 (Hansard, 17 March 1977) and 81 in 2021 to 2023 (ONS). ill is the risk of illness and accidents and old the risk of old age, both against foragers. The years between are CHOSEN.
     kids: children per woman who lives through all her fertile years. MEASURED for the last three: 2.9 in 1964, 1.7 and 1.5 near 2001 and now (ONS). The others are CHOSEN.
     birth: mothers who die per birth. MEASURED: 1.2% before 1800, 0.45% from 1850 to 1935 (Loudon 1986). CHOSEN after that.
     brought: share of the food that comes from outside the valley. MEASURED: 38% now, 22% in 1984 (Defra, NFU). CHOSEN before 1980.
     CHOSEN: all the other numbers. gather: kg dry a worker can bring in a day; share: part of the plants in a cell that people can eat; hunt: chance of a kill for a hunter each day;
     guard: chance that a person on watch kills an animal each day when too many crowd the camp; cull: chance a day for each worker of killing a large hunter in reach, however rare (wolves, bears and lynx were all wiped out in Britain, wolves with bounties). spare: how rare a species must be before people leave it alone, against the first ages;
     big: kg of the largest prey; range: cells walked from camp; cook: part of the food that the body can use; half: °C either side of 24 that clothes and homes cover;
     field: cells farmed for each person; crop: part of the harvest that is food; land: how much of the valley they farm, against the Rules slider (10%). Today 52% of the UK is farmland and 7% is built on (ONS);
     fever: chance of an outbreak in a camp of 10 in a year; arms: chance that an attack by an animal kills; pull: how fast newcomers come; camp: people before a camp splits. */
  const AGES = [
    { name: 'Cave people', from: -12700, does: 'live in caves, keep a fire, gather plants and hunt with stone and spear' },
    { name: 'Stone Age hunters', from: -9500, gather: 2, share: 0.022, hunt: 0.014, guard: 0.04, big: 800, range: 30, cook: 0.8, half: 27, does: 'have bows, tents and sewn clothes, and hunt big animals' },
    { name: 'First farmers', from: -4000, gather: 1.8, share: 0.02, hunt: 0.01, guard: 0.05, range: 26, cook: 0.85, half: 29, field: 24, crop: 0.32, kids: 6.6, camp: 10, fever: 0.05, does: 'clear shrubs, sow fields, store the harvest and keep tame animals' },
    { name: 'Stone villages', from: -3180, field: 23, crop: 0.33, camp: 11, land: 1.05, fever: 0.055, does: 'build houses of stone with beds and a hearth, side by side' },
    { name: 'Copper Age', from: -2450, hunt: 0.008, guard: 0.065, cook: 0.86, half: 30, field: 22, crop: 0.35, land: 1.1, fever: 0.06, does: 'make their first metal tools, from copper' },
    { name: 'Bronze Age', from: -2200, hunt: 0.007, guard: 0.08, range: 24, cook: 0.87, half: 31, field: 20, crop: 0.38, camp: 12, land: 1.2, fever: 0.07, does: 'mix copper and tin into bronze, and live in round houses' },
    { name: 'Iron Age', from: -800, hunt: 0.006, guard: 0.1, range: 22, cook: 0.88, half: 32, field: 17, crop: 0.45, camp: 13, land: 1.3, fever: 0.08, arms: 0.35, does: 'plow with iron, so each field gives more' },
    { name: 'Roman Age', from: 43, guard: 0.12, half: 34, field: 16, crop: 0.5, camp: 18, land: 1.6, cull: 0.0005, arms: 0.3, pull: 2, does: 'build roads, tiled houses and towns' },
    { name: 'Early Middle Ages', from: 410, guard: 0.12, half: 33, field: 15, crop: 0.52, camp: 16, land: 1.45, pull: 1.5, does: 'live in timber halls and villages. The Roman towns lie empty' },
    { name: 'Age of Castles', from: 1066, hunt: 0.007, guard: 0.15, range: 24, cook: 0.89, field: 14, crop: 0.55, camp: 24, land: 2, fever: 0.1, cull: 0.001, arms: 0.27, pull: 3, spare: 0.6, does: 'clear more forest, use heavy plows and water mills, and build castles' },
    { name: 'Renaissance', from: 1485, hunt: 0.008, guard: 0.17, half: 35, field: 13.5, crop: 0.57, camp: 27, land: 2.15, cull: 0.0015, arms: 0.22, ill: 0.85, spare: 0.4, does: 'print books, build brick chimneys and hunt with the first guns' },
    { name: 'Age of Sail', from: 1577, hunt: 0.01, guard: 0.2, half: 36, field: 13, crop: 0.6, camp: 31, land: 2.4, cull: 0.002, arms: 0.18, ill: 0.75, kids: 6, pull: 4, does: 'sail around the world and bring back new crops, such as potatoes' },
    { name: 'First factories', from: 1771, hunt: 0.012, guard: 0.25, cook: 0.9, half: 37, field: 12.5, crop: 0.62, camp: 39, land: 2.8, fever: 0.11, arms: 0.13, ill: 0.68, kids: 5.8, pull: 6, brought: 0.05, does: 'spin and weave in mills, and crowd into towns' },
    { name: 'Steam Age', from: 1830, hunt: 0.012, half: 38, field: 12.3, crop: 0.64, camp: 46, land: 3.2, fever: 0.1, arms: 0.1, ill: 0.64, kids: 5, pull: 7, brought: 0.2, birth: 0.0045, does: 'ride trains, burn coal and light gas lamps' },
    { name: 'Electric Age', from: 1881, hunt: 0.01, guard: 0.28, cook: 0.92, half: 39, field: 12, crop: 0.66, camp: 51, land: 3.6, fever: 0.06, cull: 0.0015, arms: 0.07, ill: 0.42, kids: 3.7, brought: 0.4, does: 'have electric light, clean water and drains' },
    { name: 'Cars and planes', from: 1911, hunt: 0.008, half: 41, field: 11.7, crop: 0.68, camp: 56, land: 3.8, fever: 0.03, cull: 0.001, arms: 0.05, ill: 0.27, old: 0.85, kids: 2.4, brought: 0.45, does: 'drive cars and tractors, and take off in the first planes' },
    { name: 'Jet Age', from: 1952, hunt: 0.004, cook: 0.93, half: 44, field: 11.4, crop: 0.7, camp: 60, land: 4, fever: 0.01, cull: 0.0003, arms: 0.04, ill: 0.07, old: 0.6, kids: 2.9, brought: 0.35, birth: 0.0005, spare: 1, does: 'have vaccines, plastics, tower blocks and jets' },
    { name: 'Computer Age', from: 1981, hunt: 0.002, half: 46, field: 11, crop: 0.72, camp: 63, land: 4.1, cull: 0, arms: 0.03, ill: 0.045, old: 0.42, kids: 1.7, brought: 0.25, birth: 0.0001, spare: 2, does: 'use computers, and protect rare animals by law' },
    { name: 'Internet Age', from: 1991, hunt: 0.0015, half: 48, field: 10.8, camp: 66, land: 4.2, ill: 0.02, old: 0.25, kids: 1.5, brought: 0.38, does: 'are all online, with wind turbines and solar roofs' },
    /* FROM HERE ON EVERYTHING IS MADE UP: names, dates, numbers and what they can do. Nobody knows what comes after today.
       safe: the share of all weather and natural disasters that their homes, warnings and shelters keep off people. It grows until, in the last age, nobody dies of them. It protects people and homes, not the land and not the animals. */
    { name: 'Drone Age', from: 2026, hunt: 0.001, guard: 0.32, half: 50, field: 10.4, crop: 0.74, camp: 68, land: 4, ill: 0.018, old: 0.23, kids: 1.6, arms: 0.02, spare: 3, safe: 0.3, does: 'have drones that carry parcels and watch the weather, and robots in the fields' },
    { name: 'Robot Age', from: 2060, hunt: 0, guard: 0.36, half: 52, field: 9.8, crop: 0.76, camp: 70, land: 3.7, ill: 0.015, old: 0.2, arms: 0.015, safe: 0.5, does: 'live with robots, ride trains that float on magnets, and close steel shutters in a storm' },
    { name: 'Fusion Age', from: 2100, guard: 0.4, half: 55, field: 9, crop: 0.78, camp: 72, land: 3.4, ill: 0.012, old: 0.17, arms: 0.01, safe: 0.7, does: 'have power from fusion, grow food in towers, and send craft to push meteors away' },
    { name: 'Dome Age', from: 2150, half: 60, field: 8, crop: 0.8, camp: 74, land: 3, ill: 0.01, old: 0.15, arms: 0.005, safe: 0.85, does: 'live under clear domes that keep out storms, floods and ash' },
    { name: 'Rocket Age', from: 2200, half: 64, field: 7.4, camp: 76, land: 2.8, ill: 0.008, old: 0.13, safe: 0.92, does: 'fly rockets every day and have satellites that see every danger coming' },
    { name: 'Moon Age', from: 2300, half: 68, field: 6.8, crop: 0.82, camp: 78, land: 2.6, ill: 0.006, old: 0.12, safe: 0.96, does: 'have towns on the Moon, and domes that stand on springs against earthquakes' },
    { name: 'Sky Lift Age', from: 2450, half: 72, field: 6.2, camp: 80, land: 2.4, ill: 0.005, old: 0.11, safe: 0.99, does: 'ride a lift on a cable up to space' },
    { name: 'Star Age', from: 2700, half: 80, field: 5.6, crop: 0.84, camp: 82, land: 2.2, ill: 0.004, old: 0.1, safe: 1, does: 'send ships to the stars, and live through any weather or natural disaster. This is as far as they go' }
  ];
  // What a row leaves out is as in the age before.
  AGES.reduce((was, A) => { for (const k in was) if (!(k in A)) A[k] = was[k]; return A; }, { gather: 1.9, share: 0.02, hunt: 0.012, guard: 0, big: 150, range: 26, cook: 0.72, half: 22, field: 0, crop: 0, ill: 1, old: 1, kids: 5.6, camp: 9, land: 1, brought: 0, fever: 0.02, cull: 0, arms: 0.4, pull: 1, spare: 1, birth: BIRTH, safe: 0 });
  /* For the jump. fill: the share of the room that people fill, spread: how much that varies, wild: animals left, against the first ages. FITTED roughly: 4 worlds for each age, each run day by day for 8 years. */
  [[0.93, 0.05, 1], [0.91, 0.05, 1], [0.82, 0.1, 1], [0.83, 0.1, 0.9], [0.78, 0.1, 0.85], [0.71, 0.1, 0.75], [0.66, 0.1, 0.65], [0.68, 0.1, 0.6], [0.64, 0.12, 0.6], [0.69, 0.1, 0.55], [0.67, 0.11, 0.5], [0.64, 0.13, 0.42], [0.62, 0.16, 0.36], [0.93, 0.03, 0.22], [0.94, 0.03, 0.18], [0.95, 0.03, 0.16], [0.95, 0.03, 0.14], [0.95, 0.03, 0.13], [0.95, 0.03, 0.12], ...[0.14, 0.17, 0.21, 0.26, 0.3, 0.34, 0.38, 0.42].map(wild => [0.95, 0.03, wild])].forEach(([fill, spread, wild], k) => Object.assign(AGES[k], { fill, spread, wild }));
  const FARM = 2, ROADS = 7, RAIL = 13;     // the first ages with fields, with roads and with trains
  // One age is one level. The last one runs to the year 3000 and stays there. There was no year 0, so the years from BC to AD are one fewer.
  const TOP = AGES.length - 0.001, NOW = 19, END = 3000, start = k => k < AGES.length ? AGES[k].from : END, span = k => start(k + 1) - start(k) - (start(k) < 0 && start(k + 1) > 0 ? 1 : 0);
  const dateOf = level => { const k = Math.min(AGES.length - 1, Math.floor(level)); let y = Math.round(start(k) + (level - k) * span(k)); if (start(k) < 0 && y >= 0) y++; return y; };
  const later = (level, years) => { while (years > 0 && level < TOP) { const k = Math.floor(level), left = (k + 1 - level) * span(k); if (years < left) return level + years / span(k); years -= left; level = k + 1; } return Math.min(TOP, level); };
  /* Chance of dying in a year at age y, in three parts (the shape is Siler's, 1979): dangerous first years, a steady risk, and old age that doubles every 8.1 years. MEASURED: the 8.1.
     FITTED: the other numbers, so that 57% live to 15, and foragers have 37.7 years left at 15 and 20.7 at 45 (Gurven and Kaplan 2007, Table 2). As a check, 36% then live to 45, as in the paper. See test2.js. */
  const risk = (y, ill, life = 1, old = 1) => ill * (0.2661 * Math.exp(-y / 1.4) + 0.01231) + old * 0.00016216 / life * Math.exp(Math.LN2 / 8.1 * y / life);
  /* People from the lab. Everyone else has no traits (tr is null) and lives by the rules as they were.
     CHOSEN: which traits there are, how far they go, and what they do. Prices: body size costs food by Kleiber's law, like for every animal. Walking further costs what walking costs (Taylor and others 1982), on top of WALKS km a day.
     A longer life and a wider comfort range cost upkeep, as they do for the animals. Skill at hunting and more children have no price of their own, except that each child's body comes out of its mother's. */
  const TRAITS = [
    { key: 'size', name: 'Body size', lo: 0.3, hi: 4, step: 0.05 },
    { key: 'speed', name: 'Speed', lo: 0.3, hi: 7, step: 0.1 },
    { key: 'life', name: 'Life span', lo: 0.4, hi: 5, step: 0.1 },
    { key: 'kids', name: 'Children', lo: 0, hi: 4, step: 0.1 },
    { key: 'cold', name: 'Heat and cold', lo: -10, hi: 30, step: 1, plain: 0 },
    { key: 'hunt', name: 'Hunting skill', lo: 0, hi: 20, step: 0.5 }
  ], WALKS = 8;
  /* Ready-made kinds of people. The first five are ways of life, the others are fantasy. CHOSEN: every number, and which age a kind starts in. None stands for a real people or nation.
     name, the age they start in at least, what differs from an ordinary person, the color of their clothes, what they are like. */
  const KINDS = [
    ['Hunters', 1, { hunt: 3, speed: 1.3 }, '#d2553f', 'Good with bow and spear, and they walk far.'],
    ['Gatherers', 0, { speed: 1.6 }, '#7fae3c', 'They look for food further from camp.'],
    ['Farmers', 2, { kids: 1.3 }, '#e0b23c', 'They have fields and more children.'],
    ['Herders', 2, { cold: 6, speed: 1.4 }, '#c98be0', 'Used to all weather. They can tame animals.'],
    ['Builders', 6, { cold: 8, size: 1.1 }, '#4f9bd9', 'They start with iron tools and good homes.'],
    ['Giants', 0, { size: 3.5, hunt: 4 }, '#ff7a3a', 'Made up. Almost 200 kg, and always hungry.'],
    ['Tiny people', 0, { size: 0.3, kids: 1.5 }, '#5fe0c0', 'Made up. They need little food, but many hunters can catch them.'],
    ['Speed runners', 0, { speed: 6, hunt: 2 }, '#ffe14a', 'Made up. They run everywhere and burn a lot of energy.'],
    ['Ice people', 0, { cold: 25, size: 1.2 }, '#bfe6ff', 'Made up. The cold hardly touches them.'],
    ['Long-lived', 0, { life: 4, kids: 0.7 }, '#f2f2f2', 'Made up. They grow old four times as slowly.'],
    ['Monster hunters', 1, { hunt: 15, speed: 2, size: 1.4 }, '#b04aff', 'Made up. All grown up. With 30 or more they go after Vorrgash together, and it takes about 300 to win.']
  ].map(([name, level, t, color, does]) => ({ name, level, color, does, tr: Object.assign(Object.fromEntries(TRAITS.map(q => [q.key, q.plain === undefined ? 1 : q.plain])), t) }));
  const plainOf = t => t.plain === undefined ? 1 : t.plain, isPlain = tr => !tr || TRAITS.every(t => tr[t.key] === plainOf(t));
  const chase = tr => tr ? tr.hunt * 2 * tr.speed * tr.speed / (1 + tr.speed * tr.speed) : 1;        // CHOSEN: speed helps a hunter by the same curve as it helps an animal
  // MJ a person spends in a day. cold is the factor for someone without traits.
  function spends(p, cold, T, half) {
    const tr = p.tr; if (!tr) return Eco.resting(p.m) * PAL * cold;
    return Eco.resting(p.m) * PAL * Eco.heatFactor(T, 24, Math.max(2, half + tr.cold)) * (1 + 0.08 * Math.log2(tr.life) + 0.01 * tr.cold) + Eco.walkCost(p.m, (tr.speed - 1) * WALKS * 1000);
  }
  function expect(from, ill, old = 1) { let l = 1, t = 0; for (let y = from; y < 115; y += 0.05) { t += l * 0.05; l *= Math.exp(-risk(y, ill, 1, old) * 0.05); } return t; }

  const CALM = 0.02;        // MADE UP: how often an animal that nobody disturbed attacks, against an upset one
  // MADE UP: how hostile a kind is that has no value of its own. Big and fearless ones more, and hunters more.
  const temper = g => Math.max(0.02, Math.min(1, 0.45 * (1 - g[6]) * Math.min(1, Math.sqrt(Eco.GENES[0].to(g[0]) / 250)) + (Eco.GENES[3].to(g[3]) > 0.35 ? 0.15 : 0)));
  function add(w, opt) {
    const { W, H, N, rnd, a, grass, shrub, litter, flesh, soil, water, snow, height } = w, wx = w.foldX, wy = w.foldY;
    const P = { rare: RARE, list: [], camps: [], fierce: 1, roads: [], cap: (opt && opt.cap) || 800, learn: 1, hunting: 1, join: 1, land: 0.1, back: 0, returns: 0, births: 0, deaths: {}, best: 0, blocked: 0, onDeath: null, ruins: [], wrecked: 0, harvest: 1, field: new Uint8Array(N), peak: 0 };
    const MOST = Math.max(4, Math.round(N / 1300));       // CHOSEN: camps on the map at most, 12 on the large map and 8 on the small one
    w.people = P; let nextId = 1, nextCamp = 1;
    P.ids = v => { if (v) [nextId, nextCamp] = v; return [nextId, nextCamp]; };
    const ageOf = c => AGES[Math.min(AGES.length - 1, Math.floor(c.level))]; P.ageOf = ageOf;
    const target = (y, tr) => (BABY + (GROWN - BABY) * Math.min(1, y / 18)) * (tr ? tr.size : 1);
    P.mixed = false; P.load = 1;        // load: how much a person eats against an ordinary one, by Kleiber's law
    const lifeOf = p => p.tr ? p.tr.life : 1, works = p => { const y = p.age / YEAR; return y >= 12 && y < 65 * lifeOf(p) && p.sick <= 0 && !(p.hurt > 0.4); };
    // The middle of a group's traits. Sizes and rates are multiplied, so their logarithms are averaged. null when nobody has any.
    const middle = who => { if (!P.mixed || !who.some(p => p.tr)) return null; const o = {}; for (const t of TRAITS) { let s = 0; for (const p of who) { const v = p.tr ? p.tr[t.key] : plainOf(t); s += t.key === 'cold' ? v : Math.log(Math.max(0.01, v)); } s /= who.length; o[t.key] = t.key === 'cold' ? s : Math.exp(s); } return o; };
    /* CHOSEN: a child is halfway between its mother and a man of the camp, with a small chance change of about 2%. Real traits like these depend on many genes, and children lie near the middle of their parents, with more spread than here. */
    const child = (mother, mine) => {
      if (!P.mixed) return null; const men = mine.filter(p => p.sex === 1 && !p.dead && p.age >= 16 * YEAR), father = men.length ? men[(rnd() * men.length) | 0] : mother, o = middle([mother, father]); if (!o) return null;
      for (const t of TRAITS) o[t.key] = Math.max(t.lo, Math.min(t.hi, t.key === 'cold' ? o.cold + 0.2 * rnd.normal() : o[t.key] * Math.exp(0.02 * rnd.normal()))); if (mother.tr && mother.tr.kind) o.kind = mother.tr.kind; return o;
    };
    function person(c, years, sex, tr = null) {
      const m = target(years, tr), t = 2 * Math.PI * rnd(), r = 3 * rnd(); let x = wx(c.x + r * Math.cos(t)), y = wy(c.y + r * Math.sin(t)); if (w.ways && water[w.cellOf(x, y)] > Eco.BUCKET + 300 && water[w.cellOf(c.x, c.y)] <= Eco.BUCKET + 300) { x = c.x; y = c.y; }
      const p = { id: nextId++, x, y, px: x, py: y, tx: x, ty: y, m, age: Math.round(years * YEAR), sex, camp: c, wait: 0, got: m * E_WET, spent: 0, given: 0, sick: 0, kids: 0, dead: false, tr };
      P.list.push(p); w.peopleMass += DRY * m; return p;
    }
    // Moves matter between a camp's store and the ground.
    const put = (c, kg) => { c.store += kg; w.store += kg; }, spill = (p, kg) => { litter[w.cellOf(p.x, p.y)] += kg; };

    P.found = (x, y, n = BAND, level = 0, from, tr = null) => {
      if (P.list.length + (from ? 0 : n) > P.cap) n = Math.max(0, P.cap - P.list.length);
      const c = { id: nextCamp++, x, y, level, store: 0, n: 0, since: w.day, houses: [], fields: [], fieldAge: -1, told: Math.floor(level), goal: null, hungry: 0 };
      P.camps.push(c);
      if (!from) {
        for (let k = 0; k < n; k++) { w.added += DRY * target(0); const p = person(c, tr && tr.hunt >= 8 ? 16 + 29 * rnd() : rnd() < 0.42 ? 15 * rnd() : 15 + 35 * rnd(), k & 1, tr); w.added += DRY * (p.m - BABY); p.wait = 900 * rnd(); }
        const food = n * (n > 30 ? 90 : 12); w.added += food; put(c, food);
      }
      count(); build(c); return c;
    };
    const count = () => { for (const c of P.camps) c.n = 0; for (const p of P.list) p.camp.n++; P.peak = Math.max(P.peak, P.list.length); if (P.mixed && P.list.length) P.load = P.list.reduce((t, p) => t + (p.tr ? Math.pow(p.tr.size, 0.75) : 1), 0) / P.list.length; };
    const clean = tr => { if (isPlain(tr)) return null; const o = {}; for (const t of TRAITS) o[t.key] = Math.max(t.lo, Math.min(t.hi, tr[t.key])); if (tr.kind) o.kind = tr.kind; return o; };
    // From the lab: a camp of new people with these traits, or the same traits for everyone alive now. Bodies that grow or shrink are matter from outside, which w.added records.
    P.release = (tr, x, y, n = 12, from = 0) => { const t = clean(tr); if (t) P.mixed = true; const c = P.found(x, y, n, Math.max(from, P.camps.reduce((m, q) => Math.max(m, q.level), P.best)), null, t); P.back = 0; w.tell && w.tell(`${c.n} ${t && t.kind ? t.kind.toLowerCase() : 'people from the lab'} have started a camp.`, x, y); return c; };
    P.change = tr => {
      const t = clean(tr); if (t) P.mixed = true;
      for (const p of P.list) { const y = p.age / YEAR, m = p.m * target(y, t) / target(y, p.tr), d = m - p.m; p.tr = t && { ...t }; p.m = m; p.got += d * E_WET; w.peopleMass += DRY * d; w.added += DRY * d; }
      count(); return P.list.length;
    };
    P.middle = () => middle(P.list);
    const kindOf = p => p.tr && p.tr.kind || '';
    P.kinds = () => { const m = new Map(); for (const p of P.list) { const k = kindOf(p); m.set(k, (m.get(k) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1]); };
    const joiner = mine => { const o = middle(mine); if (o) { const k = kindOf(mine[0]); if (k) o.kind = k; } return o; };
    /* PROTECTION in the ages after today. MADE UP, see safe in the table of ages. */
    const NATURAL = { fire: 'fire', flood: 'flood', tornado: 'tornado', quake: 'earthquake', volcano: 'eruption', lava: 'lava', meteor: 'meteor', storm: 'storm', lightning: 'lightning', hail: 'hail', cold: 'cold', heat: 'heat', thirst: 'drought', drown: 'high water', rock: 'falling rock', buried: 'snow slide', slide: 'mudslide' };
    // CHOSEN: before stone villages, a camp within 35 m of a cave goes inside in bad weather, and 8 in 10 are safe there.
    const ROOFED = new Set(['storm', 'hail', 'lightning', 'tornado', 'cold', 'heat']);
    const SHELTER = ['Drones gave warning in time', 'Robots and steel shutters kept people safe', 'Storm-proof towers kept people safe', 'The dome kept people safe', 'Satellites saw it coming, and the dome held', 'The dome stood on its springs', 'The dome and deep shelters held', 'Nothing got through to the people'];
    P.spared = 0; P.toldSafe = -99;
    const kept = (c, why) => {
      if (!w.ways || !NATURAL[why]) return false; if (w.caves && w.caves.length && c.level < 3 && ROOFED.has(why) && w.caves.some(q => Math.hypot(q[0] - c.x, q[1] - c.y) < 7) && rnd() < 0.8) { c.held = w.day; return true; } const A = ageOf(c); if (!(A.safe > 0) || rnd() >= A.safe) return false; P.spared++; c.held = w.day;
      if (w.day - P.toldSafe > 40) { P.toldSafe = w.day; w.tell && w.tell(`${SHELTER[Math.min(SHELTER.length - 1, Math.floor(c.level) - NOW)]} (${NATURAL[why]}).`, c.x, c.y); } return true;
    };
    function bury(p, why) {
      if (p.dead || kept(p.camp, why)) return false; p.dead = true; if (w.watch && w.watch.person && w.watch.id === p.id) w.watch.why = why; if (P.onDeath) P.onDeath(p, why);
      flesh[w.cellOf(p.x, p.y)] += DRY * p.m; w.peopleMass -= DRY * p.m; P.deaths[why] = (P.deaths[why] || 0) + 1; p.camp.n--; return true;
    }
    /* WOUNDS, as for animals (world.js). MADE UP. A badly wounded person stays at home and does not work. Nursing makes it heal up to three times as fast in the latest ages. */
    P.wound = (p, q, nature) => { if (w.ways && q > 0 && !(nature && ageOf(p.camp).safe > 0 && rnd() < ageOf(p.camp).safe)) p.hurt = Math.min(1, (p.hurt || 0) + q); };
    const mend = p => { const help = DANGER.homeOf(p.camp.level).help, h = p.hurt; p.hurt = Math.max(0, h - 0.02 * (1 + 2 * help)); if (h > 0.6 && rnd() < 0.025 * (h - 0.6) * (1 - 0.9 * help)) bury(p, 'wounds'); };
    /* LOOKING OUT. In bad weather people stay in their homes, and fewer of them are caught outdoors. When a cloudburst comes, or a fire or lava within 14 squares, most camps walk to safer ground until it is over: up out of the hollows, or away from the fire. They remember for 20 years where a flood wrecked homes, and look for higher ground to live on. MADE UP: that 7 in 10 camps see it in time, and all the numbers. */
    P.wetSpots = []; const RANKS = []; let ranked = -1;
    const lowness = i => { if (ranked < 0 || w.day - ranked > 30 || w.day < ranked) { ranked = w.day; RANKS.length = 0; const h = Array.from(height).sort((p, q) => p - q); for (let k = 0; k <= 20; k++) RANKS.push(h[Math.min(N - 1, (N * k / 20) | 0)]); } let k = 0; while (k < 20 && RANKS[k + 1] < height[i]) k++; return k / 20; };
    const over = (e, x, y, more = 0) => !e.R || Math.hypot(e.x - x, e.y - y) <= e.R + more;
    /* WALLS. From the first farmers to the Age of Sail, a camp of six or more builds a fence or wall of earth, wood and stone round its homes, with a watchtower when it is more than half done. It takes about a year. Published: many villages and towns of these ages had ditches, fences or walls, but far from all. CHOSEN: who builds, how fast, that a finished wall stops half of the attacks at home, and that a tower lets 9 in 10 camps see a danger in time, not 7 in 10. What it is made of is not in the books. */
    const wallUp = c => { const on = c.level >= 2 && c.level < 12; c.wall = Math.max(0, Math.min(1, (c.wall || 0) + (on ? c.n >= 6 ? 1 / 300 : 0 : -1 / 600))); };
    /* FIGHTING A FIRE. With a fire within 14 squares most camps clear a ring round their homes, and dig what grew there into the soil. Those who stay carry water from the nearest lake or pond. CHOSEN: 7 in 10 camps, that bare ground does not burn, so only sparks get across for 60 days, 200 liters a day for each grown person, 75 liters to put out one square of 25 m², 4 times as much with hand pumps from the Renaissance on and 10 times with engines. */
    const guardFire = c => {
      if (!(w.day - c.broke < 40) && !(c.tried > w.day - 40)) { c.tried = w.day; if (rnd() < 0.7) { const R = ring(c); c.broke = w.day; c.ring = R; w.cellsNear(c.x, c.y, R + 2.5, i => { const d = Math.hypot(i % W + 0.5 - c.x, ((i / W) | 0) + 0.5 - c.y); if (d < R - 0.6 || d > R + 1.1 || w.water[i] > Eco.BUCKET + 5) return; w.cut[i] = w.day + 60; for (const q of [grass, shrub, litter]) { const kg = 0.95 * q[i]; q[i] -= kg; soil[i] += kg; } }); w.tell && w.tell('People cleared a ring of ground round their homes, to stop the fire.', c.x, c.y); } }
      const far = c.level >= 15 ? 40 : 14; let best = -1, bd = far; for (let y = Math.max(0, Math.floor(c.y - far)); y < Math.min(H, c.y + far); y++) for (let x = Math.max(0, Math.floor(c.x - far)); x < Math.min(W, c.x + far); x++) if (w.water[y * W + x] > Eco.BUCKET + 60) { const d = Math.hypot(x + 0.5 - c.x, y + 0.5 - c.y); if (d < bd) { bd = d; best = y * W + x; } }
      c.tap = best; c.pails = best < 0 || c.flee ? 0 : P.list.reduce((n, p) => n + (p.camp === c && !p.dead && p.age > 14 * YEAR ? 1 : 0), 0) * 200 / 75 * (c.level >= 15 ? 10 : c.level >= 10 ? 4 : 1);
    };
    const ring = c => c.houses.reduce((r, h) => Math.max(r, Math.hypot(h.x, h.y)), 0) + 2.5; P.ringOf = ring;
    P.readyFire = () => { if (w.burning.size < 4000) for (const c of P.camps) { let near = false; for (const i of w.burning) if (Math.hypot(i % W - c.x, ((i / W) | 0) - c.y) < 14) { near = true; break; } if (near) guardFire(c); else c.pails = 0; } };
    P.quench = next => { for (const c of P.camps) if (c.pails >= 1 && next.size) { const R = ring(c) + 2; for (const i of next) { if (c.pails < 1) break; if (Math.hypot(i % W + 0.5 - c.x, ((i / W) | 0) + 0.5 - c.y) > R || w.water[c.tap] < Eco.BUCKET + 10) continue; w.water[c.tap] -= 3; w.water[i] += 3; next.delete(i); c.pails--; c.haul = w.day; P.doused = (P.doused || 0) + 1; } } };
    P.look = () => {
      for (const c of P.camps) {
        const A = w.rough.find(e => over(e, c.x, c.y)); c.inside = !!A; const here = w.cellOf(c.x, c.y), pour = w.sky3.find(e => e.rain > 60 && over(e, c.x, c.y, 6)), going = w.going && w.going.find(g => g.kind === 'flood' && Math.hypot(g.x - c.x, g.y - c.y) < g.R); let hot = null, bd = 14;
        if (w.burning && w.burning.size && w.burning.size < 4000) for (const i of w.burning) { const d = Math.hypot(i % W - c.x, ((i / W) | 0) - c.y); if (d < bd) { bd = d; hot = i; } } if (w.flowing) for (let i = 0; i < N; i++) if (w.glow[i]) { const d = Math.hypot(i % W - c.x, ((i / W) | 0) - c.y); if (d < bd) { bd = d; hot = i; } }
        wallUp(c); if (hot === null) c.pails = 0;
        const wet = (pour || going) && lowness(here) < 0.4, why = hot !== null ? 'fire' : wet ? 'flood' : ''; if (!why) { c.flee = null; c.saw = 0; continue; } if (c.flee && c.flee.why === why) { c.flee.day = w.day; continue; } if (c.saw) continue; if (why === 'fire' && c.level >= 14 && c.tap >= 0) continue; c.saw = 1; if (rnd() > ((c.wall || 0) > 0.6 ? 0.9 : 0.7)) continue;
        let best = null, top = -1e9; for (let k = 0; k < 60; k++) { const r = 3 + 17 * rnd(), t = 6.2832 * rnd(), x = c.x + r * Math.cos(t), y = c.y + r * Math.sin(t); if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue; const i = w.cellOf(x, y); if (water[i] > Eco.BUCKET + 100 || w.lava && w.lava[i] > 0) continue; const v = why === 'flood' ? lowness(i) - 0.005 * r : Math.min(25, Math.hypot(hot % W - x, ((hot / W) | 0) - y)) - 0.2 * r + (water[i] > Eco.BUCKET + 5 ? 5 : 0); if (v > top) { top = v; best = [x, y]; } }
        if (best && (why === 'fire' || top > lowness(here) + 0.1)) { c.flee = { x: best[0], y: best[1], day: w.day, why }; for (const p of P.list) if (p.camp === c && !p.dead) { const t = 6.2832 * rnd(); p.x = wx(best[0] + 1.5 * Math.cos(t)); p.y = wy(best[1] + 1.5 * Math.sin(t)); p.tx = p.x; p.ty = p.y; } P.fled = (P.fled || 0) + 1; w.tell && w.tell(why === 'flood' ? 'People saw the water coming and went to higher ground.' : 'People saw the fire coming and got out of its way.', c.x, c.y); }
      }
      if (P.wetSpots.length && w.day % 100 === 0) P.wetSpots = P.wetSpots.filter(q => w.day - q[2] < 20 * YEAR);
    };
    const away = p => !!(p.camp.flee && p.camp.flee.day === w.day);
    P.chase = chase; P.slay = (p, why) => bury(p, why); P.sweep = () => { sweep(); count(); };       // for what kills people from outside
    const sweep = () => { if (P.list.some(p => p.dead)) P.list = P.list.filter(p => !p.dead); if (!P.list.length) w.peopleMass = 0; };
    function abandon(c) { litter[w.cellOf(c.x, c.y)] += c.store; w.store -= c.store; c.store = 0; if (c.houses.some(h => h.down)) ruin(c); P.camps.splice(P.camps.indexOf(c), 1); if (!P.camps.length) w.store = 0; markFields(); w.tell && w.tell('A camp stands empty. Its people are gone.', c.x, c.y); }

    // What disasters do. chance gets the distance as a share of R, and null in place of an animal.
    P.strike = (x, y, R, why, chance, houses, open) => {        // houses: a number, or a function of the camp. open: chance to die outdoors, from what the age has
      let n = 0;
      for (const p of P.list) { const d = Math.hypot(w.apart(x, p.x, W), w.apart(y, p.y, H)); const q = !p.dead && d <= R ? (open ? open(DANGER.homeOf(p.camp.level)) : chance(d / R, null)) : 0; if (!p.dead && d <= R && rnd() < q) { if (bury(p, why)) n++; } else if (w.ways && q > 0 && rnd() < Math.min(0.5, 2 * q)) P.wound(p, 0.2 + 0.5 * rnd(), true); }
      for (const c of P.camps) for (const h of c.houses) if (!h.down && Math.hypot(w.apart(x, c.x + h.x, W), w.apart(y, c.y + h.y, H)) <= R && rnd() < (typeof houses === 'function' ? houses(c) : houses)) n += wreck(c, h, why);
      return n;
    };
    // One home falls. Some of the people in it die, and its part of the food is lost. Burned food becomes nutrients, the rest lies on the ground.
    /* One danger hits every home and everybody. L is a row of LAWS in danger.js, at(x, y) says how bad it is at one place. First homes fall, then each person lives or dies by where they were.
       Children under 5 and people over 60 die 1.5 times as often. CHOSEN */
    P.face = (L, why, at, part = 1) => {
      let n = 0; const fell = new Set();
      for (const c of P.camps) { const H1 = DANGER.homeOf(c.level); for (const h of c.houses) { if (h.down) continue; const s = at(wx(c.x + h.x), wy(c.y + h.y)); if (s && rnd() < (part < 1 ? 0.2 : 1) * L.fall(H1, s)) { wreck(c, h, why, false); if (h.down) fell.add(h); if (w.ways && why === 'flood' && !P.wetSpots.some(q => Math.hypot(q[0] - c.x, q[1] - c.y) < 4)) P.wetSpots.push([c.x, c.y, w.day]); } } }
      for (const p of P.list) {
        if (p.dead) continue; const c = p.camp, H1 = DANGER.homeOf(c.level), out = !c.houses.length || (w.ways && away(p)) || rnd() < DANGER.outside(H1, L.worth) * (w.ways && c.inside ? 0.4 : 1), h = out ? null : c.houses[(rnd() * c.houses.length) | 0], s = out ? at(p.x, p.y) : at(wx(c.x + h.x), wy(c.y + h.y)); if (!s) continue;
        const y = p.age / YEAR, q = part * (s.hot ? 1 : DANGER.warned(H1, L.worth) * DANGER.saved(H1) * (y < 5 || y > 60 ? 1.5 : 1)) * (out ? L.open(H1, s) : L.home(H1, s, fell.has(h) || h.down > 0)); if (q > 0 && rnd() < q) { if (bury(p, why)) n++; } else if (w.ways && q > 0 && rnd() < Math.min(0.5, 2 * q)) P.wound(p, 0.2 + 0.5 * rnd(), true);
      }
      return n;
    };
    // Cold and heat. Clothes, fires and later heating and cooling widen what people can stand, and wrecked homes narrow it, as in their daily food. CHOSEN: now and then someone is caught outdoors, and has only 60% of that.
    P.weatherKills = (inside, chance) => {
      let n = 0; for (const p of P.list) {
        if (p.dead) continue; const c = p.camp, e = inside(c.x, c.y); if (!e) continue; const A = ageOf(c), H1 = DANGER.homeOf(c.level), T0 = w.tempAt(w.cellOf(c.x, c.y)), bare = c.houses.length ? c.houses.filter(h => h.down).length / c.houses.length : 1, T = T0 + (0.3 + 0.7 * bare) * (DANGER.chill(T0, e.wind) - T0), f = Eco.heatFactor(T, 24, Math.max(2, A.half * (1 - 0.4 * bare) * (rnd() < 0.1 * DANGER.outside(H1, 1) * (w.ways && c.inside ? 0.4 : 1) ? 0.6 : 1) + (p.tr ? p.tr.cold : 0))), y = p.age / YEAR;
        const q = chance(f, T < 24) * DANGER.saved(H1) * (y < 5 || y > 60 ? 1.5 : 1); if (q > 0 && rnd() < q) { if (bury(p, T < 24 ? 'cold' : 'heat')) n++; }
      } return n;
    };
    function wreck(c, h, why, kills = true) {
      if (kept(c, why)) return 0;
      const up = c.houses.filter(q => !q.down).length, k = w.cellOf(wx(c.x + h.x), wy(c.y + h.y)), lost = c.store / up * (LOSS[why] || 0.5), live = P.list.filter(p => p.camp === c && !p.dead); let n = 0;
      h.down = WORK; h.how = why; P.wrecked++; c.hurt = w.day; put(c, -lost); (why === 'fire' ? soil : litter)[k] += lost;
      for (let q = kills ? Math.round(live.length / up) : 0; q > 0 && live.length; q--) { const p = live.splice((rnd() * live.length) | 0, 1)[0]; if (rnd() < INSIDE * (LETHAL[why] || 0)) { if (bury(p, why)) n++; } }
      return n;
    }
    /* After a hit, the living build again, or leave. CHOSEN: they leave when most homes are down and there is food for less than 20 days, or when their ground is under water, lava or a crater. */
    function ruin(c) { P.ruins.push({ x: c.x, y: c.y, level: Math.floor(c.level), day: w.day, houses: c.houses.filter(h => h.down).map(h => ({ ...h })) }); if (P.ruins.length > 30) P.ruins.shift(); c.houses = c.houses.filter(h => !h.down); }
    // Part of the crop within R cells is lost. The plants themselves are moved by whoever calls this.
    P.spoil = (x, y, R, part) => { for (const c of P.camps) if (c.crop > 0 && c.fields.length) { let k = 0; for (const f of c.fields) if (Math.hypot(w.apart(x, f % W + 0.5, W), w.apart(y, ((f / W) | 0) + 0.5, H)) <= R) k++; c.crop *= 1 - part * k / c.fields.length; } };
    P.infectNear = (x, y, u) => { const c = P.camps.slice().sort((p, q) => Math.hypot(w.apart(x, p.x, W), w.apart(y, p.y, H)) - Math.hypot(w.apart(x, q.x, W), w.apart(y, q.y, H)))[0]; if (!c || Math.hypot(w.apart(x, c.x, W), w.apart(y, c.y, H)) > 12) return 0; let n = 0; for (const p of P.list) if (p.camp === c && !p.sick && rnd() < 0.3 + 0.6 * u) { p.sick = 12; n++; } return n; };
    P.killAll = () => { let n = 0; for (const p of P.list) if (!p.dead) { bury(p, 'you'); n++; } sweep(); for (const c of P.camps.slice()) abandon(c); P.back = 0; return n; };
    P.infect = u => { const well = P.list.filter(p => !p.sick); let n = 0; for (let k = 0; k < Math.ceil(2 + 6 * u) && well.length; k++) { well.splice((rnd() * well.length) | 0, 1)[0].sick = 12; n++; } return n; };

    // ---- Homes and fields
    function build(c) {
      const want = Math.max(1, Math.ceil(c.n / 5)), dry = c.houses.length;
      const m = Math.min(H / 2 - 1, 2.6 + 1.5 * Math.sqrt(Math.max(want, c.houses.length))); c.x = Math.max(m, Math.min(W - m, c.x)); c.y = Math.max(m, Math.min(H - m, c.y));      // a settlement stands far enough from the edge for all its homes
      while (c.houses.length < want) { const k = c.houses.length, r = k ? 1.5 * Math.sqrt(k) + 0.6 : 0, t = k * 2.39996; c.houses.push({ x: r * Math.cos(t), y: r * Math.sin(t), down: 0, kind: k }); }       // DESIGN: a spiral, so that homes do not overlap
      if (dry > want + 2 && !c.houses.some(h => h.down)) c.houses.length = want;
    }
    const rich = Math.min(1, w.opt.matter / 1.05);        // CHOSEN: land with a third of the nutrients feeds a third as many people for each square
    const far = 1 / Math.sqrt(rich);        // CHOSEN: on poor land a camp gathers and hunts further out, so that its circle holds as much as on rich land. Foragers do have larger ranges where food is thin, but this size is not a measured one
    const farmland = c => Math.min(0.6, P.land * ageOf(c).land);
    /* field is 1 on farmland and 2 on built ground, where nothing is left to grow. From the Romans on there are roads. DESIGN: each settlement gets the shortest road that joins it to the others, and towns stand on built ground. */
    let paved = '';
    const townR = c => c.level >= ROADS && !c.goal ? 1.6 + 1.5 * Math.sqrt(c.houses.length) : 0;
    // The giant hand (a made-up power): a whole camp is put down somewhere else, with its homes, its store and its people. Its fields stay behind.
    P.carry = (c, x, y) => { const dx = x - c.x, dy = y - c.y; c.x = x; c.y = y; c.goal = null; c.hungry = 0; c.fields = []; markFields(); for (const p of P.list) if (p.camp === c) { p.x = p.px = wx(p.x + dx); p.y = p.py = wy(p.y + dy); p.tx = p.x; p.ty = p.y; } };
    function markFields() {
      P.field.fill(0); P.roads = []; const T = P.camps.filter(c => c.level >= ROADS && !c.goal); paved = T.map(c => c.id + ':' + c.houses.length).join();
      if (T.length) {
        const inn = [T[0]], out = T.slice(1); while (out.length) { let best = Infinity, p, q; for (const c of inn) for (const o of out) { const d = Math.hypot(w.apart(c.x, o.x, W), w.apart(c.y, o.y, H)); if (d < best) { best = d; p = c; q = o; } } P.roads.push([p.x, p.y, w.apart(p.x, q.x, W), w.apart(p.y, q.y, H), Math.min(p.level, q.level)]); inn.push(q); out.splice(out.indexOf(q), 1); }
        for (const [x, y, dx, dy] of P.roads) { const n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))) || 1; for (let k = 0; k <= n; k++) P.field[w.cellOf(wx(x + dx * k / n), wy(y + dy * k / n))] = 2; }
        for (const c of T) w.cellsNear(c.x, c.y, townR(c), i => { P.field[i] = 2; });
      }
      for (const c of P.camps) { if (T.length) c.fields = c.fields.filter(f => P.field[f] !== 2); for (const f of c.fields) P.field[f] = 1; }
    }
    // Built ground is kept bare. What grew there becomes dead matter.
    function pave() { const T = P.camps.filter(c => c.level >= ROADS && !c.goal); if (!T.length && !P.roads.length) return; if (T.map(c => c.id + ':' + c.houses.length).join() !== paved) markFields(); for (let i = 0; i < N; i++) if (P.field[i] === 2) { litter[i] += grass[i] + shrub[i] + w.tree[i]; grass[i] = shrub[i] = w.tree[i] = 0; } }
    // CHOSEN: gardens begin over the last 165 years before farming, so that it does not start overnight.
    // CHOSEN: nobody farms where the year is colder than 4 °C on average or drier than 0.8 mm a day. There they go on hunting and gathering.
    const garden = c => w.climate.temp - w.chill < 4 || w.climate.rain < 0.8 ? 0 : c.level >= FARM ? ageOf(c).field : 24 * Math.max(0, Math.min(1, (c.level - 1.97) / 0.03));
    function sow(c) {
      const want = Math.min(Math.round(garden(c) / rich * c.n * 1.15 * P.load), Math.round(farmland(c) * N / P.camps.length));        // on poor soil each square gives less, so each person needs more of them
      if (c.fields.length === want || (Math.abs(c.fields.length - want) < 6 && want)) return;
      if (c.fields.length > want) { c.fields.length = want; markFields(); return; }
      const near = []; const R = Math.min(W / 2 - 1, 5 + Math.sqrt(want / 2));
      w.cellsNear(c.x, c.y, Math.min(H / 2 - 1, R), (i, d) => { if (d > 2.5 && !P.field[i] && water[i] < Eco.BUCKET + 40) near.push([d + 60 * Math.abs(height[i] - height[w.cellOf(c.x, c.y)]), i]); });
      near.sort((p, q) => p[0] - q[0]); for (const [, i] of near.slice(0, want - c.fields.length)) c.fields.push(i); markFields();
    }

    /* How much room is left, from 1 to 0. Births and newcomers slow down as the land fills (the idea is Verhulst's logistic law, 1838).
       CHOSEN: a forager needs 330 cells. Farmers may turn 10% of the land into fields and leave the rest wild. */
    /* Foragers live more thinly where less grows (Tallavaara and others 2018). What grows in a year follows Lieth's Miami model (1975): the lower of a limit by warmth and one by rain.
       CHOSEN: room in proportion to it, against the mild climate, and never under a third or over all of it. */
    const lush = () => { const c = w.climate, f = (T, mm) => Math.min(3000 / (1 + Math.exp(1.315 - 0.119 * T)), 3000 * (1 - Math.exp(-0.000664 * mm))); return Math.max(1 / 3, Math.min(1, f(c.temp - w.chill, c.rain * 365) / f(11, 803))); };
    P.roomFor = c => Math.max(1, (garden(c) > 0 ? farmland(c) * N * rich / (ageOf(c).field || 24) : N / 330 * rich * lush()) / P.load);
    const spare = c => Math.max(0, 1 - P.list.length / P.roomFor(c));

    // How much food lies in reach of a place.
    const worth = (x, y, A) => { let t = 0; for (let k = 0; k < 40; k++) { const r = A.range * far * Math.sqrt(rnd()), q = 2 * Math.PI * rnd(), i = w.cellOf(wx(x + r * Math.cos(q)), wy(y + r * Math.sin(q))); t += (Math.max(0, grass[i] - Eco.STUB) + shrub[i]) * (water[i] > Eco.BUCKET + 20 ? 0 : 1) * (1 - Math.min(1, snow[i] / Eco.SNOW_DIG)); } return t; };
    const dryAt = (x, y, A) => { if (!w.thirst || AGES.indexOf(A) >= FARM) return false; if (!w.springs.length) w.findWater(); const q = w.toWater[w.cellOf(x, y)]; return q < 0 || Math.hypot(q % W - x, ((q / W) | 0) - y) > 9; };
    const place = (A, x0, y0, far) => { let best = null, bv = -1; for (let k = 0; k < 14; k++) { const x = rnd() * W, y = rnd() * H, d = x0 === undefined ? 0 : Math.hypot(w.apart(x0, x, W), w.apart(y0, y, H)); if (d < far) continue; const crowd = P.camps.some(c => Math.hypot(w.apart(c.x, x, W), w.apart(c.y, y, H)) < 16), wet = water[w.cellOf(x, y)] > Eco.BUCKET + 5, v = worth(x, y, A) * (crowd ? 0.2 : 1) * (wet ? 0.3 : 1) * (w.ways && water[w.cellOf(x, y)] > Eco.BUCKET + 300 ? 0 : 1) * (dryAt(x, y, A) ? 0.1 : 1) * (w.level ? w.level(x, y) : 1) * (P.wetSpots && P.wetSpots.some(q => Math.hypot(q[0] - x, q[1] - y) < 25 && height[w.cellOf(x, y)] < height[w.cellOf(q[0], q[1])] + 0.01) ? 0.2 : 1); if (v > bv) { bv = v; best = [x, y]; } } return best; };
    /* For the jump. The number of people after so many years, and how far they have come. FITTED: the share of the room that they fill, and its spread, from the exact runs.
       If nobody lives here now, nobody will, unless a group was on its way. */
    P.leap = (years, fit) => {
      const n0 = P.list.length; if (!n0 && !(P.back && P.join > 0)) return { n: 0, level: 0 };
      const l0 = P.camps.reduce((m, c) => Math.max(m, c.level), P.best), level = later(l0, P.learn * years);
      const grows = garden({ level: FARM }) > 0, [, , , , stay, near, tau] = grows ? fit.farm : fit.wild, A = AGES[grows ? Math.floor(level) : 0], mean = A.fill, sd = A.spread, k = stay + (near - stay) * Math.exp(-years / tau), z = Math.max(-6, Math.min(2.5, (n0 / P.roomFor({ level: l0 }) - mean) / sd));
      return { n: Math.max(6, Math.min(P.cap, Math.round(P.roomFor({ level }) * Math.max(0.15, Math.min(1.02, mean + sd * (z * k + Math.sqrt(1 - k * k) * rnd.normal())))))), level };
    };
    // Everyone alive then is new. Their ages follow from the risk of dying at each age, for a group that neither grows nor shrinks.
    P.renew = (n, level) => {
      const kind = middle(P.list), life = kind ? kind.life : 1, was = P.list;          // people from the lab stay as they were: each new camp is like the average of one kind, drawn by how many there were
      const like = () => { if (!kind) return null; const k = kindOf(was[(rnd() * was.length) | 0]), who = was.filter(p => kindOf(p) === k), o = middle(who); if (o && k) o.kind = k; return o; };
      for (const c of P.camps) { litter[w.cellOf(c.x, c.y)] += c.store; w.store -= c.store; } for (const p of P.list) litter[w.cellOf(p.x, p.y)] += DRY * p.m;
      P.list = []; P.camps = []; P.field.fill(0); w.peopleMass = 0; w.store = 0; P.back = 0; if (!n) return;
      const A = AGES[Math.min(AGES.length - 1, Math.floor(level))], groups = Math.max(1, Math.min(MOST, Math.round(n / (0.7 * A.camp)))), alive = []; let l = 1, all = 0; for (let y = 0; y < 90; y++) { all += l; alive.push(all); l *= Math.exp(-risk(y + 0.5, A.ill, life, A.old)); }
      for (let g = 0; g < groups; g++) {
        const s = place(A), c = P.found(s[0], s[1], Math.floor((n + g) / groups), level, null, like()), mine = P.list.filter(p => p.camp === c);
        for (const p of mine) { const u = rnd() * all, y = alive.findIndex(v => v >= u) + rnd(), m = target(y, p.tr); w.peopleMass += DRY * (m - p.m); p.age = Math.round(y * YEAR); p.m = m; p.got = m * E_WET; }
        const need = mine.reduce((t, p) => t + spends(p, 1, 24, A.half) / (E_DRY * A.cook), 0), keep = need * (garden(c) > 0 ? 220 : 20); put(c, keep - c.store); sow(c);
      }
    };
    const byCave = q => { for (let k = 0; k < 24; k++) { const t = k * 0.7 + 1.57, r = 3 + k / 8, x = q[0] + r * Math.cos(t), y = q[1] + r * Math.sin(t); if (x > 2 && y > 2 && x < W - 2 && y < H - 2 && water[w.cellOf(x, y)] < Eco.BUCKET + 5) return [x, y]; } return null; };        // cave people start beside a cave
    P.arrive = (x, y) => { const lv = P.best, A = AGES[Math.floor(lv)], n0 = P.list.length, many = Math.max(12, Math.min(BAND, Math.round(P.roomFor({ level: lv })))), groups = Math.max(2, Math.round(many / 6)); let c; for (let g = 0; g < groups; g++) { const q = w.caves && w.caves.length && x === undefined && lv < 1 && g < w.caves.length ? w.caves[g] : null, s = q ? byCave(q) || place(A) : x === undefined ? place(A) : [wx(x + 14 * Math.cos(g * 1.6)), wy(y + 14 * Math.sin(g * 1.6))]; c = P.found(s[0], s[1], Math.floor((many + g) / groups), lv); } w.tell && w.tell(`${P.list.length - n0} people have arrived and started ${groups} camps.`, c.x, c.y); return c; };

    function campDay(c) {
      const A = ageOf(c), g = garden(c), farm = g > 0, rail = farm && c.level >= RAIL; let need = 0, workers = 0;
      const mine = P.list.filter(p => p.camp === c && !p.dead);
      const T = w.tempAt(w.cellOf(c.x, c.y)), bare = c.houses.length ? c.houses.filter(h => h.down).length / c.houses.length : 0, half = A.half * (1 - 0.4 * bare), cold = Eco.heatFactor(T, 24, half);       // CHOSEN: without homes, clothes and fires cover 40% less
      for (const p of mine) { if (works(p)) workers++; need += spends(p, cold, T, half) / (E_DRY * A.cook); }
      // What each one did today, for the map.
      const able = mine.filter(works); for (const p of mine) p.job = p.sick > 0 ? 'sick' : p.hurt > 0.4 ? 'resting a wound' : p.age < 6 * YEAR ? 'playing' : p.age < 12 * YEAR ? 'learning' : 'resting';
      /* Foragers in hard lands. Where it is cold or dry they store far more, and frozen food keeps. By the sea they fish. That is how real people live there; every number is CHOSEN.
         The fish come from the open ocean, far bigger than the map, so their matter counts as added. */
      const hard = w.ways && !farm ? Math.min(1, Math.max(0, (9 - w.climate.temp + w.chill) / 10, (1.2 - w.climate.rain) / 0.7)) : 0;
      c.need = need; const keep = need * (farm ? 300 : (c.level >= 1 ? 25 : 8) + 110 * hard);
      const homeWet = snow[w.cellOf(c.x, c.y)];

      // Farmers with less than 20 days of food left leave the fields and gather all day (CHOSEN), as people did in real famines.
      // Gather wild plants. CHOSEN: when more than twice as many foragers live here as the land has room for, such as after a step back from a later age, they share what that many could find.
      const crowd = farm ? 1 : Math.min(1, 2 * P.roomFor(c) / P.list.length);
      if (c.store < keep) for (let k = 0; k < workers; k++) {
        const most = A.gather * crowd * (farm && !(w.ways && c.store < 20 * need) ? WILD : 1), reach = able[k].tr ? Math.min(W / 2, A.range * far * able[k].tr.speed) : A.range * far; let got = 0; for (let q = 0; q < 45 / rich && got < most; q++) {
          const r = reach * Math.sqrt(rnd()), t = 2 * Math.PI * rnd(), i = w.cellOf(wx(c.x + r * Math.cos(t)), wy(c.y + r * Math.sin(t))); if (P.field[i]) continue;
          const open = 1 - Math.min(1, snow[i] / Eco.SNOW_DIG), g = Math.min(most - got, A.share * open * Math.max(0, grass[i] - Eco.STUB)), s = w.sown && (w.sorts[w.kindS[i]].poison > 0 || w.sorts[w.kindS[i]].trap > 0) ? 0 : Math.min(most - got - g, A.share * open * shrub[i]);
          grass[i] -= g; shrub[i] -= s; got += g + s; w.kgs[6 * w.kindG[i] + 5] += g; w.kgs[6 * w.kindS[i] + 5] += s;
          // Fruit: up to six times as much of a bush or tree in fruit is worth picking. People leave poisonous and deadly plants alone. CHOSEN
          if (w.sown) for (const [pool, kind] of [[shrub, w.kindS], [w.tree, w.kindT]]) { const o = w.sorts[kind[i]]; if (!(o.berries > 0) || got >= most) continue; const d = Math.min(most - got, Math.min(0.5, 6 * A.share * o.berries) * open * pool[i] * 0.3); pool[i] -= d; got += d; w.kgs[6 * o.id + 5] += d; }
        }
        put(c, got); if (got > 0) able[k].job = 'gathering';
      }
      if (w.ways && !farm && w.seaOn && c.store < keep && workers) {
        if (!(w.day - c.sought < 10)) { c.sought = w.day; c.sea = false; w.cellsNear(c.x | 0, c.y | 0, Math.round(A.range * far * 0.7), i => { if (w.seaOn[i]) c.sea = true; }); }
        if (c.sea) for (let k = 0; k < workers && c.store < keep; k += 2) { const kg = 0.6 * A.gather * rnd(); put(c, kg); w.added += kg; P.fished = (P.fished || 0) + kg; able[k].job = 'fishing'; }
      }
      // MADE UP: the last few people get help. When fewer than 12 are left, relatives from outside the map bring food. Without this, chance would sooner or later end every small group. It does not stop monsters, disasters or you.
      c.kin = w.ways && !rail && P.join > 0 && !(w.preset && w.preset.sides) && P.list.length < 12 && workers > 0 && c.store < 5 * need; if (c.kin) { const kg = Math.min(2 * need, 5 * need - c.store); put(c, kg); w.added += kg; P.helped = (P.helped || 0) + kg; if (!(w.day - P.toldKin < YEAR)) { P.toldKin = w.day; w.tell && w.tell('Few people are left. Relatives from far away bring them food.', c.x, c.y); } }
      // Hunt.
      if ((c.store < keep * 1.3 || c.level >= ROADS) && P.hunting > 0 && workers) {          // CHOSEN: from the Romans on people also hunt for skins and for sport
        const prey = []; w.near(c.x, c.y, A.range * far, i => { if (a.m[i] <= A.big && a.m[i] > 0.3 && !a.tame[i] && w.species[a.sp[i]].n >= P.rare * A.spare) prey.push(i); });
        const hunters = Math.ceil(workers / 2), chance = Math.min(0.9, A.hunt * P.hunting * prey.length ** 2 / (prey.length ** 2 + 100 ** 2));       // Holling's type III response (1959): rare prey is mostly left alone. CHOSEN: half as good at 100 in reach
        for (let k = 0; k < hunters && prey.length; k++) { if (able[k].job !== 'brought meat home') able[k].job = 'hunting'; if (rnd() < Math.min(0.9, chance * chase(able[k].tr))) {
          able[k].job = 'brought meat home';
          const i = prey.splice((rnd() * prey.length) | 0, 1)[0]; w.kill(i, 'people');
          const meat = 0.6 * DRY * a.m[i]; a.m[i] *= 0.4; put(c, meat); c.kills = (c.kills || 0) + 1;       // CHOSEN: 60% of the body is carried home, the rest stays
        } }
      }
      /* Keep the camp and its fields clear. When more wild animals stand near than there are people, half of the workers go after the extra ones, also when there is food enough.
         Better tools make them better at it (guard). CHOSEN: all of it. No published rate was found. */
      if (A.guard && P.hunting > 0 && workers) {
        const crowd = []; w.near(c.x, c.y, 10 + Math.sqrt(c.fields.length / 4), i => { if (!a.tame[i] && a.m[i] <= A.big && a.m[i] > 0.3 && w.species[a.sp[i]].n >= P.rare * A.spare) crowd.push(i); });
        for (let k = Math.min(Math.ceil(workers / 2), crowd.length - mine.length); k > 0; k--) {
          const p = able[able.length - k]; if (p && p.job === 'resting') p.job = 'guarding the camp'; if (rnd() >= Math.min(0.9, A.guard * P.hunting * (p ? chase(p.tr) : 1))) continue;
          const i = crowd.splice((rnd() * crowd.length) | 0, 1)[0]; w.kill(i, 'people'); c.cleared = (c.cleared || 0) + 1; P.cleared = (P.cleared || 0) + 1; if (p) p.job = 'driving off animals';
          if (c.store < keep * 1.3) { const meat = 0.6 * DRY * a.m[i]; a.m[i] *= 0.4; put(c, meat); }
        }
      }
      if (A.cull && P.hunting > 0 && workers && rnd() < A.cull * P.hunting * workers * 10) {
        let foe = -1; w.near(c.x, c.y, 1.5 * A.range, i => { if (!a.tame[i] && a.m[i] > 8 && w.gene(i, 3) > 0.45) foe = i; });
        if (foe >= 0) { w.kill(foe, 'people'); P.culled = (P.culled || 0) + 1; const p = able[(rnd() * able.length) | 0]; if (p) p.job = 'hunting a hunter'; }
      }
      // Food from outside the valley, and as much waste that leaves it again, so that the land does not fill up. Both are in w.added.
      // CHOSEN: from the railways on, all of it comes from outside while there is food for less than 60 days, so a bad harvest no longer means hunger.
      const brought = !farm ? 0 : c.level >= RAIL && c.store < 60 * need ? 1 : A.brought; if (brought) { const kg = brought * need; put(c, kg); w.added += kg; } c.brought = brought;
      // Farm: a tenth of the fields each day.
      if (farm) {
        if (c.crop === undefined) c.crop = need * YEAR * SPARE * P.harvest * (1 - (w.day % YEAR) / YEAR);
        const n = c.fields.length; if (n) for (const p of able) if (p.job === 'resting') p.job = 'farming';
        for (let k = (w.day + c.id) % 10; k < n; k += 10) {
          const i = c.fields[k], s = 0.25 * shrub[i]; shrub[i] -= s; litter[i] += s; if (w.tree[i] > 0) { const t = 0.25 * w.tree[i]; w.tree[i] -= t; litter[i] += t; }        // farmers clear the trees on their fields
         
          const cut = 0.22 * Math.max(0, grass[i] - 2 * Eco.STUB), food = c.store < keep ? Math.min(c.crop, cut * (A.crop || 0.3)) : 0; if (food > 0) { c.crop -= food; grass[i] -= cut; put(c, food); litter[i] += cut - food; }
        }
      }
      // Eat, burn, grow. What is burned or not digested goes back to the ground near the camp.
      const part = Math.min(1, c.store / Math.max(1e-9, need));
      for (const p of mine) {
        const y = p.age / YEAR, cost = spends(p, cold, T, half), aim = target(y, p.tr) * 1.06, want = Math.max(0, Math.min(cost * 1.25, cost + (aim - p.m) * E_WET * 0.1));
        const kg = Math.min(c.store, part * want / (E_DRY * A.cook)), got = kg * E_DRY * A.cook; put(c, -kg);
        const m0 = p.m; p.got += got; p.spent += cost; p.m += (got - cost) / E_WET; w.peopleMass += DRY * (p.m - m0);
        const k = w.cellOf(wx(c.x + 6 * rnd.normal()), wy(c.y + 6 * rnd.normal())); const stay = 1 - brought; soil[k] += stay * cost / E_DRY; litter[k] += stay * kg * (1 - A.cook); w.added -= (1 - stay) * (cost / E_DRY + kg * (1 - A.cook));
        p.age++;
        if (p.hurt > 0) { mend(p); if (p.dead) continue; }
        if (p.m < Eco.STARVE * target(y, p.tr)) { bury(p, 'hunger'); continue; }
        if (c.fever && rnd() < DEADLY / 30 * (y < 5 || y > 55 ? 2 : 0.7)) { bury(p, 'fever'); continue; }
        if (rnd() < risk(y, A.ill, lifeOf(p), A.old) * (1 + bare) / YEAR) { bury(p, y > 60 * lifeOf(p) ? 'age' : 'illness'); continue; }
        if (p.sick > 0) { if (rnd() < 0.03 * c.n / (c.n + 20)) { const q = mine[(rnd() * mine.length) | 0]; if (!q.dead && q.sick === 0) q.sick = 12; }
          for (let z = 0; z < 2; z++) { const q = mine[(rnd() * mine.length) | 0]; if (!q.dead && q.sick === 0 && rnd() < 0.12) q.sick = 12; }
          if (--p.sick === 0) { if (rnd() < 0.4) { bury(p, 'plague'); continue; } p.sick = -1; } }
        // Children. The time between births is what gives the children per woman of this age.
        if (p.wait > 0) p.wait--;
        else if (p.sex === 0 && y >= WOMB && y < LAST && c.store > need * (rail ? 30 : farm ? 120 : 3) && p.m > 0.95 * target(y, p.tr) + BABY * (p.tr ? p.tr.size : 1) && (!p.tr || p.tr.kids > 0.05)) {
          if (P.list.length >= P.cap) P.blocked++;
          else if (rnd() < 0.01 * spare(c)) { const tr = child(p, mine), b = person(c, 0, rnd() < 0.5 ? 0 : 1, tr), kg = b.m; p.m -= kg; p.given += kg * E_WET; w.peopleMass -= DRY * kg; p.kids++; P.births++; p.wait = Math.max(300, (LAST - WOMB) * YEAR / (p.tr ? A.kids * p.tr.kids : A.kids) - 100) * (0.7 + 0.6 * rnd()); b.x = b.px = p.x; b.y = b.py = p.y; if (rnd() < A.birth) { bury(p, 'childbirth'); continue; } }
        }
      }
      // Old food rots. CHOSEN: 0.2% a day
      const rot = (w.ways && T < 0 ? 0.0002 : 0.002) * c.store; put(c, -rot); litter[w.cellOf(c.x, c.y)] += rot;

      // Learning. At speed 1 each age lasts as long as it really did in Britain. CHOSEN: camps that are behind catch up with the others within some years.
      const n = mine.length; if (!n) return;
      // Fevers. More people living close together make them more likely.
      if (c.fever) c.fever--; else if (rnd() < A.fever * Math.min(2, n / 10) / YEAR) { c.fever = 30; w.tell && w.tell('A fever is going round a camp.', c.x, c.y); }
      // Tame animals. CHOSEN: every number here. Only plant eaters that live in herds, one for each person at most. They graze by themselves, their young are tame too, and some are eaten when the store runs low.
      if (farm) {
        const herd = [], wild = []; w.near(c.x, c.y, 14, (i, d) => { if (a.tame[i] === c.id) herd.push(i); else if (!a.tame[i] && d < 10 && w.gene(i, 3) < 0.35 && a.herd[i] > 0.2 && a.adult[i] > 8 && a.adult[i] < 700 && w.species[a.sp[i]].n >= P.rare) wild.push(i); });
        c.herd = herd.length;
        if (herd.length < n && wild.length && rnd() < 0.05) { a.tame[wild[(rnd() * wild.length) | 0]] = c.id; c.herd++; const p = able[(rnd() * able.length) | 0]; if (p) p.job = 'taming an animal'; if (!P.tamed) w.tell && w.tell('People have tamed their first animal.', c.x, c.y); P.tamed = (P.tamed || 0) + 1; }
        if (herd.length > 3 && (c.store < keep * 0.5 || herd.length > n) && rnd() < 0.1) { const i = herd.reduce((m, j) => a.age[j] > a.age[m] ? j : m); w.kill(i, 'people'); const meat = 0.6 * DRY * a.m[i]; a.m[i] *= 0.4; put(c, meat); const p = able[(rnd() * able.length) | 0]; if (p) p.job = 'killing a tame animal'; }
        if (herd.length && able.length > 2) able[able.length - 1].job = 'herding';
      }
      let top = c; for (const o of P.camps) if (o.level > top.level) top = o;
      c.level += P.learn / (YEAR * span(Math.min(AGES.length - 1, Math.floor(c.level))));
      if (top !== c) c.level += (top.level - c.level) / (6 * YEAR);
      c.level = Math.max(0, Math.min(TOP, c.level));
      if (Math.floor(c.level) > c.told) { c.told = Math.floor(c.level); w.tell && w.tell(`A new age: ${AGES[c.told].name}. They ${AGES[c.told].does}.`, c.x, c.y); c.newAge = w.day; }
      P.best = Math.max(P.best, c.level);
      // Wanderers join a camp that has food. CHOSEN. Their bodies are new matter, which w.added records.
      if (P.join > 0 && c.store > need * (rail ? 40 : farm && !(w.ways && P.list.length < 12) ? 200 : 4) && n < A.camp && !c.fever && !(w.day - c.hurt < 2 * YEAR) && (c.level >= 2 || P.list.length < 70) && rnd() < P.join * A.pull * spare(c) * Math.sqrt(n / BAND) / (P.list.length < 10 ? 60 : farm ? 300 : 350) && P.list.length + 3 <= P.cap)
        for (let k = 0; k < 3; k++) { const p = person(c, k < 2 ? 18 + 14 * rnd() : 8 * rnd(), k & 1, P.mixed ? joiner(mine) : null); w.added += DRY * p.m; p.wait = 500 * rnd(); }

      /* Thirst. Hunters carry water from up to 10 squares away, and follow it when there is none. CHOSEN: thirsty people go straight for water, up to 10 squares a day, and choose places near it. From the fourth day without any, 1 in 5 dies each day. From farming on they have wells: the oldest known, in Cyprus, are from about 8500 BC. */
      if (w.thirst && c.level < FARM) {
        const i = w.cellOf(c.x, c.y), q = w.toWater[i], far = q < 0 ? 1e9 : Math.hypot(q % W - c.x, ((q / W) | 0) - c.y); if (far < 10 || w.snow[i] > 1 || (w.sky[i] > 0 && w.climate.rain > 0)) c.parched = 0;
        else { c.parched = (c.parched || 0) + 1; if (q >= 0) { const f = Math.max(0, 1 - 5 / far); c.goal = [c.x + (q % W - c.x) * f, c.y + (((q / W) | 0) - c.y) * f]; } if (c.parched > 3 && !(w.ways && P.join > 0 && !(w.preset && w.preset.sides) && P.list.length < 12)) for (const p of mine) if (!p.dead && rnd() < 0.2) bury(p, 'thirst'); }
      }

      // Move on, or split.
      c.hungry = part < 1 || c.store < need * 0.5 ? c.hungry + 1 : Math.max(0, c.hungry - 1);
      const down = c.houses.filter(h => h.down), here = w.cellOf(c.x, c.y);
      if (down.length && !c.goal && ((down.length > 0.6 * c.houses.length && c.store < 20 * need) || w.lava[here] > 0 || water[here] > Eco.BUCKET + 200)) {
        const s = place(A, c.x, c.y, 14); if (s) { ruin(c); c.goal = s; c.fields = []; markFields(); c.hungry = 0; w.tell && w.tell('A camp was wrecked. The people who lived have left it.', c.x, c.y); }
      }
      if (w.deepNow && !c.goal && w.shore[here] > 0) { const s = place(A, c.x, c.y, 14); if (s) { ruin(c); c.goal = s; c.fields = []; markFields(); w.tell && w.tell('A camp stands under water. Its people have left it.', c.x, c.y); } }
      if (c.goal) {
        const dx = w.apart(c.x, c.goal[0], W), dy = w.apart(c.y, c.goal[1], H), d = Math.hypot(dx, dy), f = Math.min(1, (c.parched ? 10 : 4) / d); c.x = wx(c.x + dx * f); c.y = wy(c.y + dy * f); if (d <= 4) c.goal = null;
      } else if (c.hungry > (farm ? 150 : 3)) { c.goal = place(A, c.x, c.y, 12); c.hungry = 0; if (farm) { c.fields = []; markFields(); } }
      if (n > A.camp && (!farm || c.store > need * (rail ? 40 : 200)) && P.camps.length < MOST) {
        const s = place(A, c.x, c.y, 14);
        if (s) { const d = P.found(c.x, c.y, 0, c.level, c); d.goal = s; const go = mine.filter(p => !p.dead); for (let k = 0; k < go.length * 0.5; k++) go[k].camp = d; const share = 0.5 * c.store; c.store -= share; d.store += share; count(); w.tell && w.tell('Some people set off to found a new camp.', c.x, c.y); }
      }
      if (w.day % 5 === 0) { build(c); sow(c); }
      { let left = 0.5 * workers * (1 + 2 * DANGER.homeOf(c.level).help);        // CHOSEN: later ages build up to three times as fast
        for (const h of c.houses) if (h.down && left > 0) { const q = Math.min(left, h.down); h.down -= q; left -= q; if (h.down < 1e-9) h.down = 0; } if (down.length) for (let k = 0; k < workers / 2; k++) if (able[k].job === 'resting' || able[k].job === 'farming') able[k].job = 'building'; } if (homeWet > 1e9) c.goal = null;
    }

    /* Deep water and people, by the same rule as for animals (world.js). From the first farmers on they have boats, and neither drown nor turn back. The oldest boat known, the Pesse canoe, is from about 8000 BC, between the second and the third age here. SIMPLIFIED: everybody always has a boat at hand. */
    const boats = p => p.camp.level >= FARM, sunk = p => w.deepNow && !boats(p) && w.tooDeep(w.cellOf(p.x, p.y), p.m);
    function water1() { let n = 0; if (!w.deepNow) return; for (const p of P.list) if (!p.dead && sunk(p)) { const to = w.ashore(p.x, p.y, p.m); if (!to || rnd() < w.drowns(to[2], w.swimRange(p.m))) { bury(p, 'drown'); n++; } else { p.px = p.x; p.py = p.y; p.x = p.tx = to[0]; p.y = p.ty = to[1]; p.job = 'swimming ashore'; p.wet = w.day; } } if (n) { sweep(); w.tell && w.tell(n === 1 ? 'A person drowned.' : `${n} people drowned.`); } }

    // Where each person walks is only for show: food is gathered by the camp as a whole.
    function stroll(p) {
      const c = p.camp, A = ageOf(c), y = p.age / YEAR, R = y < 6 ? 1.5 : y < 12 ? 4 : c.level < 2 ? 0.55 * A.range * far : 5 + Math.sqrt(c.fields.length / 4);
      if (p.wet === w.day) return; p.px = p.x; p.py = p.y;
      if (w.ways && !p.lured) {
        if (away(p)) { p.hide = c.flee.why === 'flood' ? 'waiting on higher ground' : 'keeping away from the fire'; return; }
        if ((c.inside || p.hurt > 0.4) && !c.goal && c.houses.length) { const h = c.houses[p.id % c.houses.length], u = wx(c.x + h.x), v = wy(c.y + h.y), d = Math.hypot(u - p.x, v - p.y), f = d > 0 ? Math.min(1, 6 / d) : 1, X = p.x + (u - p.x) * f, Y = p.y + (v - p.y) * f; if (!w.deepNow || boats(p) || !w.tooDeep(w.cellOf(X, Y), p.m)) { p.x = p.tx = X; p.y = p.ty = Y; } if (c.inside && f >= 1) p.hide = 'indoors, out of the weather'; return; }
      }
      if (p.lured) { const dx = p.lured.x - p.x, dy = p.lured.y - p.y, d = Math.hypot(dx, dy); if (d > 0) { let f = Math.min(1, 3 / d); while (f < 1 && w.deepNow && !boats(p) && w.tooDeep(w.cellOf(p.x + dx * f, p.y + dy * f), p.m)) f = Math.min(1, f + 1 / d); p.x = wx(p.x + dx * f); p.y = wy(p.y + dy * f); p.tx = p.x; p.ty = p.y; p.job = 'following a sweet smell'; return; } }        // Sweetmaw (plants.js) is calling
      let dx = w.apart(p.x, p.tx, W), dy = w.apart(p.y, p.ty, H), d = Math.hypot(dx, dy);
      if (d < 0.6 || c.goal) { const away = rnd() < 0.5 && !c.goal, r = (away ? R : 2.2) * Math.sqrt(rnd()), t = 2 * Math.PI * rnd(); p.tx = wx(c.x + r * Math.cos(t)); p.ty = wy(c.y + r * Math.sin(t)); dx = w.apart(p.x, p.tx, W); dy = w.apart(p.y, p.ty, H); d = Math.hypot(dx, dy) || 1; }
      const f = Math.min(1, 4.5 * (1 - 0.5 * (p.hurt || 0)) / d), x1 = p.x, y1 = p.y; if (w.deepNow && !boats(p)) for (let k = 1; k < 6; k++) if (w.tooDeep(w.cellOf(wx(x1 + dx * f * k / 5), wy(y1 + dy * f * k / 5)), p.m)) { p.tx = p.x; p.ty = p.y; return; } p.x = wx(p.x + dx * f); p.y = wy(p.y + dy * f);
    }

    /* Animals that hunt can attack people. They choose by the same rule as for other animals: nothing over 1.5 times their own weight. So large hunters are a danger to all, and small ones only to children.
       CHOSEN: everything else. A hungry one within 3 cells attacks on 1% of days (fierce, from Rules, multiplies this), less often when others stand near. 4 in 10 attacks kill, and 3 in 10 cost the animal its life. With better weapons fewer people die and more animals do. */
    function danger() {
      if (w.ways) return attacks();
      for (const p of P.list) {
        if (p.dead) continue; let foe = -1; w.near(p.x, p.y, 3, i => { if (w.gene(i, 3) > 0.45 && a.em[i] > 0.2 && p.m < 1.5 * a.m[i] && a.m[i] < 0.95 * a.fat[i] * a.lean[i]) foe = i; }); if (foe < 0) continue;
        let near = 0; for (const q of P.list) if (q !== p && !q.dead && q.age > 12 * YEAR && Math.abs(q.x - p.x) < 3 && Math.abs(q.y - p.y) < 3) near++;
        if (rnd() > 0.01 * P.fierce / (1 + near)) continue; P.attacks = (P.attacks || 0) + 1;
        const arms = ageOf(p.camp).arms, lost = rnd() < arms; if (rnd() < 0.3 + 1.6 * (0.4 - arms)) w.kill(foe, 'people'); if (lost) { bury(p, 'animals'); w.tell && w.tell(`A ${w.species[a.sp[foe]].name} killed a person.`, p.x, p.y); } else p.job = 'fighting off an animal';
      }
      sweep();
    }

    /* The same, for worlds with ways of living: any animal can attack, not only hunters. MADE UP: all of it, also how hostile each kind is.
       Every kind has a hostility from 0 to 1. The real animals have theirs in animals.js, you can set it in the lab, and any other kind gets one from its size, its wariness and its food.
       An animal put down close to people is upset for 30 days. It then attacks on 0.5 * hostility^1.5 of the days, and runs up to 10 squares to do so. After that, and for all others, it is CALM times as often, from up to 2 to 8 squares. A mother with young and a hungry hunter attack twice as often.
       An attack kills as often as before, less often when the animal is lighter than the person. Many animals are killed as people defend themselves. Tame animals and sleeping ones do not attack. */
    P.upset = {}; P.charges = [];
    w.hostility = id => { const s = w.species[id]; if (s.hostile !== undefined) return s.hostile; const real = root.EcoAnimals && root.EcoAnimals.same(Array.from(s.genes)); return s.hostile = s.split && s.parent !== undefined ? w.hostility(s.parent) : real ? real.hostile : temper(s.genes); };
    w.provoke = i => { if (P.list.some(p => !p.dead && Math.hypot(p.x - a.x[i], p.y - a.y[i]) < 14)) P.upset[a.id[i]] = w.day + 30; };
    w.provokeNear = (x, y) => { for (let i = 0; i < w.n; i++) if (!a.dead[i] && Math.hypot(a.x[i] - x, a.y[i] - y) < 14) w.provoke(i); };
    const release = w.release; w.release = (...q) => { const n = w.n, s = release(...q); if (w.ways && w.squeeze) for (let i = n; i < w.n; i++) w.provoke(i); return s; };
    function attacks() {
      if (P.charges.length) P.charges = P.charges.filter(q => w.day - q.day < 3); if (!(P.fierce > 0) || !P.list.length) return; const B = 10, grid = new Map(), at = (x, y) => Math.floor(x / B) + 1000 * Math.floor(y / B); for (const p of P.list) if (!p.dead) { const k = at(p.x, p.y), l = grid.get(k); if (l) l.push(p); else grid.set(k, [p]); }
      for (const id in P.upset) if (P.upset[id] < w.day) delete P.upset[id]; const mild = w.species.map(s => s.n ? w.hostility(s.id) : 0);
      for (let i = 0; i < w.n; i++) {
        const h = mild[a.sp[i]]; if (!(h > 0) || a.dead[i] || a.tame[i] || a.nap[i] || a.m[i] < 0.3 * a.adult[i]) continue; const up = P.upset[a.id[i]] !== undefined, hungry = a.em[i] > a.ep[i] && a.m[i] < 0.95 * a.fat[i] * a.lean[i];
        let p = null, D = up ? 10 : 2 + 6 * h; for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) for (const q of grid.get(at(a.x[i] + u * B, a.y[i] + v * B)) || []) { const e = Math.hypot(q.x - a.x[i], q.y - a.y[i]); if (e < D && !q.dead) { D = e; p = q; } }
        if (!p || rnd() > 0.5 * h ** 1.5 * (up ? 1 : CALM) * (hungry ? 2 : 1) * (w.ways && p.camp.wall && Math.hypot(p.x - p.camp.x, p.y - p.camp.y) < P.ringOf(p.camp) ? 1 - 0.5 * p.camp.wall : 1) * P.fierce) continue; P.attacks = (P.attacks || 0) + 1; P.charges.push({ x: a.x[i], y: a.y[i], X: p.x, Y: p.y, day: w.day, id: a.id[i] }); a.x[i] = p.x; a.y[i] = p.y;
        const arms = ageOf(p.camp).arms, lost = rnd() < arms * Math.min(1, Math.sqrt(a.m[i] / p.m)), name = w.species[a.sp[i]].name; if (rnd() < 0.3 + 1.6 * (0.4 - arms)) w.kill(i, 'people'); else if (rnd() < 0.4) w.wound(i, 0.2 + 0.4 * rnd());
        if (!lost && rnd() < 0.5) P.wound(p, 0.2 + 0.4 * rnd());
        if (lost) { bury(p, 'animals'); P.mauled = P.mauled || {}; P.mauled[a.sp[i]] = (P.mauled[a.sp[i]] || 0) + 1; const old = (w.news || []).slice(-8).find(n => n.sp === a.sp[i] && w.day - n.day < 30); if (old) { old.n++; old.day = w.day; old.text = `${name} killed ${old.n} people.`; } else if (w.tell) { w.tell(`${/^[AEIO]/.test(name) ? 'An' : 'A'} ${name} killed a person.`, p.x, p.y); const q = w.news && w.news[w.news.length - 1]; if (q) { q.sp = a.sp[i]; q.n = 1; } } } else p.job = 'fighting off an animal';
      }
      sweep();
    }

    w.extras.push(() => {
      if (!P.list.length && !P.camps.length) {        // CHOSEN: if they die out, others come after a year, unless you killed them or turned newcomers off
        if (P.back && P.join > 0 && w.day - P.back > (w.ways && !(w.preset && w.preset.sides) && !(w.beasts && w.beasts.length) ? 90 : YEAR)) { P.back = 0; const c = P.arrive(); P.returns++; w.tell && w.tell('New people have come to the empty land.', c.x, c.y); }
        return;
      }
      if (w.day % YEAR === 0) {
        P.harvest = Math.max(0.2, Math.min(1.5, 1 + HARVEST * rnd.normal())); if (P.harvest < 0.7 && P.camps.some(c => c.fields.length)) w.tell && w.tell(`A bad harvest: only ${Math.round(100 * P.harvest)}% of a normal one.`);
        for (const c of P.camps) if (c.need) c.crop = c.need * YEAR * SPARE * P.harvest;
        P.ruins = P.ruins.filter(r => w.day - r.day < 5 * YEAR);
      }
      water1(); const today = P.list; for (const p of today) stroll(p);
      for (const c of P.camps.slice()) campDay(c);
      if (w.ways) for (const p of P.list) if (p.hide) { p.job = p.hide; p.hide = ''; }
      if (w.day % 5 === 0) pave();
      // How things stood when this age began, to compare with later.
      const era = P.camps.reduce((m, c) => Math.max(m, Math.floor(c.level)), 0); if (!P.era || P.era.k !== era) { const u = P.used(); P.era = { k: era, day: w.day, people: P.list.length, wild: w.n - P.camps.reduce((t, c) => t + (c.herd || 0), 0), used: u[0] + u[1], killed: P.killed() }; }
      danger(); count();
      // CHOSEN: when fewer than 4 are left in a camp, they move in with the nearest one.
      for (const c of P.camps.slice()) if (c.n > 0 && c.n < 4 && P.camps.length > 1) {
        const to = P.camps.filter(o => o !== c && o.n).sort((p, q) => Math.hypot(w.apart(c.x, p.x, W), w.apart(c.y, p.y, H)) - Math.hypot(w.apart(c.x, q.x, W), w.apart(c.y, q.y, H)))[0]; if (!to) continue;
        for (const p of P.list) if (p.camp === c) p.camp = to; to.store += c.store; c.store = 0; P.camps.splice(P.camps.indexOf(c), 1); markFields(); count(); w.tell && w.tell('A small camp has joined another one.', to.x, to.y);
      }
      w.homes.clear(); for (const c of P.camps) w.homes.set(c.id, c); for (let i = 0; i < w.n; i++) if (a.tame[i] && !w.homes.has(a.tame[i])) a.tame[i] = 0;
      sweep(); count();
      for (const c of P.camps.slice()) if (!c.n) abandon(c);
      if (!P.list.length) P.back = w.day;
    });
    // The next age at once, with no time passing.
    P.evolve = () => { if (!P.camps.length) return null; const k = Math.min(AGES.length - 1, Math.floor(Math.max(...P.camps.map(c => c.level))) + 1); for (const c of P.camps) { c.level = Math.max(c.level, k); c.told = Math.max(c.told, k); } P.best = Math.max(P.best, k); w.tell && w.tell(`You brought a new age: ${AGES[k].name}. They ${AGES[k].does}.`); return AGES[k]; };
    // One age back at once. Made up, like the step forward. They forget, and what they can no longer feed goes hungry by the same rules as ever.
    P.devolve = () => { if (!P.camps.length) return null; const k = Math.floor(Math.max(...P.camps.map(c => c.level))) - 1; if (k < 0) return null; for (const c of P.camps) { c.level = Math.min(c.level, k); c.told = Math.min(c.told, k); } P.best = k; markFields(); w.tell && w.tell(`You took them back to an older age: ${AGES[k].name}. They ${AGES[k].does}.`); return AGES[k]; };
    P.used = () => { let f = 0, b = 0; for (let i = 0; i < N; i++) if (P.field[i] === 1) f++; else if (P.field[i]) b++; return [f / N, b / N]; };
    P.townR = townR; P.killed = () => w.species.reduce((t, s) => t + (s.deaths.people || 0), 0);
    P.mass = () => P.list.reduce((t, p) => t + DRY * p.m, 0);
  }
  root.EcoPeople = { temper, add, TRAITS, KINDS, WALKS, isPlain, spends, AGES, ROADS, RAIL, NOW, TOP, dateOf, later, risk, expect, GROWN, PAL };
  if (typeof module !== 'undefined') module.exports = root.EcoPeople;
})(typeof window !== 'undefined' ? window : globalThis);
