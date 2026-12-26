(function () {
  'use strict';
  const $ = id => document.getElementById(id), { NG, NT, YEAR } = Eco, GENES = Eco.GENES.concat(Eco.WAYS), genesHere = () => w.ways ? GENES : Eco.GENES, geneAt = (i, k) => k < NG || w.ways ? w.gene(i, k) : 0, { AGES } = EcoPeople, ART = EcoArt;
  const small = Math.min(innerWidth, innerHeight) < 600, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // An icon follows from genes alone: the same genes give the same icon in the lab, on the map and in every world. Living species play no part.
  // FROM THE GENES: which class each gene falls in. DESIGN: which picture stands for which class, and where the classes are split.
  const BANDS = [['#5f8fd9', 'cold'], ['#a9cbe8', 'cool'], ['#e0cc9f', 'mild'], ['#e59a34', 'warm'], ['#cf5232', 'hot']], INK = '#0b0e18', DASH = [[], [2, 3], [8, 4], [14, 4], [8, 3, 2, 3], [4, 4], [12, 3, 3, 3]];
  const VIEWS = { water: ['Water and snow', '0', '300 mm'], temp: ['Temperature', '−20 °C', '40 °C'], soil: ['Nutrients in the soil', '0', '1.1 kg per m²'], fungi: ['Fungi', '0', '0.4 kg per m²'], dead: ['Dead matter', '0', '0.4 kg per m²'] };
  const MIX = [['Animals', '#338ced', p => p.animals], ['Plants', '#0aac23', p => p.grass + p.shrub + p.tree], ['Fungi', '#e24d8b', p => p.fungi], ['Dead matter', '#d28e05', p => p.litter], ['People and food', '#9b7bea', p => p.people]];
  const POOLS = [['animals', 'Animals', '#338ced'], ['soil', 'Soil', '#e76624'], ['grass', 'Grass', '#00a888'], ['litter', 'Dead matter', '#d28e05'], ['fungi', 'Fungi', '#e24d8b'], ['shrub', 'Shrubs', '#0aac23'], ['tree', 'Trees', '#2f7d5b'], ['people', 'People and food', '#9b7bea']];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const CLIMATES = { Mild: [11, 9, 2.2, 45], Rainforest: [25, 2, 7, 70], Savanna: [24, 4, 1.2, 25], Drought: [22, 8, 0.6, 10], Tundra: [1, 13, 0.5, 50], 'Ice age': [-2, 11, 0.5, 60] };

  const WILD = false;        // animals of the water and the sky are ready in waterair.js, but not in this version yet
  let w, seed, looks, hist, every, running = true, rate = 30, show = 'land', night = false, picked = null, chosen = null, lit = null, allKinds = false, placing = false, begun = false, note = '', noteEnd = 0, tab = 'key', lastBlocked = 0, fullUntil = 0;
  let lab = Eco.PLAIN.concat(Eco.WAY0), group = 1, ahead = null, aim = null, pickedPerson = null;
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const num = (v, d = 0) => v.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d }).replace(/^-(?=[0.]*$)/, '');
  const kg = v => v < 10 ? num(v, 1) : num(v);

  function newWorld(s, preset) {
    if (!preset && w && w.preset) { w.climate = null; $('arrivals').checked = arrivalsWas; w.still = false; }      // after a ready-made world, the usual climate comes back
    const climate = w && (w.shift ? Object.assign({}, w.climate, { temp: w.climate.temp - w.shift }) : w.climate), arrivals = w && w.still ? w.arrivals : $('arrivals').checked, neutral = !$('selection').checked;
    seed = s; w = Eco.World({ W: small ? 194 : 276, H: small ? 166 : 174, matter: 0.35, seed, cap: small ? 3500 : 6000, arrivals, neutral, lands: preset ? true : $('mixedland').checked, coast: !preset, thirst: preset ? true : $('thirst').checked, ways: preset ? true : $('ways').checked, solid: true, wild: WILD });
    EcoPlants.add(w); EcoDisasters.add(w); EcoStuff.add(w); EcoPeople.add(w, { cap: small ? 400 : 700 }); EcoBeast.add(w); EcoNature.add(w); EcoLand.add(w); EcoWater.add(w); EcoPresets.add(w); EcoStory.add(w); EcoBook.add(w); w.auto = $('auto').checked; w.mutation = +$('mut').value / 1000; rules();
    if (climate) w.climate = climate;
    looks = []; pickedPlant = null; plantsWas = null; if (brush && brush.startsWith('plant:')) setBrush(null); hist = []; every = 5; picked = chosen = lit = null; allKinds = false; lastBlocked = 0; $('arrivals').checked = arrivals; tree.z = tree.x = tree.y = 0; shown.clear(); if (drone) setDrone(false);
    if (preset) { w.arrivals = $('arrivals').checked = false; EcoPresets.build(w, preset); w.preset = preset; } else { w.start(16); if (WILD && $('withwild').checked) w.startWild(); }
    if (hand) setHand(false); pickedPerson = ahead = aim = null; $('ffsum').hidden = true; if (!preset && $('withpeople').checked) w.people.arrive(); w.beginStory(preset && preset.name, preset && preset.says); shadeLand(); paint(); record(); showWorld(); fit(); refresh();
  }
  const PARTS = [       // name, gene, where its classes split, what each class is called
    ['shape', 3, [0.17, 0.35, 0.65, 0.83], ['eats plants', 'eats plants, some meat', 'hunts', 'hunts, eats remains', 'eats remains']],
    ['band', 4, [0.2, 0.4, 0.6, 0.8], BANDS.map(b => b[1])],
    ['long', 1, [0.33, 0.67], ['slow', 'medium pace', 'fast']],
    ['feel', 2, [1 / 3, 2 / 3], ['sees near', 'sees some way', 'sees far']],
    ['tail', 6, [0.5], ['bold', 'shy']],
    ['mark', 7, [1, 2, 3, 4, 5, 6].map(k => k / 7), ['plain', 'patch', 'belt', 'dark back', 'spots', 'two patches', 'stripes']],
    ['big', 0, [0.33, 0.67], ['small', 'medium', 'large']]
  ];
  const ICONS = PARTS.reduce((n, p) => n * p[3].length, 1), LONG = [0, 1, 2];
  function lookFor(g) {
    const l = {}; for (const [k, i, cuts] of PARTS) l[k] = cuts.filter(c => g[i] >= c).length;
    l.key = PARTS.map(p => l[p[0]]).join(''); l.colour = BANDS[l.band][0]; const real = EcoAnimals.same(g); if (real) { l.real = real.name; l.key = real.name; } return l;        // the 24 real animals have a picture of their own
  }
  function lookOf(id) { while (looks.length < w.species.length) looks.push(lookFor(w.species[looks.length].genes)); const s = w.species[id]; if (s.was && !looks[id].anew) { looks[id] = lookFor(s.genes); looks[id].anew = true; } return looks[id]; }        // a real animal that got a new name gets the icon of its new genes
  const colourOf = id => lookOf(id).colour;

  // ---- The world in 3D. view3d.js draws, and this part says what stands where.
  const cv = $('view'), ctx = cv.getContext('2d'), land = document.createElement('canvas'), lctx = land.getContext('2d'), air = document.createElement('canvas'), actx = air.getContext('2d'), BO = EcoBodies, C5 = Eco.CELL;
  const V = EcoView.works() ? EcoView.make($('gl'), { small, calm, bucket: Eco.BUCKET }) : null, cam = V ? V.cam : { x: 0, y: 0, z: 1, yaw: 0, pitch: 1, up: 0 }; $('no3d').hidden = !!V;
  let img, airImg, px = 1, viewW = 600, viewH = 400;
  function shadeLand() {
    const { W, H } = w; if (land.width !== W || land.height !== H || !img) { land.width = W; air.width = W; land.height = air.height = H; img = lctx.createImageData(W, H); airImg = actx.createImageData(W, H); seedSpots(); } veil = -1; coverWas = nearWas = ''; if (V && viewOf === w) V.relief();
  }
  let viewOf = null; function showWorld() { if (V && viewOf !== w) { viewOf = w; V.newWorld(w, land, air); Object.assign(cam, { x: w.W / 2, y: w.H / 2, z: small ? 1.35 : 1.1, yaw: 0, pitch: 0.75, up: 0 }); coverWas = nearWas = ''; } }
  function fit() {
    // The view fills the width it has. Its labels stand above it and its buttons beside it.
    const phone = innerWidth <= 960, box = $('cv').clientWidth, side = phone ? 62 : 104, width = Math.max(200, box - side), height = Math.round(phone ? Math.min(innerHeight * 0.46, width * 1.05) : Math.max(250, Math.min(innerHeight - 330, width * 0.72))), dpr = Math.min(small ? 1.5 : 2, devicePixelRatio || 1); $('cv').dataset.form = 'column';
    const big = document.fullscreenElement === $('cv') || $('cv').classList.contains('full'); viewW = big ? innerWidth : width; viewH = big ? innerHeight : height; for (const c of [cv, $('gl')]) { c.style.width = viewW + 'px'; c.style.height = viewH + 'px'; } cv.width = Math.round(viewW * dpr); cv.height = Math.round(viewH * dpr); px = cv.width / viewW; if (V) V.size(viewW, viewH, dpr);
    document.documentElement.style.setProperty('--stage', innerWidth <= 960 && innerHeight > 560 ? document.querySelector('.stage').offsetHeight + 8 + 'px' : '8px');
  }
  const mix = (a, b, t) => a + (b - a) * t;
  const ramp = (t, stops) => { t = Math.max(0, Math.min(0.9999, t)) * (stops.length - 1); const k = t | 0, a = stops[k], b = stops[k + 1]; return [mix(a[0], b[0], t - k), mix(a[1], b[1], t - k), mix(a[2], b[2], t - k)]; };
  const RAMPS = { water: [[34, 32, 40], [28, 66, 112], [51, 140, 237], [190, 222, 255]], soil: [[24, 24, 34], [120, 82, 12], [240, 190, 80]], fungi: [[24, 24, 34], [130, 40, 82], [250, 150, 195]], dead: [[24, 24, 34], [120, 82, 12], [240, 190, 80]], temp: [[60, 120, 225], [150, 180, 215], [128, 128, 136], [215, 150, 110], [225, 85, 50]] };
  const GROUND = [null, [226, 205, 150], [124, 121, 124], [52, 84, 62], [222, 184, 112], [150, 140, 110]];      // sand, rock, wet peat, desert, sea bed
  /* Seasons that you can see. The leaves of broad-leaved trees and bushes turn when the usual temperature of the season falls below about 10 °C, are gone below about 5 °C, and come back above about 6 °C in spring. DESIGN: a picture only, the growth of plants follows its own rules. 0 green, 1 autumn, 2 bare. */
  let usualWas = 0, falling = false, usualDay = -1;
  const seasonNow = () => { if (usualDay !== w.day) { if (w.usual !== usualWas) falling = w.usual < usualWas; usualWas = w.usual; usualDay = w.day; } };
  const leaf = (i, T) => { const t = T + 4 * (chance(i * 1.7) - 0.5); return t < (falling ? 5 : 6) ? 2 : falling && t < 10 ? 1 : 0; }, sheds = s => s.plain || s.look === 'oak' || s.look === 'apple';
  function paint() {
    seasonNow(); const lapseNow = i => w.usual + w.tempAt(i) - w.T;
    if (w.reliefChanged) { w.reliefChanged = false; shadeLand(); }
    const field = w.people.field, lava = w.lava, d = img.data, c = airImg.data, N = w.N, A = Eco.CELL * Eco.CELL;
    for (let i = 0, j = 0; i < N; i++, j += 4) {
      let r, g, b;
      if (show === 'land') {
        const wet = Math.min(1, w.water[i] / Eco.BUCKET), gr = 1 - Math.exp(-w.grass[i] / A * 3.2), sh = Math.min(0.8, 1 - Math.exp(-w.shrub[i] / A * 5)), pond = Math.min(1, Math.max(0, w.water[i] - Eco.BUCKET) / 80), sn = Math.min(1, w.snow[i] / Eco.SNOW_FULL), dry = Math.max(0, 1 - wet * 2);
        r = mix(104 - 34 * wet, 84 + 78 * dry, gr); g = mix(80 - 24 * wet, 142 - 4 * dry, gr); b = mix(56 - 14 * wet, 54 + 14 * dry, gr);
        const kind = w.ground[i]; if (kind) { const G = GROUND[kind], q = (kind === 3 ? 0.45 : 1 - 0.75 * gr); r = mix(r, G[0], q); g = mix(g, G[1], q); b = mix(b, G[2], q); }
        r = mix(r, 34, sh); g = mix(g, 88, sh); b = mix(b, 52, sh);
        const tc = Math.min(0.9, w.canopy[i] * 1.05); if (tc > 0) { const v = tc > 0.2 && sheds(w.sorts[w.kindT[i]]) ? leaf(i, lapseNow(i)) : 0; r = mix(r, v === 1 ? 138 : v ? 98 : 44, tc); g = mix(g, v === 1 ? 92 : v ? 88 : 88, tc); b = mix(b, v === 1 ? 42 : v ? 66 : 46, tc); }
        const l = 1;
        if (field[i] === 2) { r = mix(r, 122, 0.8); g = mix(g, 114, 0.8); b = mix(b, 108, 0.8); }
        else if (field[i]) { const k = ((i / w.W | 0) & 1 ? 0.62 : 0.4) * (0.4 + 0.6 * gr); r = mix(r, 214, k); g = mix(g, 176, k); b = mix(b, 74, k); }
        if (pond > 0) { const D = Math.max(0, w.water[i] - Eco.BUCKET) / 1000, q = Math.min(1, D / 14), k = pond * (kind === 5 ? 1 : 0.75), v = 0.5 + 0.5 * Math.sin((i % w.W) * 0.31 + (i / w.W | 0) * 0.17); r = mix(r, mix(196, 92, q) + 10 * v, k); g = mix(g, mix(180, 104, q) + 10 * v, k); b = mix(b, mix(134, 96, q), k); }        // the bed: sand where it is shallow, mud where it is deep
        r = mix(r, 205 * Math.min(1.15, l), sn); g = mix(g, 214 * Math.min(1.15, l), sn); b = mix(b, 228 * Math.min(1.1, l), sn);
        if (w.scorch[i] > 0) { const q = 0.82 * w.scorch[i] * (1 - 0.6 * gr); r = mix(r, 30, q); g = mix(g, 24, q); b = mix(b, 22, q); } if (w.ash[i] > 0) { const q = Math.min(0.88, w.ash[i] * 9); r = mix(r, 126 * l, q); g = mix(g, 122 * l, q); b = mix(b, 124 * l, q); }
        if (w.snow[i] > 2.5 * Eco.SNOW_FULL) { const q = Math.min(0.55, (w.snow[i] / Eco.SNOW_FULL - 2.5) / 8); r = mix(r, 196 * l, q); g = mix(g, 214 * l, q); b = mix(b, 246 * l, q); }      // deep drifts look bluer
        if (w.mud[i] > 0) { const q = 0.35 + 0.5 * w.mud[i]; r = mix(r, 84 * l, q); g = mix(g, 58 * l, q); b = mix(b, 36 * l, q); } if (w.salt[i] > 0.05) { const q = Math.min(0.85, 0.2 + 0.6 * w.salt[i]) * (1 - 0.5 * gr); r = mix(r, 236 * l, q); g = mix(g, 238 * l, q); b = mix(b, 244 * l, q); }
        if (w.glow[i]) { const h = w.glow[i] / 12 * (0.75 + 0.25 * chance(i + w.day)); r = 255; g = mix(70, 215, h * h); b = mix(20, 90, h * h * h); } else if (lava[i] > 0) { const h = Math.max(0, (lava[i] - 60) / 300); r = mix(38, 255, h); g = mix(32, 96, h * h); b = 34; }
        if (w.burning.has(i)) { r = 255; g = 120 + 90 * ((i * 7) % 5) / 5; b = 30; }
      } else {
        const v = show === 'water' ? (w.water[i] + w.snow[i]) / 300 : show === 'soil' ? w.soil[i] / A / 1.1 : show === 'fungi' ? w.fungi[i] / A / 0.4 : show === 'dead' ? (w.litter[i] + w.flesh[i]) / A / 0.4 : (w.tempAt(i) + 20) / 60;
        [r, g, b] = ramp(v, RAMPS[show]); 
      }
      d[j] = r; d[j + 1] = g; d[j + 2] = b; d[j + 3] = 255;
    }
    lctx.putImageData(img, 0, 0); if (V) V.texture();
  }
  const chance = k => { const v = Math.sin(k * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
  let spots = [], coverWas = '', coverAt = 0, nearWas = '', nearAt = 0;
  function seedSpots() { spots = []; for (let y = 0, k = 0; y < w.H; y += 2) for (let x = 0; x < w.W; x += 2, k++) spots.push([Math.min(w.W - 0.6, x + 2 * chance(k)), Math.min(w.H - 0.6, y + 2 * chance(k + 0.5)), chance(k + 0.25)]); }
  // What a kind of plant looks like today. s: one of w.sorts, or a plant in the lab.
  const pictureOf = (s, snow, dry) => s.plain ? (s.layer === 0 ? (dry ? 'straw' : 'grass') : s.layer === 1 ? (snow > 0.4 ? 'white' : dry ? 'dry' : 'bush') : snow > 0.4 ? 'white' : 'oak') : s.look === 'grass' ? (dry ? 'straw' : 'grass') : s.look === 'fir' ? (snow > 0.4 ? 'firsnow' : 'fir') : s.look ? (snow > 0.4 && (s.look === 'oak' || s.look === 'berry' || s.look === 'ivy' || s.look === 'apple') ? 'white' : s.look) : s;
  // Every body is made once and then used again. The same genes always give the same body.
  const solids = new Map(), solid = (key, f) => () => { let g = solids.get(key); if (!g) { if (solids.size > 1200) solids.clear(); const b = f(); solids.set(key, g = b.geometry(THREE)); } return g; }, build = f => () => { const b = new BO.Build(); f(b); return b; };
  const plantKey = k => typeof k === 'object' ? 'made' + [k.layer, k.best, k.pace, k.poison, k.hardy, k.thorns, k.berries, k.fix, k.lure, k.trap].join() : k, plantGeo = k => solid('plant:' + plantKey(k), build(typeof k === 'object' ? b => BO.madeUp(b, k) : BO.PLANT[k])), thing = k => solid('thing:' + k, build(BO.THING[k]));
  const looksGeo = (l, far) => solid('a:' + l.key + (far ? '~' : ''), () => l.real === 'Kangaroo' ? BO.kangaroo(far) : BO.beast(EcoFauna.numbers(l), far)), volumes = new Map(), volumeOf = l => { let v = volumes.get(l.key); if (!v) volumes.set(l.key, v = looksGeo(l)().volume); return v; };
  const pic = (key, geo, wd, h, turn) => V ? `<img class="mark" width="${wd}" height="${h}" src="${V.shot(key, geo, wd, h, turn)}" alt="">` : '', icon = (l, h = 20) => V ? pic('a:' + l.key, looksGeo(l), Math.round(h * 1.9), h, 0.45) : EcoFauna.icon(l, h), plantIcon = (s, h = 26) => pic('p:' + plantKey(pictureOf(s, 0, false)), plantGeo(pictureOf(s, 0, false)), h, h);
  // The small pictures in the panels are photos of the same 3D bodies.
  const clothes = (level, color) => V ? { person: level, color: color || '' } : ART.PEOPLE[level], svg2 = ART.svg, ICON3 = Object.assign({}, ART, { svg: (l, h = 30) => { if (!V) return svg2(l, h); let k = l.person; if (k === undefined) k = ART.PEOPLE.indexOf(l); if (k >= 0) return pic('p:' + k + (l.color || ''), solid('p:' + k + (l.color || ''), () => BO.person(k, l.color || '')), Math.round(h * 0.72), h, 0.9); k = ART.HOMES.indexOf(l); return k >= 0 ? pic('h:' + k + '1', solid('h:' + k + '1', () => BO.home(k, false, 1)), h, h) : svg2(l, h); } }),
    THINGS = { rack: 'Drying rack', wood: 'Pile of wood', pots: 'Pots', well: 'Well', cart: 'Cart', stall: 'Market stall', statue: 'Statue', barrel: 'Barrels', lamp: 'Street lamp', street: 'Electric lights', car: 'Car', pod: 'Hover pod', dish: 'Dish antenna', panel: 'Solar panels', crystal: 'Crystal', tent: 'Tent' }, thingRow = k => `<li>${pic('t:' + k, thing(k), 30, 30)}<span>${THINGS[k]}</span></li>`;
  /* What stands on the land: trees, bushes, tufts of grass, crops, rocks and snowdrifts. One stands on some of the squares, where the simulation has that plant, and as big as there is of it. CHOSEN: full trees are 9 to 17 m high and full bushes 1 to 2.5 m. */
  function drawCover() {
    if (!V) return; const now = performance.now(), key = seed + '/' + w.day + '/' + w.W; if (key === coverWas || coverWas && coverWas.startsWith(seed + '/') && now - coverAt < (running && rate > 6 ? 600 : 200)) return; coverWas = key; coverAt = now;
    const A = C5 * C5, field = w.people.field, L = [], put = (k, x, y, s, u, sy) => L.push([plantKey(k), plantGeo(k), x, y, s, u * 40, sy ? { sy } : undefined]);
    for (const [x, y, u] of spots) {
      const i = w.cellOf(x, y); if (w.lava[i] > 0 || w.mud[i] > 0.3 && chance(i) < 0.7 || field[i] === 2 || w.cave[i] || w.ash[i] > 0.12 || w.scorch[i] > 0.6 && !w.burning.has(i)) continue;
      const deep = w.water[i] - Eco.BUCKET, snow = Math.min(1, w.snow[i] / Eco.SNOW_FULL), sh = w.shrub[i] / A, gr = w.grass[i] / A, dry = w.water[i] < 0.3 * Eco.BUCKET, kind = w.ground[i], can = w.canopy[i], G3 = w.sorts[w.kindG[i]], S3 = w.sorts[w.kindS[i]], T3 = w.sorts[w.kindT[i]], r = chance(i);
      if (kind === 5 || deep > 400) { if (kind === 5 && w.weed && w.weed[i] > 0 && u < Math.min(0.75, 1.6 * w.weed[i] / 25)) put('kelp', x, y, Math.min(V.deepAt(i) * 0.8, 3 + 9 * r), u); continue; }
      if (field[i]) { if (gr > 0.05 || u < 0.6) put('crop', x, y, 1.6 + gr, 0, 1 + gr); }
      else if (can > 0.08 && u < 0.12 + 0.85 * can) { let k = pictureOf(T3, snow, false); if (k === 'oak' || k === 'apple') { const v = leaf(i, w.usual + w.tempAt(i) - w.T); if (v) k = v === 1 ? 'oakfall' : 'oakbare'; } put(k, x, y, 8 + 5 * can + 4 * r, u); }
      else if (kind === 2 && u < 0.3 && sh < 0.12) put(snow > 0.4 || w.warm[i] < -7 ? 'peak' : 'rock', x, y, 1.5 + 14 * u * r + 2 * u, u); else if (S3.boss && sh > 0.02 && u < 0.3 + 2 * sh) put('maw', x, y, 1.6 + 2 * u, u);
      else if (kind === 4 && sh > 0.012 && u < 0.05 + 2 * sh) put(S3.plain ? 'dry' : pictureOf(S3, snow, false), x, y, 1.6 + r, u); else if (kind === 4 && u > 0.8 && gr < 0.05) put('dune', x, y, 3.5, u);
      else if (kind === 3 && u < 0.4 && gr > 0.04 && snow < 0.5) put('reed', x, y, 1.8 + r, u); else if (sh > 0.09 && u < 0.35 + 2.2 * sh) { const k = pictureOf(S3, snow, dry); put(k === 'white' ? 'bushsnow' : k, x, y, 1 + Math.min(1.4, 2.6 * sh) + 0.4 * r, u); }
      else if (snow > 0.7) { if (u < 0.22) put('drift', x, y, 2 + 3 * r, u); } else if (gr > 0.06 && u < 0.5) put(pictureOf(G3, snow, dry), x, y, 0.5 + Math.min(0.6, gr), u); else if (gr < 0.03 && u < 0.14 && kind !== 1 && kind !== 4) put('rock', x, y, 0.5 + 6 * u * r, u);
    } V.plants(L);
  }
  // Grass close to the eye, a tuft every meter or so.
  function drawNear() {
    if (!V) return; const D = V.dist, on = D < 130 && show === 'land'; const t = V.target, x0 = Math.round(t.x / 6), z0 = Math.round(t.z / 6), key = on ? [x0, z0, D < 45, (w.day / 5) | 0, seed].join() : 'none'; if (key === nearWas) return; const now = performance.now(); if (on && now - nearAt < 250) return; nearAt = now; nearWas = key; const L = [];
    if (on) { const A = C5 * C5, fine = D < 45, st = fine ? 0.8 : 1.6, R = fine ? 24 : 46, n = Math.ceil(R / st); for (let b = -n; b <= n; b++) for (let a = -n; a <= n; a++) { const q = a + Math.round(x0 * 6 / st), v = b + Math.round(z0 * 6 / st), k = q * 1.31 + v * 7.77, X = (q + chance(k)) * st / C5, Y = (v + chance(k + 0.3)) * st / C5; if (X < 0 || Y < 0 || X >= w.W || Y >= w.H || a * a + b * b > n * n) continue; const i = w.cellOf(X, Y), g = w.grass[i] / A; if (g < 0.02 || w.cave[i] || w.water[i] > Eco.BUCKET + 60 || w.snow[i] > 0.5 * Eco.SNOW_FULL || w.people.field[i] || w.lava[i] > 0 || chance(k + 0.6) > 0.25 + 1.6 * g) continue; const p = pictureOf(w.sorts[w.kindG[i]], 0, w.water[i] < 0.3 * Eco.BUCKET), s = 0.28 + 0.55 * Math.min(1, g) + 0.2 * chance(k + 0.9); L.push([plantKey(p), plantGeo(p), X, Y, s, k * 9]); } } V.plants(L, true);
  }
  /* Clouds. The rules move them once a day, in whole squares. In the picture they glide with the screen instead, at most DRIFT squares a second, so on Fast they are not exactly above the ground that gets the rain.
     The pattern is drawn once and only moved. It is drawn again while the cover changes, a little at a time, so that a change of weather fades in. */
  const DRIFT = 14; let skyAt = 0, veil = -1, sky = null, airAt = 0;
  const thick = q => veil > 0 && sky[q] < veil ? Math.min(1, 0.15 + (veil - sky[q]) * 5) : 0;
  function moveClouds() {
    const now = performance.now(), dt = Math.min(0.1, (now - airAt) / 1000), cover = w.now.cloud; airAt = now;
    if (sky !== w.skyMap || veil < 0) { sky = w.skyMap; veil = cover; } else if (veil === cover) { if (running && !calm) skyAt = (skyAt + dt * Math.min(DRIFT, 0.153 * w.now.wind * Math.min(rate, 6))) % w.W; return; }
    else { const d = cover - veil; veil = Math.abs(d) < 0.01 ? cover : veil + d * Math.min(1, dt * 4); if (running && !calm) skyAt = (skyAt + dt * Math.min(DRIFT, 0.153 * w.now.wind * Math.min(rate, 6))) % w.W; }
    const c = airImg.data, W = w.W, W2 = W; for (let y = 0; y < w.H; y++) for (let x = 0; x < W2; x++) { const j = (y * W2 + x) * 4; c[j] = c[j + 1] = c[j + 2] = 235; c[j + 3] = thick(y * W + x) * 62; }
    actx.putImageData(airImg, 0, 0); if (V) V.cloudTexture();
  }
  const cloudAt = (x, y) => thick((y | 0) * w.W + (((x - skyAt) % w.W + w.W) % w.W | 0));
  const HURT = { drown: 'drowned', slide: 'mudslide', wounds: 'wounds', fall: 'a fall', rock: 'falling rock', buried: 'buried by snow', storm: 'storm wind', lightning: 'lightning', hail: 'hail', cold: 'cold', heat: 'heat', thirst: 'thirst', poison: 'poisonous plants', trap: 'deadly plants', fire: 'fire', flood: 'flood', tornado: 'tornado', quake: 'earthquake', volcano: 'volcano', lava: 'lava', meteor: 'meteor', plague: 'plague' };
  // People of a ready-made kind wear its color.
  const KIND = Object.fromEntries(EcoPeople.KINDS.map(k => [k.name, k])), coat = p => p.tr && KIND[p.tr.kind] ? KIND[p.tr.kind].color : '';
  /* ONE SCALE FOR ALL. Close up every body has its real size: its length follows from its weight, its shape and the density of water. From far away all animals and people are drawn larger by the same factor, so a mouse stays a mouse beside a bison. The factor is the one that keeps a person of 1.7 m about 32 pixels tall (24 on a phone) in the middle of the picture with the whole map in view, slowly more as you come closer, and it is 1 from about 12 m on. Right in front of the eye it goes back to 1. DESIGN. */
  const TALL = small ? 24 : 32, grow = (X, Y, Z, real, want) => Math.max(1, want / (real * V.perMeter(X, Y, Z))), lengthOf = (l, m) => 7.5 * Math.cbrt(m / 1000 / volumeOf(l)); let big = 1;
  const bigAt = (X, Y, Z) => big <= 1 ? 1 : 1 + (big - 1) * Math.min(1, V.perAt(1) / V.perMeter(X, Y, Z) / (0.6 * V.dist));
  const HERD = 8, herds = [], hidden = new Set(), GLIDE = 0.22, shown = new Map(); let drewAt = 0, herdsWere = [], groups = [], mates = new Map(), groupKey = '', slotOf = new Map(), stepOf = 0;
  function glide(id, x, y, t, dt) {        // [x, y, when, heading, steps, speed]
    x = Math.max(0.1, Math.min(w.W - 0.1, x)); y = Math.max(0.1, Math.min(w.H - 0.1, y)); const s = shown.get(id); if (!s) { const n = [x, y, drewAt, chance(+String(id).replace(/\D/g, '')) * 6.28, 0, 0, 0]; shown.set(id, n); return n; }
    const dx = x - s[0], dy = y - s[1], d = Math.hypot(dx, dy); let go = 0; if (t >= 1 || d > 60) { s[0] = x; s[1] = y; } else { s[0] += dx * t; s[1] += dy * t; go = d * t; } if (d > 0.12) { const want = Math.atan2(-dy, dx); let q = want - s[3]; q -= 6.2832 * Math.round(q / 6.2832); s[3] += q * Math.min(1, dt * 9); } s[5] += (go * C5 / Math.max(0.005, dt) - s[5]) * Math.min(1, dt * 7); s[2] = drewAt; return s;
  }
  function regroup(R) {            // R: how near is together, in squares
    const a = w.a, G = herdsWere; for (const g of G) { g.X = g.Y = g.n = 0; } for (let i = 0; i < w.n; i++) { const g = mates.get(a.id[i]); if (g) { g.X += a.x[i]; g.Y += a.y[i]; g.n++; } } groups = G.filter(g => g.n); for (const g of groups) { g.X /= g.n; g.Y /= g.n; g.L = []; g.len = 0; }
    const was = mates; mates = new Map(); hidden.clear(); if (stepOf < 1) { groups = herdsWere = []; slotOf.clear(); return; }
    for (let i = 0; i < w.n; i++) { const id = a.id[i]; if (lifted(id)) continue; const x = a.x[i], y = a.y[i]; let g = was.get(id); if (!g || !g.L || Math.hypot(g.X - x, g.Y - y) > 1.4 * R) { g = null; let bd = R; for (const q of groups) { const d = Math.hypot(q.X - x, q.Y - y); if (d < bd) { bd = d; g = q; } } if (!g) groups.push(g = { X: x, Y: y, L: [], len: 0, turn: chance(id) * 6.28 }); } g.L.push(i); g.len = Math.max(g.len, lengthOf(lookOf(a.sp[i]), a.m[i])); }
    groups = groups.filter(g => g.L.length); for (const g of groups) { g.X = g.Y = 0; for (const i of g.L) { g.X += a.x[i]; g.Y += a.y[i]; } g.X /= g.L.length; g.Y /= g.L.length; } groups.sort((p, q) => q.L.length - p.L.length);
    herdsWere = groups; for (const g of groups) for (const i of g.L) mates.set(a.id[i], g); const out = [], ring_ = g => 0.62 * g.len * (R / 5.1) * Math.sqrt(Math.min(HERD, g.L.length)); for (const g of groups) { const o = out.find(o => Math.hypot(o.X - g.X, o.Y - g.Y) < 0.62 * (ring_(o) + ring_(g))); if (o) { o.L.push(...g.L); o.len = Math.max(o.len, g.len); } else out.push({ X: g.X, Y: g.Y, turn: g.turn, len: g.len, core: g.L, L: g.L.slice() }); } groups = out;
    const slots = new Map(); for (const g of groups) {        // places in the ring: whoever has one keeps it
      const free = new Set([...Array(HERD).keys()]), wait = [], own = i => a.id[i] === picked || a.sp[i] === lit, nth = new Map(); g.L.sort((p, q) => own(q) - own(p) || a.id[p] - a.id[q]); for (const i of g.L) { const id = a.id[i], k = slotOf.get(id); if (k !== undefined && free.has(k)) { free.delete(k); slots.set(id, k); } else { const n = nth.get(a.sp[i]) || 0; nth.set(a.sp[i], n + 1); wait.push([own(i) ? -1 : n, i]); } }
      wait.sort((p, q) => p[0] - q[0]); for (const [q, i] of wait) { let k = [...free][0]; if (k === undefined && q < 0) { const o = g.L.find(j => slots.has(a.id[j]) && !own(j)); if (o !== undefined) { k = slots.get(a.id[o]); slots.delete(a.id[o]); hidden.add(a.id[o]); } } if (k === undefined) hidden.add(a.id[i]); else { free.delete(k); slots.set(a.id[i], k); } }
    } slotOf = slots;
  }
  function settle(f) {            // where every animal is in the picture now
    const a = w.a, now = performance.now(), dt = Math.min(0.5, (now - drewAt) / 1000), t = calm ? 1 : 1 - Math.exp(-dt / GLIDE), at = (u, v) => u + (v - u) * f; drewAt = now; big = Math.max(1, Math.min(TALL, 0.045 * viewH) * Math.pow(Math.max(1, 1400 / V.dist), 0.28) / (1.7 * V.perAt(V.dist)));
    /* A herd drawn larger would grow into one lump. So from far away the animals of one spot stand in a small ring, at most HERD of them, and a number says how many they are. Close up each one stands where it is. Who belongs together is worked out once a day, and an animal stays in its group and in its place there as long as it can, so that nothing jumps. DESIGN */
    const blend = Math.max(0, Math.min(1, (big - 1.3) / 1.3)), step = Math.log2(big) * 2; if (Math.abs(step - stepOf) > 0.7) stepOf = Math.round(step); const key = [w.day, stepOf, w.n, w.n ? a.id[w.n - 1] : 0, picked, lit, upOf ? upOf.ids.size : 0, seed].join(); if (key !== groupKey) { groupKey = key; regroup(5.1 * Math.pow(2, stepOf / 2) / C5); }
    herds.length = 0; const inRing = new Set(); if (blend > 0) for (const g of groups) {
      let X = 0, Y = 0, n = 0; for (const i of g.core) if (i < w.n) { X += at(a.px[i], a.x[i]); Y += at(a.py[i], a.y[i]); n++; } if (!n || g.L.length < 2) continue; X /= n; Y /= n; n = g.L.length; const u = 0.62 * g.len * bigAt(X * C5, V.ground(X, Y), Y * C5) / C5;
      for (const i of g.L) if (i < w.n) { const s = Math.min(HERD - 1, slotOf.get(a.id[i]) || 0), q = s * 2.39996 + g.turn, r = (n === 2 ? 0.75 : Math.sqrt(s + (s ? 0.35 : 0))) * u, x = at(a.px[i], a.x[i]), y = at(a.py[i], a.y[i]), v = n === 2 ? s * Math.PI + g.turn : q; inRing.add(i); glide(a.id[i], mix(x, X + r * Math.cos(v), blend), mix(y, Y + r * Math.sin(v), blend), t, dt); }
      if (n > HERD && blend > 0.6) herds.push([X, Y, n, 3 * u]);
    }
    for (let i = 0; i < w.n; i++) { const s = inRing.has(i) ? shown.get(a.id[i]) : glide(a.id[i], at(a.px[i], a.x[i]), at(a.py[i], a.y[i]), t, dt), goal = blend > 0.6 && hidden.has(a.id[i]) ? 0 : 1; s[8] = s[8] === undefined || calm ? goal : s[8] + (goal - s[8]) * Math.min(1, dt * 7); }
    for (const p of w.people.list) { const c = p.camp, k = townSize(c), home = Math.hypot(p.x - c.x, p.y - c.y) < w.people.ringOf(c) + 1, x = at(p.px, p.x), y = at(p.py, p.y); glide('p' + p.id, home ? c.x + (x - c.x) * k : x, home ? c.y + (y - c.y) * k : y, t, dt); }
    if (shown.size > 2 * (w.n + w.people.list.length) + 200) for (const [id, s] of shown) if (s[2] !== drewAt) shown.delete(id);
  }
  const placeOf = i => shown.get(w.a.id[i]) || [w.a.x[i], w.a.y[i], 0, 0, 0, 0, 0];
  // Towns grow with the people, all of the town together, but not wider than about 150 m from the middle and never over the edge of the map, so a big town keeps its real size.
  const townSize = c => { const X = c.x * C5, Z = c.y * C5; const R = w.people.ringOf(c); return Math.min(bigAt(X, V.ground(c.x, c.y), Z), Math.max(1, Math.min(150 / C5 / R, Math.min(c.x, c.y, w.W - c.x, w.H - c.y) / (R + 2)))); }, homeAt = (c, h, k) => [c.x + h.x * k, c.y + h.y * k];
  const spotsOf = new Map();        // what can be picked: [X, Y, Z, size in meters, what]
  const flat = (x, y, s) => { const e = s / C5 / 2, a = V.ground(x - e, y), b = V.ground(x + e, y), c = V.ground(x, y - e), d = V.ground(x, y + e); return 0.6 * Math.min(a, b, c, d) + 0.4 * V.ground(x, y); };
  const poseA = { phase: 0, amp: 0, fade: 1, glow: 0, pitch: 0, roll: 0 };
  function drawAnimals(f) {
    const a = w.a, ways = w.ways, t = performance.now() / 1000; spotsOf.clear();
    for (let i = 0; i < w.n; i++) {
      const s = placeOf(i); if (s[8] < 0.04) continue; const l = lookOf(a.sp[i]), m = a.m[i], X = s[0] * C5, Z = s[1] * C5, g = V.ground(s[0], s[1]), top = V.waterTop(s[0], s[1]), real = lengthOf(l, m), k = bigAt(X, g, Z) * (s[8] === undefined ? 1 : s[8]), sc = real / 7.5 * k, near = s[9] = V.perMeter(X, g, Z) * real * k > (s[9] ? 36 : 46), geo = looksGeo(l, !near), hi = 5 * sc, hurt = ways ? a.hurt[i] : 0, fast = s[5] / (real * k);
      const yaw = s[3];
      s[4] += Math.min(0.32, 0.07 * fast * (1 / 60) * 60 * 0.35); poseA.phase = s[4]; poseA.amp = calm ? 0 : Math.min(1, fast * 0.7); poseA.pitch = 0; const lies = a.nap[i] || a.act[i] === 19; poseA.roll = lies ? 1.25 : 0; poseA.tint = lit !== null && lit !== a.sp[i] ? '#5a606e' : undefined; poseA.glow = picked === a.id[i] ? 0.02 : 0;
      let Y = g; const depth = top - g; if (depth > 0.45 * hi) { Y = top - 0.5 * hi; poseA.amp = Math.max(poseA.amp, 0.6); s[4] += 0.06; } else { const e = Math.min(1, real * k / C5 / 3), dx = Math.cos(yaw) * e, dy = -Math.sin(yaw) * e; poseA.pitch = Math.atan2(V.ground(s[0] + dx, s[1] + dy) - V.ground(s[0] - dx, s[1] - dy), 2 * e * C5) * 0.8; if (k > 1.2) { const e2 = 0.16 * real * k / C5, ux = Math.sin(yaw) * e2, uy = Math.cos(yaw) * e2; Y = Math.max(Y, V.ground(s[0] + ux, s[1] + uy), V.ground(s[0] - ux, s[1] - uy)); } if (lies) { Y += hi * 0.13; poseA.amp = 0; } }
      Y += lifted(a.id[i]) + (hurt > 0.1 && !calm && running ? hi * 0.1 * hurt * Math.abs(Math.sin(t * 6 + a.id[i])) : 0); s[6] = Y; s[7] = hi;
      const lx = lies ? 0.47 * hi : 0; V.put('a:' + l.key + (near ? '' : '~'), geo, X - lx * Math.sin(yaw), Y, Z - lx * Math.cos(yaw), yaw, sc, poseA); spotsOf.set(a.id[i], [X, Y + hi * 0.5, Z, real * k, i]);
      if (hurt > 0.1) V.put('cross', thing('cross'), X, Y + hi * (lies ? 0.75 : 1.35), Z, t, Math.max(0.25 * hi, 0.12) * (0.8 + 0.5 * hurt), { glow: 0.04 }); if (a.sick[i] > 0) V.ball(X, Y + hi * 1.4, Z, hi * 0.16, '#b6f04a', 0.9);
      if (a.tame[i] && V.dist < 700) ring(s[0], s[1], real * k * 0.75, '#ffb3e0', Math.max(0.12, real * k * 0.07)); if (picked === a.id[i]) { ring(s[0], s[1], real * k * 0.95, '#ffffff', Math.max(0.1, 2.4 / V.perMeter(X, Y, Z))); ring(s[0], s[1], a.sight[i] * C5, '#ffffff', Math.max(0.1, 1.2 / V.perMeter(X, Y, Z)), 0.6); }
      if (a.nap[i] && V.dist < 400) for (let q = 0; q < 3; q++) { const u = (t * 0.35 + q / 3) % 1; V.ball(X + Math.sin(u * 5) * hi * 0.2, Y + hi * (1 + u), Z, hi * 0.08 * (0.6 + u), '#dfe8ff', 0.6 * (1 - u)); }
    }
  }
  /* ANIMALS OF THE WATER AND THE SKY. Each is drawn on the way it took today: how deep and how high it is comes from the rules, the bends between the turns and the beat of wings and tails are DESIGN. From far above, fish are drawn larger and close under the surface, or nobody would see them. */
  const WLOOK = { fish: { col: '#9fb6c8', mark: '#4f6a80', pat: 0, deep: 1.7 }, shark: { col: '#5f7384', mark: '#43535f', pat: 0, deep: 1.35, shark: true }, pigeon: { col: '#a9a5b4', mark: '#6d6880', pat: 0, span: 5, chord: 1.4, head: '#7a86a8' }, hawk: { col: '#a4552c', mark: '#6a3318', pat: 0, span: 7.6, chord: 2, hawk: true, head: '#c98a5a' }, puffin: { col: '#23262e', mark: '#23262e', pat: 0, span: 4.4, chord: 1.1, head: '#f2f2ee' } };
  const wildGeo = (k, far) => { const q = WLOOK[k.key]; return solid('w:' + k.key + (far ? '~' : ''), () => k.water ? BO.fish(q, far) : BO.bird(q, far)); }, wildSize = (k, m) => Math.cbrt(m / 1000 / wildGeo(k)().volume), wildAt = new Map(), poseW = { phase: 0, amp: 0, pitch: 0, roll: 0, fade: 1, glow: 0 }; let wildW = null;
  function wildSpot(q, f) { const T = q.trail; if (!T || T.length < 2) return [q.x, q.y, q.z]; const u = Math.max(0, Math.min(1, f === undefined ? 1 : f)) * (T.length - 1), j = Math.min(T.length - 2, u | 0), r = u - j, A = T[j], B = T[j + 1]; return [mix(A[0], B[0], r), mix(A[1], B[1], r), mix(A[2], B[2], r)]; }
  function drawWild(f) {
    if (wildW !== w) { wildAt.clear(); wildW = w; } if (!w.wild.length) return; const now = performance.now(), above = !V.under, seenOnes = new Set();
    for (const q of w.wild) {
      const k = w.wildKinds[q.k], [tx, ty, tz] = wildSpot(q, f), i = w.cellOf(tx, ty); let s = wildAt.get(q.id); if (!s) wildAt.set(q.id, s = [tx * C5, tz, ty * C5, 6.28 * chance(q.id), q.id, 0, 0, now]); seenOnes.add(q.id); const dt = Math.min(0.1, (now - s[7]) / 1000); s[7] = now;
      const inHand = held && held.wild === q; if (inHand) { s[0] = held.x * C5; s[1] = V.top(held.x, held.y) + (held.up || 0) + 1; s[2] = held.y * C5; }
      else { const e = 1 - Math.exp(-dt * (rate > 6 ? 9 : 4)), dx = (tx * C5 - s[0]) * e, dy = (tz - s[1]) * e, dz = (ty * C5 - s[2]) * e, go = Math.hypot(dx, dz); s[0] += dx; s[1] += dy; s[2] += dz; if (go > 0.004) { let t = Math.atan2(-dz, dx) - s[3]; t -= 6.2832 * Math.round(t / 6.2832); s[3] += t * Math.min(1, dt * 7); s[6] = mix(s[6], Math.max(-0.7, Math.min(0.7, Math.atan2(dy, go))), Math.min(1, dt * 5)); } else s[6] *= 0.95; s[5] = mix(s[5], dt ? go / dt : 0, 0.1); }
      const X = s[0], Z = s[2], x = X / C5, y = Z / C5, G = V.ground(x, y), sc0 = wildSize(k, q.m), long = (k.water ? 11 : 2 * WLOOK[k.key].span) * sc0, big = grow(X, s[1], Z, long, (k.water ? above ? 8 : 11 : 7.5) * (k.key === 'shark' ? 1.7 : k.key === 'hawk' ? 1.5 : 1)), sc = sc0 * big, near = V.perMeter(X, s[1], Z) * long * big > 46; let Y = s[1];
      if (!inHand) { if (k.water) { const T = V.waterTop(x, y); if (above && V.dist > 120) Y = Math.max(Y, T - 0.6 * sc); Y = Math.max(G + 0.8 * sc, Math.min(T - 0.5 * sc, Y)); } else { Y = Math.max(Y, q.act === 'dive' ? G + sc : V.top(x, y) + 1.25 * sc); } }
      const air = !k.water && Y > V.top(x, y) + 2.2 * sc, glideNow = q.act === 'soar' && air; s[4] += dt * (k.water ? 5 + 5 * Math.min(2, s[5] / 8) : 16); poseW.phase = s[4]; poseW.amp = calm ? 0 : k.water ? 0.6 + Math.min(0.4, s[5] / 30) : inHand ? 1 : glideNow ? 0.08 : air ? 1 : q.act === 'dive' && Y < V.waterTop(x, y) ? 0.6 : 0; poseW.pitch = s[6]; poseW.roll = glideNow ? 0.35 : 0; poseW.glow = wildPick === q.id ? 0.03 : 0; poseW.fade = 1;
      V.put('w:' + k.key + (near ? '' : '~'), wildGeo(k, !near), X, Y, Z, s[3], sc, poseW); spotsOf.set('w' + q.id, [X, Y, Z, long * big, q]);
      if (wildPick === q.id) { const e = Math.max(0.01, 2.4 / V.perMeter(X, Y, Z)), R = long * big * 0.8, P = []; for (let t = 0; t <= 24; t++) P.push([X + R * Math.cos(t * 0.2618), Y, Z + R * Math.sin(t * 0.2618)]); V.ribbon(P, e * 0.7, '#ffffff', wildEye ? 0.35 : 0.95); if (!k.water && air) V.ribbon([[X, Y, Z], [X, V.top(x, y), Z]], e * 0.5, '#ffffff', 0.4); if (V.dist < 900 && q.trail.length > 1) V.ribbon(q.trail.map(t => [t[0] * C5, t[2], t[1] * C5]), e * 0.5, '#8fd0ff', 0.4); if (wildEye) { cam.x = x; cam.y = y; cam.up = Y - V.ground(x, y) - 0.5; } }
    }
    if (wildAt.size > seenOnes.size + 40) for (const id of wildAt.keys()) if (!seenOnes.has(id)) wildAt.delete(id);
    if (wildPick !== null && !seenOnes.has(wildPick)) { wildPick = null; wildEye = false; cam.up = 0; say('That one has died', 4); }
  }
  let wildPick = null, wildEye = false, wildWas = '';
  const WACT = { graze: 'eating', swim: 'swimming', hunt: 'hunting', dive: 'diving', soar: 'soaring', fly: 'flying', rest: 'resting', shelter: 'waiting out the storm', gasp: 'out of water' };
  const highOf = q => { const k = w.wildKinds[q.k], i = w.cellOf(q.x, q.y), top = w.height[i] * 1000 + Math.max(0, w.water[i] - Eco.BUCKET) / 1000, d = q.z - top; return q.act === 'dive' ? `down to ${num(q.deep || 0, 1)} m on one breath` : k.water ? `${num(Math.max(0, -d), 1)} m deep` : d > 1 ? `${num(d)} m up` : 'on the ground'; };
  /* The list of water and sky animals under Animals. Only drawn again when it says something new. */
  function drawWildList() {
    if (!WILD || tab !== 'zoo' || pressing) return; const one = w.wild.find(q => q.id === wildPick), k1 = one && w.wildKinds[one.k];
    const h = (one ? `<div class="wildone"><b>${esc(k1.name)}</b> ${kg(one.m)} kg, ${num(one.age / 365, 1)} years, ${WACT[one.act] || one.act}, ${highOf(one)}. Used ${num(one.spent * 1000 || 0)} kJ today${one.kills ? `, ${num(one.kills)} kills` : ''}${one.kids ? `, ${num(one.kids)} young` : ''}. <button class="btn${wildEye ? '' : ' pri'}" data-wfollow="1">${wildEye ? 'Stop following' : 'Follow'}</button></div>` : '') + w.wildKinds.map((k, j) => `<div class="wildrow">${pic('w:' + k.key, wildGeo(k), 52, 30, 0.6)}<span><b>${esc(k.many)}</b> ${num(w.countWild ? w.countWild(j) : 0)}<small>${esc(k.says)}</small></span><button class="btn" data-wadd="${j}">Add</button><button class="btn" data-wgo="${j}"${w.countWild && w.countWild(j) ? '' : ' disabled'}>Find one</button></div>`).join(''); if (h !== wildWas) { wildWas = h; $('wildlist').innerHTML = h; }
  }
  $('wildlist').onclick = e => { const b = e.target.closest('button'), d = b && b.dataset; if (!b || ahead) return; if (d.wadd !== undefined) { const j = +d.wadd, k = w.wildKinds[j], n = w.addWild(j, k.water && !k.food ? 60 : k.food === 1 ? 30 : 3); say(n ? `${num(n)} ${k.many.toLowerCase()} came` : k.water && w.countWild(j) < k.most ? 'There is no deep water for them. Make a lake or a sea under Land' : 'There are as many as fit here', 5); } else if (d.wgo !== undefined) { const L = w.wild.filter(q => q.k === +d.wgo && q.L > 0.6 * q.adult), q = L[(Math.random() * L.length) | 0]; if (q) { wildPick = q.id; followWild(true); } } else if (d.wfollow) followWild(!wildEye); wildWas = ''; drawWildList(); };
  function followWild(on) { wildEye = on; if (!on) return; const q = w.wild.find(q => q.id === wildPick); if (!q) return; if (w.watch) w.follow(null); const k = w.wildKinds[q.k]; if (drone) setDrone(false); cam.x = q.x; cam.y = q.y; V.place(0); cam.z = V.dist * cam.z / Math.max(3.4, 5 * (k.water ? 11 : 2 * WLOOK[k.key].span) * wildSize(k, q.m)); cam.pitch = k.water ? 0.04 : q.act === 'soar' ? -0.1 : 0.3; clampCam(); picked = lit = null; say(`Following a ${k.name.toLowerCase()}. The world runs slowly meanwhile`, 6); if (!wide.matches) cv.scrollIntoView({ block: 'nearest' }); }
  // Points along a line that lies on the land or the water. All in squares.
  const over = (x, y, up = 0.3) => [x * C5, V.top(Math.max(0, Math.min(w.W, x)), Math.max(0, Math.min(w.H, y))) + up, y * C5];
  const drape = (x0, y0, x1, y1, up) => { const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 1.2)); return Array.from({ length: n + 1 }, (_, k) => over(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n, up)); };
  function ring(x, y, R, c, wide, a = 0.95) { const n = Math.max(20, Math.min(90, Math.round(R * 1.2))), P = []; for (let k = 0; k <= n; k++) { const t = k * 6.2832 / n, u = x + R / C5 * Math.cos(t), v = y + R / C5 * Math.sin(t); if (u < 0 || v < 0 || u > w.W || v > w.H) { if (P.length > 1) V.ribbon(P.splice(0), wide, c, a); P.length = 0; continue; } P.push(over(u, v, 0.15 + wide * 0.6)); } if (P.length > 1) V.ribbon(P, wide, c, a); }
  const pxl = (x, y, n) => n / V.perMeter(x * C5, V.top(x, y), y * C5);        // n pixels at that place, in meters
  const flick = q => calm ? 1 : 0.86 + 0.1 * Math.sin(performance.now() / 90 + q * 2.1) + 0.07 * Math.sin(performance.now() / 37 + q);
  const flameAt = (X, Y, Z, s, q) => { V.put('flame', plantGeo('flame'), X, Y, Z, q * 2.4 + (calm ? 0 : performance.now() / 900), s, { sy: s * flick(q) * 1.15, glow: 0.09 }); };
  function smoke(X, Y, Z, s, k, c = '#77747c', n = 5) { for (let q = 0; q < n; q++) { const t = (performance.now() / 5200 + k * 0.37 + q / n) % 1; V.ball(X + t * s * 5, Y + t * s * 9, Z + Math.sin(k + q * 2) * s * t, s * (0.6 + 2 * t), c, 0.42 * (1 - t)); } }
  const besideAt = c => { const R = w.people.ringOf(c), out = []; for (let j = 0; j < 3; j++) { const t = c.id * 1.7 + 0.6 + j * 2.1, x = (R - 0.4) * Math.cos(t), y = (R - 0.4) * Math.sin(t); if (c.x + x > 1 && c.y + y > 1 && c.x + x < w.W - 1 && c.y + y < w.H - 1 && w.water[w.cellOf(c.x + x, c.y + y)] < Eco.BUCKET + 40) out.push([x, y, j]); } return out; };
  let lampAt = [];
  function drawPeople() {
    const P = w.people, t = calm ? 0 : performance.now() / 1000, G = (key, geo, x, y, yaw, s, q) => V.put(key, geo, x * C5, flat(x, y, 5 * s), y * C5, yaw, s, q); lampAt = [];
    const wreck = (x, y, h, s, q) => { const how = h.how || 'rubble'; G('r:' + how, solid('r:' + how, () => BO.ruin(how)), x, y, h.kind, s, q); };
    for (const r of P.ruins) for (const h of r.houses) { const old = (w.day - r.day) / (5 * YEAR); if (old < 1) wreck(r.x + h.x, r.y + h.y, h, Math.max(0.25, 1 - old)); }
    for (const c of P.camps) {
      const L = Math.floor(c.level), k = townSize(c), all = c.houses; let hot = null;
      for (const h of all) { const [x, y] = homeAt(c, h, k); if (x < 0 || y < 0 || x > w.W || y > w.H) continue; const s = k; if (h.down > 0) { wreck(x, y, h, s); continue; } const old = L > 2 && h.kind % 4 === 3 ? L - 1 : L, big = h.kind === 0 && L > 0, v = h.kind % 2, key = 'h:' + old + (big ? 'b' : '') + v; G(key, solid(key, () => BO.home(old, big, v)), x, y, -Math.atan2(c.y - y, c.x - x) + (h.kind ? 0 : 0.4), s); if (!calm && L > 11 && L < 16 && h.kind % 3 === 0 && V.dist < 1300) smoke(x * C5 - 1.7 * s, flat(x, y, 5) + 9 * s, y * C5, 0.5 * s, h.kind + c.id * 7); if (!calm && L > 2 && L < 10 && h.kind % 4 === 1 && V.dist < 400) smoke(x * C5, flat(x, y, 5) + 4 * s, y * C5, 0.25 * s, h.kind + c.id * 3, '#a3a0a8', 3); }
      const town = Math.max(V.dist, 0); if (w.ways && all.length) {
        for (const [u, v, j] of besideAt(c)) { const kind = BO.BESIDE[Math.min(L, 26)][j]; G('t:' + kind, thing(kind), c.x + u * k, c.y + v * k, j * 2 + c.id, k); }
        if (L < 9 && !(w.now.rain > 8)) { const x = c.x + 0.9 * k, y = c.y + 1.5 * k, g = flat(x, y, 2); G('t:fire', thing('fire'), x, y, 0, 1.2 * k); flameAt(x * C5, g + 0.2 * k, y * C5, 1.1 * k, c.id); if (town < 900) smoke(x * C5, g + 1.5 * k, y * C5, 0.3 * k, c.id, '#8d8a92', 4); lampAt.push([x * C5, g + 3 * k, y * C5, 3 * flick(c.id)]); } else lampAt.push([c.x * C5, V.ground(c.x, c.y) + 14 * k, c.y * C5, 5, L < 14 ? '#ffcf8a' : '#dcebff']);
        const stone = L === 3 || L >= 7 && L !== 8, R = (P.ringOf(c) + 0.7) * k, v = c.wall || 0, seg = 2.6 * k / C5, n = Math.max(8, Math.round(6.2832 * R / seg)), gap = 0.28; if (v > 0.04) for (let j = 0; j < n; j++) { const q = j / n; if (q > v) break; const b = Math.PI / 2 + gap + (6.2832 - 2 * gap) * q, x = c.x + R * Math.cos(b), y = c.y + R * Math.sin(b); if (x < 0 || y < 0 || x > w.W || y > w.H) continue; G(stone ? 't:ws' : 't:ww', thing(stone ? 'wallstone' : 'wallwood'), x, y, -b, k); }
        if (v > 0.6) for (const b of [Math.PI / 2 + 0.24, Math.PI / 2 - 0.24]) G('t:tw' + stone, thing(stone ? 'towerstone' : 'towerwood'), c.x + R * Math.cos(b), c.y + R * Math.sin(b), -b, k); if (v > 0.3) for (let j = 1; j < 6; j++) { const b = Math.PI / 2 + j * 1.0472, x = c.x + R * 0.95 * Math.cos(b), y = c.y + R * 0.95 * Math.sin(b); if (x < 0 || y < 0 || x > w.W || y > w.H) continue; G('t:torch', thing('torch'), x, y, 0, k); flameAt(x * C5, flat(x, y, 5 * k) + 2.1 * k, y * C5, 0.35 * k, j + c.id); }
      } spotsOf.set('c' + c.id, [c.x * C5, V.ground(c.x, c.y) + 3 * k, c.y * C5, 6 * k, c]);
    }
    const crowd = new Map(), few = big > 2.1; for (const p of P.list) {        // from far away at most 12 of a town are drawn. Its sign says how many live there
      const nth = (crowd.get(p.camp) || 0) + 1; crowd.set(p.camp, nth); if (few && nth > 12 && pickedPerson !== p.id && !lifted('p' + p.id)) continue;
      const s = shown.get('p' + p.id) || [p.x, p.y, 0, 0, 0, 0, 0], L = Math.floor(p.camp.level), dress = coat(p), X = s[0] * C5, Z = s[1] * C5, g = V.ground(s[0], s[1]), top = V.waterTop(s[0], s[1]), tall = 1.7 * Math.cbrt(Math.max(3, p.m) / 62), k = bigAt(X, g, Z), sc = tall / 1.7 * k, near = s[9] = V.perMeter(X, g, Z) * tall * k > (s[9] ? 27 : 34), key = 'p:' + L + dress + (near ? '' : '~'), fast = s[5] / (tall * k); s[4] += Math.min(0.3, fast * 0.05); const lie = p.job === 'asleep' || p.hurt > 0.5;
      let Y = top - g > 1.1 * sc ? top - 1.25 * sc : g; Y += lifted('p' + p.id); s[6] = Y; s[7] = 1.8 * sc; V.put(key, solid(key, () => BO.person(L, dress, !near)), X, lie ? Y + 0.2 * sc : Y, Z, s[3], sc, { phase: s[4], amp: calm ? 0 : Math.min(1, fast * 0.8), pitch: lie ? -1.45 : 0, glow: pickedPerson === p.id ? 0.02 : 0 }); spotsOf.set('p' + p.id, [X, Y + 0.9 * sc, Z, 1.8 * sc, p]);
      if (p.sick > 0) V.ball(X, Y + 2.2 * sc, Z, 0.16 * sc, '#b6f04a', 0.9); if (p.hurt > 0.1) V.put('cross', thing('cross'), X, Y + 2.3 * sc, Z, t, 0.35 * sc * (0.8 + 0.5 * p.hurt), { glow: 0.04 }); if (pickedPerson === p.id) ring(s[0], s[1], 1.4 * sc, '#ffffff', Math.max(0.1, 2.4 / V.perMeter(X, Y, Z))); if (night && Math.hypot(p.x - p.camp.x, p.y - p.camp.y) > 5) V.ball(X, Y + 1.5 * sc, Z, 1.6 * sc, L < 14 ? '#ff9a40' : '#dcebff', 0.8, true);
    }
  }
  /* Roads join the settlements from the Romans on, rails from the Steam Age. What moves on them is only in the picture. */
  function along(x, y, dx, dy, t, off) { const L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L, u = x + dx * t + nx * off, v = y + dy * t + ny * off, e = 0.8 / L, a = V.top(u - dx * e, v - dy * e), b = V.top(u + dx * e, v + dy * e); return [u * C5, V.top(u, v), v * C5, Math.atan2(-dy, dx), Math.atan2(b - a, 8)]; }
  function drawRoads() {
    const P = w.people, now = calm ? 0 : performance.now() / 1000; if (!P.roads || !P.roads.length) return;
    P.roads.forEach(([x, y, dx, dy, level], k) => {
      const L = Math.floor(level), len = Math.hypot(dx, dy); if (len < 0.5) return; const nx = -dy / len, ny = dx / len, line = (c, wide, off, up = 0.4, a = 1) => V.ribbon(drape(x + nx * off, y + ny * off, x + dx + nx * off, y + dy + ny * off, up), wide, c, a), z = Math.max(1, pxl(x + dx / 2, y + dy / 2, 3) / 5);
      line(L >= 15 ? '#3c3f4a' : L >= 11 ? '#a08a68' : '#b09c78', (L >= 15 ? 7 : 5) * z, 0); if (L >= 15) line('#e9e6d4', 0.3 * z, 0, 0.48); const rail = L >= EcoPeople.RAIL; if (rail) { line(L >= 20 ? '#2a3248' : '#5b4c40', 3.4 * z, 1.9 * z); if (L >= 20) line('#5fdcf0', 0.7 * z, 1.9 * z, 0.5); else for (const o of [-0.16, 0.16]) line('#c9d2e2', 0.2 * z, 1.9 * z + o * z, 0.52); }
      const go = (key, t, off, back, s, tint) => { if (t < 0 || t > 1) return; const q = along(x, y, dx, dy, t, off * z); V.put('t:' + key, thing(key), q[0], q[1] + 0.2, q[2], q[3] + (back ? Math.PI : 0), s * z, { pitch: back ? -q[4] : q[4], tint }); };
      if (L >= 15) for (let q = 0; q < Math.max(2, Math.min(9, len / 11)); q++) { const t = (now * 5 / len + q * 0.618 + k * 0.3) % 1, back = q & 1; go(L >= 19 ? 'pod' : 'car', back ? 1 - t : t, back ? 0.36 : -0.36, back, 1, ['#ffffff', '#ffd9a0', '#9fd0ff', '#b8ffd0', '#ffb0d0'][(q + k) % 5]); } else { const t = (now * 1.1 / len + k * 0.3) % 2; go('cart', t > 1 ? 2 - t : t, 0, t > 1, 1); }
      if (rail) { const t = (now * (L >= 20 ? 22 : 7) / len + k * 0.2) % 2, back = t > 1, at = back ? 2 - t : t; for (let q = 0; q < 4; q++) go(L >= 20 ? 'fast' : q ? 'wagon' : 'engine', at - (back ? -1 : 1) * q * 1.75 * z / len, 1.9, back, 1); if (L < 15) { const q = along(x, y, dx, dy, at, 1.9 * z); smoke(q[0], q[1] + 4 * z, q[2], 0.6 * z, k, '#d8d6dc', 4); } }
    });
    const flier = P.camps.reduce((m, c) => Math.max(m, c.level), 0); if (flier >= 15 && !calm) { const t = (now / 26) % 1.4, jet = flier >= 16; if (t < 1.1) { const W = w.W * C5, H = w.H * C5, X = W * (1.1 * t - 0.05), Z = H * (0.8 - 0.55 * t), Y = Math.max(V.high * 0.6, 160) + 90, yaw = Math.atan2(0.55 * H, 1.1 * W), s = Math.max(1, 34 / (28 * V.perMeter(X, Y, Z))); V.put('t:' + (jet ? 'jet' : 'plane'), thing(jet ? 'jet' : 'plane'), X, Y, Z, yaw, jet ? s : s * 2, {}); if (jet) V.ribbon([[X - 420 * Math.cos(yaw), Y, Z + 420 * Math.sin(yaw)], [X - 17 * Math.cos(yaw), Y, Z + 17 * Math.sin(yaw)]], 6 * s, '#ffffff', 0.4, true); } }
  }
  // Attacks that did happen, with their real result, played for two seconds. One step is a whole day, so the run itself is only a picture.
  let duels = [], duelDay = -1, duelW = null;
  function drawFights() {
    if (!w.ways || show !== 'land') return; const now = performance.now(); if (duelW !== w) { duelW = w; duels = []; duelDay = w.day; }
    if (w.day !== duelDay) { duelDay = w.day; if (w.fightDay >= w.day - 1 && !calm) for (const q of w.fights) { if (duels.length >= (small ? 4 : 8)) break; if (!w.species[q.sp] || !w.species[q.prey]) continue; const p = V.project(q.x * C5, V.ground(q.x, q.y), q.y * C5); if (!p[3] || p[0] < 0 || p[1] < 0 || p[0] > viewW || p[1] > viewH) continue; duels.push({ q, t: now, l: [lookOf(q.sp), lookOf(q.prey)], s: q.x * 7.1 % 1 < 0.5 ? -1 : 1 }); } }
    duels = duels.filter(d => now - d.t < 2000);
    for (const { q, t, l, s } of duels) {
      const u = (now - t) / 2000, X0 = q.x * C5, Z0 = q.y * C5, G0 = V.ground(q.x, q.y), rl = lengthOf(l[0], q.m), gl = lengthOf(l[1], Math.max(0.1, q.q)), rk = rl * bigAt(X0, G0, Z0), gk = gl * bigAt(X0, G0, Z0), base = Math.atan2(q.y - q.y0, q.x - q.x0), far = Math.max(5 * rk, 26 / V.perMeter(X0, G0, Z0)), run = Math.min(1, u / 0.7), end = Math.max(0, (u - 0.7) / 0.3);
      const path = v => { const a = base + s * 1.1 * v, j = Math.sin(v * 15) * rk * 0.7 * (1 - v); return [X0 + far * (v - 1) * Math.cos(a) - j * Math.sin(a), Z0 + far * (v - 1) * Math.sin(a) + j * Math.cos(a)]; }, put = (look, len, x, z, dir, jump) => { const cx = Math.max(0, Math.min(w.W, x / C5)), cy = Math.max(0, Math.min(w.H, z / C5)); V.put('a:' + look.key, looksGeo(look), x, V.top(cx, cy) + (jump || 0), z, -dir, len / 7.5, { phase: now / 45, amp: 1 }); };
      const P0 = path(run), P1 = path(Math.max(0, run - 0.02)), way = Math.atan2(P0[1] - P1[1], P0[0] - P1[0]) || base, away = q.got ? 0 : end * far * 1.4; if (!(q.got && end > 0.35)) put(l[1], gk, P0[0] + away * Math.cos(way), P0[1] + away * Math.sin(way), way, Math.abs(Math.sin(now / 90)) * gk * 0.15);
      if (q.n > 1) for (let j = 0; j < q.n; j++) { const a = j * 6.2832 / q.n + run * 2.2 * s, d = far * (1.15 - run) * 0.8 + 0.5 * gk + 0.4 * rk; put(l[0], rk, P0[0] + d * Math.cos(a), P0[1] + d * Math.sin(a), a + Math.PI); } else { const v = Math.max(0, run - 0.26 * (1 - run) - 0.05), H0 = path(v), H1 = path(Math.max(0, v - 0.02)); put(l[0], rk, H0[0], H0[1], Math.atan2(H0[1] - H1[1], H0[0] - H1[0]) || way, q.got ? Math.sin(Math.min(1, end * 2) * 3.14) * rk * 0.3 : 0); }
      for (let j = 0; j < 6; j++) { const p = path(Math.max(0, run - 0.05 * j)); V.ball(p[0], V.top(Math.max(0, p[0] / C5), Math.max(0, p[1] / C5)) + 0.1 * gk, p[1], gk * (0.1 + 0.05 * j), '#cbb78f', 0.3 * (1 - j / 6) * (1 - end)); }
      if (end > 0) ring(q.x, q.y, gk * (0.6 + end), q.got ? '#ff4040' : '#9be88f', gk * 0.12, 1 - end);
    }
  }
  function drawBrigade() {
    if (!w.cut || show !== 'land') return; const t = calm ? 0.5 : performance.now() / 1000;
    for (const c of w.people.camps) { if (c.ring && w.day - c.broke < 60) ring(c.x, c.y, c.ring * C5, '#785434', 6, 0.8);
      if (w.burning.size && c.pails > 0 | w.day - c.haul < 2 && c.tap >= 0) { const x0 = c.tap % w.W + 0.5, y0 = ((c.tap / w.W) | 0) + 0.5, L = Math.floor(c.level), key = 'p:' + L; for (let q = 0; q < 6; q++) { const u = (t * 0.2 + q / 6) % 1, x = x0 + (c.x - x0) * u, y = y0 + (c.y - y0) * u, Y = V.top(x, y), k = bigAt(x * C5, Y, y * C5); V.put(key, solid(key, () => BO.person(L, '')), x * C5, Y, y * C5, Math.atan2(-(c.y - y0), c.x - x0), k, { phase: t * 9, amp: 1 }); V.ball(x * C5 + 0.3 * k, Y + 0.7 * k, y * C5, 0.2 * k, '#5fb4ff', 1); } } }
    for (const q of w.sparks) if (w.day - q.day < 3) for (let j = 0; j < 3; j++) { const u = (t * 0.9 + j / 3) % 1, x = q.x + (q.X - q.x) * u, y = q.y + (q.Y - q.y) * u; V.ball(x * C5, V.top(x, y) + 4 + 16 * Math.sin(u * 3.14), y * C5, Math.max(0.3, pxl(x, y, 2)), j ? '#ffb02e' : '#fff0a0', 1, true); }
  }
  /* THE AGES AFTER TODAY: domes, drones, rockets, satellites, the Moon base and the lift to space. MADE UP, and only drawn, apart from what c.held says: the day the shelter last kept something out. */
  function drawFuture() {
    const P = w.people, t = calm ? 3 : performance.now() / 1000; let top = 0; const W = w.W * C5, H = w.H * C5, lift = P.camps.find(q => q.level >= 25);
    for (const c of P.camps) {
      const L = Math.floor(c.level); if (L < EcoPeople.NOW || !c.houses.length) continue; top = Math.max(top, L); const k = townSize(c), X = c.x * C5, Z = c.y * C5, g = V.ground(c.x, c.y), R = Math.max((P.ringOf(c) + 0.6) * C5, 26) * k, hit = w.day - c.held < 4;
      if (L >= 22) { V.put('dome', thing('dome'), X, g - 2, Z, 0, R, { glass: true, sy: Math.max(R, 74 * k), tint: hit ? '#7ff6ff' : '#ffffff' }); ring(c.x, c.y, R, hit ? '#d6fbff' : '#9fe8ff', 0.7 * k, 0.9); } else if (hit) ring(c.x, c.y, R, '#9ff3ff', 1.2 * k);
      for (let q = 0; q < (L >= 21 ? 3 : 2); q++) { const a = t * (0.5 + 0.13 * q) + q * 2.4 + c.id, x = X + 1.25 * R * Math.cos(a), z = Z + 1.1 * R * Math.sin(a * 1.3), Y = g + (24 + 9 * q) * k; V.put('t:quad', thing('quad'), x, Y, z, -a, Math.max(1.4, 7 / V.perMeter(x, Y, z)), {}); }
      if (c === lift) { V.ribbon([[X, g + 60 * k, Z], [X, g + 6000, Z]], () => Math.max(0.6, 1.6 / V.perMeter(X, g + 300, Z)), '#e8f0ff', 0.85, true); const u = (t * 0.06 + c.id * 0.3) % 2, v = u > 1 ? 2 - u : u; V.put('t:pod', thing('pod'), X + 1.5, g + 60 * k + v * 1500, Z, 0, 3 * k, { pitch: 1.57, glow: 0.05 }); }
    }
    if (!top) return;
    if (top >= 23 && !calm) { const C = P.camps.filter(c => c.level >= 23), u = (t / 14) % 1.4, c = C[Math.floor(t / 19.6) % C.length], X = c.x * C5 + 40, Z = c.y * C5 + 34, g = V.top(Math.min(w.W, X / C5), Math.min(w.H, Z / C5)); if (u < 1) { const Y = g + 1.5 + 1800 * u * u, s = Math.max(1, 26 / (22 * V.perMeter(X, Y, Z))); V.put('t:rocket', thing('rocket'), X, Y, Z, 0, s, {}); for (let j = 0; j < 9; j++) V.ball(X, Y - (2 + 3.2 * j) * s, Z, (1.3 + 0.35 * j) * s, j < 3 ? '#fff0b0' : '#ff9a3a', 0.75 - 0.07 * j, true); for (let j = 0; j < 12; j++) { const q = (t * 0.6 + j / 12) % 1; V.ball(X + (chance(j) - 0.5) * 30 * q, Math.max(g + 2, Y - 34 * s - 90 * q), Z + (chance(j + 0.4) - 0.5) * 30 * q, (3 + 10 * q) * s, '#e6e6ee', 0.5 * (1 - q)); } } }
    if (top >= 23) for (let q = 0; q < Math.min(6, top - 20); q++) { const u = (t / (40 + 7 * q) + q * 0.37) % 1, X = W * (1.6 * u - 0.3), Z = H * (0.15 + 0.14 * q), Y = 760 + 40 * q; V.put('t:sat', thing('sat'), X, Y, Z, 0.4, Math.max(2, 5 / V.perMeter(X, Y, Z)), { glow: 0.02 }); }
    if (top >= 24) { V.put('t:moon', thing('moon'), W / 2 - 3600, 2300, -4200, -0.85, 330, { glow: 0.03 }); for (let q = 0; q < Math.min(8, 3 * (top - 23)); q++) V.ball(W / 2 - 3600 + 210 + 34 * (q % 3), 2300 + 90 * ((q / 3) | 0) - 60, -4200 + 268 - 20 * (q % 3), 15, '#ffcf5a', 1, true); }
    const p = w.passed; if (p && w.day - p.day < 25) { const u = (t * 0.2) % 1, X = W * (1.6 * u - 0.3), Y = 620 - 120 * u, Z = H * 0.3; V.ball(X, Y, Z, 14, '#8a7868', 1); V.ribbon([[X - 300, Y + 22, Z], [X, Y, Z]], i => i ? 16 : 1, '#ffd9a0', 0.8, true); }
  }
  const MARK = { flood: '#5fb4ff', tornado: '#e6ecf7', volcano: '#ff7a3a', meteor: '#ffd23a', fire: '#ff9d2e', locusts: '#c6d84a' };
  /* What a disaster looks like, for some seconds of real time, whatever the speed. DESIGN, but the fireball, the reach of the wind that flattens homes, and the path and width of a tornado are as large as in the simulation. */
  const met = new WeakSet(), fx = []; let boltDay = -1, bolts = [], boltAt = 0, shakeBy = 0;
  const plume = (X, Y, Z, r, t, n, c1, c2, high) => { for (let k = 0; k < n; k++) { const u = (t * 0.16 + k / n) % 1, a = chance(k) * 6.28, q = r * (0.3 + 1.1 * u); V.ball(X + Math.cos(a) * r * 0.35 * (0.3 + 2 * u) + high * 0.35 * u, Y + high * u, Z + Math.sin(a) * r * 0.4 * (0.3 + 2 * u), q, k & 1 ? c1 : c2, 0.6 * (1 - u)); } };
  function drawFx() {
    const now = performance.now(); shakeBy = 0; for (const m of w.marks) if (!met.has(m)) { met.add(m); if (fx.length < 14) fx.push({ m, t0: now }); } if (show !== 'land') return;
    for (let n = fx.length - 1; n >= 0; n--) {
      const { m, t0 } = fx[n], t = (now - t0) / 1000; if (t > (m.kind === 'tornado' ? 7 : 9)) { fx.splice(n, 1); continue; } const X = m.x * C5, Z = m.y * C5, G = m.x === undefined ? 0 : V.top(m.x, m.y);
      if (m.kind === 'meteor') {
        const R = Math.max(m.core * C5, 8), far = Math.max(m.reach, m.core * 3) * C5; if (t < 0.6) { const q = 1 - t / 0.6, P = [X + 900 * q, G + 1300 * q, Z - 500 * q]; V.ball(...P, Math.max(R * 0.4, 6), '#fff3c4', 1, true); V.ribbon([P, [P[0] + 260, P[1] + 375, P[2] - 145]], i => i ? 1 : R, '#ffb86a', 0.9, true); continue; }
        const s = t - 0.6; if (s < 1.2) shakeBy = Math.max(shakeBy, 9 * (1 - s / 1.2)); if (s < 5) V.ball(X, G + R * 0.6 * s, Z, R * 2.4 * Math.min(1, 0.4 + s * 2), s < 1 ? '#fff2c0' : '#ff8a3a', Math.max(0, 1.6 - s / 3), true); plume(X, G, Z, R * 1.3, s * 2, 18, '#3a3236', '#7a7074', R * 9 * Math.min(1, s / 2)); if (s < 2.2) { ring(m.x, m.y, far * 1.4 * s / 2.2, '#ffffff', 3 + far * 0.03, 0.9 * (1 - s / 2.2)); for (let j = 0; j < 24; j++) { const a = j * 0.262, v = far * (0.3 + 0.6 * chance(j)); V.ball(X + Math.cos(a) * v * s / 2.2, G + 60 * s * chance(j + 0.4) + 30 * s - 25 * s * s, Z + Math.sin(a) * v * s / 2.2, 1.6, '#6a5a4a', 1); } }
      } else if (m.kind === 'volcano') {
        if (t < 1.4) shakeBy = Math.max(shakeBy, 5 * (1 - t / 1.4)); const R = m.core * C5; plume(X, G, Z, R * 0.9, t, 34, '#3f3a3e', '#6b6468', 520); V.ball(X, G + R * 0.2, Z, R * 0.9, '#ff7a2a', Math.max(0, 1 - t / 9) * (0.8 + 0.2 * Math.sin(t * 9)), true); for (let j = 0; j < 44; j++) { const u = (t * 0.32 + chance(j)) % 1, T = u * 7, a = 6.28 * chance(j + 0.7), up = 34 + 26 * chance(j + 0.3), v = 5 + 13 * chance(j + 0.1), Y = G + up * T - 4.9 * T * T; if (Y > G - 80) V.ball(X + Math.cos(a) * v * T, Y, Z + Math.sin(a) * v * T, 1.5 + chance(j), '#ffa03a', (1 - u) * Math.max(0, 1 - t / 8), true); }        // glowing stones fly in real arcs, with g = 9.8 m/s²
      } else if (m.kind === 'tornado') {
        const at = Math.min(m.path.length - 1.001, t / 7 * (m.path.length - 1)), i = at | 0, r = at - i, a = m.path[i], b = m.path[i + 1] || a, jump = Math.hypot(b[0] - a[0], b[1] - a[1]) > 25, x = (jump ? a[0] : a[0] + (b[0] - a[0]) * r) * C5, z = (jump ? a[1] : a[1] + (b[1] - a[1]) * r) * C5, g = V.top(Math.max(0, Math.min(w.W, x / C5)), Math.max(0, Math.min(w.H, z / C5))), R = Math.max(m.R * C5, 8), tall = 330;
        for (let j = 0; j < 30; j++) { const u = j / 29, wob = calm ? 0 : Math.sin(t * 2.2 + u * 4) * 26 * u, q = R * (0.45 + 2.6 * u * u); for (let k = 0; k < 3; k++) { const p = t * (7 - 3 * u) + k * 2.094 + j * 0.7; V.ball(x + wob + Math.cos(p) * q * 0.6, g + tall * u, z + Math.sin(p) * q * 0.6, q * 0.75, j & 1 ? '#6d7484' : '#9aa3b5', 0.34, false, Math.max(tall / 22, q * 0.55)); } }
        for (let j = 0; j < 26; j++) { const p = t * 6 + j * 2.4, q = R * (1 + 1.4 * chance(j)); V.put('t:box', thing('box'), x + Math.cos(p) * q, g + 4 + 70 * chance(j + 0.6), z + Math.sin(p) * q, p * 3, 0.8 + 1.6 * chance(j + 0.2), { pitch: p * 2 }); } V.ball(x, g + 2, z, R * 1.7, '#a08a6c', 0.6, false, 7);
      } else if (m.kind === 'quake') { if (t < 2) shakeBy = Math.max(shakeBy, (m.M - 3.5) * 2.6 * (1 - t / 2)); if (t < 2.5) for (let j = 0; j < 30; j++) { const a = chance(j) * 6.28, r = 60 * Math.sqrt(chance(j + 0.4)), x = Math.max(0, Math.min(w.W, V.target.x / C5 + r * Math.cos(a))), y = Math.max(0, Math.min(w.H, V.target.z / C5 + r * Math.sin(a))); V.ball(x * C5, V.top(x, y) + 3 * t, y * C5, 4 + 4 * t, '#b8a58a', 0.28 * (1 - t / 2.5)); } }
      else if (m.kind === 'flood') { if (t < 4) for (const d of [0, 0.25, 0.5]) { const q = t / 4 - d * 0.4; if (q > 0) ring(m.x, m.y, m.R * C5 * q, '#a9dcff', 4, 0.7 * (1 - q)); } }
      else if (m.kind === 'locusts') { const p = m.path[Math.min(m.path.length - 1, Math.floor(t / 9 * m.path.length))]; for (let j = 0; j < (small ? 90 : 220); j++) { const a = chance(j) * 6.28 + t * (0.6 + chance(j + 0.2)), q = m.R * C5 * Math.sqrt(chance(j + 0.7)), x = p[0] * C5 + Math.cos(a) * q, z = p[1] * C5 + Math.sin(a) * q, g = V.top(Math.max(0, Math.min(w.W, x / C5)), Math.max(0, Math.min(w.H, z / C5))) + 3 + 22 * chance(j + 0.9) + 2 * Math.sin(t * 5 + j); V.put('t:bug', thing('bug'), x, g, z, -a - 1.57, Math.max(0.2, 3.4 / V.perMeter(x, g, z)), { phase: t * 60 + j, amp: 1 }); } }
    }
    // Fire that burns, lava that glows, and the smoke of both.
    let n = 0; const st = Math.max(1, Math.ceil(w.burning.size / (small ? 160 : 420))); for (const i of w.burning) { if (n++ % st) continue; const x = i % w.W + 0.2 + 0.6 * chance(i), y = ((i / w.W) | 0) + 0.2 + 0.6 * chance(i + 0.5), X = x * C5, Z = y * C5, Y = V.ground(x, y), s = 1.6 + 3.2 * Math.min(1, w.canopy[i] * 1.4) + 1.2 * chance(i); flameAt(X, Y, Z, s * Math.max(1, 3 / (s * V.perMeter(X, Y, Z))), i); if (n % 3 === 0 && !calm) smoke(X, Y + s, Z, s * 0.6, i, '#4d4a52', 3); if (night) V.ball(X, Y + s, Z, s * 4, '#ff7a28', 0.35, true); }
    if (w.flowing) for (let i = (w.day & 1); i < w.N; i += 2) if (w.glow[i] && (i / w.W | 0) % 2) { const x = i % w.W + 0.5, y = (i / w.W | 0) + 0.5; V.ball(x * C5, V.ground(x, y), y * C5, 7, '#ff5a1e', night ? 0.55 : 0.28, true, 2.5); }
    // The weather that you called up: a tower of cloud over its place, with its edge on the ground.
    for (const e of w.sky3) { const hot = e.kind === 'heat' || e.kind === 'drought', cold = e.kind === 'cold' || e.kind === 'blizzard' || e.kind === 'snow'; if (!e.R) continue; const R = e.R * C5, c = hot ? '#ffb070' : cold ? '#cfe4ff' : '#aab8d8', dark = hot ? '#ffe0b0' : cold ? '#dbe6f2' : '#4b5468', base = V.ground(Math.max(0, Math.min(w.W, e.x)), Math.max(0, Math.min(w.H, e.y))) + 230; ring(e.x, e.y, R, c, Math.max(1.2, pxl(Math.min(w.W, Math.max(0, e.x)), Math.min(w.H, Math.max(0, e.y)), 2)), 0.85);
      if (!hot) for (let j = 0; j < 40; j++) { const a = j * 2.4, q = R * Math.sqrt((j + 0.5) / 40); V.ball(e.x * C5 + q * Math.cos(a), base + 30 * chance(j), e.y * C5 + q * Math.sin(a), R * 0.24, dark, V.dist > 700 ? 0.34 : 0.75, false, R * 0.12 + 12); }
      if (calm || !running) continue; const wet = e.rain > 1 || e.hail >= 1 || cold; if (wet) for (let j = 0; j < 150; j++) { const a = j * 2.4, q = R * Math.sqrt(chance(j)), u = (chance(j + 0.4) + now / (cold && !(e.hail >= 1) ? 9000 : 900)) % 1, x = Math.max(0, Math.min(w.W, e.x + q * Math.cos(a) / C5)), y = Math.max(0, Math.min(w.H, e.y + q * Math.sin(a) / C5)), g = V.top(x, y), Y = base - (base - g) * u; if (e.hail >= 1 || cold) V.ball(x * C5, Y, y * C5, Math.max(e.hail >= 1 ? 0.05 * e.hail : 0.1, 1.3 / V.perMeter(x * C5, Y, y * C5)), '#ffffff', 0.9); else V.ribbon([[x * C5, Y, y * C5], [x * C5 + e.wind * 0.03, Y - 16, y * C5]], Math.max(0.06, 1 / V.perMeter(x * C5, Y, y * C5)), '#9cc4ff', 0.6, true); }
      if (e.wind > 70) for (let j = 0; j < e.wind / 6; j++) { const u = (chance(j) + now / 1000 * e.wind / 300) % 1, y = e.y + e.R * 1.6 * (chance(j + 0.5) - 0.5), x = e.x + e.R * (2 * u - 1); if (x < 0 || y < 0 || x > w.W - 8 || y > w.H) continue; const Y = V.top(x, y) + 4 + 30 * chance(j + 0.3); V.ribbon([[x * C5, Y, y * C5], [x * C5 + 30, Y + 1, y * C5]], Math.max(0.15, 1.2 / V.perMeter(x * C5, Y, y * C5)), '#e6eefa', 0.45 * Math.sin(u * 3.14), true); } }
    if (w.day !== boltDay && w.bolts.length && now - boltAt > 260) { boltDay = w.day; bolts = w.bolts.slice(0, 7); boltAt = now; } const age = now - boltAt; if (bolts.length && age < 260 && !calm) for (const [bx, by] of bolts) { const g = V.top(bx, by), P = [[bx * C5, g, by * C5]]; for (let j = 1; j < 11; j++) P.push([bx * C5 + (chance(bx + j) - 0.5) * 40, g + j * 30, by * C5 + (chance(by + j) - 0.5) * 40]); V.ribbon(P, Math.max(5, 7 / V.perMeter(...P[4])), '#9fb8ff', 0.5 * (1 - age / 260), true); V.ribbon(P, Math.max(1.4, 2.4 / V.perMeter(...P[4])), '#ffffff', 1 - age / 260, true); V.ball(...P[0], 14, '#e8ecff', 1 - age / 260, true); }
  }
  let hover0 = null;
  function drawMarks() {
    drawFx(); for (const m of w.marks) { const c = MARK[m.kind], k = (w.day - m.from) / (m.days + 1); if (!c || m.kind === 'meteor' || m.kind === 'volcano') continue; if (m.path) { let was = null, P = []; const flush = () => { if (P.length > 1) V.ribbon(P, Math.max(3, m.R * C5), c, 0.35 * (1 - k)); P = []; }; for (const [x, y] of m.path) { if (was && Math.hypot(x - was[0], y - was[1]) >= 9) flush(); if (was && P.length) P.push(...drape(was[0], was[1], x, y).slice(1)); else P.push(over(x, y)); was = [x, y]; } flush(); } else ring(m.x, m.y, m.R * C5, c, Math.max(1.5, pxl(m.x, m.y, 2.5)), 0.9 * (1 - k)); }
    if (aim && hover0 && hover0[0] >= 0 && hover0[1] >= 0 && hover0[0] <= w.W && hover0[1] <= w.H) ring(hover0[0], hover0[1], (aim.startsWith('w:') ? callRadius() : 3) * C5, '#ffffff', pxl(hover0[0], hover0[1], 2.5));
  }
  // A charge at a person: a red streak and a burst, for a second of real time whatever the speed. DESIGN
  const beastAt = new Map(), monsterAt = new Map(); let charged = [], chargeDay = -1, chargeW = null; const HITS = 14;
  function drawCharges() { const now = performance.now(); if (chargeW !== w) { chargeW = w; charged = []; chargeDay = w.day; } if (w.day !== chargeDay) { for (const q of w.people.charges || []) if (q.day > chargeDay && charged.length < HITS) charged.push({ q, t: now }); chargeDay = w.day; } charged = charged.filter(c => now - c.t < 1000); for (const { q, t } of charged) { const u = (now - t) / 1000, s = pxl(q.X, q.Y, 1); V.ribbon(drape(q.x, q.y, q.X, q.Y, 0.8), Math.max(0.3, 3 * s), '#ff4040', 1 - u); ring(q.X, q.Y, Math.max(1.5, (6 + 12 * u) * s), '#ff4040', Math.max(0.25, 3 * s), 1 - u); } }
  // Where the flower and the beast stand while they fight, so that both can be seen.
  const besideIt = b => b.fight && w.maw && w.beasts.length === 1 && Math.hypot(b.x - w.maw.x, b.y - w.maw.y) < 9 ? (w.maw.x < w.W / 2 ? 1 : -1) : 0, mawSize = () => { const b = w.maw, X = b.x * C5, Z = b.y * C5, G = V.ground(b.x, b.y), real = 5.5 * Math.min(1.35, 0.75 + (b.kg || 200) / 1500); return real * grow(X, G, Z, 2 * real, small ? 36 : 44); };
  // Sweetmaw's heart: a big flower that breathes, with rings of scent while it calls, vines that hold and drops that it spits. It stands where most of the plant is. DESIGN
  function drawMaw() {
    const b = w.maw; if (!b) return; const t = calm ? 0 : performance.now() / 1000, q = held && held.maw ? held : b, x = q.x, y = q.y, X = x * C5, Z = y * C5, G = V.top(x, y) + (held && held.maw ? held.up || 0 : 0), s = mawSize(), wide1 = b.big > w.day ? 2 : 1; monsterAt.set('maw', [X, G + s * 0.6, Z, 2 * s]);
    const vine = (x1, y1, z1, wide, bend) => { const P = []; for (let k = 0; k <= 12; k++) { const u = k / 12, a = Math.sin(u * 3.14); P.push([X + (x1 - X) * u - bend * a * (z1 - Z) * 0.5, G + 0.5 * s + (y1 - G - 0.5 * s) * u + a * s * 0.5 + Math.sin(t * 5 + k) * 0.1 * s, Z + (z1 - Z) * u + bend * a * (x1 - X) * 0.5]); } V.ribbon(P, k => wide * (1.2 - 0.07 * k), '#a04fb8', 1, true); };
    for (const v of (b.vines || []).slice(-20)) vine(v.x * C5, V.top(v.x, v.y) + 0.6, v.y * C5, s * 0.12, 0.3); const foe = w.beasts.find(o => o.fight && Math.hypot(o.x - b.x, o.y - b.y) < 20), F = foe && monsterAt.get(foe); if (F) { if (b.hold > 0) for (const k of [-0.6, -0.2, 0.2, 0.6]) vine(F[0], F[1], F[2], s * 0.16, k); if (b.spat >= w.day - 1) for (let k = 0; k < 7; k++) { const u = calm ? k / 7 : (t * 1.2 + k / 7) % 1; V.ball(X + (F[0] - X) * u, G + s + (F[1] - G - s) * u + 4 * s * u * (1 - u), Z + (F[2] - Z) * u, s * 0.11, '#b6ff4a', 0.95); } }
    if (!calm) for (let k = 0; k < 3; k++) { const u = (t / 3 + k / 3) % 1; ring(x, y, s * (1 + 2.6 * u * wide1), '#ff9ccc', s * 0.09, 0.55 * (1 - u)); } V.put('maw', solid('maw', () => BO.sweetmaw()), X, G, Z, 0.2 * Math.sin(t * 0.4), s * (1 + 0.04 * Math.sin(t * 2.4)), { amp: 0.6, phase: t });
  }
  // Vorrgash: 20 tons, as long as a bus. From far away always large enough to see. Its last run is a fading trail.
  const VLONG = 21.5; function drawMonster(f) {
    const v = w.beastEnd; if (v && v.why === 'done' && w.day - v.day < 12) { const t = (w.day - v.day) / 12, s = pxl(v.x, v.y, 1); for (const q of [20, 45, 70]) ring(v.x, v.y, Math.max(3, (8 + q * t) * s), '#ff5c8a', Math.max(0.4, 3 * s), 1 - t); for (let q = 0; q < 14; q++) { const u = q * 2.4; V.ball(v.x * C5 + Math.cos(u) * (10 + 55 * t) * s, V.top(v.x, v.y) + (4 + 40 * t * chance(q)) * s, v.y * C5 + Math.sin(u) * (10 + 55 * t) * s, 2.4 * s, '#ffd6e3', 1 - t, true); } }
    for (const b of beastAt.keys()) if (!w.beasts.includes(b)) { beastAt.delete(b); monsterAt.delete(b); }
    const now = performance.now(); for (const b of w.beasts) {
      // It is drawn where it is on today's way, not only where the day ends.
      const s = beastAt.get(b) || [b.x, b.y, 0, 0], way = b.trail.length > 1 ? b.trail : [[b.x, b.y], [b.x, b.y]], at = Math.max(0, Math.min(1, f === undefined ? 1 : f)) * (way.length - 1), j = Math.min(way.length - 2, Math.floor(at)), r = at - j, ex = way[j + 1][0] - way[j][0], ey = way[j + 1][1] - way[j][1], x = way[j][0] + ex * r, y = way[j][1] + ey * r, go = Math.hypot(x - s[0], y - s[1]); s[0] = x; s[1] = y; if (Math.hypot(ex, ey) > 0.3) { let q = Math.atan2(-ey, ex) - s[2]; q -= 6.2832 * Math.round(q / 6.2832); s[2] += q * 0.15; } s[3] += Math.min(0.3, go * 0.6) + (b.fight ? 0.08 : 0); beastAt.set(b, s);
      let was = null, P = []; for (const [u, v] of b.trail) { if (was && Math.hypot(u - was[0], v - was[1]) > w.H / 2) { if (P.length > 1) V.ribbon(P, 2, '#ff285a', 0.45); P = []; was = null; } P.push(...(was ? drape(was[0], was[1], u, v, 0.4).slice(1) : [over(u, v, 0.4)])); was = [u, v]; } if (P.length > 1) V.ribbon(P, Math.max(1.2, pxl(b.x, b.y, 3.5)), '#ff285a', 0.45);
      const side = besideIt(b); let X = x * C5, Z = y * C5; const G0 = V.top(x, y), real = Math.cbrt(b.m / 1000 / 235.5), k = real * bigAt(X, G0, Z); if (side) { const d = mawSize() * 1.4 + 9 * k; X = w.maw.x * C5 + side * d; Z = w.maw.y * C5; s[2] = side > 0 ? Math.PI : 0; } const G = V.top(Math.max(0, Math.min(w.W, X / C5)), Math.max(0, Math.min(w.H, Z / C5))) + (held && held.beast === b ? held.up || 0 : 0), mad = b.rage > 0;
      V.put('vorr', solid('vorr', () => BO.vorrgash()), X, G, Z, s[2], k, { phase: s[3] * 6, amp: calm ? 0 : Math.min(1, 0.15 + go * 2 + (b.fight ? 0.5 : 0)), tint: mad ? '#ff9a70' : '#ffffff', glow: mad ? 0.05 : 0 }); monsterAt.set(b, [X, G + 5 * k, Z, 15 * k]); const beat = calm ? 1 : 1 + 0.12 * Math.sin(now / (mad ? 70 : 260)); V.ball(X, G + 5 * k, Z, 13 * k * beat, mad ? '#ff3a00' : '#d01050', mad ? 0.5 : 0.28, true); if (mad) for (let q = 0; q < 10; q++) { const u = (now / 700 + q / 10) % 1; V.ball(X + (chance(q) - 0.5) * 14 * k, G + 9 * k * (0.5 + u), Z + (chance(q + 0.4) - 0.5) * 6 * k, 0.8 * k * (1 - u), '#ffb030', 1 - u, true); }
    }
  }
  /* What the ways of living look like: a red line between hunters of one pack, a pink line from a young one to its mother, and an arrow over an animal that migrates. DESIGN
     Who belongs to whom is worked out once a day. */
  let ties = { day: -1, w: null, packs: [], young: [], going: [], naps: [] };
  function findTies() {
    const a = w.a, at = new Map(), T = ties = { day: w.day, w, packs: [], young: [], going: [], naps: [] }, packs = new Map();
    for (let i = 0; i < w.n; i++) { at.set(a.id[i], i); if (a.pack[i] > 1) { const l = packs.get(a.sp[i]); if (l) l.push(i); else packs.set(a.sp[i], [i]); } }
    for (let i = 0; i < w.n; i++) { const id = a.id[i]; if (a.nap[i]) T.naps.push(id); if (a.act[i] === 15) T.going.push(id); if (a.act[i] === 13) { const m = at.get(a.mom[i]); if (m !== undefined) T.young.push([id, a.mom[i]]); } }
    for (const l of packs.values()) for (let p = 1; p < Math.min(l.length, 150); p++) { let best = -1, bd = 8.5; for (let q = 0; q < p; q++) { const d = Math.hypot(a.x[l[p]] - a.x[l[q]], a.y[l[p]] - a.y[l[q]]); if (d < bd) { bd = d; best = l[q]; } } if (best >= 0) T.packs.push([a.id[l[p]], a.id[best]]); }
  }
  function drawTies() {
    if (ties.w !== w || ties.day !== w.day) findTies(); const line = (L, c, wide) => { let n = 0; for (const [p, q] of L) { const u = shown.get(p), v = shown.get(q); if (n++ > 400) break; if (hidden.has(p) || hidden.has(q)) continue; if (u && v && Math.abs(u[0] - v[0]) + Math.abs(u[1] - v[1]) < 24) V.ribbon(drape(u[0], u[1], v[0], v[1], 0.5), pxl(u[0], u[1], wide), c, 0.5); } }; line(ties.packs, '#ff6b6b', 1.3); if (V.dist < 900) line(ties.young, '#ffbed7', 1.1);
    if (ties.going.length < 300 || V.dist < 500) for (const id of ties.going) { const p = shown.get(id), i = p ? find(id) : -1; if (i < 0 || w.a.goal[i] < 0) continue; const [gx, gy] = w.zoneAt(w.a.goal[i]), t = Math.atan2(gy - p[1], gx - p[0]), s = pxl(p[0], p[1], 5), X = p[0] * C5 + 2.6 * s * Math.cos(t), Z = p[1] * C5 + 2.6 * s * Math.sin(t), Y = (p[6] || 0) + (p[7] || 1) * 1.4; V.ribbon([[X, Y, Z], [X + 2.4 * s * Math.cos(t), Y, Z + 2.4 * s * Math.sin(t)]], k => k ? 0 : 1.6 * s, '#ffffff', 0.95, false); }
  }
  // Springs: a small round basin where ground water comes up. Caves: a hollow of rock that you can go into, with its mouth downhill.
  function drawSprings() { for (const i of w.springs) { if (w.water[i] > Eco.BUCKET + 60) continue; const x = i % w.W + 0.5, y = ((i / w.W) | 0) + 0.5, G = V.ground(x, y), s = Math.max(1.1, pxl(x, y, 3)); V.ball(x * C5, G, y * C5, s * 1.2, '#4aa8f0', 0.9, false, s * 0.35); if (!calm && V.dist < 500) for (let k = 0; k < 4; k++) { const u = (performance.now() / 900 + k / 4) % 1; V.ball(x * C5 + Math.sin(k * 2.4) * u, G + 0.3 + 2.2 * u * (1 - u) * 2, y * C5 + Math.cos(k * 2.4) * u, 0.14 * s, '#bfe4ff', 0.9); } } }
  const caveTurn = new Map(); function drawCaves() { for (const [x, y, n] of w.caves) { const R = 1.32 * Math.sqrt((n || 9) / Math.PI) * C5, k = x + '/' + y + '/' + seed; let yaw = caveTurn.get(k); if (yaw === undefined) { if (caveTurn.size > 60) caveTurn.clear(); const e = R / C5 + 1, gx = V.ground(x + e, y) - V.ground(x - e, y), gy = V.ground(x, y + e) - V.ground(x, y - e); caveTurn.set(k, yaw = Math.atan2(gy, -gx)); } V.put('cave', solid('cave', () => BO.cave()), x * C5, V.ground(x, y) - 0.5, y * C5, yaw, R, { sy: Math.max(9, R * 0.95) }); } }
  const find = id => { for (let i = 0; i < w.n; i++) if (w.a.id[i] === id) return i; return -1; };
  // How high something is held or thrown by the Hand, in meters.
  let upOf = null; const lifted = id => upOf && upOf.ids.has(id) ? upOf.h : 0;

  // ---- What is written over the picture: only words. The rest is in 3D.
  const spotOf = (X, Y, Z) => { const p = V.project(X, Y, Z); return p[3] ? [p[0] * px, p[1] * px, p[3]] : null; };
  function badge(x, y, n) { ctx.font = `600 ${11.5 * px}px "Segoe UI",system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const h = 15 * px, wd = ctx.measureText(n).width + 8 * px; ctx.fillStyle = 'rgba(11,14,24,.82)'; ctx.beginPath(); ctx.roundRect(x - wd / 2, y - h / 2, wd, h, h / 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(n, x, y + 0.5 * px); }
  function name(x, y, t, c, s = 12) { ctx.font = `700 ${s * px}px "Segoe UI",system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round'; ctx.lineWidth = 3 * px; ctx.strokeStyle = 'rgba(10,6,16,.85)'; ctx.strokeText(t, x, y); ctx.fillStyle = c; ctx.fillText(t, x, y); }
  // A small sign: a name, and under it what that one does.
  function signAt(x, y, a, b) { const f = (k, s) => `${k} ${s * px}px "Segoe UI",system-ui,sans-serif`; ctx.font = f(700, 13); let wd = ctx.measureText(a).width; ctx.font = f(400, 12); if (b) wd = Math.max(wd, ctx.measureText(b).width); wd += 16 * px; const h = (b ? 38 : 22) * px, X = Math.max(wd / 2 + 2, Math.min(cv.width - wd / 2 - 2, x)), Y = Math.max(h + 2, Math.min(cv.height - 2, y)); ctx.fillStyle = 'rgba(11,14,24,.88)'; ctx.beginPath(); ctx.roundRect(X - wd / 2, Y - h, wd, h, 7 * px); ctx.fill(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.font = f(700, 13); ctx.fillText(a, X, Y - h + 11.5 * px); if (b) { ctx.fillStyle = '#ffe07a'; ctx.font = f(400, 12); ctx.fillText(b, X, Y - 11 * px); } }
  function drawActs() {
    if (V.dist > 260 || show !== 'land' || V.under) return; const a = w.a, size = 11.5 * px, taken = []; let left = 40; ctx.font = `${size}px "Segoe UI",system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.lineJoin = 'round'; ctx.lineWidth = 3 * px; ctx.strokeStyle = 'rgba(11,14,24,.85)';
    const word = (s, t, c) => { if (left <= 0 || s[6] === undefined) return; const p = spotOf(s[0] * C5, s[6] - 0.12 * s[7], s[1] * C5); if (!p) return; const [x, y] = p, h = ctx.measureText(t).width / 2 + 3 * px; if (x < 0 || y < 0 || x > cv.width || y > cv.height || taken.some(q => Math.abs(q[0] - x) < q[2] + h && Math.abs(q[1] - y) < size * 1.25)) return; taken.push([x, y, h]); left--; ctx.strokeText(t, x, y); ctx.fillStyle = c; ctx.fillText(t, x, y); };
    const on1 = oneOf(seen); for (const p of w.people.list) if (p.job && p.id !== pickedPerson && !(on1 && on1[0] === 'p' + p.id)) word(shown.get('p' + p.id) || [], p.job, '#ffe2b0'); const order = [20, 11, 4, 19, 18, 14, 13, 16, 15, 3, 2, 9, 8, 6, 7, 12, 1, 5, 0]; for (const q of order) for (let i = 0; i < w.n && left > 0; i++) if (a.act[i] === q && a.id[i] !== picked && !hidden.has(a.id[i]) && !(on1 && on1[0] === a.id[i])) word(placeOf(i), Eco.ACTS[q], q === 4 ? '#ffb3a6' : q > 10 ? '#9fd8ff' : q === 2 || q === 3 ? '#ffd27a' : '#ebeef7');
  }
  function drawWords() {
    ctx.clearRect(0, 0, cv.width, cv.height); if (show === 'land') for (const [x, y, n, r] of herds) { const u = Math.max(0, Math.min(w.W, x + r * Math.sin(cam.yaw))), v = Math.max(0, Math.min(w.H, y + r * Math.cos(cam.yaw))), p = spotOf(u * C5, V.top(u, v), v * C5); if (p) badge(p[0], p[1] + 5 * px, '×' + n); } if (V.dist > 500 && !V.drone) for (const c of w.people.camps) { const n = w.people.list.reduce((t, p) => t + (p.camp === c), 0), q = spotsOf.get('c' + c.id); if (n < 3 || !q) continue; const p = spotOf(q[0], q[1], q[2]); if (p) badge(p[0], p[1] + 20 * px, n + (n === 1 ? ' person' : ' people')); }
    drawActs(); const M = monsterAt.get('maw'); if (w.maw && M) { const p = spotOf(M[0], M[1] + M[3] * 0.4, M[2]); if (p) name(p[0], p[1] - 6 * px, EcoPlants.NAME, '#ffc2df'); } else monsterAt.delete('maw');
    for (const b of w.beasts) { const q = monsterAt.get(b), p = q && spotOf(q[0], q[1] + q[3] * 0.42, q[2]); if (!p) continue; name(p[0], p[1] - 8 * px, EcoBeast.NAME, '#ff9ab8'); if (b.health < 0.999) { const bw = 60 * px; ctx.fillStyle = '#0b0e18'; ctx.fillRect(p[0] - bw / 2 - 2 * px, p[1] - 6 * px, bw + 4 * px, 8 * px); ctx.fillStyle = '#4bd07a'; ctx.fillRect(p[0] - bw / 2, p[1] - 4 * px, bw * b.health, 4 * px); } }
    drawHandWords(); drawDrone();
  }
  let drawT = 0, waterDay = -1, waterAt = 0;
  function draw(f) {
    if (!V) return; const now = performance.now(), dt = Math.min(0.1, (now - drawT) / 1000); drawT = now; showWorld(); if (lit !== null && !(w.species[lit] && w.species[lit].n)) lit = null; if (chosen !== null && !w.species[chosen]) chosen = null;
    if ((waterDay !== w.day || painted < 0) && now - waterAt > 110) { waterDay = w.day; waterAt = now; V.water(); } drawCover(); drawNear(); const land_ = show === 'land'; if (land_ && !V.under) { moveClouds(); V.cloudsAt((x, y) => thick((y | 0) * w.W + (x | 0)), skyAt, veil, Math.min(1, w.now.rain / 12)); } else V.cloudsAt(null);
    settle(f); drawAnimals(f); drawWild(f); if (w.ways && land_) drawTies(); drawSprings(); drawCaves(); drawPeople(); drawBrigade(); drawRoads(); drawFights(); if (w.ways && land_) drawFuture(); drawMarks(); drawWatch(); drawCharges(); drawMaw(); drawMonster(f); drawShake(); drawHand();
    if (land_ && !V.under) V.rain(w.now.rain, w.now.wind, cloudAt, (x, y) => w.tempAt(w.cellOf(x, y)) <= 0); else V.rain(0);
    const lamps = night ? lampAt.sort((a, b) => Math.hypot(a[0] - V.target.x, a[2] - V.target.z) - Math.hypot(b[0] - V.target.x, b[2] - V.target.z)).slice(0, 2) : [], wide = w.sky3.find(e => !e.R); flyDrone(dt);
    V.frame({ dt, night, cloud: land_ ? Math.max(0, veil) : 0, plain: !land_, shake: shakeBy, lamps, dust: Math.min(0.9, w.dust * 0.8), tint: wide ? wide.kind === 'heat' || wide.kind === 'drought' ? ['#ffb070', 0.35] : wide.kind === 'cold' || wide.kind === 'blizzard' || wide.kind === 'snow' ? ['#dfeaff', 0.4] : ['#5a6478', 0.45] : null }); drawWords();
  }

  // ---- Time
  let last = 0, owed = 0, stepMs = 4, drawn = 0, painted = -1;
  function tick() { w.step(); if (w.day % every === 0) record(); if (w.blocked > lastBlocked) { lastBlocked = w.blocked; fullUntil = w.day + 60; } }
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (ahead) { requestAnimationFrame(frame); return; }          // the skip screen is up, and the map rests
    if (held && held.fly) soar();
    if (running && !held) {
      owed = Math.min(owed + dt * (wildEye ? Math.min(rate, 0.35) : hand ? w.events.some(e => e.R) ? 1 : Math.min(rate, 6) : rate === 6 && w.beasts.length ? 2 : rate), 40);     // with the Hand on at most 6 days a second, so that you can catch what moves, and 1 when there is weather to grab
      // Slow is slower still while Vorrgash walks, so its way can be followed
      const t0 = performance.now(); let n = 0;
      while (owed >= 1 && (n === 0 || performance.now() - t0 + stepMs < 11)) { const s = performance.now(); tick(); stepMs = mix(stepMs, performance.now() - s, 0.1); owed--; n++; }
      if (owed > 1) owed = 1;            // behind: go on at the speed this device can manage
    }
    if (w.day !== painted) { paint(); label(); painted = w.day; }
    keepUp();
    if (held && !held.fly) nudge(dt); draw(running && (rate < 1000 || hand) ? Math.min(1, owed) : 1);
    if (now - drawn > 400) { drawn = now; refresh(); }
    requestAnimationFrame(frame);
  }
  function record() {
    const p = w.pools(), n = {}; for (const s of w.species) if (s.n) n[s.id] = s.n;
    hist.push({ day: w.day, n, p, pe: w.people.list.length, q: bodies() });
    if (hist.length > 500) { hist = hist.filter((_, i) => i % 2 === 0); every *= 2; }
  }
  const when = d => { const y = Math.floor(d / YEAR) + 1; return MONTHS[Math.floor((d % YEAR) / YEAR * 12)] + ', year ' + (y > 1e6 ? EcoJump.say(y) : y > 9999 ? num(y) : y); };

  // ---- Panels
  function say(t, s = 4) { note = t; noteEnd = performance.now() + s * 1000; $('hint').textContent = t; $('hint').hidden = false; }
  function label() {             // with every new picture, so that date and map agree even at full speed
    const c = w.now, T = w.T, high = T - 3.25;
    const fall = c.rain < 0.05 ? (c.cloud < 0.2 ? 'clear' : 'dry') : T <= 0 ? 'snow' : high <= 0 ? 'rain, snow on the hills' : 'rain';
    $('sky').textContent = when(w.day) + ' · ' + num(T) + ' °C · ' + (w.burning.size ? 'wildfire' : w.dust > 0.2 ? 'dark sky' : c.wind > 60 && c.rain > 5 ? (T <= 0 ? 'blizzard' : 'thunderstorm') : fall);
  }
  const yearOf = level => { const y = EcoPeople.dateOf(level), r = Math.abs(y) > 1000 && y < 1800 ? Math.round(y / 10) * 10 : y; return r < 0 ? -r + ' BC' : 'AD ' + r; };
  function ageSign() {             // the stage people have reached, always beside the map
    const L = w.people.camps.map(c => Math.floor(c.level)), top = Math.max(...L), n = L.filter(l => l === top).length, el = $('age'); el.hidden = !L.length; if (!L.length) return;
    const t = ICON3.svg(ART.PEOPLE[top], 22) + `<b>${AGES[top].name}</b><span>like ${yearOf(w.people.camps.reduce((m, c) => Math.max(m, c.level), 0))}</span>` + (n < L.length ? `<span>${n} of ${L.length} camps</span>` : ''); if (t !== el.was) el.innerHTML = el.was = t;
  }
  /* ---- Who lives here: the split between plant eaters, hunters and so on, under the map, and a page for each group. The group comes from the food gene that a species came with, the same that chooses its icon. */
  const GROUP = [['Herbivores', '#00a888', 'eat plants'], ['Omnivores', '#d28e05', 'eat plants and some meat'], ['Carnivores', '#e24d8b', 'hunt'], ['Scavengers', '#338ced', 'eat the dead'], ['People', '#e76624', 'gather, hunt and farm']], PLANTS = 5, groupOf = id => [0, 1, 2, 2, 3][lookOf(id).shape], BODY = [0, 1, 2, 4, 5, 6];
  let byWeight = false, grp = 0, groupWas = '', mixWas = '';
  // The mean genes of each group now, for the lines of how they changed.
  function bodies() { const S = GROUP.map(() => [0, ...BODY.map(() => 0)]); for (let i = 0; i < w.n; i++) { const s = S[groupOf(w.a.sp[i])]; s[0]++; BODY.forEach((k, j) => { s[j + 1] += w.gene(i, k); }); } return S.slice(0, 4).map(s => s[0] ? s.slice(1).map(v => v / s[0]) : null); }
  function tallies() { const n = [0, 0, 0, 0, w.people.list.length], m = [0, 0, 0, 0, 0]; for (let i = 0; i < w.n; i++) { const g = groupOf(w.a.sp[i]); n[g]++; m[g] += w.a.m[i]; } for (const q of w.wild) { const g = w.wildKinds[q.k].food === 2 ? 2 : 0; n[g]++; m[g] += q.m; } for (const p of w.people.list) m[4] += p.m; const v = byWeight ? m : n, all = v.reduce((a, b) => a + b, 0); return { n, m, share: v.map(q => all ? 100 * q / all : 0), all }; }
  const pct = v => v <= 0 ? '0%' : v < 1 ? '<1%' : num(v) + '%';
  function drawMix2() {
    const t = tallies(), plants = plantRows().reduce((s, q) => s + q.kg, 0), on = k => tab === 'split' && !$('panels').classList.contains('shut') && grp === k;
    const bar = GROUP.map(([, c], k) => t.share[k] > 0 ? `<b style="flex:${t.share[k].toFixed(2)};background:${c}"></b>` : '').join(''), h = GROUP.map(([name, c], k) => k === 3 && !t.n[3] ? '' : `<button data-mix="${k}" aria-pressed="${on(k)}"><b>${pct(t.share[k])}</b><small><em style="background:${c}"></em>${name}</small></button>`).join('') + `<button data-mix="5" aria-pressed="${on(5)}"><b>${mass(plants)}</b><small><em style="background:#0aac23"></em>Plants</small></button>`;
    if (bar + h !== mixWas) { mixWas = bar + h; $('mixline').innerHTML = bar; const f = document.activeElement, was = f && f.dataset ? f.dataset.mix : undefined; $('mixbtns').innerHTML = h; if (was !== undefined && $('mixbtns').contains(f) === false) { const b = $('mixbtns').querySelector(`[data-mix="${was}"]`); if (b && f && f.tagName === 'BUTTON') b.focus({ preventScroll: true }); } }
    if (tab === 'split' && !pressing) drawGroup(t, plants);
  }
  $('mixrow').onclick = e => { const b = e.target.closest('[data-mix]'); if (!b) return; const k = +b.dataset.mix; if (tab === 'split' && grp === k && !$('panels').classList.contains('shut')) { back(); drawMix2(); return; } grp = k; groupWas = ''; if (tab === 'split') { go('split'); } else page('split'); drawMix2(); };
  const histN = (h, g) => { if (g === 4) return h.pe; let n = 0; for (const id in h.n) if (w.species[id] && groupOf(+id) === g) n += h.n[id]; return n; };
  // A small line of one gene over time.
  const spark = v => { const q = v.filter(x => x !== null); if (q.length < 2) return ''; const lo = Math.min(...q), hi = Math.max(...q), d = Math.max(hi - lo, 0.04), m = (hi + lo) / 2; let p = '', on = false; v.forEach((x, i) => { if (x === null) { on = false; return; } p += (on ? 'L' : 'M') + (78 * i / (v.length - 1) + 1).toFixed(1) + ' ' + (11 - 18 * (x - m) / d).toFixed(1); on = true; }); return `<svg width="80" height="22" viewBox="0 0 80 22" aria-hidden="true"><path d="${p}" fill="none" stroke="#8fb4ff" stroke-width="2" stroke-linejoin="round"/></svg>`; };
  const WORD = [['bigger', 'smaller'], ['faster', 'slower'], ['see farther', 'see less far'], ['like it warmer', 'like it colder'], null, ['shyer', 'bolder']];
  function drawGroup(t, plants) {
    const g = grp, chips = `<div class="worldshead"><h2>${g === PLANTS ? 'Plants' : GROUP[g][0]}</h2><button class="btn" data-shutmix="1">Close</button></div>`; let h = chips;
    if (g === PLANTS) h += `<p>${mass(plants)} of living plants, dry weight. Press one to see who eats it.</p><div class="kinds">${plantRows().map(plantRow).join('') || '<p>Nothing grows here now.</p>'}</div>`;
    else {
      const [name, c, does] = GROUP[g], past = hist.length ? hist.reduce((b, q) => Math.abs(q.day - (w.day - YEAR)) < Math.abs(b.day - (w.day - YEAR)) ? q : b) : null, ago = past && w.day - past.day > 60 ? past : null, wasSay = (now, was) => was === undefined || was === null ? '' : now === was ? 'as many as ' : now > was ? num(now - was) + ' more than ' : num(was - now) + ' fewer than ', since = ago ? w.day - ago.day > 300 ? 'a year ago' : num((w.day - ago.day) / 30.4) + ' months ago' : '';
      h += `<p><b>${pct(t.share[g])}</b> of all animals and people ${byWeight ? 'by weight' : 'by number'}: ${num(t.n[g])}, together ${mass(t.m[g])}. They ${does}.${ago && histN(ago, g) !== undefined ? ' ' + (q => q[0].toUpperCase() + q.slice(1))(wasSay(t.n[g], histN(ago, g))) + since + '.' : ''}</p><div class="seg" role="group" aria-label="Percent by"><button data-by="0" aria-pressed="${!byWeight}">By number</button><button data-by="1" aria-pressed="${byWeight}">By weight</button></div><h3>How many, over time</h3><div class="chart" style="height:120px"><canvas id="c-split" role="img" aria-label="Number of ${name.toLowerCase()} over time"></canvas></div>`;
      if (g === 4) {
        const L = w.people.list, young = L.filter(p => p.age < 15 * YEAR).length, ages = {}; for (const p of L) { const k = Math.floor(p.camp.level); ages[k] = (ages[k] || 0) + 1; } const D = Object.entries(w.people.deaths).filter(q => q[1]).sort((a, b) => b[1] - a[1]).slice(0, 5);
        h += `<h3>Which people</h3><div class="kinds">${Object.entries(ages).map(([k, n]) => `<div class="kind">${ICON3.svg(ART.PEOPLE[k])}<b>${AGES[k].name}</b><span>${num(n)}</span><i>${esc(AGES[k].does)}</i></div>`).join('') || '<p>Nobody.</p>'}</div><p>${num(young)} children, ${num(L.length - young)} grown up, in ${num(w.people.camps.length)} camps or towns. ${num(w.people.births)} were born here.${D.length ? ' Died of: ' + D.map(([k, n]) => `${DIED[k] || k} ${num(n)}`).join(', ') + '.' : ''}</p><button class="btn pri" data-go="people">More about people</button>`;
      } else {
        const S = stats(), here = w.species.filter(s => s.n && groupOf(s.id) === g).sort((a, b) => b.n - a.n), gone = w.species.filter(s => !s.n && groupOf(s.id) === g).length;
        const how = s => { const d = BODY.map((k, j) => [j, S[s.id].m[k] - s.genes[k]]).filter(([j, v]) => WORD[j] && Math.abs(v) > 0.03).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 2); return d.length ? 'now ' + d.map(([j, v]) => WORD[j][v > 0 ? 0 : 1]).join(' and ') : 'hardly changed'; };
        h += `<h3>${here.length < 2 ? here.length ? 'The one kind' : 'Kinds' : `The ${here.length} kinds`}</h3><div class="kinds">${here.map(s => { const was = ago ? ago.n[s.id] || 0 : null; return `<button class="kind" data-sp="${s.id}">${icon(lookOf(s.id))}<b>${esc(s.name)}</b><span>${num(s.n)}</span><i><u style="width:${(100 * s.n / t.n[g]).toFixed(0)}%;background:${c}"></u>${was === null ? '' : s.since > ago.day ? 'new here, ' : s.n > was ? '▲ ' + num(s.n - was) + ', ' : s.n < was ? '▼ ' + num(was - s.n) + ', ' : ''}${how(s)}${s.split && w.species[s.parent] ? '. Split off from ' + esc(w.species[s.parent].name) : ''}</i></button>`; }).join('') || '<p>None live here now.</p>'}</div>${here.length ? `<p class="hint">${ago ? '▲ ▼: since ' + since + '. ' : ''}The rest of the line is how the kind has changed since it came. Press one for all its genes.</p>` : ''}${gone ? `<p>${num(gone)} ${gone === 1 ? 'kind has' : 'kinds have'} died out.</p>` : ''}`;
        const Q = hist.filter(q => q.q).map(q => q.q[g]), first = Q.find(q => q), last = bodies()[g];
        if (first && last && Q.length > 2) h += `<h3>How the whole group has changed</h3><table class="plain evo">${BODY.map((k, j) => `<tr><td>${GENES[k].name}</td><td>${spark(Q.map(q => q ? q[j] : null))}</td><td>${trait(k, first[j])} → <b>${trait(k, last[j])}</b></td></tr>`).join('')}</table><p class="hint">The average of the group since this world began. It moves when genes change, and also when one kind replaces another.</p>`;
      }
    }
    if (h !== groupWas) { const f = document.activeElement, key = f && $('split').contains(f) ? ['sp', 'by', 'go', 'shutmix', 'plant'].filter(k => f.dataset[k] !== undefined).map(k => `[data-${k}="${f.dataset[k]}"]`)[0] : null; $('split').innerHTML = groupWas = h; if (key) { const n = $('split').querySelector(key); if (n) n.focus({ preventScroll: true }); } if ($('c-split')) hover($('c-split')); }
    drawGroupLine();
  }
  function drawGroupLine() {
    if (!$('c-split') || hist.length < 2) return; const b = setup('c-split'), { g } = b, H = hist.filter(q => histN(q, grp) !== undefined), d0 = H[0].day, d1 = H[H.length - 1].day, X = d => b.l + b.w * (d - d0) / Math.max(1, d1 - d0); let top = 1; const v = H.map(q => histN(q, grp)); for (const q of v) top = Math.max(top, q); top = nice(top);
    const year = d => 'Year ' + (d1 - d0 < 3 * YEAR ? num(d / YEAR + 1, 1) : num(Math.floor(d / YEAR) + 1)); axes(b, top, q => num(q), year(d0), year(d1)); g.strokeStyle = GROUP[grp][1]; g.lineWidth = 2; g.beginPath(); v.forEach((n, i) => g[i ? 'lineTo' : 'moveTo'](X(H[i].day), b.t + b.h * (1 - n / top))); g.stroke();
    const t = tips.get('c-split'); if (t) { const d = d0 + (t[0] - b.l) / b.w * (d1 - d0); let k = 0; H.forEach((q, i) => { if (Math.abs(q.day - d) < Math.abs(H[k].day - d)) k = i; }); const x = X(H[k].day); g.strokeStyle = '#ebeef7'; g.globalAlpha = 0.5; g.lineWidth = 1; g.beginPath(); g.moveTo(x, b.t); g.lineTo(x, b.t + b.h); g.stroke(); g.globalAlpha = 1; tooltip('c-split', `${year(H[k].day)}<br>${num(v[k])} ${GROUP[grp][0].toLowerCase()}`, x); } else tooltip('c-split');
  }
  $('split').onclick = e => { const b = e.target.closest('button'), q = b && b.dataset; if (!b) return; if (q.shutmix) { back(); drawMix2(); } else if (q.by !== undefined) { byWeight = q.by === '1'; drawMix2(); } else if (q.go) go(q.go); else if (q.plant) { choosePlant(+q.plant); go('flora'); } else if (q.sp) { chosen = lit = +q.sp; picked = null; go('species'); } };
  function refresh() { drawBeast(); drawMix2(); drawWildList();
    ageSign();
    if (!placing && note && performance.now() > noteEnd) { note = ''; $('hint').hidden = true; }
    const live = w.species.filter(s => s.n).length;
    $('count').textContent = num(w.n) + ' animals · ' + live + ' species · ' + num(w.people.list.length) + ' people' + (w.wild.length ? ' · ' + num(w.wild.length) + ' in water and sky' : '') + (w.day < fullUntil ? ' · full, so some births fail' : '');
    if (!pressing) { drawKey(); drawAtlas(); } drawMix();
    $('speedlimit').textContent = `One day now takes this device about ${num(stepMs, 1)} thousandths of a second to work out, so at most about ${num(Math.min(1000, 1000 / stepMs * 0.6))} days a second.`;
    if (tab === 'species' && !pressing && ++beat % 3 === 0) drawSpecies(); if (tab === 'people') drawFolk(); if (tab === 'weather') drawCalled(); drawNews(); if (tab === 'charts') drawCharts(); if (tab === 'lab') drawBudget(); if (tab === 'flora' && !pressing) drawPlants(); drawMaw2(); drawFollow(); if (tab === 'charts') drawBook(); endStory();
  }
  const LIKES = d => PARTS[0][3][lookFor([0, 0, 0, d, 0, 0, 0, 0]).shape];
  let keyWas = '', newsWas = '';
  function drawPeopleKey() {
    const L = [...new Set(w.people.camps.map(c => Math.floor(c.level)))].sort((a, b) => a - b);
    return `<h3>What the icons are</h3><ul class="how">${icoRow({}, 'Eats plants')}${icoRow({ shape: 2 }, 'Hunts other animals')}${icoRow({ shape: 4 }, 'Eats the dead')}`
      + L.map(k => `<li>${ICON3.svg(ART.PEOPLE[k])}<span>Person, ${AGES[k].name}</span></li><li>${ICON3.svg(ART.HOMES[k])}<span>${ART.HOME_NAMES[k]}, where they live</span></li>${w.ways ? [...new Set(BO.BESIDE[Math.min(k, 26)])].map(thingRow).join('') : ''}`).join('')
      + (w.people.camps.some(c => (c.wall || 0) > 0.6) ? `<li>${pic('t:towerwood', thing('towerwood'), 30, 30)}<span>Watchtower on the wall</span></li>` : '') + (w.ways ? '<li><em class="many">!</em><span>Animals that chase or circle: an attack today. Red ring: caught. Green ring: got away</span></li>' : '')
      + '<li><em class="many">×5</em><span>5 people at home there</span></li>' + (w.people.camps.some(c => c.herd) ? '<li><em class="tame"></em><span>Ring, when you zoom in: tame animal</span></li>' : '') + (w.sickNow || w.people.list.some(p => p.sick > 0) ? '<li><em class="ill"></em><span>Green ball over the head: sick</span></li>' : '') + (w.people.list.some(p => p.hurt > 0.1) || w.a.hurt && w.a.hurt.subarray(0, w.n).some(v => v > 0.1) ? '<li><em class="hurt"></em><span>Red cross over the head: wounded</span></li>' : '') + `</ul>`;
  }
  const icoRow = (o, t) => `<li>${icon(lookWith(Object.assign({ shape: 0, band: 2, long: 1, feel: 1, tail: 0, mark: 0, big: 1 }, o)))}<span>${t}</span></li>`;
  function drawNews() {
    const html = w.news.slice(-(wide.matches ? 5 : 3)).reverse().map(n => `<li><b>${when(n.day)}</b> ${esc(n.text)}</li>`).join('') || '<li>Nothing big yet.</li>';
    if (html !== newsWas) { newsWas = html; $('news').innerHTML = html; }
  }
  // Every kind of land with its picture and how much of the map it covers now. Counted at most once a second.
  const LANDSAY = { forest: 'tall trees, shade, leaves for tall animals', meadow: 'open grass', shrubland: 'low bushes', desert: 'hot, dry sand', wetland: 'reeds in shallow water', rocky: 'thin soil on stone', snowy: 'cold, almost bare', lake: 'deep water', beach: 'bare sand by the water', ocean: 'salt water, not for drinking', cave: 'shelter, the same warmth all year' };
  const LANDNAME = { flooded: 'Flooded ground', bare: 'Bare ground' }; let landWas = [], landAt = 0;
  function landKey() {
    if (performance.now() - landAt > 1000 || !landWas.length) { landAt = performance.now(); const c = {}; for (let i = 0; i < w.N; i++) { const k = w.landAt(i); c[k] = (c[k] || 0) + 1; } landWas = Object.keys(Eco.LANDS).map(k => [k, c[k] || 0]); }
    return landWas.map(([k, n]) => { const p = 100 * n / w.N; return `<div class="kind">${ART.glyph('b-' + k)}<b>${Eco.LANDS[k]}</b><span>${n ? p < 1 ? 'under 1%' : num(p) + '%' : 'none'}</span><i>${LANDSAY[k]}</i></div>`; }).join('');
  }
  // ---- Plants: how much of each there is, counted at most every second
  let plantsWas = null, plantsAt = -1e9, pickedPlant = null, cardWas = '';
  function plantRows() { if (performance.now() - plantsAt > 1000 || !plantsWas || plantsWas.w !== w) { plantsAt = performance.now(); const { kg, n } = w.plantsNow(); plantsWas = { w, rows: w.sorts.map((s, k) => ({ s, kg: kg[k], n: n[k] })) }; } return plantsWas.rows.filter(q => q.kg > 5).sort((p, q) => q.kg - p.kg); }
  const plantRow = q => `<button class="kind" data-plant="${q.s.id}" aria-pressed="${pickedPlant === q.s.id}">${plantIcon(q.s)}<b>${esc(q.s.name)}</b><span>${mass(q.kg)}</span><i>${EcoPlants.LAYERS[q.s.layer].toLowerCase()}${q.s.kills + q.s.folk ? ', killed ' + num(q.s.kills + q.s.folk) : ''}, on ${num(q.n * 25)} m²</i></button>`;
  const mass = v => v >= 9950 ? num(v / 1000) + ' t' : v >= 1000 ? num(v / 1000, 1) + ' t' : num(v) + ' kg';
  const plantSays = { best: v => num(v) + ' °C', half: v => '± ' + num(v) + ' °C' }, sayTrait = (t, v) => plantSays[t.key] ? plantSays[t.key](v) : t.hi > 1 ? num(v, 1) + '×' : num(100 * v) + '%';
  function drawPlants() {
    const rows = plantRows(), html = rows.map(plantRow).join('') || '<p>Nothing grows here now.</p>'; if (html !== $('plantlist').was) $('plantlist').innerHTML = $('plantlist').was = html;
    const s = pickedPlant === null ? null : w.sorts[pickedPlant]; let c = ''; if (s) {
      const q = plantsWas.rows[s.id] || { kg: 0, n: 0 }, K = k => w.kgs[6 * s.id + k], by = Object.entries(s.by).filter(([id]) => w.species[id]).sort((p, q) => q[1] - p[1]).slice(0, 4), wild = ['The ordinary low grass and herbs of this world. It grows alike at any warmth.', 'The ordinary bushes of this world.', 'The ordinary leafy tree of this world.'];
      c = `<div class="card"><h2>${plantIcon(s, 34)}${esc(s.name)}</h2><p>${s.plain ? wild[s.layer] : esc(s.says || 'Made in the lab.')}</p><p>${EcoPlants.LAYERS[s.layer]}. ${q.kg > 0.5 ? `${mass(q.kg)} of it now, on ${num(q.n * 25)} m².` : 'None is left.'}</p>
        <h3>What became of it</h3><table class="plain"><tr><td>Grown</td><td>${mass(K(0))}</td></tr><tr><td>Eaten by animals</td><td>${mass(K(1))}</td></tr><tr><td>${s.trap ? 'Cut down by people' : 'Picked by people'}</td><td>${mass(K(5))}</td></tr><tr><td>Died back</td><td>${mass(K(2))}</td></tr><tr><td>Burned</td><td>${mass(K(3))}</td></tr><tr><td>Pushed out by other plants</td><td>${mass(K(4))}</td></tr>${s.poison || s.trap || s.kills ? `<tr><td>Animals it killed</td><td>${num(s.kills)}</td></tr>` : ''}${s.trap || s.folk ? `<tr><td>People it killed</td><td>${num(s.folk)}</td></tr>` : ''}</table>
        <h3>Who eats it</h3>${by.length ? `<ul class="how">${by.map(([id, kg]) => `<li>${icon(lookOf(+id))}<span>${esc(w.species[id].name)}, ${mass(kg)}</span></li>`).join('')}</ul>` : '<p>Nobody so far.</p>'}
        ${s.plain ? '' : `<h3>What it is like</h3><table class="plain">${EcoPlants.TRAITS.filter(t => t.key === 'best' || t.key === 'half' || s[t.key] !== t.plain).map(t => `<tr><td>${t.name}</td><td>${sayTrait(t, s[t.key])}</td></tr>`).join('')}</table>`}
        <div class="row" style="margin-top:8px">${s.boss ? '' : `<button class="btn pri" data-sow="${s.id}">Plant more</button>`}${s.plain || s.boss ? '' : `<button class="btn" data-tolab="${s.id}">Copy to the lab</button>`}<button class="btn" data-pull="${s.id}">Pull it all out</button><button class="btn" data-shut="1">Close</button></div></div>`;
    }
    if (c !== cardWas) $('plantcard').innerHTML = cardWas = c;
  }
  const choosePlant = id => { pickedPlant = id; open('flora'); drawPlants(); };
  $('plantlist').onclick = e => { const b = e.target.closest('[data-plant]'); if (b) { choosePlant(+b.dataset.plant); $('plantcard').scrollIntoView({ block: 'nearest' }); } };
  $('plantcard').onclick = e => { const b = e.target.closest('button'), d = b && b.dataset; if (!b) return; if (d.sow) setBrush('plant:' + d.sow); else if (d.shut) { pickedPlant = null; drawPlants(); } else if (d.pull) { const s = w.sorts[+d.pull], kg = w.uproot(s.id); plantsWas = null; coverWas = ''; painted = -1; say(`Pulled out ${mass(kg)} of ${s.name.toLowerCase()}`); drawPlants(); refresh(); } else if (d.tolab) { const s = w.sorts[+d.tolab]; loadPlant(s, s.name, s.layer, s.look, s.says); setLab('plants'); go('lab'); } };
  // Which plant one sees at a square: the tallest that covers enough of it.
  const plantAt = i => { const A = Eco.CELL * Eco.CELL; return w.canopy[i] > 0.08 ? w.kindT[i] : w.shrub[i] / A > (w.ground[i] === 4 ? 0.012 : 0.09) || (w.sorts[w.kindS[i]].boss && w.shrub[i] / A > 0.02) ? w.kindS[i] : w.grass[i] / A > 0.06 && w.water[i] < Eco.BUCKET + 60 ? w.kindG[i] : null; };
  // ---- Follow one, and the record book
  const watching = (id, person) => w.watch && w.watch.id === id && w.watch.person === person;
  const diary = (id, person) => `<div class="row"><button class="btn${watching(id, person) ? '' : ' pri'}" data-follow="${id}" data-person="${person ? 1 : ''}">${watching(id, person) ? 'Stop following' : 'Follow'}</button></div>${watching(id, person) ? '<h3>Its story</h3>' + story() : ''}`;
  const story = () => w.watch.log.length ? `<ul class="diary">${w.watch.log.slice(-14).reverse().map(q => `<li><small>${when(q.day)}</small> ${esc(q.t)}${q.n > 1 ? ', ' + q.n + ' times' : ''}</li>`).join('')}</ul>` : '<p>Nothing much has happened yet.</p>';
  let freeUntil = 0;
  function followOne(id, person) {
    if (id === null || watching(id, person)) w.follow(null); else { const q = w.follow(id, person); freeUntil = 0; if (q.ended) { w.follow(null); say('That one has just died'); folkWas = ''; refresh(); return; } if (cam.z < 16) cam.z = 16; if (cam.pitch > 0.6) cam.pitch = 0.45; cam.x = q.x; cam.y = q.y; clampCam(); if (!wide.matches) cv.scrollIntoView({ block: 'nearest' }); }
    folkWas = ''; if (tab === 'species') drawSpecies(); if (tab === 'people') drawFolk(); drawFollow();
  }
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-follow]'); if (!b) return; e.stopPropagation(); const id = +b.dataset.follow; if (b.dataset.next) { picked = b.dataset.person ? null : id; if (picked !== null) { const i = find(id); if (i >= 0) chosen = lit = w.a.sp[i]; } } followOne(id, !!b.dataset.person); }, true);
  function drawFollow() {
    drawMatch();
    const q = w.watch, box = $('followbar'); let h = ''; if (q) {
      const who = q.person ? 'a person' : esc(q.name.toLowerCase()), life = `${num(q.age / YEAR, 1)} years old`, did = [q.kids > 0 ? num(q.kids) + (q.person ? (q.kids > 1 ? ' children' : ' child') : ' young') : '', q.kills > 0 ? num(q.kills) + ' kills' : ''].filter(Boolean).join(', '), last = q.log.length ? q.log[q.log.length - 1].t : '';
      if (!q.ended) h = `<span>Following <b>${who}</b>, ${life}${did ? ', ' + did : ''}.${last ? ' Last: ' + esc(last) + '.' : ''}</span><button class="btn" id="unfollow">Stop</button>`;
      else { const kid = q.young.find(id => find(id) >= 0); h = `<span>The ${q.person ? 'person' : esc(q.name.toLowerCase())} you followed <b>${esc(EcoBook.ENDS[q.why] || 'is gone')}</b> at ${num(q.age / YEAR, 1)} years${did ? ', with ' + did : ''}.</span>${kid !== undefined ? `<button class="btn pri" data-follow="${kid}" data-next="1">Follow its young</button>` : ''}<button class="btn" id="unfollow">Close</button>`; }
    }
    box.hidden = !h; if (h !== box.was) box.innerHTML = box.was = h;
  }
  $('followbar').addEventListener('click', e => { if (e.target.id === 'unfollow') followOne(null); });
  // The picture follows it, unless you moved the map in the last seconds.
  function keepUp() { const q = w.watch; if (!q || q.ended || performance.now() < freeUntil || touch.size) return; const p = shown.get(q.person ? 'p' + q.id : q.id) || [q.x, q.y], f = calm ? 1 : 0.12; cam.x += (p[0] - cam.x) * f; cam.y += (p[1] - cam.y) * f; clampCam(); }
  // The springs: small pools with a light rim. DESIGN
  function drawWatch() { const q = w.watch; if (!q || q.ended) return; const p = shown.get(q.person ? 'p' + q.id : q.id); if (p) ring(p[0], p[1], Math.max(1.2 * (p[7] || 1), pxl(p[0], p[1], 17 + (calm ? 0 : 1.5 * Math.sin(performance.now() / 300)))), '#ffd75e', Math.max(0.1, pxl(p[0], p[1], 2.6))); }
  let everBest = {}; try { everBest = JSON.parse(localStorage.getItem('eco3book') || '{}') || {}; } catch (e) { /* no storage here */ }
  function drawBook() {
    w.lookBook(); let newer = false; for (const k in w.book) { const b = w.book[k], e = everBest[k]; if (!e || (k === 'cold' ? b.v < e.v : b.v > e.v)) { everBest[k] = { v: b.v, who: b.who }; newer = true; } } if (newer) try { localStorage.setItem('eco3book', JSON.stringify(everBest)); } catch (e) { /* no storage here */ }
    const show1 = (b, u) => !b ? '–' : u === 'age' ? AGES[b.v].name : `${num(b.v, u === 'kg' || u === 'years' || u === '°C' ? 1 : 0)}${u ? ' ' + (u === 'generations' && b.v === 1 ? 'generation' : u) : ''}`, h = '<tr><th>Record</th><th>This world</th><th>Best ever</th></tr>' + EcoBook.RECORDS.map(([k, t, u]) => { const b = w.book[k]; return `<tr><td>${t}${b && (b.who || b.day) ? `<small>${b.who ? esc(b.who) + ', ' : ''}${when(b.day)}</small>` : ''}</td><td>${show1(b, u)}</td><td>${show1(everBest[k], u)}</td></tr>`; }).join('');
    if (h !== $('records').was) $('records').innerHTML = $('records').was = h;
  }
  // What changed most in a species since it came, in words. Not the marker, which does nothing.
  function changed(s, q) {
    const c = genesHere().map((g, k) => [k, q.m[k] - s.genes[k]]).filter(([k, d]) => GENES[k].key !== 'marker' && Math.abs(d) > 0.03).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 4);
    return `<h3>How it has changed since it came</h3><p>${c.length ? c.map(([k, d]) => `<b>${GENES[k].name}</b> toward ${GENES[k][d > 0 ? 'high' : 'low']}, from ${trait(k, s.genes[k])} to ${trait(k, q.m[k])}`).join('<br>') : 'Hardly at all so far.'}</p>`;
  }
  // How one animal lives: its pack, mother, hiding, travels, sleep and brain.
  const DOES = ['Run from a hunter', 'Stay with the food here', 'Keep with its kind'], FEELS = ['hungry', 'near danger', 'in a crowd'];
  function livingOf(i) {
    const a = w.a, L = [], m = find(a.mom[i]), hid = a.seen[i], n = Eco.NET * i;
    if (a.pack[i] > 1) L.push(`It hunts in a pack of ${a.pack[i] >= 11 ? '11 or more' : a.pack[i]}.`); else if (a.pack[i] === 1) L.push('It is a pack hunter, but alone now.');
    if (w.momOf(i) >= 0) L.push(`Its mother${m >= 0 ? `, ${kg(a.m[m])} kg,` : ''} still feeds and guards it.`);
    L.push(a.nap[i] ? 'It is asleep for the winter.' : `Its ${trait(20, a.tone[i])} coat ${hid < 0.75 ? 'matches the ground well' : hid < 0.95 ? 'matches the ground a little' : 'stands out here'}, so others see it from ${num(100 * hid)}% of the usual distance.`);
    if (a.goal[i] >= 0) L.push('It is on its way to a part of the map with more food.');
    const net = DOES.map((t, k) => { const v = Array.from(a.net.slice(n + 4 * k, n + 4 * k + 4)), top = FEELS.map((f, q) => [f, v[q]]).filter(([, x]) => Math.abs(x) > 0.15).sort((p, q) => Math.abs(q[1]) - Math.abs(p[1])); return `<b>${t}</b>: ${v[3] > 0.15 ? 'more than others' : v[3] < -0.15 ? 'less than others' : 'as usual'}${top.map(([f, x]) => `, ${x > 0 ? 'more' : 'less'} when ${f}`).join('')}`; });
    return `<h3>How it lives</h3><p>${L.join(' ')}</p><h3>What its brain has learned to do</h3><p>Its brain takes ${num(100 * Eco.WAYS[4].to(a.brain[i]), 1)}% of its resting energy. These links were passed on by its parents.</p><p>${net.join('<br>')}</p>`;
  }
  function drawKey() {
    const living = w.species.filter(s => s.n).sort((a, b) => b.n - a.n), few = allKinds ? living : living.slice(0, 8), v = VIEWS[show];
    const sw = (c, t) => `<li><em style="background:${c}"></em>${t}</li>`;
    const land = v ? `<h3>${v[0]}</h3><div class="ramp" style="background:linear-gradient(90deg,${RAMPS[show].map(c => 'rgb(' + c + ')').join()})"></div><div class="ends"><span>${v[1]}</span><span>${v[2]}</span></div><button class="link" data-show="land">Back to the land</button>`
      : `<h3>Land</h3><div class="kinds landkey">${landKey()}</div><ul class="sw">${sw('#a08a42', 'Dry grass')}${sw('#5e4a34', 'Bare soil')}${sw('#20639a', 'Flooded')}${sw('#d3dcec', 'Snow')}${sw('#8b948d', 'Cloud')}${sw('#c4a24a', 'Farm field')}${sw('#8c847c', 'Built ground')}${sw('#ff9a1e', 'Fire')}${sw('#b04a2a', 'Lava')}</ul>
        ${w.ways ? `<h3>Animals together</h3><ul class="sw">${sw('#ff6b6b', 'Line: one pack')}${sw('#ffbed7', 'Line: young and mother')}${sw('#ffffff', 'Arrow: migrating')}${sw('#cfe0ff', 'z z: winter sleep')}</ul><p>Faded animals match the ground, so others hardly see them.</p>` : ''}<p>Fungi and dead matter lie under the plants.</p><button class="link" data-show="fungi">Show fungi</button> <button class="link" data-show="dead">Show dead matter</button>`;
    const kinds = `<h3>Creatures alive now</h3>` + (living.length ? '' : '<p>None. Add some under Animals.</p>') + `<div class="kinds">` + few.map(s => `<button class="kind" data-kind="${s.id}" aria-pressed="${lit === s.id}">${icon(lookOf(s.id))}<b>${esc(s.name)}</b><span>${num(s.n)}</span><i>${LIKES(s.genes[3])}, likes ${num(GENES[4].to(s.genes[4]))} °C${living.some(o => o !== s && lookOf(o.id).key === lookOf(s.id).key) ? '. Not the only one with this icon' : ''}</i></button>`).join('') + '</div>'
      + (living.length > 8 ? `<button class="link" data-all="1">${allKinds ? 'Show fewer' : 'Show all ' + living.length}</button>` : '') + (living.length ? `<p>Tap one to pick it out on the map. Its details then open on the right.</p>` : '');
    
    const html = (wide.matches ? kinds : '') + drawPeopleKey() + land; if (html === keyWas) return; keyWas = html;
    const f = document.activeElement, at = f && $('keylist').contains(f) ? Object.entries(f.dataset)[0] : null;
    $('keylist').innerHTML = html;
    if (at) { const n = $('keylist').querySelector(`[data-${at[0]}="${at[1]}"]`); if (n) n.focus({ preventScroll: true }); }
  }
  function howTo() {
    const l = (o, t) => `<li>${icon(lookWith(Object.assign({ shape: 0, band: 2, long: 1, feel: 1, tail: 0, mark: 0, big: 1 }, o)))}<span>${t}</span></li>`, C = k => num(-15 + 9 * k);
    $('howto').innerHTML = `<details class="fold"><summary>Reading an animal</summary><ul class="how">${l({}, 'Like a deer or an ox: eats plants')}${l({ shape: 1 }, 'Like a boar or a bear: eats plants and some meat')}${l({ shape: 2 }, 'Like a wolf or a cat: hunts')}${l({ shape: 3 }, 'Like a hyena, with a mane: hunts and eats remains')}${l({ shape: 4 }, 'Bare head and long snout: eats remains')}${l({ long: 2 }, 'Longer legs: faster')}${l({ feel: 2 }, 'Bigger eyes and ears: sees further')}${l({ tail: 1 }, 'Long tail: shy')}${l({ mark: 4 }, 'Coat, such as spots or stripes: the marker gene')}${l({ big: 2 }, 'Heavier body: a large kind')}</ul>
      <p>Color is the temperature it likes, in °C:</p><div class="bands">${BANDS.map((b, k) => `<div><em style="background:${b[0]}"></em>${b[1]}<br>${C(k)} to ${C(k + 1)}</div>`).join('')}</div>
      <p>Bigger on the map means heavier, so the young are smaller. The 24 real animals have a picture of their own. Every other icon comes only from the genes a species arrived with. The same genes always give the same icon.</p><button class="link" data-atlas="1">See the map of all ${num(ICONS)} icons</button></details>`;
  }
  // ---- The map of icons
  const lookWith = o => { const g = Array(NG).fill(0.5); for (const [k, i, cuts] of PARTS) { const e = [0, ...cuts, 1]; g[i] = (e[o[k]] + e[o[k] + 1]) / 2; } return Object.assign(lookFor(g), { genes: g }); };
  const spot = { shape: 0, band: 2, long: 1, feel: 1, tail: 0, mark: 0, big: 1 };
  let atlasWas = '';
  function drawAtlas() {
    const alive = new Map(); for (const s of w.species) if (s.n) { const k = lookOf(s.id).key; alive.set(k, (alive.get(k) || []).concat(s.name)); }
    const was = JSON.stringify(spot) + [...alive]; if (was === atlasWas) return; atlasWas = was;
    const now = lookWith(spot), f = document.activeElement, hold = f && $('atlas').contains(f) && f.dataset.pick;
    const cell = o => { const l = lookWith(Object.assign({}, spot, o)), who = alive.get(l.key); return `<button data-pick="${l.key}" aria-pressed="${l.key === now.key}" aria-label="${PARTS.map(p => p[3][l[p[0]]]).join(', ')}"${who ? ' class="here"' : ''}>${icon(l)}</button>`; };
    $('picks').innerHTML = [['mark', 'Coat: marker gene'], ['feel', 'Eyes and ears: sight'], ['tail', 'Tail: wariness'], ['big', 'Body: size']].map(([k, t]) => `<div><h3>${t}</h3><div class="pk">${PARTS.find(p => p[0] === k)[3].map((n, v) => cell({ [k]: v })).join('')}</div></div>`).join('');
    $('grid').innerHTML = `<div class="gh"><span></span>${BANDS.map((b, k) => `<span>${b[1]}<br>${num(-15 + 9 * k)} to ${num(-6 + 9 * k)} °C</span>`).join('')}</div>` + PARTS[0][3].map((n, v) => `<div class="gr"><b>${n}</b>${BANDS.map((b, k) => `<div>${LONG.map((q, m) => cell({ shape: v, band: k, long: m })).join('')}</div>`).join('')}</div>`).join('');
    const who = alive.get(now.key), range = ([k, i, cuts]) => { const e = [0, ...cuts, 1], v = spot[k], t = GENES[i]; return `<li>${t.name}: ${trait(i, e[v])}${trait(i, e[v]) === trait(i, e[v + 1]) ? '' : ' to ' + trait(i, e[v + 1])}</li>`; };
    $('spot').innerHTML = `${icon(now, 44)}<div><p><b>${PARTS.map(p => p[3][now[p[0]]]).join(', ')}</b></p><ul>${PARTS.filter(p => p[0] !== 'shape').map(range).join('')}</ul><p>${who ? 'Alive now with this icon: ' + who.map(esc).join(', ') + '.' : 'Nobody alive has this icon.'}</p><button class="btn pri" data-make="1">Make it in the lab</button></div>`;
    if (hold) { const n = $('atlas').querySelector(`[data-pick="${now.key}"]`); if (n && !$('atlas').contains(document.activeElement)) n.focus({ preventScroll: true }); }
  }
  $('atlas').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.pick) { PARTS.forEach((p, k) => { spot[p[0]] = +b.dataset.pick[k]; }); const low = $('grid').contains(b); drawAtlas(); if (low && !wide.matches) $('spot').scrollIntoView({ block: 'nearest' }); }
    else if (b.dataset.make) { const g = lookWith(spot).genes; anger = null; PARTS.forEach(p => { lab[p[1]] = Math.round(g[p[1]] * 100) / 100; }); typed = false; rename(); syncLab(); setLab('animals'); go('lab'); }
  });
  function drawMix() {
    const p = w.pools(), v = MIX.map(m => m[2](p)), all = v.reduce((a, b) => a + b), t = x => { x /= 1000; return num(x, x < 10 ? 1 : 0) + ' t'; }, by = [0, 0, 0];
    for (const s of w.species) if (s.n) by[[0, 0, 1, 2, 2][lookOf(s.id).shape]] += s.n;
    $('mixbar').innerHTML = MIX.map((m, k) => `<div style="flex:${v[k] / all} 0 0;background:${m[1]}"></div>`).join('');
    $('mixlist').innerHTML = MIX.map((m, k) => `<li><em style="background:${m[1]}"></em>${m[0]}<b>${num(100 * v[k] / all, v[k] / all < 0.1 ? 1 : 0)}%</b><span>${t(v[k])}</span></li>`).join('');
    $('mixnote').textContent = `By dry weight, in metric tons. The soil holds another ${t(p.soil)} of nutrients. By head: ${num(by[0])} plant eaters, ${num(by[1])} hunters, ${num(by[2])} that eat remains. So far ${num(w.births)} animals were born, ${num(w.deaths.hunger)} starved, ${num(w.deaths.eaten)} were eaten and ${num(w.deaths.people)} were hunted by people.`;
  }
  function stats() {        // mean and spread of each gene in each species, now
    const L = genesHere().length, S = w.species.map(() => ({ m: new Float64Array(L), v: new Float64Array(L) }));
    for (let i = 0; i < w.n; i++) { const s = S[w.a.sp[i]]; for (let k = 0; k < L; k++) { const g = w.gene(i, k); s.m[k] += g; s.v[k] += g * g; } }
    S.forEach((s, id) => { const n = w.species[id].n; for (let k = 0; k < L; k++) { s.m[k] = n ? s.m[k] / n : w.species[id].genes[k]; s.v[k] = n ? Math.sqrt(Math.max(0, s.v[k] / n - s.m[k] ** 2)) : 0; } });
    return S;
  }
  const DIETS = d => d < 0.17 ? 'plants' : d < 0.35 ? 'plants, meat' : d < 0.65 ? 'meat' : d < 0.83 ? 'meat, carrion' : 'carrion';
  const trait = (k, g) => { const v = GENES[k].to(g); return k === 0 ? kg(v) + ' kg' : k === 1 ? num(v, 1) + '×' : k === 2 ? num(v, 1) + ' cells' : k === 3 ? DIETS(v) : k === 4 ? num(v) + ' °C' : k === 5 ? num(v * 100) + '%' : k === 6 ? num(v * 100) + '%' : k === 7 ? num(v, 2) : k === 8 || k === 10 || k === 12 ? num(v, 1) + '×' : k === 9 ? '± ' + num(v) + ' °C' : k === 11 ? '+' + num(100 * (v - 1)) + '%' : k === 16 ? num(100 * v) + '%' : k === 15 ? (v < 0.35 ? 'grass' : v > 0.65 ? 'leaves' : 'both') : k === 20 ? (v < 0.25 ? 'dark' : v < 0.6 ? 'brown' : v < 0.85 ? 'pale' : 'white') : k === 21 ? (v < 0.3 ? 'none' : num(100 * v) + '%') : num(100 * v) + '%'; };
  // The list is redrawn about once a second, but never under a finger, or the tap would be lost.
  let pressing = false, beat = 0;
  for (const id of ['species', 'key', 'atlas', 'people', 'weather']) $(id).addEventListener('pointerdown', () => { pressing = true; });
  for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => setTimeout(() => { pressing = false; }, 80));
  function care(g) {
    const c = Eco.bestClimate(g), b = Eco.needs(g, c.temp), e = b.uptake, food = g[3] < 0.35 ? `about ${num(b.plants, b.plants < 10 ? 1 : 0)} kg of dry plants a day` : g[3] < 0.65 ? `about ${num(b.meat, b.meat < 10 ? 1 : 0)} kg of meat a day. It mostly catches animals of up to about ${kg(b.prey)} kg, so keep plant eaters of that size alive` : `about ${num(b.dead, b.dead < 10 ? 1 : 0)} kg of dead animals a day, so it needs many others living and dying around it`;
    const now = w.climate, on = now.temp === c.temp && now.swing === 0 && now.rain === c.rain && Math.abs(now.cloud - c.cloud) < 1e-9;
    return `<h3>Best climate</h3><p>${num(c.temp)} °C without seasons, ${num(c.rain, 1)} mm of rain a day, ${num(c.cloud * 100)}% clouds.</p>
      <button class="btn pri" data-best="1"${on ? ' disabled' : ''}>${on ? 'This is the climate now' : 'Set this climate'}</button>
      <h3>How to keep it going</h3><ul><li>Food: a grown one needs ${food}.</li><li>Warmth: it is comfortable from ${num(c.low)} to ${num(c.high)} °C. Outside that it burns more food.</li><li>Hunger: a fat one lasts about ${num(b.fast)} days without food.</li><li>Young: ${b.litter === 1 ? 'one' : 'up to ' + b.litter} about every ${num(b.brood)} days, and it takes two.${b.total > b.limit ? ' But it uses more energy than it can take in, so it will not last.' : ''}</li></ul>`;
  }
  // The family tree: when each species lived here, and which one it came from.
  /* The family tree. Its box stays in the page while the lists around it are written again, so that dragging and pinching are not cut off.
     tree.z = 1 has 30 pixels a species and all of time across the box. Zooming out squeezes the rows until everything fits. */
  const tree = { z: 0, x: 0, y: 0, rows: [], spots: [], touch: new Map(), moved: 0 }, ROW = 30, MOST = 36;
  const treeSize = () => { const c = $('tree'), WD = c.clientWidth, n = tree.rows.length, H = Math.min(330, Math.max(120, n * ROW + 12)), fit = Math.min(1, (H - 12) / (n * ROW)); return { WD, H, fit }; };
  function familyTree() {
    const all = w.species, keep = new Set(), up = s => { const l = []; for (let q = s, k = 0; q && k < 8; q = all[q.parent], k++) l.push(q.id); if (new Set([...keep, ...l]).size <= MOST) l.forEach(id => keep.add(id)); };
    all.filter(s => s.n).sort((a, b) => b.n - a.n).forEach(up); all.filter(s => !s.n && s.gone && (s.parent !== undefined || all.some(o => o.parent === s.id))).sort((a, b) => b.gone - a.gone).slice(0, MOST).forEach(up);
    const show = [...keep].map(id => all[id]).sort((a, b) => a.since - b.since), rows = [], put = s => { rows.push(s); show.filter(o => o.parent === s.id).forEach(put); }; show.filter(s => s.parent === undefined || !keep.has(s.parent)).forEach(put);
    tree.rows = rows; $('treebox').hidden = rows.length < 2; if (rows.length < 2) return;
    tree.from = Math.min(...show.map(s => s.since)); $('treeguess').hidden = !show.some(s => s.guess); drawTree();
  }
  function drawTree() {
    const c = $('tree'), { WD, H, fit } = treeSize(); if (!WD || tree.rows.length < 2) return;
    if (!tree.z) tree.z = Math.max(fit, 0.6); tree.z = Math.max(fit, Math.min(6, tree.z));
    const z = tree.z, rh = ROW * z, wide1 = WD * Math.max(1, z), high = tree.rows.length * rh + 12, r = Math.min(2, devicePixelRatio || 1);
    tree.x = Math.max(0, Math.min(wide1 - WD, tree.x)); tree.y = Math.max(0, Math.min(high - H, tree.y)); c.style.height = H + 'px'; c.style.touchAction = high > H + 1 || wide1 > WD + 1 ? 'none' : 'pan-y'; c.width = WD * r; c.height = H * r;
    const g = c.getContext('2d'), long = Math.max(1, w.day - tree.from), X = d => 8 + (wide1 - 16) * (d - tree.from) / long - tree.x, above = rh >= 24, at = new Map(tree.rows.map((s, i) => [s.id, i * rh + 6 + rh * (above ? 0.75 : 0.5) - tree.y]));
    g.setTransform(r, 0, 0, r, 0, 0); g.lineCap = 'round'; g.textBaseline = 'middle'; const size = Math.min(12.5, Math.max(9, rh - 1)); tree.spots = [];
    for (const s of tree.rows) { const y = at.get(s.id), a = X(s.since), p = at.get(s.parent); if (p === undefined) continue; g.strokeStyle = '#a4afc8'; g.lineWidth = 1.5; g.setLineDash(s.guess || !s.split ? [3, 3] : []); g.beginPath(); g.moveTo(a, p); g.lineTo(a, y); g.stroke(); }
    g.setLineDash([]);
    for (const s of tree.rows) {
      const y = at.get(s.id), a = X(s.since), b = Math.max(a + 3, X(s.n ? w.day : s.gone || w.day)); tree.spots.push([s.id, y]); if (y < -20 || y > H + 20) continue;
      g.strokeStyle = s.id === chosen ? '#ebeef7' : s.n ? '#5fa5ff' : '#56607a'; g.lineWidth = Math.min(5, rh * 0.45); g.beginPath(); g.moveTo(a, y); g.lineTo(b, y); g.stroke();
      if (rh < 9) continue;                    // too small to read: tap a bar instead
      const t = s.name + (s.n ? '' : ' \u2020'); g.font = `${s.id === chosen ? 600 : 400} ${size}px "Segoe UI",system-ui,sans-serif`; g.textAlign = 'left'; const tw = g.measureText(t).width; let x, ty = y;
      if (above) { x = a < WD * 0.55 ? a : b - tw; ty = y - 12; } else x = b + 7 + tw < WD ? b + 7 : a - 7 - tw > 0 ? a - 7 - tw : Math.max(4, Math.min(WD, b) - tw - 7);
      if (b > 0 && a < WD) x = Math.max(4, Math.min(WD - tw - 4, x));
      g.strokeStyle = '#0b0e18'; g.lineWidth = 3.5; g.lineJoin = 'round'; g.strokeText(t, x, ty); g.fillStyle = s.n ? '#ebeef7' : '#a4afc8'; g.fillText(t, x, ty);
    }
    const day = x => tree.from + long * (x + tree.x - 8) / (wide1 - 16); $('treefrom').textContent = when(Math.max(tree.from, day(0))); $('treeto').textContent = tree.x >= wide1 - WD - 1 ? 'now' : when(day(WD));
    $('treeout').disabled = z <= fit + 1e-6; $('treein').disabled = z >= 6;
  }
  function zoomTree(f, cx, cy) {
    const { WD, H, fit } = treeSize(), z0 = tree.z, z1 = Math.max(fit, Math.min(6, z0 * f)); if (cx === undefined) { cx = WD / 2; cy = H / 2; }
    tree.x = (tree.x + cx) * Math.max(1, z1) / Math.max(1, z0) - cx; tree.y = (tree.y + cy) * z1 / z0 - cy; tree.z = z1; drawTree(); return z1 !== z0;
  }
  { const c = $('tree'), T = tree.touch, spot = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    $('treein').onclick = () => zoomTree(1.5); $('treeout').onclick = () => zoomTree(1 / 1.5); $('treefit').onclick = () => zoomTree(1e-6);
    c.addEventListener('pointerdown', e => { if (!T.size) tree.moved = 0; T.set(e.pointerId, spot(e)); c.setPointerCapture(e.pointerId); if (T.size > 1) tree.moved = 99; });
    c.addEventListener('pointermove', e => { const p = T.get(e.pointerId); if (!p) return; const q = spot(e), o = [...T].find(([id]) => id !== e.pointerId), part = T.size > 1 ? 2 : 1; T.set(e.pointerId, q); tree.moved += Math.hypot(q[0] - p[0], q[1] - p[1]); tree.x -= (q[0] - p[0]) / part; tree.y -= (q[1] - p[1]) / part;
      if (o) { const was = Math.hypot(p[0] - o[1][0], p[1] - o[1][1]); if (was > 10) return void zoomTree(Math.hypot(q[0] - o[1][0], q[1] - o[1][1]) / was, (q[0] + o[1][0]) / 2, (q[1] + o[1][1]) / 2); } drawTree(); });
    c.addEventListener('pointercancel', e => T.delete(e.pointerId));
    c.addEventListener('pointerup', e => { if (!T.delete(e.pointerId) || tree.moved > 8) return; const y = spot(e)[1]; let best = null, bd = 18; for (const [id, v] of tree.spots) if (Math.abs(v - y) < bd) { bd = Math.abs(v - y); best = id; } if (best !== null) { chosen = lit = best; picked = null; drawSpecies(); } });
    c.addEventListener('wheel', e => { const r = spot(e); if (zoomTree(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0025)), r[0], r[1])) e.preventDefault(); }, { passive: false });      // at either end the wheel scrolls the page
    addEventListener('resize', () => { if (w && tab === 'species') drawTree(); });
  }
  function drawSpecies() {
    const f = document.activeElement, focus = f && f.dataset && $('species').contains(f) ? ['id', 'lab', 'close', 'best'].filter(k => f.dataset[k]).map(k => `[data-${k}="${f.dataset[k]}"]`)[0] : null;
    const S = stats(), living = w.species.filter(s => s.n).sort((a, b) => b.n - a.n), gone = w.species.filter(s => !s.n).sort((a, b) => b.gone - a.gone);
    familyTree(); $('list').innerHTML = (living.length ? '<h2>Alive now</h2>' : `<p class="hint">Nobody is alive. ${w.still ? 'Nothing comes back by itself after Kill all. Press Restart ecosystem, or release a creature from the lab.' : 'A new species may arrive, or you can release one from the lab.'}</p>`)
      + living.map(s => `<button class="sp" data-id="${s.id}">${icon(lookOf(s.id))}<b>${esc(s.name)}</b><span>${num(s.n)}</span><i>${Eco.describe(Array.from(S[s.id].m))}</i></button>`).join('')
      + (gone.length ? `<h2>Died out</h2>` + gone.slice(0, 12).map(s => `<button class="sp gone" data-id="${s.id}"><span></span><b>${esc(s.name)}</b><span>${num((s.gone - s.since) / YEAR, 1)} years</span><i>${Eco.describe(Array.from(s.genes))}, at most ${num(s.peak)}</i></button>`).join('') : '');
    const box = $('detail');
    let html = '';
    const i = picked !== null ? find(picked) : -1;
    if (picked !== null && i < 0) { picked = null; say('That animal has died.'); }
    if (i >= 0) {
      const a = w.a, fat = a.m[i] / a.lean[i];
      html += `<div class="card"><h2>One animal</h2><p>${esc(w.species[a.sp[i]].name)}, ${num(a.age[i] / YEAR, 1)} years old, ${kg(a.m[i])} kg of ${kg(a.adult[i])} kg full grown. It is ${fat > 1.2 ? 'fat' : fat > 0.95 ? 'well fed' : fat > 0.75 ? 'thin' : 'starving'}, has ${a.kids[i]} young${a.kills[i] ? ' and has made ' + a.kills[i] + ' kills' : ''}${w.ways && a.hurt[i] > 0.05 ? a.hurt[i] > 0.5 ? '. It is badly wounded' : '. It is wounded' : ''}. Generation ${a.gen[i]}.</p><p>In its life it took in ${num(a.got[i])} MJ, used ${num(a.spent[i])} MJ and gave ${num(a.given[i])} MJ to its young. The other ${num(a.m[i] * Eco.E_WET)} MJ is its body.</p>${w.thirst ? `<p>${(d => d < 0.1 ? 'It has had enough to drink.' : d < 0.4 ? 'It is a little thirsty.' : d < 0.75 ? 'It is thirsty.' : 'It is close to dying of thirst.')(a.dry[i] / w.bears(i))}</p>` : ''}${w.ways ? livingOf(i) : ''}${diary(a.id[i], false)}</div>`;
    }
    if (chosen !== null && w.species[chosen]) {
      const s = w.species[chosen], q = S[chosen];
      html += `<div class="card"><h2>${icon(lookOf(chosen), 24)}${esc(s.name)}</h2><p>${s.n ? num(s.n) + ' alive' : 'Died out'}. Arrived in ${when(s.since)}. ${num(s.deaths.hunger)} starved, ${num(s.deaths.eaten)} were eaten, ${num(s.deaths.age)} died of old age.${(t => t.length ? ' Weather and disasters: ' + t.map(([q, n]) => `${HURT[q]} ${num(s.deaths[q])}`).join(', ') + '.' : '')(Object.entries(HURT).filter(([q]) => s.deaths[q]))}</p>
        ${care(Array.from(q.m))}
        ${s.real ? `<p>The first ones were set to be like a real ${esc(s.real.toLowerCase())}. They evolve like the rest. If they change too much to breed with the first ones, they get a new name.</p>` : s.was ? `<p>These come from ${esc(s.was.toLowerCase())} that changed too much to breed with the first ones.</p>` : ''}
        <p>Hostility to people: ${num(100 * w.hostility(chosen))}%.${w.people.mauled && w.people.mauled[chosen] ? ` It has killed ${num(w.people.mauled[chosen])} ${w.people.mauled[chosen] === 1 ? 'person' : 'people'}.` : ''} You can change it in the lab: copy it there, move the slider and let some go. Then all of its kind get the new value.</p>
        ${changed(s, q)}
        <h3>Genes then and now</h3>${genesHere().map((g, k) => { const wide = Math.min(q.m[k], s.genes[k]) < 0 || Math.max(q.m[k], s.genes[k]) > 1, [lo, hi] = wide ? g.reach : [0, 1], at = v => 100 * Math.max(0, Math.min(1, (v - lo) / (hi - lo))); return `<div class="g"><span>${g.name}</span><div class="t"><div class="r" style="left:${at(q.m[k] - q.v[k])}%;width:${at(q.m[k] + q.v[k]) - at(q.m[k] - q.v[k])}%"></div><div class="n" style="left:${at(q.m[k])}%"></div><div class="f" style="left:${at(s.genes[k])}%"></div></div><output>${trait(k, q.m[k])}</output></div>`; }).join('')}
        <p>White outline: the founders. Blue: the average now, and the spread around it.</p>
        <h3>Share still alive at each age</h3><div class="chart" style="height:130px"><canvas id="c-life"></canvas></div>
        <div class="row" style="margin-top:8px"><button class="btn" data-lab="${s.id}">Copy to the lab</button>${s.n ? `<button class="btn" data-devolve="${s.id}">Back to the founders’ genes</button><button class="btn" data-wipe="${s.id}">Kill this species</button>` : ''}<button class="btn" data-close="1">Close</button></div></div>`;
    }
    const tip = tips.get('c-life'); box.innerHTML = html;
    if (focus) { const n = $('species').querySelector(focus); if (n) n.focus({ preventScroll: true }); }
    if ($('c-life')) { hover($('c-life'), tip); drawLife(w.species[chosen]); }
  }
  $('species').addEventListener('click', e => {
    if (e.target.closest('#treebox')) return;        // the tree has buttons of its own
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.lab) { lab = Array.from(w.species[b.dataset.lab].genes); anger = w.hostility(+b.dataset.lab);        // as it arrived, so that the copy has the same icon
      syncLab(); typed = false; $('labname').value = w.species[b.dataset.lab].name; setLab('animals'); go('lab'); }
    else if (b.dataset.devolve) { const n = w.devolve(+b.dataset.devolve); say(num(n) + ' animals have the genes of their founders again'); drawSpecies(); }
    else if (b.dataset.wipe) { const id = +b.dataset.wipe; let n = 0; for (let i = 0; i < w.n; i++) if (w.a.sp[i] === id) { w.kill(i, 'you'); n++; } w.bury(); w.species[id].out = 1; say(num(n) + ' died. Their bodies are now remains.'); drawSpecies(); }
    else if (b.dataset.best && w.species[chosen]) { const s = w.species[chosen], c = Eco.bestClimate(Array.from(s.n ? stats()[chosen].m : s.genes)); setClimate({ temp: c.temp, swing: 0, rain: c.rain, cloud: c.cloud }); say('The weather now suits ' + s.name); drawSpecies(); }
    else if (b.dataset.close) { chosen = lit = null; drawSpecies(); }
    else if (w.species[b.dataset.id]) { chosen = lit = +b.dataset.id; if (picked !== null) { const i = find(picked); if (i < 0 || w.a.sp[i] !== chosen) picked = null; } drawSpecies(); $('detail').scrollIntoView({ block: 'start' }); }
  });

  $('key').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (d.plant) return choosePlant(+d.plant);
    if (d.show) { night = false; show = $('show').value = d.show; paint(); }
    else if (d.atlas) { page('about'); $('atlas').querySelector('details').open = true; $('atlas').scrollIntoView({ block: 'start' }); return; }
    else if (d.all) allKinds = !allKinds;
    else if (d.kind && w.species[d.kind]) { const id = +d.kind; if (lit === id) lit = null; else { lit = chosen = id; picked = null; if (wide.matches) open('species'); } }
    drawKey();
  });

  // ---- Charts
  const tips = new Map();
  function hover(c, keep) {
    if (keep) tips.set(c.id, keep);
    c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect(); tips.set(c.id, [e.clientX - r.left, e.clientY - r.top]); redraw(c.id); });
    c.addEventListener('pointerleave', () => { tips.delete(c.id); redraw(c.id); });
  }
  const redraw = id => id === 'c-split' ? drawGroupLine() : id === 'c-life' ? w.species[chosen] && drawLife(w.species[chosen]) : drawCharts();
  function setup(id) {
    const c = $(id), r = Math.min(2, devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight, g = c.getContext('2d');
    if (c.width !== Math.round(W * r) || c.height !== Math.round(H * r)) { c.width = Math.round(W * r); c.height = Math.round(H * r); }
    g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H); g.font = '12px "Segoe UI",system-ui,sans-serif'; g.lineJoin = 'round';
    const box = { g, W, H, l: 40, r: 6, t: 8, b: 20 }; box.w = W - box.l - box.r; box.h = H - box.t - box.b; return box;
  }
  function axes(b, top, fmt, x0, x1) {
    const { g } = b; g.strokeStyle = '#36405c'; g.fillStyle = '#a4afc8'; g.lineWidth = 1; g.textBaseline = 'middle'; g.textAlign = 'right';
    for (const f of [0, 0.5, 1]) { const y = Math.round(b.t + b.h * (1 - f)) + 0.5; g.globalAlpha = f ? 0.6 : 1; g.beginPath(); g.moveTo(b.l, y); g.lineTo(b.W - b.r, y); g.stroke(); g.globalAlpha = 1; g.fillText(fmt(top * f), b.l - 6, y); }
    g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillText(x0, b.l, b.H - 4); g.textAlign = 'right'; g.fillText(x1, b.W - b.r, b.H - 4);
  }
  function tooltip(id, html, x) {
    const p = $(id).parentNode; let t = p.querySelector('.tip'); if (!html) { if (t) t.remove(); return; }
    if (!t) { t = document.createElement('div'); t.className = 'tip'; p.append(t); }
    t.innerHTML = html; t.style.top = '4px'; t.style.left = Math.max(0, Math.min(p.clientWidth - t.offsetWidth, x < p.clientWidth / 2 ? x + 12 : x - 12 - t.offsetWidth)) + 'px';
  }
  const nice = v => { const p = Math.pow(10, Math.floor(Math.log10(Math.max(1, v)))); for (const k of [1, 2, 4, 6, 8, 10]) if (k * p >= v) return k * p; return 10 * p; };
  const dot = c => `<em style="background:${c};display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:6px"></em>`;
  function drawCharts() {
    if (hist.length < 2) return;
    const d0 = hist[0].day, d1 = hist[hist.length - 1].day, year = d => 'Year ' + (d1 - d0 < 3 * YEAR ? num(d / YEAR + 1, 1) : Math.floor(d / YEAR) + 1);
    const xOf = (b, d) => b.l + b.w * (d - d0) / (d1 - d0), pick = (id, b) => { const t = tips.get(id); if (!t) return -1; const d = d0 + (t[0] - b.l) / b.w * (d1 - d0); let k = 0; hist.forEach((h, i) => { if (Math.abs(h.day - d) < Math.abs(hist[k].day - d)) k = i; }); return k; };
    const cross = (b, k) => { const x = xOf(b, hist[k].day); b.g.strokeStyle = '#ebeef7'; b.g.globalAlpha = 0.5; b.g.lineWidth = 1; b.g.beginPath(); b.g.moveTo(x, b.t); b.g.lineTo(x, b.t + b.h); b.g.stroke(); b.g.globalAlpha = 1; return x; };

    { // Populations
      const b = setup('c-pop'), g = b.g; let top = 1; for (const h of hist) for (const id in h.n) top = Math.max(top, h.n[id]); top = nice(top);
      axes(b, top, v => num(v), year(d0), year(d1));
      for (const s of w.species) {
        g.strokeStyle = colourOf(s.id); g.setLineDash(DASH[lookOf(s.id).mark]); g.globalAlpha = lit === null || lit === s.id ? 1 : 0.25; g.lineWidth = lit === s.id ? 3 : 2; g.beginPath(); let on = false;
        for (const h of hist) { const n = h.n[s.id]; if (n === undefined) { if (on && h.day > s.since) { g.lineTo(xOf(b, h.day), b.t + b.h); on = false; } continue; } const x = xOf(b, h.day), y = b.t + b.h * (1 - n / top); if (on) g.lineTo(x, y); else g.moveTo(x, y); on = true; }
        g.stroke();
      }
      g.setLineDash([]); g.globalAlpha = 1;
      const k = pick('c-pop', b);
      if (k >= 0) { const h = hist[k], x = cross(b, k); tooltip('c-pop', year(h.day) + Object.entries(h.n).sort((p, q) => q[1] - p[1]).slice(0, 6).map(([id, n]) => '<br>' + icon(lookOf(+id), 14) + esc(w.species[id].name) + ' ' + num(n)).join(''), x); } else tooltip('c-pop');
      $('l-pop').innerHTML = w.species.filter(s => s.n).sort((p, q) => q.n - p.n).slice(0, 8).map(s => `<span>${icon(lookOf(s.id), 16)}${esc(s.name)}</span>`).join('');
    }
    { // Matter, as shares
      const b = setup('c-pool'), g = b.g, tot = h => POOLS.reduce((t, [k]) => t + h.p[k], 0); axes(b, 100, v => num(v) + '%', year(d0), year(d1));
      const base = new Float64Array(hist.length);
      for (const [key, , c] of POOLS) {
        g.fillStyle = c; g.beginPath(); hist.forEach((h, i) => g[i ? 'lineTo' : 'moveTo'](xOf(b, h.day), b.t + b.h * (1 - base[i])));
        for (let i = hist.length - 1; i >= 0; i--) { base[i] += hist[i].p[key] / tot(hist[i]); g.lineTo(xOf(b, hist[i].day), b.t + b.h * (1 - base[i])); }
        g.closePath(); g.fill();
        g.strokeStyle = '#0b0e18'; g.lineWidth = 1.5; g.beginPath(); hist.forEach((h, i) => g[i ? 'lineTo' : 'moveTo'](xOf(b, h.day), b.t + b.h * (1 - base[i]))); g.stroke();
      }
      const k = pick('c-pool', b);
      if (k >= 0) { const h = hist[k], x = cross(b, k); tooltip('c-pool', year(h.day) + POOLS.slice().reverse().map(([key, name, c]) => '<br>' + dot(c) + name + ' ' + num(100 * h.p[key] / tot(h), 1) + '%').join(''), x); } else tooltip('c-pool');
      const h = hist[hist.length - 1]; $('l-pool').innerHTML = POOLS.map(([key, name, c]) => `<span><em style="background:${c}"></em>${name} ${num(100 * h.p[key] / tot(h), 1)}%</span>`).join('');
    }
    { // The space of life
      const b = setup('c-space'), g = b.g, i = +$('ax').value, j = +$('ay').value; b.l = 10; b.w = b.W - 16;
      const ends = k => { let lo = 0, hi = 1; for (let n = 0; n < w.n; n++) { const v = geneAt(n, k); if (v < lo) lo = v; if (v > hi) hi = v; } return [lo, hi]; }, [i0, i1] = ends(i), [j0, j1] = ends(j), ax = n => (geneAt(n, i) - i0) / (i1 - i0), ay = n => (geneAt(n, j) - j0) / (j1 - j0);
      g.strokeStyle = '#36405c'; g.lineWidth = 1; g.strokeRect(b.l + 0.5, b.t + 0.5, b.w - 1, b.h - 1);
      for (let n = 0; n < w.n; n++) { g.fillStyle = colourOf(w.a.sp[n]); g.globalAlpha = 0.75; g.beginPath(); g.arc(b.l + b.w * ax(n), b.t + b.h * (1 - ay(n)), 2.5, 0, 6.2832); g.fill(); } g.globalAlpha = 1;
      g.fillStyle = '#a4afc8'; g.textAlign = 'left'; g.fillText(trait(i, i0), b.l, b.H - 4); g.textAlign = 'center'; g.fillText(GENES[i].name + ' →', b.l + b.w / 2, b.H - 4); g.textAlign = 'right'; g.fillText(trait(i, i1), b.W - b.r, b.H - 4);
      g.textAlign = 'left'; g.fillText('↑ ' + GENES[j].name + ': ' + trait(j, j1), b.l + 6, b.t + 15); g.fillText(trait(j, j0), b.l + 6, b.t + b.h - 7);
      const t = tips.get('c-space');
      if (t) { let best = -1, bd = 200; for (let n = 0; n < w.n; n++) { const d = (b.l + b.w * ax(n) - t[0]) ** 2 + (b.t + b.h * (1 - ay(n)) - t[1]) ** 2; if (d < bd) { bd = d; best = n; } } tooltip('c-space', best < 0 ? '' : icon(lookOf(w.a.sp[best]), 14) + esc(w.species[w.a.sp[best]].name) + `<br>${GENES[i].name}: ${trait(i, geneAt(best, i))}<br>${GENES[j].name}: ${trait(j, geneAt(best, j))}`, t[0]); } else tooltip('c-space');
    }
  }
  function drawLife(s) {
    const b = setup('c-life'), l = Eco.survival(s), g = b.g; let end = l.length - 1; while (end > 2 && l[end - 1] < 0.002) end--;
    const span = end * s.bin / YEAR; axes(b, 100, v => num(v) + '%', 'Birth', num(span, 1) + ' years');
    g.strokeStyle = '#5fa5ff'; g.lineWidth = 2; g.beginPath(); for (let i = 0; i <= end; i++) g[i ? 'lineTo' : 'moveTo'](b.l + b.w * i / end, b.t + b.h * (1 - l[i])); g.stroke();
    const t = tips.get('c-life'); if (t && t[0] >= b.l) { const i = Math.max(0, Math.min(end, Math.round((t[0] - b.l) / b.w * end))), x = b.l + b.w * i / end; g.fillStyle = '#5fa5ff'; g.beginPath(); g.arc(x, b.t + b.h * (1 - l[i]), 4, 0, 6.2832); g.fill(); tooltip('c-life', `${num(i * s.bin / YEAR, 1)} years: ${num(100 * l[i], 1)}% alive`, x); } else tooltip('c-life');
  }

  // ---- The lab
  const FIRST6 = [0, 3, 1, 4, 16, 13], GROUPS = [['Body', [14, 11]], ['Food and travel', [15, 19]], ['Senses and brain', [2, 6, 22]], ['Weather', [9, 21]], ['Life and young', [8, 12, 5, 17, 10, 18]], ['Looks', [7, 20]]];
  const WHY = { 8: 'A longer life costs more energy each day.', 9: 'A wide range costs more energy each day.', 14: 'Armor stops hunters, but it is slow and costs energy.', 11: 'Fat animals last longer without food, but must eat more before they can have young.', 13: 'Herds stay close, which makes partners easy to find and food run out sooner. Hunters with this gene live in packs, take bigger prey together and share it.', 18: 'Mothers feed their young with milk and fight for them. More care lasts longer and costs the mother energy.', 19: 'When it gets thin, it travels to the part of the map with the most food for each mouth.', 20: 'An animal that matches the ground is harder to find and to catch. White fits snow, pale fits sand, dark fits forest.', 21: 'It sleeps through the cold if it is fat enough, and uses up to 75% less energy. Being able to costs a little all year.', 22: 'A larger brain costs energy every day. Its links decide when to run, stay or keep together, and they evolve.' };
  // The bright part of a slider is the range of wild creatures here. Past it only the lab can go.
  const zone = ([lo, hi]) => `--a:${(-100 * lo / (hi - lo)).toFixed(1)}%;--b:${(100 * (1 - lo) / (hi - lo)).toFixed(1)}%`;
  const geneRow = k => `<div class="sl"><label for="g${k}">${GENES[k].name}</label><input type="range" id="g${k}" min="${GENES[k].reach[0]}" max="${GENES[k].reach[1]}" step="0.01" style="${zone(GENES[k].reach)}"><output id="o${k}"></output></div>${WHY[k] ? `<p class="hint why">${WHY[k]}</p>` : ''}`;
  $('genes').innerHTML = FIRST6.map(geneRow).join('') + GROUPS.map(([t, ks]) => `<details class="fold"><summary>${t}<small>${ks.map(k => GENES[k].name.toLowerCase()).join(', ')}</small></summary>` + ks.map(geneRow).join('') + '</details>').join('');
  $('labfrom').innerHTML = '<option value="" hidden>Your own mix</option><option value="plain">A plain creature</option>' + EcoAnimals.GROUPS.map(q => `<optgroup label="${q}">${EcoAnimals.LIST.filter(x => x.group === q).map(x => `<option>${x.name}</option>`).join('')}</optgroup>`).join('');
  $('labfrom').onchange = e => { const v = e.target.value; if (!v) return; anger = null; lab = v === 'plain' ? Eco.PLAIN.concat(Eco.WAY0) : EcoAnimals.LIST.find(x => x.name === v).genes.slice(); typed = false; rename(); syncLab(); };
  GENES.forEach((g, k) => { $('g' + k).oninput = e => { lab[k] = +e.target.value; rename(); syncLab(); }; });
  // Real animals: each button loads the genes of one.
  const ZOO = EcoAnimals; $('zoolist').innerHTML = ZOO.GROUPS.map((q, k) => `<details class="fold" name="zoo"${k ? '' : ' open'}><summary>${q}</summary><div class="chips">${ZOO.LIST.filter(a => a.group === q).map(a => `<button class="chip beast" data-beast="${a.name}" aria-pressed="false">${icon(lookFor(a.genes), 20)}${a.name}</button>`).join('')}</div></details>`).join('');
  $('zoolist').onclick = e => { const b = e.target.closest('[data-beast]'); if (!b) return; if (placing && b.getAttribute('aria-pressed') === 'true') return setPlacing(false); lab = ZOO.LIST.find(a => a.name === b.dataset.beast).genes.slice(); anger = null; typed = false; rename(); syncLab(); setPlacing(true); };
  // The name follows the genes, unless you typed one. Clear the box to get a made-up name again.
  // How hostile the animal in the lab is: your own choice, or null for what this kind normally is.
  let anger = null; const usual = () => { const a = ZOO.same(lab); return a ? a.hostile : EcoPeople.temper(lab); }, hostileNow = () => anger === null ? usual() : anger;
  $('hostile').oninput = e => { anger = +e.target.value / 100; syncHostile(); };
  function syncHostile() { const h = hostileNow(); $('hostile').value = Math.round(100 * h); $('hostileout').textContent = h ? num(100 * h) + '%' : 'never'; $('hostilesays').textContent = !h ? 'It never attacks people.' : (h < 0.15 ? 'It hardly ever attacks people.' : h < 0.35 ? 'It sometimes attacks people.' : h < 0.7 ? 'It attacks when you put it down close to people.' : 'It attacks people on sight.') + (anger !== null ? ` Normal for it is ${num(100 * usual())}%.` : '') + ' Made up.'; }
  let typed = false; const rename = () => { if (!typed) { const a = EcoAnimals.same(lab); $('labname').value = a ? a.name : w.newName(lab); } };
  $('labname').oninput = () => { typed = !!$('labname').value.trim(); drawBar(); }; $('labname').onblur = () => { rename(); drawBar(); };
  function syncZoo() {
    const a = ZOO.same(lab), out = GENES.map((g, k) => k).filter(k => lab[k] < 0 || lab[k] > 1), info = $('zooinfo'), far = $('beyond');
    for (const b of $('zoolist').querySelectorAll('[data-beast]')) b.setAttribute('aria-pressed', String(!!a && b.dataset.beast === a.name));
    info.hidden = !a; $('zooput').hidden = !a; $('zoohint').hidden = !!a; if (a) info.textContent = `${a.name}: ${kg(a.kg)} kg, ${num(a.litter, a.litter % 1 ? 1 : 0)} young at a time, a litter every ${num(a.gap)} days${a.life ? `, at most ${num(a.life, a.life % 1 ? 1 : 0)} years` : ''}. From: ${a.from}.${a.chosen ? ` No number found, so chosen: ${a.chosen.replace('gap', 'days between litters')}.` : ''} The other traits are chosen from how they live.`;
    far.hidden = !out.length; if (out.length) far.textContent = `Beyond wild creatures here: ${out.map(k => `${GENES[k].name.toLowerCase()} ${trait(k, lab[k])}`).join(', ')}. The same formulas set the price${lab[0] > 0.965 ? ', but walking costs were measured only on animals up to 260 kg' : ''}. After a jump of 2 years or more, their numbers are less certain.`;
    out.length !== undefined && GENES.forEach((g, k) => $('o' + k).classList.toggle('far', lab[k] < 0 || lab[k] > 1));
  }
  function syncLab() { syncZoo(); syncHostile(); $('labicon').innerHTML = icon(lookFor(lab), 30); lab.forEach((v, k) => { $('g' + k).value = v; $('o' + k).textContent = trait(k, v); }); $('labwhat').textContent = Eco.describe(lab) + '.'; const same = EcoAnimals.same(lab); $('labfrom').value = same ? same.name : lab.every((v, k) => v === (k < NG ? Eco.PLAIN[k] : Eco.WAY0[k - NG])) ? 'plain' : ''; drawBudget(); drawBar(); }
  function drawBudget() {
    const T = w.T, b = Eco.budget(lab, T), rows = [['Resting', b.rest], ['Heat or cold', b.cold], ['Walking', b.walk], ['Seeing', b.see]], foods = [['plants', b.plants, b.uptake[0], 'dry '], ['meat', b.meat, b.uptake[1], ''], ['carrion', b.dead, b.uptake[2], '']].filter(f => f[2] > 0.08).sort((p, q) => q[2] - p[2]);
    const can = b.total <= b.limit && foods.length, near = Math.abs(T - GENES[4].to(lab[4])) <= GENES[9].to(lab[9]); $('labcan').className = can ? '' : 'no'; $('labcan').textContent = !foods.length ? 'It cannot live: its gut is bad at every food.' : !can ? `It cannot live at today's ${num(T)} °C: it would need more food than it can take in.` : near ? `Today's ${num(T)} °C suits it. Whether it lives depends on food, water and hunters.` : `Today's ${num(T)} °C is hard on it, but it can eat enough to stand it.`;
    $('budget').innerHTML = '<p class="hint">Speed is compared with a typical mammal of its size, and size at birth with an adult. The marker gene only sets the coat.</p>' + rows.map(([n, v]) => `<div class="g"><span>${n}</span><div class="t"><div class="v" style="width:${100 * v / b.total}%"></div></div><output>${num(v, 2)} MJ</output></div>`).join('')
      + `<p>A grown one uses ${num(b.total, 1)} MJ a day at today's ${num(T)} °C.${b.total > b.limit ? ' That is more than it can take in, so it cannot live in this weather.' : ''} ${foods.length ? 'Each day that takes ' + foods.map(f => `${num(f[1], f[1] < 10 ? 2 : 0)} kg of ${f[3]}${f[0]}`).join(', or ') + '.' : 'Its gut is bad at every food.'}</p><p>It can have ${b.litter === 1 ? 'one young' : 'up to ' + b.litter + ' young'} of ${num(b.baby, 1)} kg about every ${num(b.brood)} days, walks about ${num(b.day, 1)} km a day and can live ${num(b.life)} years at most.</p>`;
  }
  const roll = () => { anger = null; lab = GENES.map((g, k) => k === 21 ? Math.random() ** 3 : Math.random()); typed = false; rename(); syncLab(); };
  $('roll').onclick = roll;
  const count = () => Math.max(2, Math.round(w.groupSize(lab) * group));
  function release(x, y) {
    const same = w.species.find(s => Array.from(s.genes).every((v, k) => v === lab[k])), before = w.n;       // the same genes are the same creature
    let name = $('labname').value.trim() || Eco.nameSpecies(lab); const base = name; for (let k = 2; w.species.some(s => s.name === name); k++) name = base + ' ' + k;      // another creature with this name gets a number
    w.squeeze = true; const real = typed ? null : ZOO.same(lab), s = real ? ZOO.release(w, real, count(), x, y) : w.release(lab, count(), x, y, name); w.squeeze = false; if (!same || anger !== null) s.hostile = hostileNow(); setPlacing(false);
    keep(); chosen = s.id; say(w.n > before ? 'Released ' + (w.n - before) + (same ? ' more ' : ' ') + s.name : 'The world is full'); refresh();
  }
  // ---- People from the lab
  const { TRAITS } = EcoPeople, ordinary = () => Object.fromEntries(TRAITS.map(t => [t.key, t.plain === undefined ? 1 : t.plain]));
  let folk = ordinary(), kind = 'animals';
  const folkSays = { size: v => num(EcoPeople.GROWN * v) + ' kg', speed: v => num(v, 1) + '×', life: v => num(v, 1) + '×', kids: v => num(v, 1) + '×', cold: v => (v >= 0.5 ? '+' : '') + num(v) + ' °C', hunt: v => num(v, 1) + '×' };
  const FOLKWHY = { size: 'Bigger people eat more, and animals attack them less.', speed: 'Fast people gather further away and hunt better. Walking further costs energy.', life: 'A longer life costs more energy each day. It moves old age, not illness or the years for having children.', cold: 'How much more heat and cold they stand. It costs a little energy each day.', hunt: 'It has no price. How good someone is with a spear has no law here.' };
  $('traits').innerHTML = TRAITS.map(t => `<div class="sl"><label for="t-${t.key}x">${t.name}</label><input type="range" id="t-${t.key}x" min="${t.lo}" max="${t.hi}" step="${t.step}"><output id="o-${t.key}x"></output></div>${FOLKWHY[t.key] ? `<p class="hint why">${FOLKWHY[t.key]}</p>` : ''}`).join('');
  function syncFolk() {
    for (const t of TRAITS) { $('t-' + t.key + 'x').value = folk[t.key]; $('o-' + t.key + 'x').textContent = folkSays[t.key](folk[t.key]); }
    for (const b of $('folkkinds').children) b.setAttribute('aria-pressed', String(b.dataset.kind === folk.kind)); $('folkinfo').textContent = folk.kind ? KIND[folk.kind].does : 'Pick one, or move the sliders.';
    const m = EcoPeople.GROWN * folk.size, now = EcoPeople.spends({ m, tr: folk }, 1, 24, 22), was = EcoPeople.spends({ m: EcoPeople.GROWN, tr: null }, 1, 24, 22);
    drawBar(); $('folkcost').innerHTML = `<p>A grown one uses ${num(now, 1)} MJ a day in mild weather, against ${num(was, 1)} MJ for an ordinary person, so the land feeds about ${num(100 * was / now)}% as many.</p><p>Children land halfway between their two parents. People who join a camp are like the camp.</p>`;
  }
  for (const t of TRAITS) $('t-' + t.key + 'x').oninput = e => { folk[t.key] = +e.target.value; delete folk.kind; syncFolk(); };
  function setLab(k, calm) { kind = k; if (!calm) labWas = k; if (placing && !calm) setPlacing(false); for (const q of ['animals', 'people', 'plants']) $('lab' + q).hidden = $('put-' + q).hidden = q !== k; drawBar(); drawKept(); }
  // The bar at the bottom of the Lab: what you are making, and the buttons that put it on the map.
  function drawBar() {
    storeSoon(); if (tab !== 'lab') return; $('barname').textContent = kind === 'animals' ? $('labname').value || 'New species' : kind === 'people' ? `${folk.kind || 'People'}` : green.name;
    $('baricon').innerHTML = kind === 'animals' ? icon(lookFor(lab), 26) : kind === 'people' ? ICON3.svg(folk.kind ? clothes(KIND[folk.kind].level, KIND[folk.kind].color) : ART.PEOPLE[0], 28) : plantIcon(Object.assign({ layer: green.layer, look: green.look }, green.traits), 28);
  }
  // ---- Plants from the lab
  const PL = EcoPlants, green = { traits: { ...PL.PLAIN }, layer: 1, name: 'My plant', look: null, says: '' };
  const FIRST = ['Silver', 'Creeping', 'Sun', 'Moon', 'Giant', 'Spotted', 'Honey', 'Frost', 'Ember', 'Velvet', 'Stubborn', 'Whispering'], LAST = [['moss', 'fern', 'clover', 'sedge', 'daisy'], ['thornbush', 'bramble', 'heather', 'bellflower', 'broom'], ['tree', 'willow', 'spire', 'crown', 'cedar']], anyOf = L => L[(Math.random() * L.length) | 0];
  $('plantkinds').innerHTML = $('realplants').innerHTML = PL.REAL.map((r, k) => `<button class="chip beast" data-real="${k}">${plantIcon(Object.assign({ layer: r.layer, look: r.look }, r.traits), 24)}${r.name}</button>`).join('');
  $('plantlayer').innerHTML = PL.LAYERS.map((t, k) => `<button data-layer="${k}">${t}</button>`).join('');
  const plantRowOf = k => { const t = PL.TRAITS.find(q => q.key === k); return `<div class="sl"><label for="p-${t.key}">${t.name}</label><input type="range" id="p-${t.key}" min="${t.lo}" max="${t.hi}" step="${t.step}"><output></output></div><p class="hint why">${t.does}</p>`; };
  $('planttraits').innerHTML = ['pace', 'best', 'spread', 'food'].map(plantRowOf).join('') + [['Weather and water', ['half', 'hardy', 'wetfeet']], ['Defense and fruit', ['thorns', 'poison', 'berries']], ['Soil and fire', ['fix', 'burn']], ['Hunting, made up', ['lure', 'trap']]].map(([t, ks]) => `<details class="fold"><summary>${t}<small>${ks.map(k => PL.TRAITS.find(q => q.key === k).name.toLowerCase()).join(', ')}</small></summary>${ks.map(plantRowOf).join('')}</details>`).join('');
  function loadPlant(t, name, layer, look, says) { green.traits = Object.fromEntries(PL.TRAITS.map(q => [q.key, t[q.key]])); green.name = name; green.layer = layer; green.look = look; green.says = says; syncPlant(); }
  function syncPlant() {
    for (const t of PL.TRAITS) { const i = $('p-' + t.key); i.value = green.traits[t.key]; i.nextElementSibling.textContent = sayTrait(t, green.traits[t.key]); } for (const b of $('plantlayer').children) b.setAttribute('aria-pressed', String(+b.dataset.layer === green.layer)); if (document.activeElement !== $('plantname')) $('plantname').value = green.name;
    drawBar(); $('planticon').innerHTML = plantIcon(Object.assign({ layer: green.layer, look: green.look }, green.traits), 40); $('plantinfo').textContent = green.says || 'Pick one, or move the sliders.';
    const T = w.climate.temp, warm = T + w.climate.swing * 0.6, f = (t, wet) => PL.forecast(green.traits, t, wet), word = v => v < 0.35 ? 'far worse than' : v < 0.8 ? 'worse than' : v < 1.25 ? 'about as well as' : v < 2.5 ? 'better than' : 'far better than', wild = ['the wild grass', 'the wild shrubs', 'the wild trees'][green.layer];
    $('plantcost').innerHTML = `<h3>How it would do here</h3><p>In summer, at ${num(warm)} °C with enough water, it grows ${word(f(warm, 1))} ${wild}: ${num(f(warm, 1), 1)}×. On very dry ground it grows ${word(f(warm, 0.15))} them: ${num(f(warm, 0.15), 1)}×. In winter, at ${num(T - w.climate.swing * 0.6)} °C: ${num(f(T - w.climate.swing * 0.6, 1), 1)}×.</p><p class="hint">Every protection costs growth. A plant that grows much worse than the wild ones gets pushed out, unless it kills for its food or animals leave it alone.</p>`;
  }
  const newLook = () => { green.look = null; green.says = ''; if (PL.REAL.some(r => r.name === green.name) || green.name === PL.NAME) green.name = 'My ' + green.name.toLowerCase(); };
  for (const t of PL.TRAITS) $('p-' + t.key).oninput = e => { newLook(); green.traits[t.key] = +e.target.value; syncPlant(); };
  $('plantlayer').onclick = e => { const b = e.target.closest('button'); if (b) { newLook(); green.layer = +b.dataset.layer; syncPlant(); } };
  $('plantname').oninput = e => { green.name = e.target.value.trim() || 'My plant'; drawBar(); };
  $('plantkinds').onclick = e => { const b = e.target.closest('[data-real]'); if (b) { const q = PL.REAL[+b.dataset.real]; loadPlant(q.traits, q.name, q.layer, q.look, q.says); } };
  $('plantroll').onclick = () => { const t = {}; for (const q of PL.TRAITS) { const u = Math.random(), v = q.lo + u * (q.hi - q.lo); t[q.key] = q.key === 'best' || q.key === 'half' || q.key === 'pace' || q.key === 'food' ? v : Math.random() < 0.3 ? v : q.plain; t[q.key] = Math.round(t[q.key] / q.step) * q.step; } const L = (Math.random() * 3) | 0; if (L) t.fix = 0; loadPlant(t, anyOf(FIRST) + ' ' + anyOf(LAST[L]), L, null, ''); };
  $('plantsuit').onclick = () => { newLook(); green.traits.best = Math.max(-5, Math.min(38, Math.round(w.climate.temp + 0.4 * w.climate.swing))); green.traits.half = Math.max(8, Math.min(30, Math.round(w.climate.swing + 5))); green.traits.hardy = w.climate.rain < 1 ? 0.7 : 0; syncPlant(); };
  $('plantput').onclick = () => { if (brush && brush.startsWith('plant:')) return setBrush(null); const id = w.newPlant({ name: green.name, layer: green.layer, look: green.look, says: green.says, traits: { ...green.traits } }); if (id < 0) return say('There are too many kinds of plants here already'); keep(); setBrush('plant:' + id); };
  $('realplants').onclick = e => { const b = e.target.closest('[data-real]'); if (!b) return; const id = w.newPlant(Object.assign({ real: true }, PL.REAL[+b.dataset.real])); if (id >= 0) { setBrush(brush === 'plant:' + id ? null : 'plant:' + id); } };
  $('folkkinds').innerHTML = EcoPeople.KINDS.map(k => `<button class="chip beast" data-kind="${k.name}" aria-pressed="false">${ICON3.svg(clothes(k.level, k.color), 24)}${k.name}</button>`).join('');
  $('folkkinds').onclick = e => { const b = e.target.closest('[data-kind]'); if (!b) return; const k = KIND[b.dataset.kind]; folk = { ...k.tr, kind: k.name }; syncFolk(); };
  $('folkreset').onclick = () => { folk = ordinary(); syncFolk(); };
  $('folkall').onclick = () => { const n = w.people.list.length; if (!n) return say('There are no people to change. Place a camp instead'); w.people.change(folk); say(EcoPeople.isPlain(folk) ? `All ${num(n)} people are ordinary again` : `Changed all ${num(n)} people`); folkWas = ''; refresh(); };
  $('folkplace').onclick = () => setPlacing(!placing);
  let crew = 12; $('crew').oninput = e => { crew = +e.target.value; $('crewout').textContent = crew + ' people'; }; $('crew').max = small ? 350 : 600;
  function releaseFolk(x, y) { setPlacing(false); const room = w.people.cap - w.people.list.length, many = Math.min(room, crew); if (room < 12) return say('There is no room for more people'); const c = w.people.release(folk, x, y, many, folk.kind ? KIND[folk.kind].level : 0); if (!EcoPeople.isPlain(folk)) keep(); w.provokeNear(x, y); say(`A camp of ${c.n} ${folk.kind ? folk.kind.toLowerCase() : 'people'} has started${many < crew ? '. There was no room for more' : ''}`); folkWas = ''; refresh(); }
  syncFolk();
  function setPlacing(on) { if (on && hand) setHand(false); if (on && brush) setBrush(null); placing = on; if (on) cv.scrollIntoView({ block: 'nearest' }); $('place').textContent = on ? 'Cancel' : 'Put on the map'; $('folkplace').textContent = on ? 'Cancel' : 'Put on the map'; cv.style.cursor = on ? 'crosshair' : ''; if (on) { $('hint').textContent = kind === 'people' ? `Tap the map to start a camp of ${crew} people there` : 'Tap the map to release ' + count() + ' animals there'; $('hint').hidden = false; note = 'x'; } else $('hint').hidden = true; }
  $('place').onclick = () => setPlacing(!placing);
  function rules() {
    $('mutout').textContent = +$('mut').value ? num($('mut').value / 12, 1) + '×' : 'none'; $('groupout').textContent = num(group, 1) + '×';
    if (!w.people) return; const P = w.people; P.learn = Math.pow(10, +$('learn').value); P.hunting = +$('hunting').value; P.join = +$('join').value; P.fierce = +$('fierce').value; $('fierceout').textContent = P.fierce ? num(P.fierce, 1) + '×' : 'none'; P.land = $('landshare').value / 100; $('landout').textContent = num(100 * P.land) + '%';
    $('learnout').textContent = num(P.learn, P.learn < 1 ? 1 : 0) + '×' + (P.learn === 1 ? ' (real)' : ''); $('huntout').textContent = P.hunting ? num(P.hunting, 1) + '×' : 'none'; $('joinout').textContent = P.join ? num(P.join, 1) + '×' : 'nobody';
  }
  for (const id of ['learn', 'hunting', 'fierce', 'join', 'landshare']) $(id).oninput = rules;
  $('mut').oninput = e => { w.mutation = e.target.value / 1000; rules(); };
  $('group').oninput = e => { group = +e.target.value; rules(); };
  $('suit').onclick = () => { const p = Eco.suited(w)[0]; lab = p[1].slice(); anger = null; rename(); syncLab(); say('These genes suit the weather now'); };
  $('drop').onclick = () => {        // a hunter is let go near something it can catch, because it sees only a small part of the map
    const m = GENES[0].to(lab[0]), food = lab[3] > 0.3 ? Array.from({ length: w.n }, (_, i) => i).filter(i => w.a.m[i] < 0.7 * m && w.a.m[i] > 0.02 * m) : [], i = food[(Math.random() * food.length) | 0];
    if (i === undefined) release(Math.random() * w.W, Math.random() * w.H); else release(w.a.x[i], w.a.y[i]);
  };

  /* ---- What you made. The browser keeps it, if it lets this page store anything: what is in the Lab now, and up to 12 of each kind that you kept or put on the map. */
  const STORE = 'ecolab'; let kept = [], stores = false, waiting = 0;
  const nowMade = () => kind === 'animals' ? { k: kind, name: $('labname').value.trim() || Eco.nameSpecies(lab), genes: lab.slice(), anger, typed } : kind === 'people' ? { k: kind, name: folk.kind || 'My people', folk: { ...folk } } : { k: kind, name: green.name, plant: { traits: { ...green.traits }, layer: green.layer, look: green.look, says: green.says } };
  const asText = q => JSON.stringify([q.k, q.genes || q.folk || q.plant]);
  function store() { try { localStorage.setItem(STORE, JSON.stringify({ lab, anger, name: typed ? $('labname').value : '', folk, green, labWas, kept })); stores = true; } catch (e) { stores = false; } $('keptsays').textContent = stores ? 'This browser remembers what you make here, also after you reload the page.' : 'This page cannot store anything here, so what you make is gone when you reload it.'; }
  function storeSoon() { if (begun) { clearTimeout(waiting); waiting = setTimeout(store, 400); } }
  function keep(loud) { const q = nowMade(), t = asText(q); kept = kept.filter(o => asText(o) !== t); if (q.k === 'people' && !folk.kind) q.name = 'My people ' + (1 + kept.reduce((m, o) => Math.max(m, +((/^My people (\d+)$/.exec(o.name) || [])[1] || 0)), 0)); kept.unshift(q); let n = 0; kept = kept.filter(o => o.k !== q.k || ++n <= 12); drawKept(); store(); if (loud) say(stores ? `${q.name} is kept` : `${q.name} is kept until you reload the page`); }
  const keptIcon = q => q.k === 'animals' ? icon(lookFor(q.genes), 24) : q.k === 'people' ? ICON3.svg(q.folk.kind && KIND[q.folk.kind] ? clothes(KIND[q.folk.kind].level, KIND[q.folk.kind].color) : ART.PEOPLE[0], 24) : plantIcon(Object.assign({ layer: q.plant.layer, look: q.plant.look }, q.plant.traits), 24);
  function drawKept() { const L = kept.filter(q => q.k === kind); $('labkept').hidden = !L.length; $('keptlist').innerHTML = L.map(q => { const n = kept.indexOf(q); return `<span class="kept"><button class="chip beast" data-kept="${n}">${keptIcon(q)}${esc(q.name)}</button><button class="ib" data-forget="${n}" aria-label="Forget ${esc(q.name)}" title="Forget">×</button></span>`; }).join(''); }
  $('keepit').onclick = () => keep(true);
  $('keptlist').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.forget) { kept.splice(+b.dataset.forget, 1); drawKept(); store(); return; } const q = kept[+b.dataset.kept]; if (!q) return;
    if (q.k === 'animals') { lab = full(q.genes); anger = q.anger; typed = !!q.typed; $('labname').value = q.name; syncLab(); } else if (q.k === 'people') { folk = { ...ordinary(), ...q.folk }; syncFolk(); } else loadPlant({ ...PL.PLAIN, ...q.plant.traits }, q.name, q.plant.layer, q.plant.look, q.plant.says); };
  const full = g => { const v = g.slice(0, NT).map(Number); return v.concat(Eco.PLAIN.concat(Eco.WAY0).slice(v.length)); };
  // Only what looks right is taken from the store: an old or broken entry is left out.
  const sound = q => q && typeof q.name === 'string' && (q.k === 'animals' ? Array.isArray(q.genes) && q.genes.length >= NG && q.genes.every(Number.isFinite) : q.k === 'people' ? q.folk && typeof q.folk === 'object' : q.k === 'plants' && q.plant && q.plant.traits && [0, 1, 2].includes(q.plant.layer));
  function recall(d) { let s = null; try { s = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { /* no storage here */ } if (!s) return; kept = (Array.isArray(s.kept) ? s.kept : []).filter(sound); if (!d) { if (Array.isArray(s.lab) && s.lab.length >= NG && s.lab.every(Number.isFinite)) { lab = full(s.lab); anger = typeof s.anger === 'number' ? s.anger : null; typed = !!s.name; if (s.name) $('labname').value = s.name; } }
    if (s.folk && typeof s.folk === 'object') { folk = { ...ordinary(), ...s.folk }; if (folk.kind && !KIND[folk.kind]) delete folk.kind; } if (s.green && s.green.traits && [0, 1, 2].includes(s.green.layer)) Object.assign(green, s.green, { traits: { ...PL.PLAIN, ...s.green.traits } }); if (['animals', 'people', 'plants'].includes(s.labWas)) labWas = s.labWas; }

  // ---- The test pen, from pen.js. It works in short pieces, so the map goes on.
  let pen = null; const DIED = Object.assign({ hunger: 'hunger', eaten: 'being eaten', age: 'old age', illness: 'illness', fever: 'fever', childbirth: 'giving birth', animals: 'animals' }, HURT);
  function drawPens() { const c = $('pens'), g = c.getContext('2d'), A = Eco.AREA; g.clearRect(0, 0, c.width, c.height); pen.pens.forEach((p, k) => { const v = p.w, X = k * 128; for (let i = 0; i < v.N; i++) { const q = Math.min(1, (v.grass[i] + v.shrub[i] + v.tree[i]) / A * 1.6), wet = v.water[i] > Eco.BUCKET + 20, sn = v.snow[i] > 15; g.fillStyle = wet ? '#2c6fb0' : sn ? '#dfe8f4' : `rgb(${150 - 90 * q | 0},${128 - 8 * q | 0},${88 - 40 * q | 0})`; g.fillRect(X + i % v.W * 2, (i / v.W | 0) * 2, 2, 2); } if (p.T) { const id = p.T.id; for (let i = 0; i < v.n; i++) { const own = pen.job.kind === 'animals' && v.a.sp[i] === id; g.fillStyle = own ? '#ffd23a' : '#f4f6ff'; const r = own ? 4 : 2; g.fillRect(X + v.a.x[i] * 2 - r / 2, v.a.y[i] * 2 - r / 2, r, r); } g.fillStyle = '#ffd23a'; for (const q of v.people.list) g.fillRect(X + q.x * 2 - 2, q.y * 2 - 2, 4, 4); if (pen.job.kind === 'plants') { const at = [v.kindG, v.kindS, v.kindT][pen.job.plant.layer]; for (let i = 0; i < v.N; i++) if (at[i] === id && [v.grass, v.shrub, v.tree][pen.job.plant.layer][i] > 0.02 * A) g.fillRect(X + i % v.W * 2, (i / v.W | 0) * 2, 1, 1); } } }); }
  function penStep() {
    if (!pen) return; const end = pen.step(running ? 9 : 22); drawPens(); if (!end) { $('penout').textContent = `${pen.job.name}: ${num(100 * pen.part)}% of the test year done.`; setTimeout(penStep, 16); return; }
    const r = pen.result(), j = pen.job, N = r.pens.length, unit = j.kind === 'plants' ? ' kg' : '', list = r.pens.map(q => `${num(q.was)} → ${num(q.now)}${unit}`).join(', '), why = r.why.slice(0, 3).map(([k, n]) => `${DIED[k] || k} (${num(n)})`).join(', ');
    const verdict = r.lived === 0 ? 'It does not last a year in this climate.' : r.lived < N ? `It lasted the year in only ${r.lived} of ${N} pens.` : r.grew === N ? 'It does well in this climate.' : r.pens.every(q => q.now >= 0.7 * q.was) ? 'It gets by in this climate.' : 'It lasts, but there are fewer of them.';
    $('penout').innerHTML = `<b>${esc(j.name)}: ${verdict}</b> After a year in ${N} pens: ${list}.${why ? ` Causes of death: ${esc(why)}.` : ''}${r.pens[0].prey.length ? ` A keeper brought them prey: ${esc(r.pens[0].prey.join(' and '))}.` : ''} On the map there are rivals, hunters and disasters too.`; pen = null; $('pentest').textContent = 'Try it in the test pen';
  }
  $('pentest').onclick = () => { if (pen) { pen = null; $('pens').hidden = true; $('penout').textContent = ''; $('pentest').textContent = 'Try it in the test pen'; return; } const q = nowMade(); pen = EcoPen.start({ kind: q.k, name: q.name, climate: { ...w.climate }, matter: w.matter() / (w.N * Eco.AREA), genes: q.genes, folk: q.folk, crew, plant: q.plant && Object.assign({ name: q.name }, q.plant) }); $('pens').hidden = false; $('pentest').textContent = 'Stop the test'; penStep(); };

  // ---- Weather
  function syncWeather() {
    const c = w.climate; $('temp').value = c.temp; $('swing').value = c.swing; $('rain').value = c.rain; $('cloud').value = c.cloud * 100; $('sun').value = c.sun === undefined ? 100 : c.sun * 100; $('wind').value = c.wind === undefined ? 15 : c.wind; $('sunout').textContent = num($('sun').value) + '%'; $('windout').textContent = num($('wind').value) + ' km/h';
    $('tempout').textContent = num(c.temp, c.temp % 1 ? 1 : 0) + ' °C'; $('swingout').textContent = c.swing ? '± ' + num(c.swing, c.swing % 1 ? 1 : 0) + ' °C' : 'none'; $('rainout').textContent = c.rain ? num(c.rain, 1) + ' mm/day' : 'none'; $('cloudout').textContent = num(c.cloud * 100) + '%';
    document.querySelectorAll('#presets button').forEach(b => { const p = CLIMATES[b.textContent]; b.setAttribute('aria-pressed', String(p[0] === c.temp && p[1] === c.swing && p[2] === c.rain && Math.abs(p[3] / 100 - c.cloud) < 1e-9)); });
  }
  const setClimate = o => { w.climate = Object.assign({}, w.climate, o); syncWeather(); };
  $('presets').innerHTML = Object.keys(CLIMATES).map(n => `<button class="chip pic">${ART.glyph(n)}${n}</button>`).join('');
  $('presets').onclick = e => { const b = e.target.closest('button'), p = b && CLIMATES[b.textContent]; if (p) setClimate({ temp: p[0], swing: p[1], rain: p[2], cloud: p[3] / 100 }); };
  $('temp').oninput = e => setClimate({ temp: +e.target.value });
  $('swing').oninput = e => setClimate({ swing: +e.target.value });
  $('rain').oninput = e => setClimate({ rain: +e.target.value, cloud: +e.target.value ? Math.max(0.1, w.climate.cloud) : w.climate.cloud });
  $('cloud').oninput = e => setClimate({ cloud: e.target.value / 100, rain: +e.target.value ? w.climate.rain : 0 });
  $('sun').oninput = e => setClimate({ sun: e.target.value / 100 });
  $('wind').oninput = e => setClimate({ wind: +e.target.value });
  const CALLS = { rain: 'Rain', storm: 'Thunderstorm', snow: 'Snow', blizzard: 'Blizzard', clear: 'Clear sky', heat: 'Heat wave', cold: 'Cold snap', drought: 'Drought' };
  $('lands').insertAdjacentHTML('afterbegin', Object.entries(Eco.LANDS).map(([k, t]) => `<button class="chip" data-brush="${k}">${t}</button>`).join(''));
  $('stuff').innerHTML = '<button data-brush="water">Water</button>' + Object.entries(EcoStuff.KINDS).map(([k, t]) => `<button data-brush="${k}" class="s-${k}">${t[0]}</button>`).join('');
  
  let brush = null;
  function boxes() { $('brushbox').hidden = !brush; $('strongbox').hidden = !EcoStuff.KINDS[brush]; }
  $('brushoff').onclick = () => setBrush(null);
  for (const b of document.querySelectorAll('.brushes button')) { b.classList.add('pic'); b.insertAdjacentHTML('afterbegin', ART.glyph('b-' + b.dataset.brush)); }
  $('calls').innerHTML = Object.entries(CALLS).map(([k, t]) => `<button class="chip pic" data-call="${k}" aria-pressed="false">${ART.glyph(k)}<span>${t}</span></button>`).join('');
  /* Sliders under More. Each has one step more at its left end, which means automatic: then the strength decides. name, from, to, step, what it says, what it means for the world. */
  const POINTS = ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast'], toward = v => 'to ' + POINTS[v], angle = v => v * Math.PI / 4, kmh = v => num(v) + ' km/h';
  const CALLSET = { wind: ['Wind', 0, 300, 5, kmh], temp: ['Warmer or colder', -50, 40, 1, v => (v > 0 ? '+' : '') + num(v) + ' °C'], rain: ['Rain or snow', 0, 400, 5, v => num(v) + ' mm/day'], bolts: ['Lightning', 0, 150, 1, v => num(v) + ' /km²·day'], hail: ['Hailstones', 0, 15, 0.5, v => v ? num(v, 1) + ' cm' : 'none'], go: ['Moves', 0, 20, 1, v => v ? num(v * Eco.CELL) + ' m/day' : 'stays'], dir: ['Moves which way', 0, 7, 1, toward] };
  const HAZSET = { 'fire.wind': ['Wildfire: wind', 0, 120, 5, kmh], 'fire.dir': ['Wildfire: goes', 0, 7, 1, toward], 'flood.deep': ['Flood: depth', 0.5, 10, 0.5, v => num(v, 1) + ' m'], 'tornado.wind': ['Tornado: wind', 110, 450, 10, kmh], 'tornado.dir': ['Tornado: goes', 0, 7, 1, toward], 'quake.M': ['Earthquake', 4, 9.5, 0.1, v => 'magnitude ' + num(v, 1)], 'volcano.dir': ['Ash blows', 0, 7, 1, toward], 'meteor.wide': ['Meteor: width', 0.5, 12, 0.5, v => num(v, 1) + ' m'], 'meteor.fast': ['Meteor: speed', 5, 40, 1, v => num(v) + ' km/s'], 'locusts.dir': ['Locusts: go', 0, 7, 1, toward] };
  const more = (box, set, then) => {
    $(box).innerHTML = Object.entries(set).map(([k, [t, a, b, q]]) => `<div class="sl"><label for="${box}-${k}">${t}</label><input type="range" id="${box}-${k}" data-set="${k}" min="${a - q}" max="${b}" step="${q}" value="${a - q}"><output>auto</output></div>`).join('');
    const show = i => { const [, a, , , f] = set[i.dataset.set]; i.nextElementSibling.textContent = +i.value < a - 1e-9 ? 'auto' : f(+i.value); };
    $(box).oninput = e => { show(e.target); then(); }; return { clear: () => { for (const i of $(box).querySelectorAll('input')) { i.value = i.min; show(i); } then(); }, get: k => { const i = $(box + '-' + k); return +i.value < set[k][1] - 1e-9 ? undefined : +i.value; } };
  };
  const strengthSays = u => u < 0.15 ? 'mild' : u < 0.35 ? 'normal' : u < 0.6 ? 'strong' : u < 0.85 ? 'very strong' : 'deadly';
  const callMore = more('callmore', CALLSET, () => retune()), hazMore = more('hazmore', HAZSET, () => {}); $('callauto').onclick = () => callMore.clear(); $('hazauto').onclick = () => hazMore.clear();
  const everywhere = () => +$('callsize').value >= 100, callRadius = () => +$('callsize').value / 100 * w.H * 0.6;
  // What the sliders say now, for a new weather or for one that is running. With a place it can travel.
  function callOptions(x, y) { const set = {}; for (const k of ['wind', 'temp', 'rain', 'bolts', 'hail']) { const v = callMore.get(k); if (v !== undefined) set[k] = v; } const o = { s: $('callpower').value / 100, set }; if (!everywhere()) { const d = callMore.get('dir'); Object.assign(o, { x, y, R: callRadius(), go: callMore.get('go') || 0, dir: d === undefined ? 0 : angle(d) }); } return o; }
  function retune() { for (const e of w.events) { const o = callOptions(e.x === undefined ? w.W / 2 : e.x, e.y === undefined ? w.H / 2 : e.y); delete e.R; Object.assign(e, o); } painted = -1; }
  function callUp(k, x, y) { w.callWeather(k, +$('calldays').value, callOptions(x === undefined ? Math.random() * w.W : x, y === undefined ? Math.random() * w.H : y)); setAim(null); say(`${CALLS[k]} for ${$('calldays').value} days${everywhere() ? '' : ' here'}`); drawCalled(); if (!running) sync(); }
  $('calls').onclick = e => { const b = e.target.closest('[data-call]'), k = b && b.dataset.call; if (!k) return; const on = w.events.some(v => v.kind === k); if (on) { w.events = w.events.filter(v => v.kind !== k); drawCalled(); if (!running) sync(); } else if (aim === 'w:' + k) setAim(null); else if (!everywhere() && $('callplace').checked) setAim('w:' + k); else callUp(k); };
  $('callpower').oninput = e => { $('callpowerout').textContent = strengthSays(e.target.value / 100); retune(); }; $('callsize').oninput = () => { $('callsizeout').textContent = everywhere() ? 'everywhere' : num(2 * callRadius() * Eco.CELL) + ' m wide'; $('callaim').hidden = everywhere(); retune(); };
  $('calldays').oninput = e => { $('calldaysout').textContent = e.target.value + (e.target.value === '1' ? ' day' : ' days'); };
  function drawCalled() { for (const b of $('calls').children) { const v = w.events.find(v => v.kind === b.dataset.call), t = CALLS[b.dataset.call] + (v ? ` · ${v.days} days left` : ''); b.setAttribute('aria-pressed', String(!!v)); const o = b.lastElementChild; if (o.textContent !== t) o.textContent = t; } }

  // ---- Disasters
  const SAY = { fire: 'Burns dry plants and homes. Wet ground stops it.', flood: 'Deep water covers low ground.', tornado: 'Tears a path and flattens homes.', quake: 'Homes fall and steep hills slide.', volcano: 'Lava, ash and a cooler world for years.', meteor: 'A fireball, a shock wave, a crater and fires.', winter: 'A huge one lands far away and hides the sun.', plague: 'A sickness that spreads.', locusts: 'They eat a path through the plants.' };
  $('hazards').innerHTML = Object.entries(EcoDisasters.KINDS).map(([k, v]) => `<button class="haz" data-haz="${k}"><b>${ART.glyph(k)}${v[0]}</b><i>${SAY[k]}</i></button>`).join('');
  function strike(k, x, y) {
    if (k.startsWith('w:')) return callUp(k.slice(2), x, y);
    const o = { strong: $('force').value / 100, days: +$('hazdays').value }; for (const q in HAZSET) { const [kind, name] = q.split('.'), v = kind === k ? hazMore.get(q) : undefined; if (v !== undefined) o[name] = name === 'dir' ? angle(v) : v; }
    for (let n = +$('howmany').value; n > 0; n--) { const first = n === +$('howmany').value; w.disaster(k, +$('power').value / 100, first ? x : undefined, first ? y : undefined, o); } setAim(null); say(w.news[w.news.length - 1].text, 7); w.bury(); painted = -1; refresh();
  }
  // ---- Brushes: put water and plants on the map by tapping or dragging
  let brushAt = null;
  // ---- The giant hand: drag an animal or a person, or all of its group, to another place
  let shook = -1e9, shookAt = [0, 0], hand = false, held = null, handful = false, landful = false, aimXY = [0, 0];
  /* LAND IN THE HAND. The piece is lifted out as a block of ground with everything that grows on it. */
  function cutOut(H) { const on = new Set(H.land.cells); H.trees = spots.filter(([x, y]) => on.has(w.cellOf(x, y))).map(q => { const i = w.cellOf(q[0], q[1]), A = C5 * C5, can = w.canopy[i]; return can > 0.08 && q[2] < 0.12 + 0.85 * can ? [q[0], q[1], pictureOf(w.sorts[w.kindT[i]], 0, false), 9 + 5 * can, q[2] * 40] : w.shrub[i] / A > 0.09 && q[2] < 0.5 ? [q[0], q[1], pictureOf(w.sorts[w.kindS[i]], 0, false), 1.6, q[2] * 40] : null; }).filter(Boolean).slice(0, 260); V.lift(H.land.cells); }
  // The way round a piece of land, in the open air just over the ground.
  function outline(cells, dx, dy, up, c) { const on = new Set(cells), e = pxl(cells[0] % w.W, (cells[0] / w.W) | 0, 2.6); let n = 0; const y_ = (u, v) => up === null ? V.top(Math.max(0, Math.min(w.W, u)), Math.max(0, Math.min(w.H, v))) + 0.6 : V.ground(u - dx, v - dy) + up + 0.4; for (const i of cells) { const u = i % w.W + dx, v = ((i / w.W) | 0) + dy, x = i % w.W; for (const [out, a, b, p, q] of [[!on.has(i - 1) || !x, 0, 0, 0, 1], [!on.has(i + 1) || x === w.W - 1, 1, 0, 1, 1], [!on.has(i - w.W), 0, 0, 1, 0], [!on.has(i + w.W), 0, 1, 1, 1]]) if (out && n++ < 1500) V.ribbon([[(u + a) * C5, y_(u + a, v + b), (v + b) * C5], [(u + p) * C5, y_(u + p, v + q), (v + q) * C5]], e, c, 0.95); } }
  function drawPiece() { const H = held, [dx, dy] = w.fitPiece(H.land.cells, H.x - H.x0, H.y - H.y0), up = (H.up || 0) + V.ground(Math.max(0, Math.min(w.W, H.x)), Math.max(0, Math.min(w.H, H.y))) - V.ground(H.x0, H.y0); V.carryPiece(dx * C5, up, dy * C5); outline(H.land.cells, dx, dy, null, '#ffe07a'); outline(H.land.cells, 0, 0, null, '#8f98b8'); for (const [x, y, k, size, yaw] of H.trees) V.put('plant:' + plantKey(k), plantGeo(k), (x + dx) * C5, V.ground(x, y) + up, (y + dy) * C5, yaw, size); }
  function drawShake() { const t = (performance.now() - shook) / 1400; if (t > 1 || t < 0 || calm) return; const [x, y] = shookAt, G = V.ground(x, y); for (let j = 0; j < 40; j++) { const a = chance(j) * 6.28, r = 2 + 9 * chance(j + 0.3); V.put('t:leafbit', thing('leafbit'), x * C5 + r * Math.cos(a) + Math.sin(t * 9 + j), G + Math.max(0.1, (10 + 4 * chance(j + 0.6)) * (1 - t * 1.1)), y * C5 + r * Math.sin(a), a + t * 5, Math.max(0.3, pxl(x, y, 3)), { tint: j % 3 ? '#ffffff' : '#ffb060', pitch: t * 6 + j }); } }
  function jolt(x, y) { const r = w.shake && w.shake(x, y); if (!r) return false; painted = -1; coverWas = ''; shook = performance.now(); shookAt = [x, y]; say(`You shook the trees: ${num(r.kg)} kg of leaves and twigs came down${r.fed ? `, and ${r.fed} hungry animal${r.fed > 1 ? 's' : ''} came to eat` : ''}`, 6); refresh(); return true; }
  let held0 = null, hoverAt = null, seen = null, seenAt = 0, tip = null;
  function setHand(on) { if (held && held.w === w && !held.fly) drop(true); hand = on; held = null; hoverAt = seen = null; $('handshake').hidden = true; if (on) { if (brush) setBrush(null); if (placing) setPlacing(false); if (aim) setAim(null); if (marking) setMark(false); cv.scrollIntoView({ block: 'nearest' }); say(wetful ? 'Tap anywhere on the map to put water there' : landful ? 'Drag a piece of land to another place' : w.events.some(e => e.R) ? 'Drag anything, or the round handle of the weather' : 'Drag anything, or tap it and then tap where it should go', 6); } $('handbox').hidden = !on; $('hand').setAttribute('aria-pressed', String(on)); cv.classList.toggle('hand', on); }
  $('handshake').onclick = () => { const H = held; if (!H || H.plants !== 2) return; held = null; $('handshake').hidden = true; if (!jolt(H.x0, H.y0)) say('Nothing came down', 4); };
  const HANDSAYS = $('handsays').textContent; $('hand').onclick = () => { if (!ahead) setHand(!hand); }; $('handoff').onclick = () => setHand(false); $('handsize').onclick = e => { const b = e.target.closest('button'); if (!b) return; handful = b.dataset.g === '1'; landful = b.dataset.g === '2'; wetful = b.dataset.g === '3'; $('handsays').textContent = landful ? 'Drag a lake, a forest, a cave, a beach, a hill or a piece of the sea. It trades places with the land where you let go. Everyone on it comes along. Let go while moving fast to throw it.' : wetful ? 'Tap anywhere to put water there. Drag to make it longer. A hollow is dug, so that it stays. Let go while moving fast to throw some further.' : HANDSAYS; for (const q of $('handsize').children) q.setAttribute('aria-pressed', String(q === b)); setHand(true); };
  /* WHAT IS UNDER THE FINGER. The Hand takes the first of these that is there: weather by its handle, a monster, an animal or person, a home with its town, fire, water, trees, bushes, and else the ground itself. no: why it cannot be taken. */
  // The nearest body to a point of the screen. Bodies in front count first.
  function pick(finger, ok = () => true) { const [X, Y] = aimXY; let best = null, bs = 1e9; for (const [id, q] of spotsOf) { if (typeof id === 'string' && id[0] === 'c' || !ok(id)) continue; const p = V.project(q[0], q[1], q[2]); if (!p[3]) continue; const half = Math.min(60, q[3] * p[3] / 2), d = Math.hypot(p[0] - X, p[1] - Y) - half * 0.75; if (d > (finger ? 16 : 9)) continue; const s = Math.max(0, d) * 40 + p[2]; if (s < bs) { bs = s; best = id; } } return best; }
  const overIt = (q, more = 1) => { if (!q) return false; const p = V.project(q[0], q[1], q[2]); return !!p[3] && Math.hypot(p[0] - aimXY[0], p[1] - aimXY[1]) < Math.max(12, q[3] * p[3] / 2 * more); }, handleAt = new Map();
  function under(x, y, finger) {
    const css = 1 / (V.perMeter(...over(Math.max(0, Math.min(w.W, x)), Math.max(0, Math.min(w.H, y)))) * C5), near = q => q * css, H = (o, name) => Object.assign({ w, x, y, x0: x, y0: y, ids: [], folk: [], n: 1, name }, o);
    for (const e of w.events) if (e.R && overIt(handleAt.get(e), 1.3)) return H({ x0: e.x, y0: e.y, sky: e, at: [e.x, e.y, 17] }, 'the ' + CALLS[e.kind].toLowerCase());
    for (const b of w.beasts) if (overIt(monsterAt.get(b), 0.8)) return H({ x: b.x, y: b.y, x0: b.x, y0: b.y, beast: b, at: [b.x, b.y, 26] }, EcoBeast.NAME);
    if (w.maw && overIt(monsterAt.get('maw'), 0.8)) return H({ maw: true, x: w.maw.x, y: w.maw.y, x0: w.maw.x, y0: w.maw.y, at: [w.maw.x, w.maw.y, 24] }, EcoPlants.NAME);
    const c = w.cellOf(Math.max(0, Math.min(w.W - 0.01, x)), Math.max(0, Math.min(w.H - 0.01, y))), A = Eco.CELL * Eco.CELL, inside = x >= 0 && y >= 0 && x < w.W && y < w.H;
    if (landful) { if (!inside) return null; const q = w.pieceAt(x, y); return pieceOf(q, x, y, landName(q)); }
    const a = w.a, got = pick(finger), who = typeof got === 'string' ? w.people.list.find(p => 'p' + p.id === got) : null, best = typeof got === 'number' ? find(got) : -1; if (typeof got === 'string' && got[0] === 'w') { const q = spotsOf.get(got)[4], s = wildAt.get(q.id); return H({ x: s[0] / C5, y: s[2] / C5, x0: s[0] / C5, y0: s[2] / C5, wild: q, z0: q.z, at: [q.x, q.y, 14] }, 'a ' + w.wildKinds[q.k].name.toLowerCase()); }
    let home = null, hd = 1e9; if (got === null && inside) for (const k of w.people.camps) for (const h of k.houses) { const [u, v] = homeAt(k, h, townSize(k)), e = Math.hypot(u - x, v - y); if (e < Math.max(near(finger ? 18 : 12), 0.9 * townSize(k)) && e < hd) { hd = e; home = k; } }
    if (who && !handful) { const q = shown.get('p' + who.id) || [who.x, who.y]; return H({ x: q[0], y: q[1], x0: q[0], y0: q[1], who, folk: [[who, 0, 0]], at: [q[0], q[1], 14] }, 'one person'); }
    if (who) return town(who.camp);
    if (best >= 0) { const s = a.sp[best], L = [], q = placeOf(best), x = q[0], y = q[1]; for (let i = 0; i < w.n; i++) if (i === best || (handful && !a.dead[i] && a.sp[i] === s && Math.hypot(a.x[i] - a.x[best], a.y[i] - a.y[best]) < 5)) { const [u, v] = placeOf(i); L.push([i, u - x, v - y, a.id[i]]); } return H({ x, y, x0: x, y0: y, ids: L, n: L.length, at: [q[0], q[1], 16] }, L.length === 1 ? w.species[s].name : num(L.length) + ' × ' + w.species[s].name); }
    function town(k) { return H({ camp: k, n: w.people.list.filter(p => p.camp === k).length, at: [k.x, k.y, Math.max(24, w.people.ringOf(k) * townSize(k) / css)] }, 'the camp'); }
    if (home) return town(home); if (!inside) return null;
    let burn = -1, fd = Math.max(1.6, near(14)); w.cellsNear(x | 0, y | 0, Math.min(4, fd), (i, e) => { if (w.burning.has(i) && e < fd) { fd = e; burn = i; } }); if (burn >= 0) return H({ fire: handful ? 5 : 2.5, x0: burn % w.W + 0.5, y0: (burn / w.W | 0) + 0.5, at: [x, y, 16] }, 'fire');
    if (w.water[c] > Eco.BUCKET + 30 && w.ground[c] !== 3) return H({ scoop: true, at: [x, y, 18] }, 'water');
    for (const i of w.springs) if (Math.hypot(i % w.W + 0.5 - x, (i / w.W | 0) + 0.5 - y) < Math.max(1, near(9)) && !(w.water[i] > Eco.BUCKET + 30)) return H({ spring: i, at: [i % w.W + 0.5, (i / w.W | 0) + 0.5, 12] }, 'a spring');
    // Trees and bushes: the thickest spot close to the finger.
    for (const [layer, pool, kind, least] of [[2, w.tree, w.kindT, 0.05], [1, w.shrub, w.kindS, 0.06]]) { let top = least * A, i0 = -1; w.cellsNear(x | 0, y | 0, Math.max(1, Math.min(3, near(9))), (i, e) => { const v = pool[i] * (1 - 0.12 * e); if (v > top && !w.sorts[kind[i]].boss) { top = v; i0 = i; } }); if (i0 >= 0) { const s = w.sorts[kind[i0]], q = s.plain ? layer === 2 ? 'tree' : 'bush' : s.name.toLowerCase(); return H({ plants: layer, sort: s, R: handful ? 5 : 1.5, x0: i0 % w.W + 0.5, y0: (i0 / w.W | 0) + 0.5, at: [i0 % w.W + 0.5, (i0 / w.W | 0) + 0.5, handful ? 5 / css : 15] }, s.plain ? handful ? layer === 2 ? 'a group of trees' : 'a group of bushes' : 'a ' + q : handful ? 'a group of ' + q : (/^[aeiou]/.test(q) ? 'an ' : 'a ') + q); } }
    if (w.cave[c]) { const q = w.pieceAt(x, y); return pieceOf(q, x, y, 'a cave'); }
    const cells = []; w.cellsNear(x | 0, y | 0, handful ? 5 : 2, i => { if (!(w.dug[i] > 0.002)) cells.push(i); }); if (!cells.length) return null;
    return pieceOf({ kind: w.landAt(c), cells, whole: false }, x, y, w.people.field[c] === 2 ? 'a piece of road' : w.lava[c] > 0 ? 'lava' : w.ground[c] === 2 ? 'rocks' : w.snow[c] > 8 ? 'snow and ground' : w.ground[c] === 1 || w.ground[c] === 4 ? 'sand' : w.ground[c] === 3 ? 'reeds and mud' : w.grass[c] > 0.05 * A ? 'grass and soil' : 'soil');
  }
  const landName = q => { const name = (LANDNAME[q.kind] || Eco.LANDS[q.kind]).toLowerCase(); return q.whole ? (/^o/.test(name) ? 'the ' : /s$|water|ground/.test(name) ? 'the ' : 'a ') + name : 'a piece of ' + name; };
  const pieceOf = (q, x, y, name) => ({ w, x, y, x0: x, y0: y, land: q, ids: [], folk: [], n: 1, name });
  function wetted() { shadeLand(); landWas = []; coverWas = ''; painted = -1; }
  // Water anywhere: a tap makes a pond, a drag makes a long one.
  let wetful = false, splashAt = null, wetWay = [];
  // A fast drag with the water throws it: it lands further on and makes a pond there.
  function flingWater() { const q = wetWay[wetWay.length - 1]; if (!q) return; const H = { w, x: q[1], y: q[2], x0: q[1], y0: q[2], ids: [], folk: [], n: 1, name: 'water', scoop: true, wet: true, up: 0, lift: 0, way: wetWay }, T = tossed(H); wetWay = []; if (T) { H.fly = flight(H, ...T); held = H; } }
  function splash(cx, cy) {
    const [x, y] = at(cx, cy); if (!(x >= 0 && y >= 0 && x < w.W && y < w.H)) return; if (splashAt && Math.hypot(splashAt[0] - x, splashAt[1] - y) < 2) return; const fresh = !splashAt; splashAt = [x, y];
    const Q = w.pond(x, y, 3); wetted(); if (Q.sea) return say('This is the sea already', 4); if (fresh) w.tell('A giant hand put water here.', x, y); w.provokeNear(x, y); say(`Water here now${w.doused ? ', and the fire is out' : ''}${Q.moved ? '. The camp moved to the shore' : ''}`, 5); refresh();
  }
  function grab(x, y, finger) {
    if (wetful) return false;
    const u = under(x, y, finger); if (!u) return false; if (u.no) { say(u.no, 5); return false; }
    if (u.land) cutOut(u); u.up = 0; u.lift = V.dist * 0.05; held = u; upOf = null; seen = null; $('handup').hidden = $('handdown').hidden = false; $('handshake').hidden = u.plants !== 2; return true;
  }
  // Near the edge of the view, the eye moves along while you hold something.
  function nudge(dt) { if (!held0 || cam.z <= 1.05) return; const r = cv.getBoundingClientRect(), v = V.dist / C5 * 0.55 * dt, e = 26, [X, Y] = held0; if (X < r.left - 40 || X > r.right + 40 || Y < r.top - 40 || Y > r.bottom + 40) return; const u = X < r.left + e ? -1 : X > r.right - e ? 1 : 0, t = Y < r.top + e ? -1 : Y > r.bottom - e ? 1 : 0; if (!u && !t) return; slide(u * v, t * v); carry(...at(X, Y)); }
  // The world waits while something is held, so the places in the lists stay right.
  function carry(x, y) {
    if (!held.fly) { const t = performance.now(); held.way = (held.way || []).filter((q, i, l) => t - q[0] < 110 || i >= l.length - 2); held.way.push([t, x, y]); }
    const H = held, a = w.a, in_ = (v, m) => Math.max(0.01, Math.min(m - 0.01, v)); if (H.wild) { const far = 1.5 * V.dist / C5, d = Math.hypot(x - cam.x, y - cam.y); if (d > far) { x = cam.x + (x - cam.x) * far / d; y = cam.y + (y - cam.y) * far / d; } } H.x = in_(x, w.W); H.y = in_(y, w.H); if (H.sky) for (const e of [H.sky, ...w.sky3.filter(q => q.kind === H.sky.kind)]) { e.x = H.x; e.y = H.y; } if (H.beast) { H.beast.x = H.x; H.beast.y = H.y; H.beast.trail = [[H.x, H.y]]; beastAt.delete(H.beast); } for (const o of H.ids) if (o[3] !== undefined && a.id[o[0]] !== o[3]) o[0] = find(o[3]); H.ids = H.ids.filter(o => o[0] >= 0); const put = (id, u, v) => { const s = shown.get(id); if (s) { s[0] = u; s[1] = v; } };
    for (const [i, dx, dy] of H.ids) { a.x[i] = a.px[i] = in_(H.x + dx, w.W); a.y[i] = a.py[i] = in_(H.y + dy, w.H); put(a.id[i], a.x[i], a.y[i]); if (w.ways) a.goal[i] = -1; } for (const [p, dx, dy] of H.folk) { p.x = p.px = in_(H.x + dx, w.W); p.y = p.py = in_(H.y + dy, w.H); put('p' + p.id, p.x, p.y); }
  }
  // Let go while moving fast: a throw. Where it goes, or null.
  function tossed(H) {
    if (!H.way || H.way.length < 2) return null; const p = H.way[0], q = H.way[H.way.length - 1], dt = Math.max(0.016, (performance.now() - p[0]) / 1000), vx = (q[1] - p[1]) / dt, vy = (q[2] - p[2]) / dt, v = Math.hypot(vx, vy), css = v * C5 * V.perMeter(...over(H.x, H.y));
    if (css <= 450) return null; const far = Math.min(50, 0.15 * v), X = Math.max(1, Math.min(w.W - 1, H.x + vx / v * far)), Y = Math.max(1, Math.min(w.H - 1, H.y + vy / v * far)), d = Math.hypot(X - H.x, Y - H.y); return d > 2 ? [X, Y, d] : null;
  }
  const loose = H => !!(H.land || H.scoop || H.plants || H.fire || H.spring >= 0);        // no animal and no person, but it can be thrown too
  // Whoever stands on a thrown piece of land falls with it.
  function ridersOn(cells) { const on = new Set(cells), ids = [], folk = []; for (let i = 0; i < w.n; i++) if (!w.a.dead[i] && on.has(w.cellOf(w.a.x[i], w.a.y[i]))) ids.push(w.a.id[i]); for (const p of w.people.list) if (on.has(w.cellOf(p.x, p.y))) folk.push(p); return { ids, folk }; }
  function landLoose(H) {
    const F = H.fly, on = H.land ? ridersOn(H.land.cells) : null; drop(false); let end = ''; if (on && on.ids.length + on.folk.length) { const L = on.ids.map(find).filter(i => i >= 0), q = w.crash(L, on.folk, F.drop, F.land); if (q.dead) end += `. ${q.dead} died`; if (q.hurt) end += `. ${q.hurt} hurt`; }
    say(`Thrown ${num(F.d * Eco.CELL)} m. ${note}${end}`, 7); refresh();
  }
  function drop(back) {
    const H = held; if (!H) return; held = null; upOf = null; if (V) V.lift(null); $('handup').hidden = $('handdown').hidden = true; if (back) { held = H; carry(H.x0, H.y0); held = null; return; } $('handshake').hidden = true; if (loose(H) && !H.fly) { const T = tossed(H); if (T) { H.fly = flight(H, ...T); held = H; return; } } if (H.beast) { w.tell(`A giant hand moved ${H.name}.`, H.x, H.y); say(`You put ${H.name} down`, 5); refresh(); return; } if (H.plants) { if (Math.hypot(H.x - H.x0, H.y - H.y0) < 1) return say('Put it somewhere else', 4); w.island(H.x, H.y, H.R + 1.5); const kg = w.movePlants(H.x0, H.y0, Math.max(H.R, Math.min(w.W - H.R - 0.01, H.x)), Math.max(H.R, Math.min(w.H - H.R - 0.01, H.y)), H.R, H.plants); painted = -1; coverWas = ''; say(kg > 0 ? `You planted ${H.name} here (${num(kg)} kg)` : 'It cannot stand in deep water', 5); if (kg > 0) w.tell(`A giant hand moved ${H.name}.`, H.x, H.y); refresh(); return; } if (H.fire) { const on = w.moveFire(H.x0, H.y0, H.x, H.y, H.fire); painted = -1; coverWas = ''; say(on ? 'You set the land on fire here' : 'It is too wet or bare here. The fire went out', 5); refresh(); return; } if (H.land) { const r = w.movePiece(H.land.cells, H.x - H.x0, H.y - H.y0); if (!r) return say('Drag it to another place and let go', 5); shadeLand(); landWas = []; coverWas = ''; painted = -1; shown.clear(); say(`You set down ${H.name}${r.moved ? `, with ${num(r.moved)} animal${r.moved > 1 ? 's' : ''} or people` : ''}`, 5); w.tell(`A giant hand moved ${H.name}. The two places traded.`, H.x, H.y); refresh(); return; } if (Math.hypot(H.x - H.x0, H.y - H.y0) < 0.5) return; const land = (LANDNAME[w.landAt(w.cellOf(H.x, H.y))] || Eco.LANDS[w.landAt(w.cellOf(H.x, H.y))] || '').toLowerCase();
    if (H.wild) { const q = H.wild, k = w.wildKinds[q.k], c = w.cellOf(H.x, H.y), deep = w.dug[c] > 0.002 && w.water[c] > Eco.BUCKET + 800; q.x = q.px = H.x; q.y = q.py = H.y; q.z = w.height[c] * 1000 + Math.max(0, w.water[c] - Eco.BUCKET) / 1000 - (k.water && deep ? 0.5 : 0); q.trail = [[q.x, q.y, q.z]]; q.act = k.water ? deep ? 'swim' : 'gasp' : 'fly'; if (!k.water) { const s = wildAt.get(q.id); if (s) s[1] = q.z + (H.up || 0); } say(k.water ? deep ? `You put the ${k.name.toLowerCase()} into the water` : `The ${k.name.toLowerCase()} cannot breathe here. Put it back into deep water quickly` : `The ${k.name.toLowerCase()} spreads its wings and flies off`, 6); w.tell(`A giant hand moved ${H.name}.`, H.x, H.y); refresh(); return; }
    if (H.maw) return moveMaw(H.x, H.y);
    if (H.spring >= 0) { const ok = w.moveSpring(H.spring, w.cellOf(H.x, H.y)); painted = -1; coverWas = ''; say(ok ? 'The spring comes up here now' : 'Sea water or another spring is here already', 5); if (ok) w.tell('A giant hand moved a spring.', H.x, H.y); refresh(); return; }
    if (H.wet) { const Q = w.pond(H.x, H.y, 3); wetted(); say(Q.sea ? 'It fell into the sea' : `Water here now${w.doused ? ', and the fire is out' : ''}${Q.moved ? '. The camp moved to the shore' : ''}`, 5); if (!Q.sea) w.tell('A giant hand threw water here.', H.x, H.y); w.provokeNear(H.x, H.y); refresh(); return; }
    if (H.scoop) { const Q = w.pour(H.x0, H.y0, H.x, H.y), L = Q.liters; wetted(Q); say(L > 0 ? `You poured out ${num(L / 1000)} thousand liters${w.doused ? ' and put out fire' : ''}${Q.moved ? '. The camp moved to the shore' : ''}` : 'There was too little water to scoop up', 5); if (L > 0) w.tell(w.doused ? 'A giant hand poured water on a fire.' : 'A giant hand poured out water.', H.x, H.y); refresh(); return; }
    if (!H.fly && (H.ids.length || H.folk.length) && w.landed_ && H.way && H.way.length > 1) {        // let go while moving fast: a throw
      const T = tossed(H); if (T) { H.fly = flight(H, ...T); held = H; return; }
    }
    if (!H.fly && w.crash && (H.ids.length || H.folk.length) && H.raised && H.up > 1.5) { H.fly = flight(H, H.x, H.y, 0); held = H; return; }
    if (H.sky) { const e = H.sky, d = Math.hypot(H.x - H.x0, H.y - H.y0); e.dir = Math.atan2(H.y - H.y0, H.x - H.x0); e.go = Math.min(12, Math.max(1, d / 8)); w.tell(`A giant hand pushed ${H.name}.`, H.x, H.y); say(`${CALLS[e.kind]} now moves ${POINTS[Math.round(e.dir / (Math.PI / 4) + 8) % 8]}, ${num(e.go * Eco.CELL)} m a day`, 5); refresh(); return; }
    if (H.camp) { if (w.water[w.cellOf(H.x, H.y)] > Eco.BUCKET + 30) { w.island(H.x, H.y, w.people.ringOf(H.camp) + 1); wetted(); H.isle = true; } w.people.carry(H.camp, H.x, H.y); }
    w.provokeNear(H.x, H.y);
    say(w.ways && w.water[w.cellOf(H.x, H.y)] > Eco.BUCKET + 300 ? `You put ${H.name} into deep water` : `You put ${H.name} down${H.isle ? ' on a new island' : land ? ' (' + land + ')' : ''}`, 5); w.tell(`A giant hand moved ${H.name}.`, H.x, H.y); refresh();
  }
  /* THROWN OR DROPPED. LAW: gravity alone, 9.81 m/s². A throw leaves the hand at 45 degrees with the speed that carries it that far, and lands at the speed that the fall gives it. SIMPLIFIED: the picture runs three times as fast, and only the last fall through the air has drag (see space.js). The world still waits. */
  const G9 = 9.81; function flight(H, X, Y, d) { const g0 = V.top(H.x, H.y), h0 = g0 + (H.up || 0), g1 = V.top(X, Y), D = d * C5, v = D ? D * Math.sqrt(G9 / Math.max(0.5 * D, D + h0 - g1)) : 0, vy = D ? v / 1.41421 : 0, T = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * G9 * (h0 - g1)))) / G9; return { x: H.x, y: H.y, X, Y, d, h0, vy, T, land: Math.hypot(D / Math.max(T, 0.01), G9 * T - vy), drop: Math.max(0, h0 - g1) + vy * vy / 2 / G9, t0: performance.now(), long: calm ? 1 : Math.max(200, T * 1000 / 3) }; }
  function soar() {
    const H = held, F = H.fly, q = Math.min(1, (performance.now() - F.t0) / F.long), t = q * F.T; carry(mix(F.x, F.X, q), mix(F.y, F.Y, q)); H.up = Math.max(0, F.h0 + F.vy * t - G9 / 2 * t * t - V.top(H.x, H.y)); holds(H); if (q < 1) return; if (loose(H)) return landLoose(H);
    held = null; upOf = null; $('handup').hidden = $('handdown').hidden = true; const c = w.cellOf(H.x, H.y), r = w.crash(H.ids.map(o => o[0]), H.folk.map(o => o[0]), F.drop, F.land), end = r.dead || r.hurt ? [r.dead && `${r.dead} died`, r.hurt && `${r.hurt} hurt`].filter(Boolean).join(', ') : w.ways && w.water[c] > Eco.BUCKET + 300 && !(w.ice[c] > 4) ? 'splash' : 'nobody was hurt', how = F.d ? `threw ${H.name} ${num(F.d * Eco.CELL)} m` : `dropped ${H.name} from ${num(F.drop)} m`;
    w.provokeNear(H.x, H.y); say(`You ${how}: ${end}. Landed at ${num(r.v * 3.6)} km/h`, 7); w.tell(`A giant hand ${how}.${r.dead ? ` ${r.dead} died.` : ''}`, H.x, H.y); refresh();
  }
  const holds = H => { upOf = { h: H.up || 0, ids: new Set([...H.ids.map(o => w.a.id[o[0]]), ...H.folk.map(o => 'p' + o[0].id)]) }; };
  // How high the Hand holds it. Up to 400 m.
  function raise(f) { if (!held || held.fly || held.sky) return; held.raised = true; held.lift = Math.max(0, Math.min(400, f > 1 ? Math.max(2, held.lift) * f : held.lift * f < 1 ? 0 : held.lift * f)); say(`${num(held.lift)} m above the ground. Let go to drop it`, 5); }
  /* WHAT THE POINTER IS ON, with or without the Hand: its name, and for one animal or person what it did today. Only the Hand can pick it up. */
  const looking = () => !hand && !brush && !aim && !placing && !marking && !ahead && !drone, cap1 = t => t ? t[0].toUpperCase() + t.slice(1) : t;
  function peek() {
    if (hand) return under(...at(...hoverAt)); const g = handful, l = landful; handful = landful = false; let u; try { u = under(...at(...hoverAt)); } finally { handful = g; landful = l; }
    if (u && u.land) { const c = w.cellOf(u.x, u.y); u.name = LANDNAME[w.landAt(c)] || Eco.LANDS[w.landAt(c)] || u.name; u.plain = true; } if (u && u.sky) u.name = u.name.replace('the ', ''); return u;
  }
  const doingOf = id => { const i = find(id); return i < 0 ? '' : Eco.ACTS[w.a.act[i]]; };
  // One animal or one person: [what to find it by, name, what it does].
  function oneOf(u) { if (!u || u.camp) return null; if (u.who) return ['p' + u.who.id, cap1(u.who.tr && u.who.tr.kind ? 'one of the ' + u.who.tr.kind.toLowerCase() : 'one person'), u.who.job || '']; if (u.ids.length !== 1) return null; const i = u.ids[0][0], id = u.ids[0][3] === undefined ? w.a.id[i] : u.ids[0][3], j = find(id); return j < 0 ? null : [id, w.species[w.a.sp[j]].name, doingOf(id)]; }
  // What the pointer is on, and what the Hand would take. Only for a mouse: a finger covers the spot.
  function drawTip() { if (!(hand || looking()) || hand && wetful || !hoverAt || touch.size || held) return seen = null; const now = performance.now(); if (now - seenAt > (landful ? 180 : 60)) { seenAt = now; seen = peek(); } const u = seen; if (!u || u.plain || !hand && u.plants) return; const c = u.no ? '#ff8d7a' : '#ffe07a'; if (u.land) outline(u.land.cells, 0, 0, null, c); else { const [x, y, r] = u.at; ring(x, y, pxl(Math.max(0, Math.min(w.W, x)), Math.max(0, Math.min(w.H, y)), r), c, pxl(Math.max(0, Math.min(w.W, x)), Math.max(0, Math.min(w.H, y)), 2.4)); } }
  function drawHand() {
    handleAt.clear(); if (hand && !held || held && held.sky) for (const e of w.events) if (e.R) { const x = Math.max(0, Math.min(w.W, e.x)), y = Math.max(0, Math.min(w.H, e.y)), X = e.x * C5, Z = e.y * C5, Y = V.top(x, y) + 40, s = 13 / V.perMeter(X, Y, Z); V.put('t:handle', thing('handle'), X, Y, Z, performance.now() / 1500, s, {}); handleAt.set(e, [X, Y, Z, 3.6 * s]); }
    if (!held) { drawTip(); return; } const H = held, x = Math.max(0, Math.min(w.W, H.x)), y = Math.max(0, Math.min(w.H, H.y)), G = V.top(x, y); if (!H.fly) { H.up += ((H.sky ? 0 : H.lift) - H.up) * 0.2; holds(H); } if (H.land) drawPiece(); if (H.sky) return;
    const X = x * C5, Z = y * C5, Y = G + H.up, s = pxl(x, y, small ? 34 : 40), b = H.ids.length ? placeOf(H.ids[0][0]) : H.folk.length ? shown.get('p' + H.folk[0][0].id) : null, tall = b ? b[7] || 1 : H.beast ? (monsterAt.get(H.beast) || [0, 0, 0, 0])[3] * 0.5 : H.maw ? mawSize() : H.camp ? 6 * townSize(H.camp) : H.plants || H.fire ? s * 0.6 : H.scoop || H.spring >= 0 ? s * 0.5 : 2;
    ring(x, y, s * 0.6, '#ffe07a', s * 0.07, 0.9); if (H.up > 1) V.ribbon([[X, G, Z], [X, Y, Z]], s * 0.03, '#ffe07a', 0.5, true); if (!H.fly) V.put('hand', solid('hand', () => BO.hand()), X, Y + tall * 0.75 + s * 0.35, Z, cam.yaw + 1.57, s);
    if (H.plants) { const k = pictureOf(H.sort, 0, false); for (const [u, v] of handful ? [[-0.9, -0.5], [0.9, -0.5], [0, 0], [-0.6, 0.7], [0.7, 0.7]] : [[0, 0]]) V.put('plant:' + plantKey(k), plantGeo(k), X + u * s * 0.7, Y, Z + v * s * 0.7, u, s * (H.plants === 2 ? 0.95 : 0.5)); } if (H.fire) flameAt(X, Y, Z, s * 0.6, 1); if (H.scoop || H.spring >= 0) V.ball(X, Y + s * 0.2, Z, s * 0.42, '#4aa8f0', 0.85);
    if (H.camp) for (const h of H.camp.houses.slice(0, 14)) { const L = Math.floor(H.camp.level), k = townSize(H.camp), key = 'h:' + L + (h.kind || L < 1 ? '' : 'b') + h.kind % 2; if (!h.down) V.put(key, solid(key, () => BO.home(L, !h.kind && L > 0, h.kind % 2)), X + h.x * C5 * k, Y, Z + h.y * C5 * k, h.kind, k * 0.9); }
  }
  function drawHandWords() {
    if (held && !held.sky) { const x = Math.max(0, Math.min(w.W, held.x)), y = Math.max(0, Math.min(w.H, held.y)), p = spotOf(x * C5, V.top(x, y), y * C5); if (p) name(p[0], p[1] + 34 * px, (held.camp ? `The camp, ${held.n} people` : held.name + (oneOf(held) && oneOf(held)[2] ? ', ' + oneOf(held)[2] : '')) + (held.raised || held.fly ? `, ${num(held.up)} m up` : ''), '#fff'); return; }
    const tag = one => { const q = spotsOf.get(one[0]), p = q && spotOf(q[0], q[1] + q[3] * 0.3, q[2]); if (p) signAt(p[0], p[1] - 14 * px, one[1], one[2]); };
    for (const id of [picked, pickedPerson === null ? null : 'p' + pickedPerson]) if (id !== null) { const p = typeof id === 'string' ? w.people.list.find(q => 'p' + q.id === id) : null; if (p) tag([id, cap1(p.tr && p.tr.kind ? 'one of the ' + p.tr.kind.toLowerCase() : 'one person'), p.job || '']); else { const i = find(id); if (i >= 0) tag([id, w.species[w.a.sp[i]].name, doingOf(id)]); } }
    if (seen && hoverAt && !touch.size && !held) { const one = oneOf(seen); if (one) { if (one[0] !== picked && one[0] !== 'p' + pickedPerson) tag(one); return; } const r = cv.getBoundingClientRect(), X = (hoverAt[0] - r.left) * px, Y = (hoverAt[1] - r.top) * px; signAt(X, Y + 46 * px > cv.height ? Y - 12 * px : Y + 40 * px, cap1(seen.no || (seen.camp ? `The camp, ${seen.n} people` : seen.name)), ''); }
  }
  function setBrush(k) { if (k && hand) setHand(false); brush = k; brushAt = null; if (k && placing) setPlacing(false); if (k && aim) setAim(null); for (const b of document.querySelectorAll('.brushes button')) b.setAttribute('aria-pressed', String(b.dataset.brush === k)); boxes(); $('stuffsays').textContent = EcoStuff.KINDS[k] ? EcoStuff.KINDS[k][1] : 'Pick one, then tap or drag on the map.'; const id = k && k.startsWith('plant:') ? +k.slice(6) : -1; for (const b of $('realplants').children) b.setAttribute('aria-pressed', String(id >= 0 && w.sorts[id].name === PL.REAL[+b.dataset.real].name)); $('plantput').textContent = id >= 0 ? 'Stop planting' : 'Put on the map'; if (id >= 0) cv.scrollIntoView({ block: 'nearest' }); cv.style.cursor = k ? 'crosshair' : ''; if (id >= 0) say(`Tap or drag on the map to plant ${w.sorts[id].name.toLowerCase()}`, 6); else if (k) say(wide.matches ? 'Tap or drag on the map. Tap the button again to stop' : 'Tap or drag on the map', 4); }
  $('lands').onclick = $('stuff').onclick = $('brushes').onclick = e => { const b = e.target.closest('button'); if (b && !ahead) setBrush(brush === b.dataset.brush ? null : b.dataset.brush); };
  function stroke(cx, cy) {
    const [x, y] = at(cx, cy), R = +$('brush').value; if (x < 0 || y < 0 || x >= w.W || y >= w.H) { brushAt = null; return; } if (brushAt && Math.hypot(brushAt[0] - x, brushAt[1] - y) < Math.max(1, R * 0.4)) return;
    brushAt = [x, y]; const caught = w.paint(brush, x, y, R, $('strong').value / 100); if (brush === 'fire' && !caught) say('It is too wet or bare here for a fire to catch', 4); if (brush in Eco.LANDS || brush === 'clear' || brush === 'rock') shadeLand(); coverWas = ''; painted = -1;
  }
  function setAim(k) { if (k && hand) setHand(false); if (k && brush) setBrush(null); aim = k; for (const b of $('hazards').children) b.setAttribute('aria-pressed', String(b.dataset.haz === k)); for (const b of $('calls').children) b.classList.toggle('aiming', 'w:' + b.dataset.call === k); if (k) cv.scrollIntoView({ block: 'nearest' }); cv.style.cursor = k ? 'crosshair' : ''; drawMaw2(); if (k) { say(k === 'maw' ? w.maw ? 'Tap where Sweetmaw should stand' : 'Tap where Sweetmaw should grow' : 'Tap the map to choose where', 60); } else { note = ''; $('hint').hidden = true; } }
  $('hazards').onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.haz; if (placing) setPlacing(false); if (aim === k) setAim(null); else if ($('aimed').checked && EcoDisasters.KINDS[k][1]) setAim(k); else strike(k); };
  $('power').oninput = e => { const u = e.target.value / 100; $('powerout').textContent = u < 0.25 ? 'small' : u < 0.6 ? 'medium' : u < 0.9 ? 'big' : 'huge'; };
  $('force').oninput = e => { $('forceout').textContent = strengthSays(e.target.value / 100); }; $('hazdays').oninput = e => { $('hazdaysout').textContent = e.target.value === '1' ? '1 day' : e.target.value + ' days'; }; $('howmany').oninput = e => { $('howmanyout').textContent = e.target.value; };
  $('auto').onchange = e => { w.auto = e.target.checked; };

  // ---- People
  let folkWas = '', allAges = false; $('folk').addEventListener('click', e => { if (e.target.closest('[data-ages]')) { allAges = !allAges; folkWas = ''; drawFolk(); } });
  function drawFolk() {
    const P = w.people, D = P.deaths, L = P.camps.length ? P.camps.reduce((a, c) => c.level > a.level ? c : a) : null, k = L ? Math.floor(L.level) : -1, one = P.list.find(p => p.id === pickedPerson);
    let h = '';
    if (one) { const y = one.age / YEAR; h += `<div class="card"><h2>${ICON3.svg(clothes(Math.floor(one.camp.level), coat(one)))}${one.tr && one.tr.kind ? 'One of the ' + one.tr.kind.toLowerCase() : 'One person'}</h2><p>${num(y)} years old, ${num(one.m)} kg${one.sick > 0 ? ', sick' : ''}${one.hurt > 0.05 ? one.hurt > 0.5 ? ', badly wounded' : ', wounded' : ''}${one.kids ? ', has had ' + one.kids + (one.kids > 1 ? ' children' : ' child') : ''}. They took in ${num(one.got)} MJ in their life and used ${num(one.spent)} MJ.${one.tr ? ' From the lab, or a child of someone who is: ' + TRAITS.map(t => t.name.toLowerCase() + ' ' + folkSays[t.key](one.tr[t.key])).join(', ') + '.' : ''}</p>${diary(one.id, true)}</div>`; }
    h += L ? `<p><b>${num(P.list.length)} people</b> in ${P.camps.length} ${k >= EcoPeople.ROADS ? 'settlement' : 'camp'}${P.camps.length > 1 ? 's' : ''}. ${num(P.births)} were born.${L.level >= 2 ? ` This year's harvest is ${Math.round(100 * P.harvest)}% of a normal one.` : ''}</p>` : '<p>There are no people. Bring some to start.</p>';
    const ks = P.mixed ? P.kinds() : []; if (ks.length && ks.some(q => q[0])) h += `<h3>Kinds of people</h3><ul class="kinfolk">${ks.map(([q, n]) => `<li>${ICON3.svg(clothes(k < 0 ? 0 : k, q ? KIND[q].color : ''), 24)}<span>${q || 'Others'}</span><b>${num(n)}</b></li>`).join('')}</ul>`;
    const mid = P.mixed && P.middle(); if (mid) h += `<p>On average they have ${TRAITS.map(t => t.name.toLowerCase() + ' ' + folkSays[t.key](mid[t.key])).join(', ')}.</p>`;
    if (L && P.era) {
      const u = P.used(), e = P.era, wild = w.n - P.camps.reduce((t, c) => t + (c.herd || 0), 0), row = (t, a, b) => `<tr><th>${t}</th><td>${a}</td><td>${b}</td></tr>`, pc = v => num(100 * v) + '%';
      h += `<h3>Since this age began</h3><table class="era"><tr><th></th><td>then</td><td>now</td></tr>${row('People', num(e.people), num(P.list.length))}${row('Wild animals', num(e.wild), num(wild))}${row('Land they use', pc(e.used), pc(u[0] + u[1]))}${row('Animals killed', '', num(P.killed() - e.killed))}</table><p>A newborn of this age can expect to live ${num(EcoPeople.expect(0, AGES[k].ill, AGES[k].old))} years.${AGES[k].brought ? ` ${pc(AGES[k].brought)} of the food comes from outside the valley.` : ''}</p>`;
    }
    const lost = Object.entries({ illness: 'Illness and accidents', wounds: 'Wounds', slide: 'Mudslides', fall: 'Falls', fever: 'Fevers', hunger: 'Hunger', childbirth: 'Giving birth', age: 'Old age', animals: 'Animals', vorrgash: EcoBeast.NAME, trap: 'Deadly plants', thirst: 'Thirst', drown: 'Drowning', rock: 'Falling rock', buried: 'Buried by snow', plague: 'Plague', fire: 'Fire', flood: 'Flood', tornado: 'Tornado', quake: 'Earthquake', volcano: 'Volcano', lava: 'Lava', meteor: 'Meteor', storm: 'Storm wind', lightning: 'Lightning', hail: 'Hail', cold: 'Cold', heat: 'Heat', you: 'Kill all' }).filter(([q]) => D[q]).sort((p, q) => D[q[0]] - D[p[0]]);
    if (lost.length) h += `<h3>What people died of</h3><p>${lost.map(([q, t]) => `${t} <b>${num(D[q])}</b>`).join(' · ')}</p>`;
    h += `<h3>The ages</h3><ol class="ages">${AGES.map((a, i) => !allAges && (i < k - 1 || i > Math.max(k, 0) + 2) ? '' : `<li class="${i < k ? 'past' : i === k ? 'now' : 'next'}">${ICON3.svg(ART.PEOPLE[i])}${ICON3.svg(ART.HOMES[i])}<div><b>${a.name}</b> <small>from ${a.from < 0 ? -a.from + ' BC' : 'AD ' + a.from}${i >= EcoPeople.NOW ? ', made up' : ''}</small>${i === k ? (k === AGES.length - 1 ? '' : `<div class="t"><div style="width:${Math.min(100, 100 * (L.level - k))}%"></div></div>`) + `<i>They ${a.does}.</i>` : ''}</div></li>`).join('')}</ol><button class="link" data-ages>${allAges ? 'Show fewer' : 'Show all ' + AGES.length}</button>`;
    if (P.camps.length) h += `<h3>${k >= EcoPeople.ROADS ? 'Towns and villages' : 'Camps'}</h3>` + P.camps.map(c => `<p>${AGES[Math.floor(c.level)].name}: ${c.n} people, food for ${num(Math.min(999, c.store / Math.max(1e-9, c.need || 1)))} days${c.fields.length ? ', ' + num(c.fields.length) + ' field squares' : ''}${c.herd ? ', ' + c.herd + (c.herd > 1 ? ' tame animals' : ' tame animal') : ''}${c.fever ? ', a fever is going round' : ''}${c.houses.some(h => h.down) ? ', ' + c.houses.filter(h => h.down).length + ' of ' + c.houses.length + ' homes wrecked' : ''}.</p>`).join('');
    if (h !== folkWas) { folkWas = h; $('folk').innerHTML = h; }
    $('bring').textContent = P.list.length ? 'Bring more people' : 'Bring people'; $('evolve').disabled = !!L && k >= AGES.length - 1; $('devolve').disabled = !!L && k < 1;
  }
  $('bring').onclick = () => { if (w.people.list.length + 30 > w.people.cap) return say('There is no room for more people'); const was = w.people.list.length; w.people.arrive(); say(w.people.list.length - was + ' people have arrived'); folkWas = ''; refresh(); };
  $('evolve').onclick = () => { const L = w.people.camps, top = AGES.length - 1; if (!L.length) return say('There are no people. Bring some under People.'); if (Math.max(...L.map(c => c.level)) >= top) return say(`They are in the ${AGES[top].name} already. That is as far as they go.`); const A = w.people.evolve(); folkWas = ''; say(`People are now: ${A.name}. They ${A.does.replace(' This is as far as they go', '')}.`, 7); refresh(); };
  $('devolve').onclick = () => { if (!w.people.camps.length) return say('There are no people. Bring some under People.'); const A = w.people.devolve(); if (!A) return say('They are cave people already. There is no older age here.'); folkWas = ''; say(`Back to: ${A.name}. They ${A.does}.`, 7); refresh(); };
  $('unleash').textContent = 'Release ' + EcoBeast.NAME; $('slay').textContent = 'Kill ' + EcoBeast.NAME;
  $('unleash').onclick = () => { let x = Math.random() * w.W, y = Math.random() * w.H; if (w.n) { const i = (Math.random() * w.n) | 0; x = w.a.x[i]; y = w.a.y[i]; } const b = w.unleash(x, y, 1, sent === 'tap' ? null : sent, sent === 'tap'); if (!b) return; if (sent === 'tap') setMark(true); if (rate > 6) document.querySelector('#speed [data-v="6"]').click(); if (cam.z > 1) { cam.x = b.x; cam.y = b.y; } if (sent !== 'tap') say(`${EcoBeast.NAME} is here. The speed is now Slow, so you can watch`, 6); drawBeast(); refresh(); };
  $('slay').onclick = () => { w.slay('you'); say(EcoBeast.NAME + ' is dead'); drawBeast(); refresh(); };
  // ---- Sweetmaw
  $('sprout').textContent = 'Grow ' + EcoPlants.NAME; $('unroot').textContent = 'Pull out ' + EcoPlants.NAME;
  function sprouted(b) { if (!b) return; if (cam.z > 1.4 && Math.hypot(b.x - cam.x, b.y - cam.y) > 60 / cam.z) { cam.x = b.x; cam.y = b.y; clampCam(); } plantsWas = null; say(`${EcoPlants.NAME} has sprouted. It smells wonderful`, 6); painted = -1; coverWas = ''; refresh(); }
  function moveMaw(x, y) { const b = w.maw; if (!b) return; if (w.water[w.cellOf(x, y)] > Eco.BUCKET + 60) { w.island(x, y, 4); wetted(); } if (w.moveMaw(x, y)) { w.tell(`${EcoPlants.NAME} was moved to another place.`, b.x, b.y); say(`You moved ${EcoPlants.NAME}`, 5); } plantsWas = null; coverWas = ''; painted = -1; refresh(); }
  $('sprout').onclick = $('mawmove').onclick = () => setAim(aim === 'maw' ? null : 'maw'); $('sproutauto').onclick = () => { if (aim) setAim(null); sprouted(w.sprout()); };
  $('unroot').onclick = () => { w.unroot(); plantsWas = null; coverWas = ''; painted = -1; say(EcoPlants.NAME + ' is gone'); refresh(); };
  $('mawbig').onclick = () => { if (w.mawScent()) say(EcoPlants.NAME + ' smells twice as strong for 20 days', 5); drawMaw2(); }; $('mawgrab').onclick = () => { if (w.mawVines()) say(EcoPlants.NAME + ' throws out its vines', 5); drawMaw2(); };
  $('mawwalk').onclick = () => { const b = w.maw; if (!b) return; b.walks = !b.walks; b.goal = null; say(b.walks ? EcoPlants.NAME + ' pulls up its roots and walks' : EcoPlants.NAME + ' stays where it is', 5); drawMaw2(); };
  $('mawinfo').onclick = e => { if (e.target.closest('button') && w.maw) choosePlant(w.maw.id); };
  function drawMaw2() { const b = w.maw, s = b && w.sorts[b.id]; $('sprout').hidden = $('sproutauto').hidden = !!b; $('unroot').hidden = $('mawmove').hidden = !b; $('sprout').textContent = aim === 'maw' ? 'Cancel' : 'Grow ' + EcoPlants.NAME; $('mawmove').textContent = aim === 'maw' ? 'Cancel' : 'Move it'; $('mawinfo').hidden = $('mawpow').hidden = !b; if (b) { const button = (id, name, on, next) => { const q = $(id), wait = next - w.day, t = on > w.day ? `${name}: ${num(on - w.day)} days left` : wait > 0 ? `${name} in ${num(wait)} days` : name; if (q.textContent !== t) q.textContent = t; q.disabled = wait > 0; }; button('mawbig', 'Strong scent', b.big, b.bigNext); button('mawgrab', 'Throw vines', b.grab, b.grabNext); $('mawwalk').textContent = b.walks ? 'Stop walking' : 'Let it walk'; $('mawwalk').setAttribute('aria-pressed', String(!!b.walks)); } if (!b) { $('mawinfo').was = ''; return; } const t = `<span>${EcoPlants.NAME}</span> <span><b>${num(s.kills - b.k0)}</b> animals and <b>${num(s.folk - b.f0)}</b> people killed in ${num(w.day - b.since)} days. It weighs ${mass(b.kg)} and covers ${num(b.cells * 25)} m². ${b.hold > 0 ? 'It holds Vorrgash in its vines! ' : ''}${b.angry > 0 ? 'People are cutting it down. ' : ''}Fire, frost, drought and axes hurt it.</span> <button class="link">See more</button>`; if (t !== $('mawinfo').was) $('mawinfo').innerHTML = $('mawinfo').was = t; }
  $('rampage').onclick = () => { if (w.rampage(w.beasts[0])) say(EcoBeast.NAME + ' is on a rampage!', 6); drawBeast(); refresh(); };
  /* What it hunts: null is everything, 'tap' waits for a tap on the map. */
  let sent = null, marking = false, preyWas = '';
  const keyOf = t => !t ? 'all' : t === 'tap' ? 'tap' : t.type + ':' + (t.id === undefined ? '' : t.id);
  function setMark(on) { marking = on; if (on) { if (hand) setHand(false); if (placing) setPlacing(false); if (aim) setAim(null); if (brush) setBrush(null); cv.scrollIntoView({ block: 'nearest' }); say('Tap an animal or a settlement for ' + EcoBeast.NAME, 60); } else { note = ''; $('hint').hidden = true; } cv.style.cursor = on ? 'crosshair' : ''; }
  function markPrey(x, y) {
    let best = 5, t = null, name = ''; w.near(x, y, 5, (i, d) => { if (d < best) { best = d; t = { type: 'animal', id: w.a.id[i] }; name = 'one ' + w.species[w.a.sp[i]].name; } });
    for (const c of w.people.camps) { const d = Math.hypot(w.apart(x, c.x, w.W), w.apart(y, c.y, w.H)) - 3; if (d < best) { best = d; t = { type: 'camp', id: c.id }; name = 'this settlement'; } }
    if (!t) return say('Nothing there. Tap closer to an animal or a settlement', 60); setMark(false); sent = t; const b = w.beasts[0]; if (b) { b.target = t; b.waits = false; } say(`${EcoBeast.NAME} hunts ${name} now`, 5); drawBeast();
  }
  $('prey').onchange = e => { const [t, ...r] = e.target.value.split(':'), id = r.join(':'), b = w.beasts[0]; if (marking) setMark(false); sent = t === 'all' ? null : t === 'tap' ? 'tap' : { type: t, id: t === 'species' ? +id : t === 'people' || t === 'maw' ? undefined : id }; if (sent === 'tap') { if (b) setMark(true); } else if (b) { b.waits = false; b.target = sent; say(`${EcoBeast.NAME} hunts ${sent ? 'only ' + w.targetName(sent) : 'everything'} now`, 5); } drawBeast(); };
  function drawPrey() {
    const b = w.beasts[0]; if (!b && sent && sent !== 'tap' && ((sent.type === 'maw' && !w.maw) || sent.type === 'animal' || sent.type === 'camp' || (sent.type === 'species' && !(w.species[sent.id] && w.species[sent.id].n)))) sent = null; if (b && !marking) sent = b.target;
    if (document.activeElement === $('prey')) return; const at = keyOf(sent), o = (v, t) => `<option value="${esc(v)}"${v === at ? ' selected' : ''}>${esc(t)}</option>`;
    const h = o('all', 'Everything') + (w.people.list.length ? o('people:', 'All people') + (w.people.mixed ? w.people.kinds().filter(q => q[0]).map(q => o('kind:' + q[0], q[0])).join('') : '') : '') + o('tap', 'Something I tap') + (sent && (sent.type === 'animal' || sent.type === 'camp') ? o(at, sent.type === 'camp' ? 'That settlement' : 'That animal') : '')
      + (w.maw || at === 'maw:' ? o('maw:', EcoPlants.NAME) : '') + w.species.filter(s => s.n || at === 'species:' + s.id).sort((p, q) => q.n - p.n).slice(0, 15).map(s => o('species:' + s.id, s.name)).join(''); if (h !== preyWas) { preyWas = h; $('prey').innerHTML = h; }
  }
  // How it is doing, under the buttons.
  function drawBeast() {
    drawPrey(); const b = w.beasts[0]; $('rampage').hidden = !b; if (b) { const wait = b.ready - w.day; $('rampage').disabled = b.rage > 0 || wait > 0; $('rampage').textContent = b.rage > 0 ? `Rampage: ${b.rage} days left` : wait > 0 ? `Rampage in ${wait} days` : 'Rampage'; } $('unleash').hidden = !!b; $('slay').hidden = !b; $('beastinfo').hidden = !b; if (!b) return;
    const h = w.hunger(b), t = `<span>Health</span><span class="t hp"><i style="width:${num(100 * b.health)}%"></i></span><span>${num(100 * b.health)}%${b.fight ? (b.army ? ', fighting ' + b.army + ' hunters' : ', fighting') : ''}</span><span>Hunger</span><span class="t"><i style="width:${num(100 * h)}%"></i></span><span>${h < 0.35 ? 'Hungry, as always' : h < 0.75 ? 'Very hungry' : 'Starving'}</span><span><b>${num(b.kills)}</b> animals and <b>${num(b.people)}</b> people killed</span>${b.target ? `<span>Hunts only ${esc(w.targetName(b.target))}</span>` : ''}<span>${num(w.day - b.since)} days alive</span>`; if ($('beastinfo').innerHTML !== t) $('beastinfo').innerHTML = t;
  }

  // ---- Fast forward, restart, kill all
  const SPANS = [7, 30, 91, 182, 365, ...[2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 15000, 50000, 1e5, 1e6, 1e7, 1e8, 1e9].map(y => y * 365)], spanName = d => d < 30 ? '1 week' : d < 365 ? Math.round(d / 30.4) + (d < 60 ? ' month' : ' months') : d >= 365e6 ? EcoJump.say(d / 365) + ' years' : num(d / 365) + (d < 700 ? ' year' : ' years');
  $('ff').oninput = () => { const d = SPANS[$('ff').value]; $('ffout').textContent = spanName(d); if (w.people.list.length && d / 365 > EcoJump.DEEP) say(`People have a ${num(100 * EcoJump.odds(Math.max(...w.people.camps.map(c => c.level)), d / 365))}% chance to still be here after that. This number is made up`, 6); };
  /* Beyond one year, fast forward is a jump in one step (jump.js), unless you ask for every day. Shorter spans always run day by day. Both work in a background thread (ahead.js). If the browser allows no such thread, it runs here in short slices. */
  let warm = null; const heat = () => { try { warm = new Worker('ahead.js'); warm.onerror = e => { e.preventDefault(); warm = null; }; } catch (e) { warm = null; } }; setTimeout(heat, 1500);       // a thread that has already loaded its files
  const census = () => ({ day: w.day, n: w.n, people: w.people.list.length, kinds: new Set(w.species.filter(s => s.n).map(s => s.id)), level: w.people.camps.reduce((m, c) => Math.max(m, Math.floor(c.level)), -1), news: w.news.length ? w.news[w.news.length - 1] : null });
  // On a phone, how the jump goes and what came of it stand right under the map.
  function toTools() { const s = document.querySelector('.stage'), y = document.querySelector('.tools').getBoundingClientRect().top - s.offsetHeight; if (innerWidth <= 960 && innerHeight > 560 && y < 0) scrollBy(0, y); }
  function lock(on) { for (const q of ['.bar', '.ff', '#mixrow', '#toworlds', '#toabout', '#matchbar', '#panels', '#side', '#atlas', '#brushbox', '#handbox', '#endbar']) document.querySelectorAll(q).forEach(e => { e.inert = on; }); $('ffbox').hidden = !on; document.querySelector('.ff').hidden = on; toTools(); }
  $('ffgo').onclick = () => {
    if (ahead) return; const days = SPANS[$('ff').value], jump = days > YEAR && (!$('daily').checked || days / 365 > EcoJump.DEEP), gap = Math.max(1, Math.round(days / 240));
    if (hand) setHand(false); if (placing) setPlacing(false); if (aim) setAim(null); note = ''; $('hint').hidden = $('ffsum').hidden = true;
    const job = ahead = { all: days, left: days, from: performance.now(), marks: [[performance.now(), days]], was: census(), line: [[w.day, w.n, w.people.list.length]], stop: false, worker: null, jump };
    $('ffbox').classList.toggle('jump', jump);
    lock(true); progress(job, { left: days, day: w.day, n: w.n, people: w.people.list.length, recs: [] }); $('ffstop').focus({ preventScroll: true });
    const here = () => {          // no background thread
      if (ahead !== job) return; if (job.worker) { job.worker.terminate(); job.worker = null; } job.slices = true; if (jump) { EcoJump.leap(w, days); job.left = 0; arrived(job); return; } const recs = [];
      const t0 = performance.now(); while (job.left > 0 && !job.stop && performance.now() - t0 < 12) { w.step(); job.left--; if (w.day % gap === 0) { const n = {}; for (const s of w.species) if (s.n) n[s.id] = s.n; recs.push({ day: w.day, n, p: w.pools(), people: w.people.list.length }); } }
      progress(job, { left: job.left, day: w.day, n: w.n, people: w.people.list.length, recs }); if (job.left <= 0 || job.stop) arrived(job); else setTimeout(here, 4);
    };
    try {
      const k = job.worker = warm || new Worker('ahead.js'); warm = null; let ready = false; const slow = setTimeout(() => { if (!ready) here(); }, 6000);
      k.onerror = e => { e.preventDefault(); clearTimeout(slow); if (!job.slices) here(); };      // the page's own world is untouched until the finished one comes back
      k.onmessage = e => { if (ahead !== job || job.slices) return; const m = e.data; if (m.ready) { ready = true; clearTimeout(slow); return; } job.left = m.left; progress(job, m); if (m.world) { k.terminate(); w.load(m.world); arrived(job); heat(); } };
      k.postMessage({ opt: w.opt, people: w.people.cap, world: w.save(), days, gap, jump });
    } catch (e) { setTimeout(here, 60); }
  };
  $('ffstop').onclick = () => { if (!ahead) return; ahead.stop = true; $('ffstop').disabled = true; if (ahead.worker) ahead.worker.postMessage({ stop: true }); };
  function progress(job, m) {
    for (const r of m.recs) { job.line.push([r.day, r.n ? Object.values(r.n).reduce((a, b) => a + b, 0) : 0, r.people]); hist.push({ day: r.day, n: r.n, p: r.p, pe: r.people }); }
    if (job.jump) { $('ffyear').textContent = `Jumping ${spanName(job.all)} ahead`; return; }
    const now = performance.now(), done = 1 - m.left / job.all, q = job.marks; q.push([now, m.left]); while (q.length > 2 && now - q[0][0] > 6000) q.shift();
    const pace = (q[0][1] - m.left) / Math.max(1, now - q[0][0]), rest = m.left / pace / 1000;
    $('ffyear').textContent = when(m.day); $('ffbar').value = done;
    $('fftext').textContent = num(100 * done) + '%' + (now - job.from > 1200 && pace > 0 && rest >= 1 ? rest < 90 ? ` · about ${num(rest)} seconds left` : ` · about ${num(rest / 60)} minutes left` : '');
    $('ffnow').innerHTML = `<span><em style="background:#338ced"></em>${num(m.n)} animals</span><span><em style="background:#b79cf5"></em>${num(m.people)} people</span>`;
    drawSkip(job);
  }
  function drawSkip(job) {        // animals and people over the jump, filling from left to right
    const c = $('ffline'), r = Math.min(2, devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight, g = c.getContext('2d'); if (!W) return; c.width = W * r; c.height = H * r; g.setTransform(r, 0, 0, r, 0, 0);
    const L = job.line, top = nice(Math.max(50, ...L.map(p => Math.max(p[1], p[2])))), d0 = job.was.day, X = d => 34 + (W - 40) * (d - d0) / job.all, Y = v => H - 6 - (H - 14) * v / top;
    g.strokeStyle = '#36405c'; g.fillStyle = '#a4afc8'; g.font = '12px "Segoe UI",system-ui,sans-serif'; g.textAlign = 'right'; g.textBaseline = 'middle'; g.lineWidth = 1;
    for (const v of [0, top]) { g.beginPath(); g.moveTo(34, Y(v)); g.lineTo(W - 6, Y(v)); g.stroke(); g.fillText(num(v), 29, Y(v)); }
    g.lineWidth = 2; g.lineJoin = 'round'; for (const [k, col] of [[1, '#338ced'], [2, '#b79cf5']]) { g.strokeStyle = col; g.beginPath(); L.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[k]))); g.stroke(); }
  }
  function arrived(job) {
    ahead = null; lock(false); $('ffstop').disabled = false; owed = 0; lastBlocked = w.blocked; fullUntil = 0;
    if (job.jump) { hist = []; every = 5; record(); }          // nothing is known of the years between, so the charts start again
    while (hist.length > 500) { hist = hist.filter((_, i) => i % 2 === 0); every *= 2; }
    const a = job.was, b = census(), gone = [...a.kinds].filter(id => !b.kinds.has(id)), come = [...b.kinds].filter(id => !a.kinds.has(id)), names = l => l.slice(0, 3).map(id => esc(w.species[id].name)).join(', ') + (l.length > 3 ? ` and ${l.length - 3} more` : ''), change = (x, y) => `${num(x)} → <b>${num(y)}</b>`;
    const from = a.news ? w.news.lastIndexOf(a.news) + 1 : 0, big = w.news.slice(from).filter(n => !/arrived|set off|stands empty|new age|jumped ahead/i.test(n.text)), years = (b.day - a.day) / YEAR;
    $('ffsum').innerHTML = `<b>${job.stop ? 'You stopped after' : job.jump ? 'You jumped' : 'You skipped'} ${years < 1 ? num(b.day - a.day) + ' days' : years >= 1e6 ? EcoJump.say(years) + ' years' : num(years, years % 1 > 0.05 && years < 1e4 ? 1 : 0) + (Math.abs(years - 1) < 0.05 ? ' year' : ' years')}</b><ul><li>Animals: ${change(a.n, b.n)}</li><li>People: ${change(a.people, b.people)}${b.level > a.level && b.level >= 0 ? ', now ' + AGES[b.level].name.toLowerCase() : ''}</li>${come.length ? `<li>New here: ${names(come)}</li>` : ''}${gone.length ? `<li>Died out: ${names(gone)}</li>` : ''}${big.length && !(job.jump && w.deep) ? `<li>${esc(big[big.length - 1].text)}</li>` : ''}</ul>${job.jump && w.deep ? [['Known or calculated', w.deep.calc], ['Drawn by chance, at a real rate', w.deep.luck], ['Made up', w.deep.made]].filter(q => q[1].length).map(([t, l]) => `<p><b>${t}:</b> ${l.map(esc).join(' ')}</p>`).join('') + '<p>The animals are only a guess: their formulas were checked for 45 years, not for this long. The land is kept as it was.</p>' : job.jump ? '<p>This is a rough estimate, one way it could have gone. Jumps were fitted on a smaller map.</p>' : ''}<button class="btn" id="ffok">OK</button>`;
    $('ffsum').hidden = false; $('ffok').onclick = () => { $('ffsum').hidden = true; }; $('ffok').focus({ preventScroll: true }); toTools();
    w.reliefChanged = true; painted = -1; refresh();
  }
  $('restart').onclick = () => { const r = w.restart(); $('arrivals').checked = w.arrivals; say(r.text, 9); chosen = lit = picked = null; refresh(); };
  let sure = 0;
  $('killall').onclick = () => {
    if (!sure) { $('killall').textContent = 'Tap again to kill all'; sure = setTimeout(() => { sure = 0; $('killall').textContent = 'Kill all'; }, 3500); return; }
    clearTimeout(sure); sure = 0; $('killall').textContent = 'Kill all'; const [n, p] = w.killAll(); picked = chosen = lit = pickedPerson = null; w.tell(`You killed all ${num(n)} animals and ${num(p)} people.`);
    say(`${num(n)} animals and ${num(p)} people died. Their bodies stay on the ground, and fungi turn them into soil. Nothing comes back until you press Restart ecosystem.`, 9); $('arrivals').checked = false; painted = -1; refresh();
  };
  $('thirst').onchange = e => { w.thirst = e.target.checked; for (let i = 0; i < w.n; i++) w.a.dry[i] = 0; w.findWater(); };
  $('arrivals').onchange = e => { w.arrivals = e.target.checked; if (w.arrivals) w.still = false; };
  $('selection').onchange = e => w.setNeutral(!e.target.checked);

  // ---- Buttons, tabs and touch
  /* One menu. Animals has two pages. The Lab has one for each thing you can make. */
  const PAGES = { animals: [['zoo', 'Real animals'], ['species', 'Living now']], lab: [['lab', 'An animal', 'animals'], ['lab', 'People', 'people'], ['lab', 'A plant', 'plants']] }, SECTIONS = ['zoo', 'species', 'people', 'flora', 'lab', 'land', 'weather', 'hazard', 'monsters', 'world', 'charts', 'key', 'worlds', 'split', 'storybook', 'about'];
  let labWas = 'animals'; const homeOf = t => t === 'zoo' || t === 'species' ? 'animals' : t === 'flora' ? 'plants' : t; let menuWas = '';
  for (const [b, g] of Object.entries({ worlds: 'b-globe', plants: 'b-tree', land: 'b-forest', weather: 'storm', hazard: 'volcano', monsters: 'b-beastly' })) $('t-' + b).insertAdjacentHTML('afterbegin', ART.glyph(g));
  $('t-animals').insertAdjacentHTML('afterbegin', icon(lookFor(EcoAnimals.LIST.find(q => q.name === 'White-tailed deer').genes), 20)); $('t-people').insertAdjacentHTML('afterbegin', ICON3.svg(ART.PEOPLE[0], 22));
  $('t-world').insertAdjacentHTML('afterbegin', '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9" stroke="#a4afc8" stroke-width="2.400" stroke-linecap="round"/><circle cx="16" cy="7" r="2.800" fill="#5fa5ff"/><circle cx="8" cy="17" r="2.800" fill="#5fa5ff"/></svg>');
  $('t-charts').insertAdjacentHTML('afterbegin', '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18M5 16l5-6 4 3 6-8" fill="none" stroke="#5fa5ff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'); $('t-lab').insertAdjacentHTML('afterbegin', '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.500 17h13l1.500 3q.4 1.500-1 1.500H5q-1.400 0-1-1.500z" fill="#8fe3b0"/><path d="M9 3h6M10 3v6L4 20q-.4 1.500 1 1.500h14q1.400 0 1-1.500L14 9V3" fill="none" stroke="#dfe8f4" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"/></svg>');
  function open(t) {
    if (!SECTIONS.includes(t)) t = 'zoo'; if (t === 'zoo' || t === 'species') setLab('animals', true); if (t === 'worlds') drawWorlds(); if (t === 'storybook') { if (w) drawStory(); } $('panels').classList.remove('shut'); tab = t; const home = homeOf(t);
    for (const b of $('tabs').children) { const on = b.id === 't-' + home; b.setAttribute('aria-selected', String(on)); b.tabIndex = on || (/^(key|split|storybook|about)$/.test(home) && b.id === 't-animals') ? 0 : -1; }
    { const b = $('t-' + home), T = $('tabs'); if (b && b.parentNode === T && T.scrollWidth > T.clientWidth) T.scrollLeft = b.offsetLeft - T.offsetLeft - (T.clientWidth - b.offsetWidth) / 2; }
    for (const q of SECTIONS) $(q).hidden = q !== t && !(q === 'key' && wide.matches);
    if (t === 'zoo') { $('zoogroup').append($('groupbox')); $('zoobtns').append($('putbtns')); } else if (t === 'lab') { $('labgroup').append($('groupbox')); $('put-animals').append($('putbtns')); drawBar(); }
    const L = PAGES[home], html = L ? L.map(([q, n, k]) => `<button data-t="${q}"${k ? ` data-k="${k}"` : ''} aria-pressed="${q === t && (!k || k === kind)}">${n}</button>`).join('') : ''; $('subs').hidden = !L; if (html !== menuWas) $('subs').innerHTML = menuWas = html;
    if (w) { beat = 2; refresh(); }
  }
  // Opens a page and, if you have scrolled past its top, goes back up to it. What stays on screen is not covered.
  function go(t) { open(t); $('panels').scrollTop = 0; const y = $('panels').getBoundingClientRect().top, top = innerWidth <= 960 && innerHeight > 560 ? document.querySelector('.stage').offsetHeight : 0; if (y < top) scrollBy(0, y - top); }
  // A page opened from a button outside the menu: worlds, the story, how it works. Back returns to the page before it.
  let pageWas = 'zoo'; function page(t) { if (!/^(split|storybook|about)$/.test(tab)) pageWas = tab; go(t); if (innerWidth <= 960) scrollBy(0, $(t).getBoundingClientRect().top - (innerHeight > 560 ? document.querySelector('.stage').offsetHeight + $('menu').offsetHeight : 0)); }
  const back = () => go(pageWas); for (const q of ['storyclose', 'aboutclose']) $(q).onclick = back;
  $('tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.getAttribute('aria-selected') === 'true' && !$('panels').classList.contains('shut')) { $('panels').classList.add('shut'); b.setAttribute('aria-selected', 'false'); return; } if (b.dataset.t === 'lab') setLab(labWas); go(b.dataset.t); }; $('t-key').onclick = () => go('key'); $('tolab').onclick = () => { setLab('animals'); go('lab'); };
  $('subs').onclick = e => { const b = e.target.closest('button'), d = b && b.dataset; if (!b) return; if (d.k) setLab(d.k); go(d.t); const n = $('subs').querySelector('[aria-pressed=true]'); if (n) n.focus({ preventScroll: true }); };
  $('tabs').onkeydown = e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { const b = [...$('tabs').children].filter(x => !x.hidden), n = b[(b.findIndex(x => x.id === 't-' + homeOf(tab)) + d + b.length) % b.length]; if (n.dataset.t === 'lab') setLab(labWas); go(n.dataset.t); n.focus(); } };
  function sync() {
    $('pico').setAttribute('d', running ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5v14l11-7z'); $('play').setAttribute('aria-label', running ? 'Pause' : 'Play');
    document.querySelectorAll('#speed button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v === rate)));
  }
  $('play').onclick = () => { running = !running; sync(); };
  $('speed').onclick = e => { if (e.target.dataset.v) { rate = +e.target.dataset.v; running = true; sync(); } };
  $('show').onchange = e => { night = e.target.value === 'night'; show = night ? 'land' : e.target.value; paint(); drawKey(); };
  // ---- Ready-made worlds
  let arrivalsWas = true, listed = false;
  const KINDLY = Object.fromEntries(EcoPeople.KINDS.map(k => [k.name, k])), beastPic = h => V ? pic('vorr', solid('vorr', () => BO.vorrgash()), Math.round(h * 1.5), h, 0.5) : `<svg class="mark" width="${h * 1.5}" height="${h}" viewBox="-12.5 -9 24 15.5" aria-hidden="true">${ART.MONSTER.map(([p, c, l]) => `<path d="${p}" fill="${c}"${l ? ` stroke="${l}" stroke-width=".4"` : ''}/>`).join('')}</svg>`;
  // The picture of one side: an animal, people, a home, a monster, a plant or a material.
  function sidePic(q, h) {
    const [t, v] = q.split(':'); if (h > 40 && /people|home|kind|maw/.test(t)) h *= 1.4; if (t === 'people') return ICON3.svg(ART.PEOPLE[+v || 0], h); if (t === 'home') return ICON3.svg(ART.HOMES[+v], h); if (t === 'kind') return ICON3.svg(ART.PEOPLE[KINDLY[v].level || 0], h * (v === 'Giants' ? 1.35 : v === 'Tiny people' ? 0.6 : 1)); if (t === 'vorrgash') return beastPic(h); if (t === 'maw' || t === 'sweetmaw') return plantIcon(Object.assign({ look: 'maw' }, EcoPlants.BOSS), h);
    const a = EcoAnimals.LIST.find(k => k.name === q); if (a) return icon(lookFor(a.genes), h); const p = EcoPlants.REAL.find(k => k.name === q); return p ? plantIcon(p, h) : ART.glyph('b-' + q);
  }
  /* Like the mixes in the Space sandbox: every world is one button in a list, and the list stays open while you try them. */
  let worldGroup = ''; function drawWorlds() {
    if (!listed) { listed = true; const row = ['', ...EcoPresets.GROUPS]; $('worldgroups').innerHTML = row.map(g => `<button class="chip" data-g="${g}">${g || 'All'}</button>`).join('');
      $('worldlist').innerHTML = EcoPresets.GROUPS.map(g => `<div data-g="${g}"><h3>${g}</h3>` + EcoPresets.LIST.map((p, k) => p.g !== g ? '' : `<button class="worldcard" data-k="${k}"><span class="scene ${p.pic[2]}" aria-hidden="true"><span>${sidePic(p.pic[0], 27)}</span><span class="flip">${sidePic(p.pic[1], 27)}</span></span><b>${esc(p.name)}</b><small>${esc(p.says)}</small></button>`).join('') + '</div>').join(''); }
    for (const b of $('worldgroups').children) b.setAttribute('aria-pressed', String(b.dataset.g === worldGroup)); for (const b of $('worldlist').children) b.hidden = !!worldGroup && b.dataset.g !== worldGroup;
    const now = w && w.preset ? EcoPresets.LIST.indexOf(w.preset) : -1; for (const b of $('worldlist').querySelectorAll('.worldcard')) b.setAttribute('aria-pressed', String(+b.dataset.k === now));
  }
  const openWorlds = () => go('worlds');
  function startPreset(p) { if (!(w && w.preset)) arrivalsWas = $('arrivals').checked; newWorld((Math.random() * 1e9) | 0, p); syncWeather(); running = true; sync(); drawMatch(); drawBeast(); if (tab === 'worlds') drawWorlds(); if (cv.getBoundingClientRect().top < 0) cv.scrollIntoView({ block: 'nearest' }); say(`${p.name}. ${p.says}`, 9); }
  $('toworlds').onclick = openWorlds; $('worldgroups').onclick = e => { const b = e.target.closest('button'); if (b) { worldGroup = b.dataset.g; drawWorlds(); } }; $('worlds').onclick = e => { const b = e.target.closest('.worldcard'); if (b) startPreset(EcoPresets.LIST[+b.dataset.k]); };
  $('surprise').onclick = () => startPreset(EcoPresets.surprise(Math.random));
  $('matchbar').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.do === 'again') startPreset(w.preset); else if (b.dataset.do === 'story') openStory(); else if (b.dataset.do === 'surprise') startPreset(EcoPresets.surprise(Math.random)); else openWorlds(); };
  // Laws, sources, what is made up, and the map of icons
  $('toabout').onclick = () => page('about');
  // The story of this world. It opens only from a button.
  const openStory = () => page('storybook');
  function drawStory() {
    const t = w.tellStory(); $('storytitle').textContent = t.title; $('storygo').textContent = t.over ? 'Bring life back' : 'Keep watching'; $('storygo').dataset.back = t.over ? '1' : '';
    $('storytext').innerHTML = t.parts.map(p => `<section class="chapter"><span class="pic" aria-hidden="true">${p.id !== null ? icon(lookOf(p.id), 26) : ''}</span><div><h3>${esc(p.head)}</h3>${p.to > p.from ? `<small>${when(p.from)} to ${when(p.to)}</small>` : ''}<p>${p.text.map(esc).join(' ')}</p></div></section>`).join('');
  }
  $('tostory').onclick = openStory;
  $('storygo').onclick = () => { back(); if ($('storygo').dataset.back) $('restart').click(); }; $('storyworlds').onclick = () => { openWorlds(); };
  $('storycopy').onclick = () => { const t = w.tellStory(), s = t.title + '\n\n' + t.parts.map(p => p.head + '\n' + p.text.join(' ')).join('\n\n'), done = ok => { $('storycopy').textContent = ok ? 'Copied' : 'Could not copy'; setTimeout(() => { $('storycopy').textContent = 'Copy the story'; }, 2000); }; try { navigator.clipboard.writeText(s).then(() => done(true), () => done(false)); } catch (e) { done(false); } };
  // When nothing is left alive, a quiet line under the map says so. The story opens only when you ask for it.
  function endStory() { const st = w.story; $('endbar').hidden = !(st && st.over) || !!ahead || !!(w.match && w.match.over); }
  $('revive').onclick = () => $('restart').click(); $('endstory').onclick = openStory;
  // Who is left, under the map. The bar is the share of the most there ever were on that side.
  function drawMatch() {
    const box = $('matchbar'), m = w.match, p = w.preset; let h = '';
    if (p) { const n = m && m.now || []; h = `<b class="matchname">${esc(p.name)}</b>` + (m ? '<div class="sides">' + m.sides.map((q, k) => { const beast = q.startsWith('vorrgash') ? w.beasts.find(b => (b.side === 2) === (q === 'vorrgash:2')) : null, f = beast ? beast.health : q === 'sweetmaw' ? (w.maw ? Math.min(1, w.maw.kg / (m.kg = Math.max(m.kg || 1, w.maw.kg))) : 0) : n[k] / Math.max(1, m.most[k]); return `<div class="side${n[k] ? '' : ' gone'}"><span class="pic">${sidePic(q, 24)}</span><span>${esc(EcoPresets.sideName(q))}</span><b>${q.startsWith('vorrgash') ? beast ? num(100 * beast.health) + '% health' : m.left === q ? 'won, then left' : 'gone' : q === 'sweetmaw' ? w.maw ? w.maw.kg ? num(w.maw.kg) + ' kg' : 'alive' : 'gone' : num(n[k])}</b><i><em style="width:${num(100 * f)}%"></em></i></div>`; }).join('') + '</div>' : '') + (m && m.over ? `<p>${m.left ? `<b>${esc(EcoPresets.sideName(m.left))}</b> ${/^(people|kind)|s$/.test(m.left) || !/maw|vorr/.test(m.left) ? 'are' : 'is'} the last side left.` : 'Nobody is left.'}</p>` : '') + '<div class="row">' + (m && m.over ? '<button class="btn pri" data-do="story">Read the story</button>' : '') + '<button class="btn" data-do="again">Play it again</button><button class="btn" data-do="surprise">Surprise me</button><button class="btn" data-do="list">Other worlds</button></div>'; }
    box.hidden = !h; if (h !== box.was) box.innerHTML = box.was = h;
  }
  $('fresh').onclick = () => { newWorld((Math.random() * 1e9) | 0); if (tab === 'worlds') drawWorlds(); say('A new world with 16 random species'); };
  GENES.forEach((g, k) => { for (const s of ['ax', 'ay']) $(s).add(new Option(g.name, k)); }); $('ax').value = 0; $('ay').value = 3; $('ax').onchange = $('ay').onchange = () => drawCharts();
  ['c-pop', 'c-pool', 'c-space'].forEach(id => hover($(id)));

  /* THE EYE. cam: the spot it looks at, in squares, how close (z), which way (yaw) and how steep (pitch). */
  const clampCam = () => { if (!wildEye && cam.z < 25) cam.up = 0; cam.z = Math.max(0.75, Math.min(V ? V.maxZ : 14, cam.z)); cam.pitch = Math.max(-0.5, Math.min(1.52, cam.pitch)); const k = Math.max(0, 1 - 0.72 / cam.z), mx = w.W / 2 * (1 - k) * (cam.z < 3 ? 1 : 0), my = w.H / 2 * (1 - k) * (cam.z < 3 ? 1 : 0); cam.x = Math.max(mx, Math.min(w.W - mx, cam.x)); cam.y = Math.max(my, Math.min(w.H - my, cam.y)); };
  const local = (X, Y) => { const r = cv.getBoundingClientRect(); return [(X - r.left) * viewW / r.width, (Y - r.top) * viewH / r.height]; };
  const at = (X, Y) => { aimXY = local(X, Y); return V ? V.at(aimXY[0], aimXY[1]) : [-1, -1, 0]; };
  // right and toward you, as seen now, in squares
  const slide = (u, v) => { const c = Math.cos(cam.yaw), s = Math.sin(cam.yaw); cam.x += u * c + v * s; cam.y += v * c - u * s; clampCam(); };
  function pan(p, q) { const a0 = local(...p), b0 = local(...q), Y = V.target.y, a = V.atHeight(a0[0], a0[1], Y), b = V.atHeight(b0[0], b0[1], Y), far = V.dist / C5; if (a && b && Math.hypot(a[0] - cam.x, a[1] - cam.y) < 2.5 * far && Math.hypot(b[0] - cam.x, b[1] - cam.y) < 2.5 * far) { cam.x += a[0] - b[0]; cam.y += a[1] - b[1]; clampCam(); } else slide(-(q[0] - p[0]) * far / viewH, -(q[1] - p[1]) * far / viewH * 1.5); V.place(0); }
  const turn = (dx, dy) => { cam.yaw -= dx * 0.006; cam.pitch += dy * 0.005; clampCam(); if (V) V.place(0); };
  function zoom(f, X, Y) { const [u, v] = local(X, Y), a = V.at(u, v); cam.z *= f; clampCam(); V.place(0); const b = V.atHeight(u, v, a[2]); if (b && Math.hypot(b[0] - cam.x, b[1] - cam.y) < 3 * V.dist / C5 && a[0] > -20 && a[1] > -20 && a[0] < w.W + 20 && a[1] < w.H + 20) { const m = f > 1 ? 1 : Math.min(1, (cam.z - 0.75) * 2); cam.x += (a[0] - b[0]) * m; cam.y += (a[1] - b[1]) * m; clampCam(); } V.place(0); }
  // ---- The drone of this website, in its easy mode: it goes where you look, and not through the ground. It can dive too.
  let drone = null, dial = 0; const down = {}, stick = [0, 0], FLY = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyE', 'KeyQ'];
  function setDrone(on) {
    if (!V || !!drone === on) return; $('drone').setAttribute('aria-pressed', String(on)); $('dronebox').hidden = !on; for (const k in down) down[k] = false; dial = 0; if (!on) { drone = V.drone = null; const e = V.eye.position; cam.x = Math.max(0, Math.min(w.W, e.x / C5)); cam.y = Math.max(0, Math.min(w.H, e.z / C5)); cam.z = Math.max(cam.z, 4); clampCam(); fit(); return; }
    if (hand) setHand(false); if (brush) setBrush(null); V.place(0); const e = V.eye.position.clone(), T0 = V.target, back = Math.min(1, 260 / Math.max(1, V.dist)); e.lerp(T0, 1 - back); { const g = V.top(Math.max(0, Math.min(w.W, e.x / C5)), Math.max(0, Math.min(w.H, e.z / C5))) + 2; if (e.y < g && !V.under) e.y = g; } drone = new DroneEngine({ at: [e.x, e.y, e.z], size: 1.7, stops: [[0, 0], [0.12, 1.4], [0.4, 12], [1, 220]], world: { ground: (x, z) => { const u = x / C5, v = z / C5; return u >= 0 && v >= 0 && u <= w.W && v <= w.H ? V.ground(u, v) : V.low - 20; }, gravity: 9.80665, air: p => 1.225 * Math.exp(-p[1] / 8500) } });
    Object.defineProperty(drone, 'asked', { get: () => Math.sign(dial) * DroneEngine.speedOf(Math.abs(dial), drone.stops) }); const d = V.target.clone().sub(e); drone.face([d.x, d.y, d.z]); V.drone = drone; fit(); say(small ? 'Push the slider to fly where you look. Drag to look around' : 'W and S set the speed. Drag to look around. Space goes up, Shift or Ctrl down', 9);
  }
  function setDial(v) { dial = Math.max(-1, Math.min(1, v)); if (Math.abs(dial) < 0.02) dial = 0; $('dronedial').value = Math.round(dial * 100); }
  function flyDrone(dt) { if (!drone || !(dt > 0)) return; const on = (...a) => a.some(k => down[k]) ? 1 : 0, i = drone.input; i.climb = Math.max(-1, Math.min(1, on('Space', 'KeyE') - on('ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'KeyQ') + stick[1])); i.turn = on('ArrowRight', 'KeyD') - on('ArrowLeft', 'KeyA'); i.look = on('ArrowUp') - on('ArrowDown'); const k = on('KeyW') - on('KeyS'); if (k) setDial(dial + k * 0.4 * dt); drone.step(dt); const P = drone.where.xyz, M = 900; if (P[0] < -M || P[2] < -M || P[0] > w.W * C5 + M || P[2] > w.H * C5 + M || P[1] > 2600) { drone.where = DroneEngine.Place.from([Math.max(-M, Math.min(w.W * C5 + M, P[0])), Math.min(2600, P[1]), Math.max(-M, Math.min(w.H * C5 + M, P[2]))]); } }
  function drawDrone() { if (!drone) return; const r = drone.readout(), P = drone.where.xyz, u = Math.max(0, Math.min(w.W, P[0] / C5)), v = Math.max(0, Math.min(w.H, P[2] / C5)), top = V.waterTop(u, v), t = `${r.speedText}${dial < 0 ? ' backward' : ''}, ` + (P[1] < top ? `${num(top - P[1], 1)} m under water` : `${num(P[1] - V.top(u, v))} m up`); $('dronesays').textContent = t + (P[1] < top && r.speed > 0.05 ? '. Not real flight: a quadcopter cannot fly under water' : r.reality.text ? '. ' + r.reality.text : ''); }
  const touch = new Map(); let travelled = 0, many = false, panning = false; cv.addEventListener('contextmenu', e => e.preventDefault()); cv.addEventListener('pointerleave', () => { hoverAt = seen = null; });
  let twist = 0; cv.addEventListener('pointerdown', e => { if (!V) return; cv.setPointerCapture(e.pointerId); if (!touch.size) { travelled = 0; many = false; } touch.set(e.pointerId, [e.clientX, e.clientY]); if (touch.size > 1) many = true; brushAt = splashAt = null; wetWay = []; if (many && held && !held.fly && !held.tapped) drop(true); held0 = [e.clientX, e.clientY]; const side = e.button === 1 || e.button === 2 || !hand && !brush && (e.shiftKey || e.ctrlKey); twist = side && e.button !== 1; panning = side; if (hand && !ahead && !many && !side) { if (held && held.fly) { held.fly.t0 = -1e9; soar(); } const p = at(e.clientX, e.clientY); if (!held) { grab(...p, e.pointerType !== 'mouse'); if (held) { held.tapped = false; } } else if (!held.fly) carry(...p); } if (brush && !ahead && !many && !side) { const p = [e.clientX, e.clientY]; setTimeout(() => { if (brush && !many && !brushAt) stroke(...p); }, 70); } });       // a short wait, so that two fingers can still zoom

  cv.addEventListener('pointermove', e => {
    hover0 = aim ? at(e.clientX, e.clientY) : null;
    if (e.pointerType === 'mouse') hoverAt = [e.clientX, e.clientY]; const p = touch.get(e.pointerId); if (!p) { if (held && held.tapped && !held.fly && e.pointerType === 'mouse') { held0 = [e.clientX, e.clientY]; carry(...at(e.clientX, e.clientY)); } return; }
    const q = [e.clientX, e.clientY];
    if (drone) { if (touch.size === 1) drone.turn(-(q[0] - p[0]) * 0.003, (q[1] - p[1]) * 0.003); touch.set(e.pointerId, q); return; }
    if (panning && !many) { if (twist) turn(q[0] - p[0], q[1] - p[1]); else pan(p, q); freeUntil = performance.now() + 5000; travelled += 9; touch.set(e.pointerId, q); return; }
    if (held && held.fly) return; if (held && touch.size === 1 && !panning && !many) { held0 = [e.clientX, e.clientY]; carry(...at(e.clientX, e.clientY)); }
    else if (touch.size === 1 && hand && wetful && !ahead && !panning && !many) { const t = performance.now(), W = at(...q); wetWay = wetWay.filter((o, i, l) => t - o[0] < 110 || i >= l.length - 2); wetWay.push([t, ...W]); if (travelled > 8) splash(...q); }
    else if (touch.size === 1 && brush && !ahead) { if (!many) { const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 6)); for (let j = 1; j <= n; j++) stroke(p[0] + (q[0] - p[0]) * j / n, p[1] + (q[1] - p[1]) * j / n); } }
    else if (touch.size === 1) { freeUntil = performance.now() + 5000; if (wildEye) { followWild(false); wildWas = ''; } pan(p, q); }
    else if (touch.size === 2) { const o = [...touch].find(([id]) => id !== e.pointerId)[1], before = Math.hypot(p[0] - o[0], p[1] - o[1]), after = Math.hypot(q[0] - o[0], q[1] - o[1]); if (before > 10) { let a = Math.atan2(q[1] - o[1], q[0] - o[0]) - Math.atan2(p[1] - o[1], p[0] - o[0]); a -= 6.2832 * Math.round(a / 6.2832); cam.yaw -= a; cam.pitch += (q[1] - p[1]) * 0.0022; clampCam(); if (V) V.place(0); zoom(after / before, (q[0] + o[0]) / 2, (q[1] + o[1]) / 2); } freeUntil = performance.now() + 5000; }        // two fingers: pinch, turn and tilt
    travelled += Math.hypot(q[0] - p[0], q[1] - p[1]); touch.set(e.pointerId, q); clampCam();
  });
  const lift = e => {
    if (ahead) { touch.clear(); held = null; return; } if (drone) { touch.delete(e.pointerId); return; }
    if (held) {
      touch.delete(e.pointerId); if (held.fly || panning) return; if (many && held.tapped) return;        // two fingers move the map while you hold something
      if (!held.tapped && travelled <= 8 && e.type === 'pointerup') { held.tapped = true; say(`You hold ${held.camp ? 'the camp' : held.name}. ${e.pointerType === 'mouse' ? 'Click' : 'Tap'} where it should go. The world waits`, 60); return; }
      note = ''; $('hint').hidden = true; drop(e.type === 'pointercancel'); held0 = null; return;
    }
    if (hand && wetful && !many && !panning && travelled > 8 && e.type === 'pointerup') flingWater();
    if (!touch.delete(e.pointerId) || e.type === 'pointercancel' || many || travelled > 8 || brush) return; if (hand) { if (wetful && !panning) splash(e.clientX, e.clientY); return; }
    const [x, y] = at(e.clientX, e.clientY), out = x < 0 || y < 0 || x >= w.W || y >= w.H; if (out && (marking || aim || placing)) return;
    if (marking) return markPrey(x, y);
    if (aim === 'maw') { setAim(null); if (w.maw) moveMaw(x, y); else if (w.water[w.cellOf(x, y)] > Eco.BUCKET + 60) say(EcoPlants.NAME + ' cannot grow in water', 5); else sprouted(w.sprout(Math.max(3, Math.min(w.W - 3, x)), Math.max(3, Math.min(w.H - 3, y)))); return; }
    if (aim) return strike(aim, x, y);
    if (placing) return kind === 'people' ? releaseFolk(x, y) : release(x, y);
    const got = pick(e.pointerType !== 'mouse'), best = typeof got === 'number' ? find(got) : -1, who = typeof got === 'string' ? w.people.list.find(p => 'p' + p.id === got) : null, wing = typeof got === 'string' && got[0] === 'w' ? spotsOf.get(got)[4] : null; if (wing) { wildPick = wing.id; wildEye = false; picked = lit = null; pickedPerson = null; wildWas = ''; open('zoo'); drawWildList(); return; } if (wildPick !== null) { wildPick = null; wildEye = false; cam.up = 0; wildWas = ''; } if (out && best < 0 && !who) return;
    if (who) { pickedPerson = who.id; picked = lit = null; folkWas = ''; open('people'); return; }
    pickedPerson = null;
    if (best >= 0) { picked = w.a.id[best]; chosen = lit = w.a.sp[best]; open('species'); }
    else { picked = lit = null; const c = w.cellOf(x, y), g = plantAt(c), A = Eco.CELL * Eco.CELL; say(`${LANDNAME[w.landAt(c)] || Eco.LANDS[w.landAt(c)]}. ${num(w.tempAt(c))} °C, ${num(w.height[c] * 1000)} m up. ${num(w.water[c])} mm of water${w.snow[c] > 1 ? ', ' + num(w.snow[c]) + ' mm as snow' : ''}. Per m²: ${num(w.grass[c] / A, 2)} kg grass, ${num(w.shrub[c] / A, 2)} kg shrubs, ${w.tree[c] > 0 ? num(w.tree[c] / A, 2) + ' kg trees, ' : ''}${num(w.fungi[c] / A, 2)} kg fungi.`, 6); if (g !== null) { $('hint').textContent = note = `${w.sorts[g].name}. ` + note; choosePlant(g); } }
  };
  cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
  cv.addEventListener('wheel', e => { e.preventDefault(); if (!V) return; const d = e.deltaY * (e.deltaMode ? 20 : 1); if (drone) setDial(dial - Math.max(-80, Math.min(80, d)) * 0.0006); else if (held && !held.fly) raise(Math.exp(-d * 0.003)); else zoom(Math.exp(-d * 0.0025), e.clientX, e.clientY); }, { passive: false });
  $('zoom').onclick = e => { const b = e.target.closest('[data-z],[data-cam]'); if (!b || ahead || !V) return; if (drone) setDrone(false); const r = cv.getBoundingClientRect(); if (b.dataset.cam === 'left' || b.dataset.cam === 'right') { cam.yaw += b.dataset.cam === 'left' ? 0.4 : -0.4; clampCam(); return; } if (b.dataset.cam === 'tilt') { cam.pitch = cam.pitch > 1.2 ? 0.82 : cam.pitch > 0.6 ? 0.3 : cam.pitch > 0.15 ? 0.02 : 1.5; clampCam(); say(cam.pitch > 1.2 ? 'From straight above' : cam.pitch > 0.6 ? 'From above' : cam.pitch > 0.15 ? 'From low down' : 'From the ground', 3); return; } if (b.dataset.cam === 'all') { Object.assign(cam, { x: w.W / 2, y: w.H / 2, z: 1, yaw: 0, pitch: 0.82 }); return; }
    let near0 = null; if (+b.dataset.z > 1) {          // go in where someone is: the nearest person or animal to the middle
      let near = null, bd = 1e9; const try_ = (x, y, m) => { const d = Math.hypot(x - cam.x, y - cam.y) * m; if (d < bd) { bd = d; near = [x, y]; } }; for (const p of w.people.list) try_(p.x, p.y, 0.5); for (let i = 0; i < w.n; i++) try_(w.a.x[i], w.a.y[i], 1); if (near && bd > 0.12 * w.W / cam.z) near0 = near; }
    zoom(+b.dataset.z, r.left + r.width / 2, r.top + r.height / 2); if (near0) { cam.x = near0[0]; cam.y = near0[1]; clampCam(); } if (V.dist < 260) say('The words say what each one did today'); };
  $('drone').onclick = () => { if (!ahead) setDrone(!drone); }; $('droneoff').onclick = () => setDrone(false); $('dronedial').oninput = e => setDial(e.target.value / 100); for (const [id, v] of [['droneup', 1], ['dronedown', -1]]) { const b = $(id); b.onpointerdown = e => { b.setPointerCapture(e.pointerId); stick[1] = v; }; b.onpointerup = b.onpointercancel = () => { stick[1] = 0; }; b.oncontextmenu = e => e.preventDefault(); } $('handup').onclick = () => raise(1.6); $('handdown').onclick = () => raise(0.625);
  // The picture alone, over the whole window.
  const bigView = on => { $('cv').classList.toggle('full', on); document.body.classList.toggle('bigview', on); $('bigger').setAttribute('aria-pressed', String(on)); document.documentElement.style.overflow = on ? 'hidden' : ''; fit(); }; $('bigger').onclick = () => bigView(!$('cv').classList.contains('full'));
  addEventListener('keyup', e => { down[e.code] = false; }); addEventListener('blur', () => { for (const k in down) down[k] = false; });
  addEventListener('keydown', e => {
    if (/INPUT|SELECT|SUMMARY|TEXTAREA/.test(e.target.tagName) && e.target.id !== 'dronedial' || e.target.tagName === 'BUTTON' && !drone) return;
    if (ahead) return; if (drone && FLY.includes(e.code) && !e.metaKey && !e.altKey) { down[e.code] = true; e.preventDefault(); return; }
    if (!drone && /^Arrow/.test(e.code)) { e.preventDefault(); const s = V.dist / C5 * 0.06; slide(e.code === 'ArrowRight' ? s : e.code === 'ArrowLeft' ? -s : 0, e.code === 'ArrowDown' ? s : e.code === 'ArrowUp' ? -s : 0); return; }
    if (e.key === 'Escape' && drone) return setDrone(false); if (e.key === 'Escape' && $('cv').classList.contains('full')) return bigView(false);
    if (e.code === 'Space') { e.preventDefault(); $('play').click(); } else if (e.key === 'Escape') { if (held && !held.fly) { drop(true); note = ''; $('hint').hidden = true; $('handshake').hidden = true; } else if (hand) setHand(false); if (placing) setPlacing(false); if (aim) setAim(null); if (brush) setBrush(null); if (marking) { setMark(false); if (w.beasts[0]) w.beasts[0].waits = false; } }
  });
  // With room, the key stands beside the map. On a phone it is the first tab, right under the map.
  const wide = matchMedia('(min-width:1100px)');
  function place() {
    const on = wide.matches; $('t-key').hidden = on; (innerWidth <= 960 ? $('where') : document.querySelector('.countrow')).append($('t-key')); (on ? $('side') : $('panels')).append($('key')); 
    if (innerWidth <= 960) document.querySelector('.stage').after($('matchbar')); else $('endbar').after($('matchbar'));        // on a phone only the map and its own controls stay on screen
    for (const [k, v] of [['role', 'tabpanel'], ['aria-labelledby', 't-key']]) if (on) $('key').removeAttribute(k); else $('key').setAttribute(k, v);
    keyWas = ''; open(on && tab === 'key' ? 'zoo' : tab); if (w) fit();
  }
  wide.addEventListener('change', place); matchMedia('(max-width:960px)').addEventListener('change', place);
  if (window.ResizeObserver) new ResizeObserver(() => { document.documentElement.style.setProperty('--stage', innerWidth <= 960 && innerHeight > 560 ? document.querySelector('.stage').offsetHeight + 8 + 'px' : '8px'); }).observe(document.querySelector('.stage'));
  addEventListener('resize', () => { fit(); if (tab === 'charts') drawCharts(); });

  // ---- Where the numbers come from
  $('laws').tBodies[0].innerHTML = [
    ['Resting heat', '3.4 M^0.75 watts', 'Kleiber, The Fire of Life, 1961'],
    ...(WILD ? [['Swimming', '2.15 M^−0.25 J for each kg and meter', 'Williams 1999, as quoted by Fish 2000; the cheapest speed goes with M^0.17 (Videler)']] : []),
    ...(WILD ? [['Fish at rest', 'ln R = 15.7 − 5020 ÷ T at 50 g, and with M^0.80', 'Clarke and Johnston 1999; T in kelvin, R in mmol of oxygen an hour']] : []),
    ...(WILD ? [['Flapping flight', '71 M^0.81 W', 'my fit: a red knot of 128 g burned 13.5 W in a wind tunnel (Kvist and others 2001), and power goes with about M^0.81 across birds (Swanson and Garland 2009, as quoted)']] : []),
    ...(WILD ? [['Speed of birds', '15.9 M^0.13 m/s', 'Alerstam and others 2007, 138 species']] : []),
    ...(WILD ? [['Gliding', 'sinks 0.81 m/s at 0.7 kg', 'a Harris’s hawk in a wind tunnel, Tucker and Heine 1990; other sizes scaled with M^(1/6)']] : []),
    ...(WILD ? [['Longest dive', '3.61 M^0.735 minutes', 'a fit over 9 kinds of auks (Canadian Journal of Zoology, z99-157)']] : []),
    ['Climbing', 'M × 9.81 × height ÷ 0.25', 'work against gravity, with the efficiency of about 0.25 that Margaria (1938) found on steep slopes'],
    ['Death from a fall (people)', 'half at 14.6 m, 9 in 10 at 25.6 m', 'the 48 and 84 feet usually quoted in papers on injuries'],
    ['Slope that loose ground can keep', '34°', 'angle of repose of dry sand'],
    ['Walking', '10.7 M^−0.316 joules per kg and meter', 'Taylor, Heglund and Maloiy 1982'],
    ['Distance walked in a day', 'grows as M^0.25', 'Garland 1983; Carbone and others 2005'],
    ['Seeing', '5 to 15% of resting energy, measured in fish', 'Moran, Softley and Warrant 2015'],
    ['Hunters after a restart', '10,000 kg of prey feed about 90 kg of one kind of hunter', 'Carbone and Gittleman 2002'],
    ['People: fewer where little grows', 'in step with yearly plant growth', 'Tallavaara and others 2018; growth from Lieth 1975'],
    ['Keeping warm', 'heat use rises in a straight line below the comfortable range', 'Scholander and others 1950'],
    ['Food taken up', '45% of plants, 85% of flesh', 'Yodzis and Innes 1992'],
    ['Most energy taken in, day after day', '5 times resting heat', 'My choice, guided by Peterson, Nagy and Diamond 1990: most animals spend 1.5 to 5 times, at most about 7. They measured energy spent, not food eaten'],
    ['Energy in a body', 'about 7 MJ per kg alive, 20 MJ per kg dry', 'Round numbers I chose. Not checked against a paper'],
    ['Growth', 'dm/dt = a m^0.75 (1 − (m/M)^0.25), with a about 0.25 g^0.25 a day', 'West, Brown and Enquist 2001'],
    ['Longest life', '4.88 M^0.153 years, with M in grams', 'de Magalhães and others 2007'],
    ['Size of prey', 'hunters over 21.5 kg take prey near their own mass, smaller ones take prey under half of it', 'Carbone and others 1999'],
    ['Fewer large animals in a group', 'as M^−0.75', 'Damuth 1981'],
    ['Plant growth', '1.4 g of dry matter per MJ of sunlight caught', 'Monteith 1977'],
    ['Shade under leaves', 'Beer–Lambert law, 0.50 for grass and 0.56 for shrubs', 'Zhang and others 2014'],
    ['Growth and warmth', '1 / (1 + exp(1.315 − 0.119 T))', 'Lieth’s Miami model, 1975'],
    ['Shortages', 'the scarcest need sets the pace', 'Liebig’s law of the minimum'],
    ['Decay and warmth', '1.72 times faster for every 10 °C', 'Raich’s soil respiration model'],
    ['What microbes keep', '27% of what they eat', 'Sinsabaugh and others 2016'],
    ['Sunlight', 'by day of the year at 45° north', 'FAO-56, Allen and others 1998'],
    ['Clouds', 'sunlight × (1 − 0.75 N^3.4)', 'Kasten and Czeplak 1980'],
    ['Evaporation', '0.65 s/(s + γ) × sunlight', 'De Bruin 1987, after Makkink 1957, as used by KNMI'],
    ['Water in the soil', '150 mm; evaporation slows below 75% of that', 'Manabe 1969. A choice in that model, not a measurement'],
    ['Snowmelt', '2.7 mm a day for each °C, middle of 1.8 to 3.7', 'US Army Corps of Engineers, EM 1110-2-1406'],
    ['Sunlight reflected', '80% by fresh snow, 25% by grass', 'standard albedo tables'],
    ['People: energy in a day', '2.02 times resting, the mean of Hadza women (1.78) and men (2.26)', 'Pontzer and others 2012'],
    ['People: years left', '37.7 at age 15 and 20.7 at age 45 for foragers. In old age the risk of dying doubles every 8.1 years. The curve is fitted to these', 'Gurven and Kaplan 2007'],
    ['People: children per woman', '5.6 for foragers and 6.6 for farmers', 'Bentley and others 1993'],
    ['People: room', 'births and newcomers slow down as the land fills', 'the logistic law of Verhulst 1838'],
    ['People: hunting', 'rare prey is mostly left alone', 'Holling’s type III response, 1959'],
    ['People: shape of the risk of dying', 'dangerous first years, a steady risk, then old age', 'Siler 1979'],
    ['Crater', '1.161 (ρi/ρt)^(1/3) L^0.78 v^0.44 g^−0.22 sin^(1/3)θ × 1.25', 'Collins, Melosh and Marcus 2005'],
    ['Volcano haze', 'cools by about 0.5 °C after an eruption like Pinatubo and fades over about a year. Simplified: here it is coldest at once. Really the cooling peaks about a year after the eruption and lasts 2 to 3 years', 'Parker and others 1996; Robock 2000'],
    ['Wind and people', 'the share who die at each tornado class, outdoors and in ordinary homes, and that a warning cuts it about three times', 'Rumpf, Lewis and Atkinson 2017; Simmons and Sutter 2005'],
    ['Meteor blast', 'pressure falls with distance from the energy of the fall, with 75,000 Pa at 290 m for a thousand tons of TNT', 'Collins, Melosh and Marcus 2005'],
    ['Meteor heat', '0.3% of the energy leaves as heat rays. Dry grass burns at 0.38 MJ/m² for a million tons of TNT', 'Collins, Melosh and Marcus 2005, after Glasstone and Dolan 1977'],
    ['Earthquake deaths', 'the share who die at each step of the Mercalli scale, from Chinese earthquakes. The biggest aftershock is about 1.2 magnitudes weaker', 'Wu, Jin and Pan 2015, in Rumpf and others 2017; Båth 1965'],
    ['Deep water', 'the share who die levels off at 34% above about 4 m', 'Boyd and others 2005, in Jonkman and others 2009'],
    ['Ash on roofs', '10 cm of wet ash presses with 1 to 2 kPa, and 1 in 10 people under a fallen roof die', 'US Geological Survey; Pomonis and others 1999, in Rumpf and others 2017'],
    ['Wind chill', 'how cold a wind feels', 'United States and Canada, 2001'],
    ['Asteroid winter', 'land up to 28 °C colder, and over a year too dark for plants', 'Bardeen and others 2017'],
    ['Plague', 'can catch it, has it, had it', 'the scheme of Kermack and McKendrick 1927'],
    ['Inheritance', 'one copy of each gene from each parent, at random', 'Mendel']
  ].map(r => '<tr>' + r.map(c => '<td>' + esc(c).replace(/\^(−?[\d.]+)/g, '<sup>$1</sup>') + '</td>').join('') + '</tr>').join('');

  function begin(d) {
    newWorld(small ? 7 : 9); recall(d && d.lab);
    if (d && d.climate) w.climate = d.climate; if (d && d.lab && d.lab.length >= NG) lab = d.lab.concat(Eco.WAY0.slice(d.lab.length - NG));
    if (d && typeof d.anger === 'number') anger = d.anger; if (d && d.lab || !typed) { typed = !!(d && d.name); $('labname').value = (d && d.name) || (ZOO.same(lab) || { name: Eco.nameSpecies(lab) }).name; } syncFolk(); syncWeather(); syncLab(); syncPlant(); howTo(); rules(); for (const q of ['callpower', 'callsize', 'force', 'hazdays', 'howmany']) $(q).oninput({ target: $(q) }); $('ff').oninput(); $('power').oninput({ target: $('power') });
    begun = true; drawKept(); store(); tab = (d && d.tab) || 'zoo'; place(); sync(); requestAnimationFrame(t => { last = t; frame(t); });
  }
  window.T3 = { wild: id => { wildPick = id; followWild(true); }, cam, V, get w() { return w; }, get drone() { return drone; }, get held() { return held; }, at, spotsOf };        // for the tests
  const hot = window.claude && window.claude.hot;       // on claude.ai, keep your settings when a new version loads
  if (hot && hot.snapshot) hot.snapshot(() => ({ climate: w.climate, lab, anger, name: typed ? $('labname').value : '', tab }));
  if (hot && hot.ready) hot.ready(begin); else begin(hot && hot.data);
})();
