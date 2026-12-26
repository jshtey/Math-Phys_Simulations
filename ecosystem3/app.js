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

  let w, seed, looks, hist, every, running = true, rate = 30, show = 'land', night = false, picked = null, chosen = null, lit = null, allKinds = false, placing = false, begun = false, note = '', noteEnd = 0, tab = 'key', lastBlocked = 0, fullUntil = 0;
  let lab = Eco.PLAIN.concat(Eco.WAY0), group = 1, ahead = null, aim = null, pickedPerson = null;
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const num = (v, d = 0) => v.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d }).replace(/^-(?=[0.]*$)/, '');
  const kg = v => v < 10 ? num(v, 1) : num(v);

  function newWorld(s, preset) {
    if (!preset && w && w.preset) { w.climate = null; $('arrivals').checked = arrivalsWas; w.still = false; }      // after a ready-made world, the usual climate comes back
    const climate = w && (w.shift ? Object.assign({}, w.climate, { temp: w.climate.temp - w.shift }) : w.climate), arrivals = w && w.still ? w.arrivals : $('arrivals').checked, neutral = !$('selection').checked;
    seed = s; w = Eco.World({ W: small ? 194 : 276, H: small ? 166 : 174, matter: 0.35, seed, cap: small ? 3500 : 6000, arrivals, neutral, lands: preset ? true : $('mixedland').checked, coast: !preset, thirst: preset ? true : $('thirst').checked, ways: preset ? true : $('ways').checked });
    EcoPlants.add(w); EcoDisasters.add(w); EcoStuff.add(w); EcoPeople.add(w, { cap: small ? 400 : 700 }); EcoBeast.add(w); EcoNature.add(w); EcoLand.add(w); EcoPresets.add(w); EcoStory.add(w); EcoBook.add(w); w.auto = $('auto').checked; w.mutation = +$('mut').value / 1000; rules();
    if (climate) w.climate = climate;
    looks = []; pickedPlant = null; plantsWas = null; if (brush && brush.startsWith('plant:')) setBrush(null); hist = []; every = 5; picked = chosen = lit = null; allKinds = false; lastBlocked = 0; $('arrivals').checked = arrivals; tree.z = tree.x = tree.y = 0; shown.clear(); cam = { x: w.W / 2, y: w.H / 2, z: 1 };
    if (preset) { w.arrivals = $('arrivals').checked = false; EcoPresets.build(w, preset); w.preset = preset; } else w.start(16);
    if (hand) setHand(false); pickedPerson = ahead = aim = null; $('ffsum').hidden = true; if (!preset && $('withpeople').checked) w.people.arrive(); w.beginStory(preset && preset.name, preset && preset.says); shadeLand(); paint(); record(); fit(); refresh();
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

  // ---- The map
  const cv = $('view'), ctx = cv.getContext('2d'), land = document.createElement('canvas'), lctx = land.getContext('2d'), air = document.createElement('canvas'), actx = air.getContext('2d');
  let img, airImg, relief, cam, px = 1;
  function shadeLand() {      // light from the upper left, for the shape of the hills
    const { W, H } = w; relief = new Float32Array(w.N); land.width = W; air.width = W + 2; land.height = air.height = H; veil = -1; img = lctx.createImageData(W, H); airImg = actx.createImageData(W + 2, H); seedSpots(); coverWas = '';
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, a = w.height[((y + H - 1) % H) * W + (x + W - 1) % W]; relief[i] = Math.max(0.6, Math.min(1.45, 1 + 9 * (w.height[i] - a))); }
  }
  function fit() {
    // Nothing stands on the map. Its labels and buttons go beside it if the window leaves room there, else above it or in a narrow column.
    const phone = innerWidth <= 960, box = $('cv').clientWidth, tall = phone ? innerHeight * 0.42 : innerHeight - 380, want = Math.max(260, tall) * w.W / w.H, form = box - want >= 230 ? 'beside' : phone || box - want >= 52 ? 'column' : 'above', width = Math.max(200, Math.min(box - (form === 'column' ? 50 : 0), want)), dpr = Math.min(2, devicePixelRatio || 1); $('cv').dataset.form = form;
    cv.style.aspectRatio = w.W + '/' + w.H; cv.style.width = width + 'px'; cv.width = Math.round(width * dpr); cv.height = Math.round(width * dpr * w.H / w.W); px = cv.width / w.W;
    document.documentElement.style.setProperty('--stage', innerWidth <= 960 && innerHeight > 560 ? document.querySelector('.stage').offsetHeight + 8 + 'px' : '8px');
  }
  const mix = (a, b, t) => a + (b - a) * t;
  const ramp = (t, stops) => { t = Math.max(0, Math.min(0.9999, t)) * (stops.length - 1); const k = t | 0, a = stops[k], b = stops[k + 1]; return [mix(a[0], b[0], t - k), mix(a[1], b[1], t - k), mix(a[2], b[2], t - k)]; };
  const RAMPS = { water: [[34, 32, 40], [28, 66, 112], [51, 140, 237], [190, 222, 255]], soil: [[24, 24, 34], [120, 82, 12], [240, 190, 80]], fungi: [[24, 24, 34], [130, 40, 82], [250, 150, 195]], dead: [[24, 24, 34], [120, 82, 12], [240, 190, 80]], temp: [[60, 120, 225], [150, 180, 215], [128, 128, 136], [215, 150, 110], [225, 85, 50]] };
  const GROUND = [null, [226, 205, 150], [124, 121, 124], [52, 84, 62], [222, 184, 112], [18, 70, 104]];      // sand, rock, wet peat, desert, sea bed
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
        const tc = Math.min(0.9, w.canopy[i] * 1.05); if (tc > 0) { const v = tc > 0.2 && sheds(w.sorts[w.kindT[i]]) ? leaf(i, lapseNow(i)) : 0; r = mix(r, v === 1 ? 138 : v ? 98 : 22, tc); g = mix(g, v === 1 ? 92 : v ? 88 : 62, tc); b = mix(b, v === 1 ? 42 : v ? 66 : 38, tc); }
        const l = relief[i]; r *= l; g *= l; b *= l;
        if (field[i] === 2) { r = mix(r, 122, 0.8); g = mix(g, 114, 0.8); b = mix(b, 108, 0.8); }
        else if (field[i]) { const k = ((i / w.W | 0) & 1 ? 0.62 : 0.4) * (0.4 + 0.6 * gr); r = mix(r, 214, k); g = mix(g, 176, k); b = mix(b, 74, k); }
        const shore = pond > 0.12 ? Math.max(0, 1 - Math.abs(pond - 0.3) / 0.2) * 0.75 : 0, deep = Math.min(1, Math.max(0, w.water[i] - Eco.BUCKET - 60) / 500); r = mix(r, 34 - 16 * deep, pond); g = mix(g, 104 - 46 * deep, pond); b = mix(b, 150 - 44 * deep, pond); if (kind === 5) { const v = 0.06 * Math.sin((i % w.W) * 0.31 + (i / w.W | 0) * 0.17); r = mix(r, 10, 0.55); g = mix(g, 74 + 90 * v, 0.6); b = mix(b, 128 + 90 * v, 0.6); } r = mix(r, 196, shore); g = mix(g, 182, shore); b = mix(b, 138, shore);        // a sandy edge where the water gets shallow
        r = mix(r, 205 * Math.min(1.15, l), sn); g = mix(g, 214 * Math.min(1.15, l), sn); b = mix(b, 228 * Math.min(1.1, l), sn);
        if (w.ice && w.ice[i] > 0) { const q = Math.min(0.88, 0.35 + w.ice[i] / 12); r = mix(r, 190, q); g = mix(g, 220, q); b = mix(b, 238, q); }
        if (w.scorch[i] > 0) { const q = 0.82 * w.scorch[i] * (1 - 0.6 * gr); r = mix(r, 30, q); g = mix(g, 24, q); b = mix(b, 22, q); } if (w.ash[i] > 0) { const q = Math.min(0.88, w.ash[i] * 9); r = mix(r, 126 * l, q); g = mix(g, 122 * l, q); b = mix(b, 124 * l, q); }
        if (w.snow[i] > 2.5 * Eco.SNOW_FULL) { const q = Math.min(0.55, (w.snow[i] / Eco.SNOW_FULL - 2.5) / 8); r = mix(r, 196 * l, q); g = mix(g, 214 * l, q); b = mix(b, 246 * l, q); }      // deep drifts look bluer
        if (w.mud[i] > 0) { const q = 0.35 + 0.5 * w.mud[i]; r = mix(r, 84 * l, q); g = mix(g, 58 * l, q); b = mix(b, 36 * l, q); } if (w.salt[i] > 0.05) { const q = Math.min(0.85, 0.2 + 0.6 * w.salt[i]) * (1 - 0.5 * gr); r = mix(r, 236 * l, q); g = mix(g, 238 * l, q); b = mix(b, 244 * l, q); }
        if (w.glow[i]) { const h = w.glow[i] / 12 * (0.75 + 0.25 * chance(i + w.day)); r = 255; g = mix(70, 215, h * h); b = mix(20, 90, h * h * h); } else if (lava[i] > 0) { const h = Math.max(0, (lava[i] - 60) / 300); r = mix(38, 255, h); g = mix(32, 96, h * h); b = 34; }
        if (w.burning.has(i)) { r = 255; g = 120 + 90 * ((i * 7) % 5) / 5; b = 30; }
      } else {
        const v = show === 'water' ? (w.water[i] + w.snow[i]) / 300 : show === 'soil' ? w.soil[i] / A / 1.1 : show === 'fungi' ? w.fungi[i] / A / 0.4 : show === 'dead' ? (w.litter[i] + w.flesh[i]) / A / 0.4 : (w.tempAt(i) + 20) / 60;
        [r, g, b] = ramp(v, RAMPS[show]); const l = mix(1, relief[i], 0.5); r *= l; g *= l; b *= l;
      }
      d[j] = r; d[j + 1] = g; d[j + 2] = b; d[j + 3] = 255;
    }
    lctx.putImageData(img, 0, 0);
  }
  /* What stands on the land: bushes, tufts of grass, crops, ripples and snowdrifts. One is drawn for some of the squares, where the simulation has that plant or water, and as big as there is of it.
     It is a picture only. It is drawn a few times a second on a canvas of its own, so that it does not slow the animals down. DESIGN. */
  const cover = document.createElement('canvas'), cctx = cover.getContext('2d'), plants = new Map(); let spots = [], coverWas = '', coverAt = 0, grain = null;
  const chance = k => { const v = Math.sin(k * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
  function seedSpots() { spots = []; for (let y = 0, k = 0; y < w.H; y += 2) for (let x = 0; x < w.W; x += 2, k++) spots.push([Math.min(w.W - 0.6, x + 2 * chance(k)), Math.min(w.H - 0.6, y + 2 * chance(k + 0.5)), chance(k + 0.25)]); }
  const PLANT = {
    // A leafy tree, a fir for the cold, a palm for the heat, a cactus for shrubs in the desert, reeds, rocks and dunes.
    oak: g => { g.fillStyle = '#4a3220'; g.fillRect(-0.13, 0.1, 0.26, 0.6); for (const [c, q, o] of [['#0c2415', 1.12, 0], ['#1f5a31', 1, 0], ['#2f7a3e', 0.74, -0.1], ['#56a04c', 0.4, -0.24]]) { g.fillStyle = c; for (const [x, y, R] of [[-0.36, -0.08, 0.4], [0.36, -0.06, 0.4], [0, -0.42, 0.48]]) { g.beginPath(); g.arc(x + o * 0.6, y + o, R * q, 0, 6.2832); g.fill(); } } },
    fir: g => { g.fillStyle = '#4a3220'; g.fillRect(-0.1, 0.35, 0.2, 0.4); for (const [c, k] of [['#0a2018', 1.12], ['#1c5240', 1]]) { g.fillStyle = c; for (const [y, q] of [[0.45, 0.62], [0.08, 0.5], [-0.28, 0.36]]) { g.beginPath(); g.moveTo(-q * k, y + 0.03); g.lineTo(0, y - 0.72 * k); g.lineTo(q * k, y + 0.03); g.closePath(); g.fill(); } } g.fillStyle = '#3f8464'; for (const [y, q] of [[0.36, 0.42], [0, 0.32], [-0.36, 0.2]]) { g.beginPath(); g.moveTo(-q, y); g.lineTo(-0.05, y - 0.45); g.lineTo(0, y); g.closePath(); g.fill(); } },
    oakfall: g => { g.fillStyle = '#4a3220'; g.fillRect(-0.13, 0.1, 0.26, 0.6); for (const [c, q, o] of [['#3a1a0c', 1.12, 0], ['#a4471c', 1, 0], ['#d9772a', 0.74, -0.1], ['#f2b441', 0.4, -0.24]]) { g.fillStyle = c; for (const [x, y, R] of [[-0.36, -0.08, 0.4], [0.36, -0.06, 0.4], [0, -0.42, 0.48]]) { g.beginPath(); g.arc(x + o * 0.6, y + o, R * q, 0, 6.2832); g.fill(); } } },
    oakbare: g => { g.lineCap = 'round'; for (const [c, k] of [['#20150e', 1.7], ['#86694f', 1]]) { g.strokeStyle = c; for (const [W, L] of [[0.17, [[0, 0.7, 0, -0.15]]], [0.1, [[0, 0.1, -0.5, -0.45], [0, 0, 0.5, -0.5], [0, -0.15, -0.1, -0.85]]], [0.06, [[-0.28, -0.2, -0.65, -0.15], [0.26, -0.24, 0.7, -0.15], [-0.05, -0.5, 0.28, -0.85], [-0.38, -0.35, -0.35, -0.75]]]]) { g.lineWidth = W * k; g.beginPath(); for (const [x, y, u, v] of L) { g.moveTo(x, y); g.lineTo(u, v); } g.stroke(); } } },
    crack: g => { g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 0.09; g.lineCap = 'round'; g.beginPath(); g.moveTo(-0.8, 0.2); g.lineTo(-0.2, -0.05); g.lineTo(0.15, 0.15); g.lineTo(0.8, -0.25); g.moveTo(-0.2, -0.05); g.lineTo(-0.05, -0.5); g.stroke(); },
    firsnow: g => { PLANT.fir(g); g.fillStyle = '#f2f7ff'; for (const [y, q] of [[0.2, 0.34], [-0.14, 0.28], [-0.5, 0.22]]) { g.beginPath(); g.moveTo(-q, y); g.lineTo(0, y - 0.42); g.lineTo(q, y); g.quadraticCurveTo(0, y - 0.16, -q, y); g.fill(); } },
    palm: g => { g.lineCap = 'round'; g.strokeStyle = '#6d4d2c'; g.lineWidth = 0.17; g.beginPath(); g.moveTo(0.1, 0.72); g.quadraticCurveTo(-0.12, 0.2, 0, -0.3); g.stroke(); for (const [c, W] of [['#0f3a20', 0.3], ['#3d9a4a', 0.18]]) { g.strokeStyle = c; g.lineWidth = W; g.beginPath(); for (const [x, y] of [[-0.85, -0.05], [-0.7, -0.6], [0, -0.95], [0.7, -0.6], [0.85, -0.05]]) { g.moveTo(0, -0.34); g.quadraticCurveTo(x * 0.6, y - 0.3, x, y); } g.stroke(); } },
    cactus: g => { g.lineCap = 'round'; g.lineJoin = 'round'; for (const [c, W] of [['#12351f', 0.42], ['#3f8f50', 0.28]]) { g.strokeStyle = c; g.lineWidth = W; g.beginPath(); g.moveTo(0, 0.55); g.lineTo(0, -0.6); g.moveTo(0, 0.12); g.lineTo(-0.42, 0.12); g.lineTo(-0.42, -0.25); g.moveTo(0, -0.05); g.lineTo(0.42, -0.05); g.lineTo(0.42, -0.42); g.stroke(); } },
    reed: g => { g.lineCap = 'round'; g.strokeStyle = '#7fae4e'; g.lineWidth = 0.12; g.beginPath(); for (const [x, t] of [[-0.4, -0.5], [-0.1, -0.12], [0.15, 0.2], [0.42, 0.55]]) { g.moveTo(x, 0.55); g.lineTo(t, -0.6); } g.stroke(); g.strokeStyle = '#7a4a26'; g.lineWidth = 0.22; g.beginPath(); for (const [x, y] of [[-0.12, -0.62], [0.55, -0.6]]) { g.moveTo(x, y); g.lineTo(x, y + 0.3); } g.stroke(); },
    rock: g => { for (const [c, P] of [['#22222a', [[-0.95, 0.5], [-0.6, -0.35], [-0.1, -0.72], [0.5, -0.45], [0.98, 0.5]]], ['#7b7982', [[-0.82, 0.42], [-0.52, -0.28], [-0.08, -0.58], [0.42, -0.36], [0.84, 0.42]]], ['#aeacb4', [[-0.72, 0.3], [-0.5, -0.24], [-0.08, -0.56], [0.02, -0.1], [-0.3, 0.32]]]]) { g.fillStyle = c; g.beginPath(); P.forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); } },
    peak: g => { PLANT.rock(g); g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(-0.52, -0.2); g.lineTo(-0.08, -0.6); g.lineTo(0.44, -0.34); g.lineTo(0.28, -0.12); g.lineTo(0.06, -0.26); g.lineTo(-0.16, -0.02); g.closePath(); g.fill(); },
    dune: g => { g.lineCap = 'round'; for (const [c, o] of [['rgba(140,96,40,.55)', 0.1], ['rgba(255,236,186,.9)', 0]]) { g.strokeStyle = c; g.lineWidth = 0.13; g.beginPath(); g.moveTo(-0.9, 0.15 + o); g.quadraticCurveTo(-0.3, -0.4 + o, 0.1, 0.05 + o); g.quadraticCurveTo(0.45, -0.2 + o, 0.9, 0.1 + o); g.stroke(); } },
    bush: g => { for (const [c, r, o] of [['#0f2a1c', 1.16, 0], ['#2a6a3a', 1, 0], ['#3f8a48', 0.72, -0.16], ['#6cb45c', 0.38, -0.34]]) { g.fillStyle = c; for (const [x, y, q] of [[-0.42, 0.1, 0.42], [0.42, 0.12, 0.4], [0, -0.18, 0.54]]) { g.beginPath(); g.arc(x + o * 0.6, y + o, q * r, 0, 6.2832); g.fill(); } } },
    dry: g => { for (const [c, r, o] of [['#2c2414', 1.16, 0], ['#7a6a34', 1, 0], ['#a08c48', 0.7, -0.16]]) { g.fillStyle = c; for (const [x, y, q] of [[-0.42, 0.1, 0.42], [0.42, 0.12, 0.4], [0, -0.18, 0.54]]) { g.beginPath(); g.arc(x + o * 0.6, y + o, q * r, 0, 6.2832); g.fill(); } } },
    white: g => { PLANT.bush(g); g.fillStyle = '#eef3fb'; for (const [x, y, q] of [[-0.45, -0.1, 0.33], [0.42, -0.08, 0.3], [0, -0.42, 0.42]]) { g.beginPath(); g.arc(x, y, q, 0, 6.2832); g.fill(); } },
    grass: g => { g.lineCap = 'round'; for (const [c, o] of [['#1f4a22', 0.06], ['#86c25a', 0]]) { g.strokeStyle = c; g.lineWidth = 0.15; g.beginPath(); for (const [x, t] of [[-0.3, -0.62], [-0.1, -0.2], [0.12, 0.24], [0.32, 0.66]]) { g.moveTo(x + o, 0.45 + o); g.quadraticCurveTo(x + o, -0.1, t + o, -0.5 + Math.abs(t) * 0.4 + o); } g.stroke(); } },
    straw: g => { g.lineCap = 'round'; for (const [c, o] of [['#5a4720', 0.06], ['#d9bd6c', 0]]) { g.strokeStyle = c; g.lineWidth = 0.15; g.beginPath(); for (const [x, t] of [[-0.3, -0.62], [-0.1, -0.2], [0.12, 0.24], [0.32, 0.66]]) { g.moveTo(x + o, 0.45 + o); g.quadraticCurveTo(x + o, -0.1, t + o, -0.5 + Math.abs(t) * 0.4 + o); } g.stroke(); } },
    crop: g => { g.fillStyle = '#6f5a22'; g.fillRect(-0.9, 0.42, 1.8, 0.14); for (const x of [-0.7, -0.23, 0.23, 0.7]) { g.strokeStyle = '#c99a35'; g.lineWidth = 0.13; g.beginPath(); g.moveTo(x, 0.45); g.lineTo(x, -0.35); g.stroke(); g.fillStyle = '#f2cf62'; g.beginPath(); g.ellipse(x, -0.42, 0.13, 0.28, 0, 0, 6.2832); g.fill(); } },
    ripple: g => { g.strokeStyle = 'rgba(190,226,255,.62)'; g.lineWidth = 0.12; g.lineCap = 'round'; g.beginPath(); g.moveTo(-0.7, 0); g.quadraticCurveTo(-0.35, -0.3, 0, 0); g.quadraticCurveTo(0.35, -0.3, 0.7, 0); g.stroke(); },
    drift: g => { g.fillStyle = 'rgba(120,140,180,.4)'; g.beginPath(); g.ellipse(0.1, 0.16, 0.95, 0.3, 0, 0, 6.2832); g.fill(); g.fillStyle = '#f7faff'; g.beginPath(); g.ellipse(0, 0, 0.9, 0.3, 0, 0, 6.2832); g.fill(); },
    stone: g => { g.fillStyle = '#26262e'; g.beginPath(); g.ellipse(0.05, 0.1, 0.72, 0.46, 0, 0, 6.2832); g.fill(); g.fillStyle = '#85838a'; g.beginPath(); g.ellipse(0, 0, 0.62, 0.4, 0, 0, 6.2832); g.fill(); g.fillStyle = '#b4b2b6'; g.beginPath(); g.ellipse(-0.15, -0.13, 0.34, 0.18, 0, 0, 6.2832); g.fill(); },
    flame: g => { for (const [c, k] of [['#ff6a1a', 1], ['#ffd23a', 0.55]]) { g.fillStyle = c; g.beginPath(); g.moveTo(-0.5 * k, 0.4); g.quadraticCurveTo(-0.6 * k, -0.3 * k, 0, -1.05 * k); g.quadraticCurveTo(0.6 * k, -0.3 * k, 0.5 * k, 0.4); g.closePath(); g.fill(); } }
  };
  Object.assign(PLANT, {
    clover: g => { g.strokeStyle = '#2c6b34'; g.lineWidth = 0.1; g.beginPath(); for (const x of [-0.45, 0.1, 0.5]) { g.moveTo(x * 0.5, 0.55); g.lineTo(x, -0.05); } g.stroke(); for (const [x, y] of [[-0.45, -0.05], [0.5, -0.02]]) { g.fillStyle = '#4fae54'; for (const [u, v] of [[-0.17, 0.05], [0.17, 0.05], [0, -0.17]]) { g.beginPath(); g.arc(x + u, y + v, 0.18, 0, 6.2832); g.fill(); } } g.fillStyle = '#f7d9ec'; g.beginPath(); g.arc(0.08, -0.3, 0.24, 0, 6.2832); g.fill(); g.fillStyle = '#e58fc0'; g.beginPath(); g.arc(0.08, -0.22, 0.13, 0, 6.2832); g.fill(); },
    berry: g => { PLANT.bush(g); for (const [x, y] of [[-0.5, 0], [-0.2, 0.2], [-0.15, -0.35], [0.15, -0.05], [0.3, -0.4], [0.5, 0.1], [0.28, 0.3]]) { g.fillStyle = '#5a0f22'; g.beginPath(); g.arc(x, y, 0.15, 0, 6.2832); g.fill(); g.fillStyle = '#ff4b5f'; g.beginPath(); g.arc(x - 0.02, y - 0.02, 0.11, 0, 6.2832); g.fill(); } },
    ivy: g => { PLANT.bush(g); g.fillStyle = '#a5d43a'; for (const [x, y] of [[-0.5, 0.05], [0, -0.3], [0.42, 0], [0.05, 0.2]]) for (const a of [-1.57, 0.5, 2.6]) { g.beginPath(); g.ellipse(x + 0.12 * Math.cos(a), y + 0.12 * Math.sin(a), 0.14, 0.08, a, 0, 6.2832); g.fill(); } },
    bamboo: g => { for (const [x, h, t] of [[-0.42, 1.25, -0.1], [-0.12, 1.55, 0.02], [0.2, 1.4, 0.06], [0.48, 1.15, 0.14]]) { g.lineCap = 'round'; g.strokeStyle = '#1e4a1c'; g.lineWidth = 0.21; g.beginPath(); g.moveTo(x, 0.65); g.lineTo(x + t, 0.65 - h); g.stroke(); g.strokeStyle = '#9ccf4f'; g.lineWidth = 0.13; g.stroke(); g.strokeStyle = '#3d7a2a'; g.lineWidth = 0.05; g.beginPath(); for (let y = 0.4; y > 0.7 - h; y -= 0.28) { g.moveTo(x - 0.07, y); g.lineTo(x + 0.09, y); } g.stroke(); g.fillStyle = '#5fae3e'; for (const [u, a] of [[0.12, 0.5], [-0.12, 2.6]]) { g.beginPath(); g.ellipse(x + t + u, 0.72 - h, 0.2, 0.07, a, 0, 6.2832); g.fill(); } } },
    apple: g => { PLANT.oak(g); for (const [x, y] of [[-0.45, -0.05], [-0.15, -0.45], [0.05, -0.05], [0.35, -0.3], [0.5, 0.05], [-0.25, 0.18]]) { g.fillStyle = '#5a0f14'; g.beginPath(); g.arc(x, y, 0.13, 0, 6.2832); g.fill(); g.fillStyle = '#ff5a48'; g.beginPath(); g.arc(x - 0.02, y - 0.02, 0.1, 0, 6.2832); g.fill(); } },
    maw: g => { g.lineCap = 'round'; for (const [c, W] of [['#230a1c', 0.26], ['#7d3f8e', 0.15]]) { g.strokeStyle = c; g.lineWidth = W; g.beginPath(); for (const k of [-1, 1]) { g.moveTo(0, 0.45); g.quadraticCurveTo(0.7 * k, 0.55, 0.85 * k, -0.05); g.quadraticCurveTo(0.8 * k, -0.35, 0.5 * k, -0.25); } g.moveTo(0, 0.5); g.lineTo(0, -0.1); g.stroke(); } for (let k = 0; k < 6; k++) { const a = k * 1.0472; g.fillStyle = k & 1 ? '#ff78b8' : '#e0478f'; g.beginPath(); g.ellipse(0.32 * Math.cos(a), -0.25 + 0.32 * Math.sin(a), 0.27, 0.18, a, 0, 6.2832); g.fill(); } g.fillStyle = '#2a0a1e'; g.beginPath(); g.arc(0, -0.25, 0.24, 0, 6.2832); g.fill(); g.fillStyle = '#ffe27a'; g.beginPath(); g.arc(0, -0.25, 0.08, 0, 6.2832); g.fill(); }
  });
  /* A plant from the lab is drawn from its traits: green toward blue likes cold and toward yellow likes warmth, purple is poisonous, red dots are fruit, spikes are thorns, a pink flower lures and teeth trap. */
  function madeUp(g, s) {
    const hue = Math.round(165 - 2.6 * Math.max(0, Math.min(38, s.best + 5))), H = s.poison > 0.3 ? 285 : hue, sat = Math.round(45 + 25 * Math.min(1, s.pace / 3)), C = l => `hsl(${H} ${sat}% ${l}%)`;
    if (s.layer === 0) { g.lineCap = 'round'; for (const [c, o] of [[C(16), 0.06], [C(52), 0]]) { g.strokeStyle = c; g.lineWidth = 0.17; g.beginPath(); for (const [x, t] of [[-0.35, -0.7], [-0.1, -0.2], [0.14, 0.26], [0.36, 0.72]]) { g.moveTo(x + o, 0.5 + o); g.quadraticCurveTo(x + o, -0.1, t + o, -0.45 + Math.abs(t) * 0.35 + o); } g.stroke(); } }
    else { const T = s.layer === 2, up = T ? -0.14 : 0; if (T) { g.fillStyle = '#4a3220'; g.fillRect(-0.13, 0.05, 0.26, 0.65); } const tall = s.hardy > 0.6; for (const [l, q, o] of [[12, 1.14, 0], [28, 1, 0], [40, 0.72, -0.12], [56, 0.38, -0.28]]) { g.fillStyle = C(l); for (const [x, y, R] of tall ? [[0, 0.1, 0.38], [0, -0.3, 0.42]] : [[-0.4, 0.05, 0.4], [0.4, 0.07, 0.4], [0, -0.3, 0.5]]) { g.beginPath(); g.arc(x + o * 0.6, y + o + up, R * q, 0, 6.2832); g.fill(); } } }
    if (s.thorns > 0.25) { g.strokeStyle = '#f0ead0'; g.lineWidth = 0.07; g.beginPath(); for (let k = 0; k < 9; k++) { const a = k * 0.698; g.moveTo(0.55 * Math.cos(a), -0.15 + 0.5 * Math.sin(a)); g.lineTo(0.85 * Math.cos(a), -0.15 + 0.78 * Math.sin(a)); } g.stroke(); }
    if (s.berries > 0.15) for (const [x, y] of [[-0.45, 0], [-0.1, -0.4], [0.1, 0.05], [0.42, -0.2], [0.35, 0.25]]) { g.fillStyle = '#ff4b5f'; g.beginPath(); g.arc(x, y - 0.08, 0.12, 0, 6.2832); g.fill(); }
    if (s.fix > 0.3) { g.fillStyle = '#f7d9ec'; g.beginPath(); g.arc(0.3, -0.45, 0.17, 0, 6.2832); g.fill(); }
    if (s.lure > 0.15) for (let k = 0; k < 6; k++) { const a = k * 1.0472; g.fillStyle = k & 1 ? '#ff9ccc' : '#ff62a8'; g.beginPath(); g.ellipse(0.24 * Math.cos(a), -0.3 + 0.24 * Math.sin(a), 0.2, 0.13, a, 0, 6.2832); g.fill(); }
    if (s.trap > 0.15) { g.fillStyle = '#240818'; g.beginPath(); g.ellipse(0, -0.3, 0.3, 0.2, 0, 0, 6.2832); g.fill(); g.fillStyle = '#fff6e2'; for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(k * 0.11 - 0.05, -0.46 + 0.015 * k * k); g.lineTo(k * 0.11 + 0.05, -0.46 + 0.015 * k * k); g.lineTo(k * 0.11, -0.3); g.fill(); g.beginPath(); g.moveTo(k * 0.11 - 0.05, -0.14 - 0.015 * k * k); g.lineTo(k * 0.11 + 0.05, -0.14 - 0.015 * k * k); g.lineTo(k * 0.11, -0.3); g.fill(); } }
  }
  // What a kind of plant looks like today. s: one of w.sorts, or a plant in the lab.
  const pictureOf = (s, snow, dry) => s.plain ? (s.layer === 0 ? (dry ? 'straw' : 'grass') : s.layer === 1 ? (snow > 0.4 ? 'white' : dry ? 'dry' : 'bush') : snow > 0.4 ? 'white' : 'oak') : s.look === 'grass' ? (dry ? 'straw' : 'grass') : s.look === 'fir' ? (snow > 0.4 ? 'firsnow' : 'fir') : s.look ? (snow > 0.4 && (s.look === 'oak' || s.look === 'berry' || s.look === 'ivy' || s.look === 'apple') ? 'white' : s.look) : s;
  const plantIcons = new Map();
  function plantIcon(s, h = 26) { const id = (s.plain || s.look ? pictureOf(s, 0, false) : JSON.stringify([s.layer, s.best, s.pace, s.poison, s.hardy, s.thorns, s.berries, s.fix, s.lure, s.trap])) + h; if (!plantIcons.has(id)) { if (plantIcons.size > 300) plantIcons.clear(); plantIcons.set(id, plant(pictureOf(s, 0, false), h * 0.68).toDataURL()); } return `<img class="mark" alt="" width="${h}" height="${h}" src="${plantIcons.get(id)}">`; }
  function plant(kind, r) {
    if (typeof kind === 'object') { const s = kind; kind = 'made' + [s.layer, s.best, s.pace, s.poison, s.hardy, s.thorns, s.berries, s.fix, s.lure, s.trap].join(); PLANT[kind] = PLANT[kind] || (g => madeUp(g, s)); if (plants.size > 900) plants.clear(); }
    const q = Math.max(2, Math.round(r * 2)), id = kind + q; let c = plants.get(id); if (c) return c; c = document.createElement('canvas'); c.width = c.height = Math.ceil(q * 1.5) + 2; const g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2 + q * 0.1); g.scale(q / 2, q / 2);
    if (kind !== 'ripple' && kind !== 'crack' && kind !== 'drift' && kind !== 'dune') { g.fillStyle = 'rgba(8,14,10,.3)'; g.beginPath(); g.ellipse(0.12, 0.5, 0.75, 0.2, 0, 0, 6.2832); g.fill(); } PLANT[kind](g); plants.set(id, c); return c;
  }
  function drawCover() {
    const now = performance.now(), view = [cam.x, cam.y, cam.z, cv.width, cv.height, seed].join(), key = view + '/' + w.day; if (key === coverWas || (coverWas.startsWith(view + '/') && now - coverAt < 200)) return; coverWas = key; coverAt = now;
    if (cover.width !== cv.width || cover.height !== cv.height) { cover.width = cv.width; cover.height = cv.height; } else cctx.clearRect(0, 0, cover.width, cover.height);
    if (!grain) { const t = document.createElement('canvas'); t.width = t.height = 256; const g = t.getContext('2d'); for (let k = 0; k < 5200; k++) { g.fillStyle = k & 1 ? 'rgba(255,250,210,.075)' : 'rgba(0,10,10,.1)'; const s = 1 + 1.6 * chance(k + 0.1); g.fillRect(256 * chance(k), 256 * chance(k + 0.7), s, s * 1.5); } grain = t; }
    const ox = ((SX(0) % 256) + 256) % 256, oy = ((SY(0) % 256) + 256) % 256; for (let x = ox - 256; x < cover.width; x += 256) for (let y = oy - 256; y < cover.height; y += 256) cctx.drawImage(grain, x, y);
    const z = cam.z * px, A = Eco.CELL * Eco.CELL, field = w.people.field, big = Math.pow(cam.z, -0.25) * z;
    for (const [x, y, u] of spots) {
      const X = SX(x), Y = SY(y); if (X < -20 || Y < -20 || X > cover.width + 20 || Y > cover.height + 20) continue; const i = w.cellOf(x, y); if (w.lava[i] > 0 || w.mud[i] > 0.3 && chance(i) < 0.7 || field[i] === 2 || w.ash[i] > 0.12 || w.scorch[i] > 0.6 && !w.burning.has(i)) continue;
      const deep = w.water[i] - Eco.BUCKET, snow = Math.min(1, w.snow[i] / Eco.SNOW_FULL), sh = w.shrub[i] / A, gr = w.grass[i] / A, dry = w.water[i] < 0.3 * Eco.BUCKET; let k = '', r = 0;
      const kind = w.ground[i], can = w.canopy[i], G3 = w.sorts[w.kindG[i]], S3 = w.sorts[w.kindS[i]], T3 = w.sorts[w.kindT[i]];
      if (w.burning.has(i)) { k = 'flame'; r = 1.3; } else if (field[i]) { if (gr > 0.05 || u < 0.6) { k = 'crop'; r = 0.95; } } else if (deep > 60) { if (w.ice && w.ice[i] > 1) { if (u < 0.16) { k = 'crack'; r = 1.2; } } else if (u < 0.35) { k = 'ripple'; r = 1.1; } }
      else if (can > 0.08 && u < 0.12 + 0.85 * can) { k = pictureOf(T3, snow, false); if (k === 'oak' || k === 'apple') { const v = leaf(i, w.usual + w.tempAt(i) - w.T); if (v) k = v === 1 ? 'oakfall' : 'oakbare'; } r = 1.15 + 0.7 * can + 0.35 * chance(i); }
      else if (w.cave[i]) k = '';
      else if (kind === 2 && u < 0.3 && sh < 0.12) { k = snow > 0.4 || w.warm[i] < -7 ? 'peak' : 'rock'; r = 0.8 + 2.6 * u; }
      else if (kind === 4 && sh > 0.012 && u < 0.05 + 2 * sh) { k = S3.plain ? 'dry' : pictureOf(S3, snow, false); r = 1.05; } else if (S3.boss && sh > 0.02 && u < 0.3 + 2 * sh) { k = 'maw'; r = 1.15 + u; } else if (kind === 4 && u > 0.8 && gr < 0.05) { k = 'dune'; r = 1.3; }
      else if (kind === 3 && u < 0.4 && gr > 0.04 && snow < 0.5) { k = 'reed'; r = 0.95 + 0.3 * u; }
      else if (sh > 0.09 && u < 0.35 + 2.2 * sh) { k = pictureOf(S3, snow, dry); r = 0.7 + Math.min(0.75, 1.6 * sh) + 0.25 * u; } else if (snow > 0.7) { if (u < 0.22) { k = 'drift'; r = 0.9 + u; } }
      else if (gr > 0.06 && u < 0.5) { k = pictureOf(G3, snow, dry); r = 0.55 + Math.min(0.5, gr); } else if (gr < 0.03 && u < 0.14 && kind !== 1 && kind !== 4) { k = 'stone'; r = 0.5 + 2 * u; }
      if (k) { const c = plant(k, r * big); cctx.drawImage(c, Math.round(X - c.width / 2), Math.round(Y - c.height / 2)); }
    }
  }
  /* Clouds. The rules move them once a day, in whole squares. In the picture they glide with the screen instead, at most DRIFT squares a second, so on Fast they are not exactly above the ground that gets the rain.
     The pattern is drawn once and only moved. It is drawn again while the cover changes, a little at a time, so that a change of weather fades in. */
  const DRIFT = 14; let skyAt = 0, veil = -1, sky = null, airAt = 0;
  const thick = q => veil > 0 && sky[q] < veil ? Math.min(1, 0.15 + (veil - sky[q]) * 5) : 0;
  function moveClouds() {
    const now = performance.now(), dt = Math.min(0.1, (now - airAt) / 1000), cover = w.now.cloud; airAt = now;
    if (sky !== w.skyMap || veil < 0) { sky = w.skyMap; veil = cover; } else if (veil === cover) { if (running && !calm) skyAt = (skyAt + dt * Math.min(DRIFT, 0.153 * w.now.wind * Math.min(rate, 6))) % w.W; return; }
    else { const d = cover - veil; veil = Math.abs(d) < 0.01 ? cover : veil + d * Math.min(1, dt * 4); if (running && !calm) skyAt = (skyAt + dt * Math.min(DRIFT, 0.153 * w.now.wind * Math.min(rate, 6))) % w.W; }
    const c = airImg.data, W = w.W, W2 = W + 2; for (let y = 0; y < w.H; y++) for (let x = 0; x < W2; x++) { const j = (y * W2 + x) * 4; c[j] = c[j + 1] = c[j + 2] = 235; c[j + 3] = thick(y * W + (x + W - 1) % W) * 62; }
    actx.putImageData(airImg, 0, 0);
  }
  const cloudAt = (x, y) => thick((y | 0) * w.W + (((x - skyAt) % w.W + w.W) % w.W | 0));
  const SX = x => (x - cam.x) * cam.z * px + cv.width / 2, SY = y => (y - cam.y) * cam.z * px + cv.height / 2;
  const HURT = { drown: 'drowned', slide: 'mudslide', wounds: 'wounds', fall: 'a fall', rock: 'falling rock', buried: 'buried by snow', storm: 'storm wind', lightning: 'lightning', hail: 'hail', cold: 'cold', heat: 'heat', thirst: 'thirst', poison: 'poisonous plants', trap: 'deadly plants', fire: 'fire', flood: 'flood', tornado: 'tornado', quake: 'earthquake', volcano: 'volcano', lava: 'lava', meteor: 'meteor', plague: 'plague' };
  const ROOMY = 1.3;       // the squares are drawn smaller than in V2.5, the icons less so, or nobody could see them. DESIGN
  const sizeOf = m => (1.4 + 0.75 * Math.cbrt(m)) * ROOMY * px * Math.pow(cam.z, 0.62) * 0.29;       // half the height on the map is 1.25 of these, so that weight shows
  const icon = EcoFauna.icon, stamp = (l, r, left) => EcoFauna.stamp(l, r * 3.1, left);
  // People of a ready-made kind wear its color.
  const KIND = Object.fromEntries(EcoPeople.KINDS.map(k => [k.name, k])), coat = p => p.tr && KIND[p.tr.kind] ? KIND[p.tr.kind].color : '', dressed = new Map();
  const clothes = (L, c) => { if (!c) return ART.PEOPLE[L]; const k = L + c; if (!dressed.has(k)) dressed.set(k, ART.PEOPLE[L].map((q, i) => i === ART.COAT[L] ? [q[0], c] : q)); return dressed.get(k); };
  const personSize = p => ROOMY * px * Math.pow(cam.z, 0.7) * (small ? 0.78 : 0.72) * (p.tr ? Math.cbrt(p.tr.size) * (0.55 + 0.45 * Math.min(1, p.m / (45 * p.tr.size))) : 0.55 + 0.45 * Math.min(1, p.m / 45));
  const inX = x => Math.max(0.4, Math.min(w.W - 0.4, x)), inY = y => Math.max(0.4, Math.min(w.H - 0.4, y));       // icons stay on the map too
  /* Every animal is drawn as itself. Three things keep a full map readable, and none of them touches how the animals live:
     the icons get smaller when there are many, animals that stand on one spot are drawn a little apart (at most AWAY pixels), and an icon glides after its animal, because one day can take it far. DESIGN. */
  const AWAY = 26, GLIDE = 0.22, shown = new Map(); let shrink = 1, drewAt = 0, least = 2;
  function glide(id, x, y, t) {
    x = inX(x); y = inY(y); const s = shown.get(id); if (!s) { const n = [x, y, drewAt]; shown.set(id, n); return n; }
    const dx = x - s[0], dy = y - s[1]; if (t >= 1 || Math.hypot(dx, dy) > 25) { s[0] = x; s[1] = y; } else { s[0] += dx * t; s[1] += dy * t; } s[2] = drewAt; return s;
  }
  function settle(f) {            // where every animal is on the picture now
    const a = w.a, now = performance.now(), t = calm ? 1 : 1 - Math.exp(-Math.min(0.5, (now - drewAt) / 1000) / GLIDE), kpx = cv.width / cv.getBoundingClientRect().width, cell = 20 * kpx / (cam.z * px), here = new Map(); drewAt = now;
    least = 2 * kpx; shrink = Math.max(0.42, Math.min(1, Math.pow(180 * cam.z * cam.z / Math.max(1, w.n), 0.36)));
    const key = i => Math.floor(a.x[i] / cell) * 4096 + Math.floor(a.y[i] / cell); for (let i = 0; i < w.n; i++) { const k = key(i); here.set(k, (here.get(k) || 0) + 1); }
    const at = (u, v) => u + (v - u) * f, far = AWAY * kpx / (cam.z * px);
    for (let i = 0; i < w.n; i++) {
      const n = here.get(key(i)), id = a.id[i], r = n < 2 ? 0 : Math.min(far, 0.75 * iconSize(a.m[i]) / (cam.z * px) * Math.sqrt(n)) * Math.sqrt((id * 0.7548777) % 1), q = (id * 0.5698403 % 1) * 6.2832;
      glide(id, at(a.px[i], a.x[i]) + r * Math.cos(q), at(a.py[i], a.y[i]) + r * Math.sin(q), t);
    }
    for (const p of w.people.list) glide('p' + p.id, at(p.px, p.x), at(p.py, p.y), t);
    if (shown.size > 2 * (w.n + w.people.list.length) + 200) for (const [id, s] of shown) if (s[2] !== drewAt) shown.delete(id);
  }
  const iconSize = m => Math.max(sizeOf(m) * shrink, least);
  const facing = i => { const s = shown.get(w.a.id[i]), d = w.a.x[i] - w.a.px[i]; if (!s) return false; if (Math.abs(d) > 0.6) s[3] = d < 0; else if (s[3] === undefined) s[3] = !!(w.a.id[i] & 1); return s[3]; };        // it looks where it goes
  const placeOf = i => shown.get(w.a.id[i]) || [w.a.x[i], w.a.y[i]];
  function badge(x, y, n, k) {
    ctx.font = `600 ${11.5 * k}px "Segoe UI",system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const h = 15 * k, wd = ctx.measureText(n).width + 8 * k;
    ctx.fillStyle = 'rgba(11,14,24,.88)'; ctx.beginPath(); ctx.roundRect(x - wd / 2, y - h / 2, wd, h, h / 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(n, x, y + 0.5 * k);
  }
  function smoke(x, y, s, k) {
    for (let q = 0; q < 4; q++) { const t = (performance.now() / 2600 + k * 0.37 + q / 4) % 1; ctx.globalAlpha = 0.5 * (1 - t); ctx.fillStyle = '#4b4a55'; ctx.beginPath(); ctx.arc(x + t * s * 3.2, y - t * s * 4, s * (0.5 + 1.1 * t), 0, 6.2832); ctx.fill(); } ctx.globalAlpha = 1;
  }
  /* Roads join the settlements from the Romans on, rails from the Steam Age. What moves on them is only in the picture. */
  function drawRoads() {
    const P = w.people, z = cam.z * px, now = calm ? 0 : performance.now() / 1000; if (!P.roads || !P.roads.length) return; ctx.lineCap = 'round';
    P.roads.forEach(([x, y, dx, dy, level], k) => {
      const L = Math.floor(level), len = Math.hypot(dx, dy); if (len < 0.5) return;
      const xs = [0], ys = [0]; if (x + dx < 0) xs.push(w.W); if (x + dx > w.W) xs.push(-w.W); if (y + dy < 0) ys.push(w.H); if (y + dy > w.H) ys.push(-w.H);
      const nx = -dy / len, ny = dx / len, line = (c, wd, off, dash) => { ctx.strokeStyle = c; ctx.lineWidth = wd; ctx.setLineDash(dash || []); for (const a of xs) for (const b of ys) { ctx.beginPath(); ctx.moveTo(SX(x + a + nx * off), SY(y + b + ny * off)); ctx.lineTo(SX(x + dx + a + nx * off), SY(y + dy + b + ny * off)); ctx.stroke(); } ctx.setLineDash([]); };
      const wide = Math.max(3, z * (L >= 15 ? 1.7 : 1.2));
      line(L >= 15 ? '#23252e' : '#6b5b48', wide + 2, 0); line(L >= 15 ? '#4a4d5a' : L >= 11 ? '#b8a07c' : '#c9b48e', wide, 0); if (L >= 15) line('#f3f0df', Math.max(1, z * 0.14), 0, [z * 1.2, z * 1.4]);
      if (L >= 20) { line('#30364a', Math.max(3, z * 0.7), 1.9); line('#7ff0ff', Math.max(1, z * 0.2), 1.9); } else if (L >= EcoPeople.RAIL) { line('#4a3a30', Math.max(3, z * 0.9), 1.9, [Math.max(1, z * 0.25), Math.max(2, z * 0.4)]); line('#c9d2e2', Math.max(1, z * 0.12), 1.7); line('#c9d2e2', Math.max(1, z * 0.12), 2.1); }
      const go = (t, off, c, l, h) => { for (const a of xs) for (const b of ys) { const X = SX(x + dx * t + a + nx * off), Y = SY(y + dy * t + b + ny * off); ctx.save(); ctx.translate(X, Y); ctx.rotate(Math.atan2(dy, dx)); ctx.fillStyle = '#0b0e18'; ctx.fillRect(-l / 2 - 1, -h / 2 - 1, l + 2, h + 2); ctx.fillStyle = c; ctx.fillRect(-l / 2, -h / 2, l, h); ctx.restore(); } }, u = Math.max(2.2, z * 0.62);
      if (L >= 15) for (let q = 0; q < Math.max(2, len / 11); q++) { const t = (now * 5 / len + q * 0.618 + k * 0.3) % 1, back = q & 1; go(back ? 1 - t : t, back ? 0.42 : -0.42, ['#e8503a', '#ffd23a', '#5fb4ff', '#ffffff', '#2aa79a'][(q + k) % 5], u * 1.7, u * 0.9); }
      else { const t = (now * 1.1 / len + k * 0.3) % 2; go(t > 1 ? 2 - t : t, 0, '#8a5a34', u * 1.5, u); }
      if (L >= EcoPeople.RAIL) { const t = (now * (L >= 20 ? 22 : 7) / len + k * 0.2) % 2, at = t > 1 ? 2 - t : t; for (let q = 0; q < 4; q++) go(Math.max(0, Math.min(1, at - q * u * 2.1 / (len * z) * (t > 1 ? -1 : 1))), 1.9, L >= 20 ? '#f4f6fb' : q ? '#a4533f' : L < 15 ? '#23242e' : '#ffd23a', u * 1.8, u); }
    });
    if (P.camps.some(c => c.level >= 15) && !calm) {        // a plane now and then, also only in the picture
      const t = (now / 14) % 1.6, jet = P.camps.some(c => c.level >= 16); if (t < 1.1) { const X = cv.width * t, Y = cv.height * (0.75 - 0.5 * t), s = Math.max(5, px * 1.5) * (jet ? 1.2 : 1); planes = [X, Y, s, jet]; } else planes = null;
    } else planes = null;
  }
  let planes = null;
  function drawPlane() {
    if (!planes) return; const [X, Y, s, jet] = planes; ctx.save(); ctx.translate(X, Y); if (jet) { const g = ctx.createLinearGradient(-s * 14, s * 7, 0, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,.8)'); ctx.strokeStyle = g; ctx.lineWidth = s * 0.25; ctx.beginPath(); ctx.moveTo(-s * 14, s * 14 * 0.5 * cv.height / cv.width); ctx.lineTo(0, 0); ctx.stroke(); }
    ctx.rotate(Math.atan2(-0.5 * cv.height, cv.width)); ctx.scale(s, s); const p = new Path2D(jet ? 'M2 0Q1.7 .3 1.2 .3H.5L-.7 1.9H-1.2L-.5 .3H-1.4L-1.8 .8H-2.2L-1.9 0L-2.2 -.8H-1.8L-1.4 -.3H-.5L-1.2 -1.9H-.7L.5 -.3H1.2Q1.7 -.3 2 0z' : 'M1.8 -.3V.3H.9V2H.2V.25H-1.4V.8H-1.9V-.8H-1.4V-.25H.2V-2H.9V-.3z'); ctx.lineWidth = 0.35; ctx.strokeStyle = '#0b0e18'; ctx.stroke(p); ctx.fillStyle = jet ? '#ffffff' : '#ffd23a'; ctx.fill(p); ctx.restore();
  }
  // Wounds: a red patch with a white cross, bigger for a bad one, and a hop in the walk.
  const limp = (id, hurt, r) => calm || !running ? 0 : r * 0.5 * hurt * Math.abs(Math.sin(performance.now() / 170 + id));
  function plaster(x, y, s, hurt) { const q = s * (0.75 + 0.5 * hurt); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, q * 1.18, 0, 6.2832); ctx.fill(); ctx.fillStyle = '#d6223a'; ctx.beginPath(); ctx.arc(x, y, q, 0, 6.2832); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(x - q * 0.62, y - q * 0.2, q * 1.24, q * 0.4); ctx.fillRect(x - q * 0.2, y - q * 0.62, q * 0.4, q * 1.24); }
  /* EXTRAS FOR THE EYE: things beside the homes, the fire in the middle, walls, a watchtower and torches. Only the wall is in the rules (c.wall), everything else is only drawn. DESIGN */
  const flick = q => calm ? 1 : 0.86 + 0.1 * Math.sin(performance.now() / 90 + q * 2.1) + 0.07 * Math.sin(performance.now() / 37 + q);
  function flame(x, y, s, q) { const t = flick(q); ctx.fillStyle = '#ff7a1e'; ctx.beginPath(); ctx.moveTo(x - 0.55 * s, y); ctx.quadraticCurveTo(x - 0.6 * s, y - 0.7 * s, x + 0.12 * s * (t - 0.9) * 8, y - 1.7 * s * t); ctx.quadraticCurveTo(x + 0.6 * s, y - 0.7 * s, x + 0.55 * s, y); ctx.fill(); ctx.fillStyle = '#ffe07a'; ctx.beginPath(); ctx.moveTo(x - 0.28 * s, y); ctx.quadraticCurveTo(x - 0.3 * s, y - 0.4 * s, x, y - 0.85 * s * t); ctx.quadraticCurveTo(x + 0.3 * s, y - 0.4 * s, x + 0.28 * s, y); ctx.fill(); }
  const besideAt = c => { const R = w.people.ringOf(c), out = []; for (let j = 0; j < 3; j++) { const t = c.id * 1.7 + 0.6 + j * 2.1, x = c.x + (R - 0.4) * Math.cos(t), y = c.y + (R - 0.4) * Math.sin(t); if (x > 1 && y > 1 && x < w.W - 1 && y < w.H - 1 && w.water[w.cellOf(x, y)] < Eco.BUCKET + 40) out.push([x, y, j]); } return out; };
  const wallSpots = (c, n) => { const R = w.people.ringOf(c) + 0.7; return Array.from({ length: n }, (_, j) => { const t = 0.9 + j * 6.2832 / n; return [c.x + R * Math.cos(t), c.y + R * Math.sin(t)]; }); };
  function drawWall(c) {
    const v = c.wall || 0; if (v < 0.04) return; const L = Math.floor(c.level), stone = L === 3 || L >= 7 && L !== 8, z = cam.z * px, R = (w.people.ringOf(c) + 0.7) * z, x = SX(c.x), y = SY(c.y), gap = 0.32, a0 = Math.PI / 2 + gap, a1 = a0 + (6.2832 - 2 * gap) * v, wd = Math.max(2.2, z * 0.42); ctx.lineCap = 'butt';
    for (const [col, q, off] of [['rgba(8,6,20,.45)', wd * 1.5, wd * 0.5], [stone ? '#6f6a60' : '#5a4128', wd * 1.35, 0], [stone ? '#bdb6a6' : '#a5814f', wd * 0.8, -wd * 0.25]]) { ctx.strokeStyle = col; ctx.lineWidth = q; ctx.beginPath(); ctx.arc(x, y + off, R, a0, a1); ctx.stroke(); }
    if (!stone) { ctx.strokeStyle = '#5a4128'; ctx.lineWidth = wd; ctx.setLineDash([Math.max(1, wd * 0.22), wd * 0.65]); ctx.beginPath(); ctx.arc(x, y - wd * 0.25, R, a0, a1); ctx.stroke(); ctx.setLineDash([]); }
  }
  function drawBeside(c, hs) {
    const L = Math.floor(c.level), hut = Math.max(0.3 * hs, px * 0.5); if (!c.houses.length) return;
    for (const [x, y, j] of besideAt(c)) { const [, p] = ART.PROPS[Math.min(L, ART.PROPS.length - 1)][j], s = ART.stamp(p, 'x' + L + '.' + j, hs * 0.85); ctx.drawImage(s, Math.round(SX(x) - s.width / 2), Math.round(SY(y) - s.height * 0.55)); }
    if (L < 9 && !(w.now.rain > 8)) { const x = SX(c.x + 0.9), y = SY(c.y + 1.5); ctx.fillStyle = '#3b3230'; ctx.beginPath(); ctx.ellipse(x, y, hs * 1.05, hs * 0.4, 0, 0, 6.2832); ctx.fill(); flame(x, y, hs * 0.95, c.id); }
    if ((c.wall || 0) > 0.6) { const [x, y] = wallSpots(c, 6)[4], t = ART.TOWER[L === 3 || L >= 7 && L !== 8 ? 'stone' : 'wood'], s = ART.stamp(t, 'w' + (t === ART.TOWER.wood), hs * 1.25); ctx.drawImage(s, Math.round(SX(x) - s.width / 2), Math.round(SY(y) - s.height * 0.6)); }
    if ((c.wall || 0) > 0.3) for (const [k, [x, y]] of wallSpots(c, 6).entries()) if (k !== 4) flame(SX(x), SY(y) - hut * 1.2, hut, k + c.id);
  }
  /* FIGHTS. Each is an attack that did happen, with its real result, drawn over two seconds: a lone hunter chases while the prey jumps aside, and a pack closes in from all sides. The run itself is only a picture, because one step is a whole day. */
  let duels = [], duelDay = -1, duelW = null;
  function drawFights() {
    if (!w.ways || show !== 'land') return; const now = performance.now(), k = cv.width / cv.getBoundingClientRect().width; if (duelW !== w) { duelW = w; duels = []; duelDay = w.day; }
    if (w.day !== duelDay) { duelDay = w.day; if (w.fightDay >= w.day - 1 && !calm) for (const q of w.fights) { const x = SX(q.x), y = SY(q.y); if (duels.length >= (small ? 4 : 8)) break; if (x < 0 || y < 0 || x > cv.width || y > cv.height || !w.species[q.sp] || !w.species[q.prey]) continue; duels.push({ q, t: now, l: [lookOf(q.sp), lookOf(q.prey)], s: q.x * 7.1 % 1 < 0.5 ? -1 : 1 }); } }
    duels = duels.filter(d => now - d.t < 2000);
    for (const { q, t, l, s } of duels) {
      const u = (now - t) / 2000, r = Math.max(iconSize(q.m), 5 * k), g = Math.max(iconSize(q.q), 4 * k), base = Math.atan2(q.y - q.y0, q.x - q.x0), X = SX(q.x), Y = SY(q.y), far = Math.max(26 * k, 7 * r), run = Math.min(1, u / 0.7), end = Math.max(0, (u - 0.7) / 0.3);
      const path = v => { const a = base + s * 1.1 * v, j = Math.sin(v * 15) * r * 1.4 * (1 - v); return [X + far * (v - 1) * Math.cos(a) - j * Math.sin(a), Y + far * (v - 1) * Math.sin(a) + j * Math.cos(a)]; }, P0 = path(run), away = q.got ? 0 : end * far * 1.4, px1 = P0[0] + away * Math.cos(base + s), py1 = P0[1] + away * Math.sin(base + s);
      ctx.globalAlpha = 1 - 0.8 * end; const put = (look, size, x, y, left) => { const c = stamp(look, size, left); ctx.drawImage(c, Math.round(x - c.width / 2), Math.round(y - c.height / 2)); };
      ctx.strokeStyle = 'rgba(235,220,190,.5)'; ctx.lineWidth = 2 * k; ctx.beginPath(); for (let v = Math.max(0, run - 0.35); v <= run; v += 0.05) { const [a, b] = path(v); ctx.lineTo(a, b + g); } ctx.stroke();
      if (!(q.got && end > 0.35)) put(l[1], g, px1, py1, Math.cos(base) < 0);
      if (q.n > 1) for (let j = 0; j < q.n; j++) { const a = j * 6.2832 / q.n + run * 2.2 * s, d = far * (1.15 - run) * 0.8 + g + r * 0.8; put(l[0], r, P0[0] + d * Math.cos(a), P0[1] + d * Math.sin(a) * 0.75, Math.cos(a) > 0); }
      else { const H0 = path(Math.max(0, run - 0.26 * (1 - run) - 0.05)); put(l[0], r, H0[0], H0[1], Math.cos(base) < 0); }
      if (end > 0) { ctx.strokeStyle = q.got ? '#ff4040' : '#9be88f'; ctx.lineWidth = 2.5 * k; ctx.beginPath(); const e = (6 + 9 * end) * k; if (q.got) for (let j = 0; j < 8; j++) { const a = j * 0.7854; ctx.moveTo(P0[0] + 0.5 * e * Math.cos(a), P0[1] + 0.5 * e * Math.sin(a)); ctx.lineTo(P0[0] + e * Math.cos(a), P0[1] + e * Math.sin(a)); } else ctx.arc(px1, py1, g * 1.4 + e * 0.4, 0, 6.2832); ctx.stroke(); }
    } ctx.globalAlpha = 1;
  }
  // Fighting a fire: the cleared ring, people with water, and sparks in the wind.
  function drawBrigade() {
    if (!w.cut || show !== 'land') return; const z = cam.z * px, k = cv.width / cv.getBoundingClientRect().width, t = calm ? 0.5 : performance.now() / 1000;
    for (const c of w.people.camps) {
      if (c.ring && w.day - c.broke < 60) { ctx.strokeStyle = 'rgba(120,84,52,.85)'; ctx.lineWidth = z * 1.6; ctx.beginPath(); ctx.arc(SX(c.x), SY(c.y), (c.ring + 0.2) * z, 0, 6.2832); ctx.stroke(); }
      if (w.burning.size && c.pails > 0 | w.day - c.haul < 2 && c.tap >= 0) { const x0 = SX(c.tap % w.W + 0.5), y0 = SY(((c.tap / w.W) | 0) + 0.5), x1 = SX(c.x), y1 = SY(c.y); for (let q = 0; q < 6; q++) { const u = (t * 0.45 + q / 6) % 1, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u; ctx.fillStyle = '#e8c79c'; ctx.beginPath(); ctx.arc(x, y - 3 * k, 1.8 * k, 0, 6.2832); ctx.fill(); ctx.fillStyle = '#6d4d33'; ctx.fillRect(x - 1.6 * k, y - 1.5 * k, 3.2 * k, 4.5 * k); ctx.fillStyle = '#5fb4ff'; ctx.fillRect(x + 1.8 * k, y - 0.5 * k, 2.8 * k, 3 * k); } }
    }
    for (const q of w.sparks) if (w.day - q.day < 3) for (let j = 0; j < 3; j++) { const u = (t * 0.9 + j / 3) % 1, x = SX(q.x + (q.X - q.x) * u), y = SY(q.y + (q.Y - q.y) * u) - 14 * k * Math.sin(u * 3.14); ctx.fillStyle = j ? '#ffb02e' : '#fff0a0'; ctx.beginPath(); ctx.arc(x, y, 1.7 * k, 0, 6.2832); ctx.fill(); }
  }
  /* THE AGES AFTER TODAY: domes, drones, rockets, satellites, the Moon base and the lift to space. MADE UP, and only drawn, apart from what c.held says: the day the shelter last kept something out. */
  function drawFuture(hs) {
    const P = w.people, k = cv.width / cv.getBoundingClientRect().width, t = calm ? 3 : performance.now() / 1000, z = cam.z * px; let top = 0, home = null;
    for (const c of P.camps) {
      const L = Math.floor(c.level); if (L < EcoPeople.NOW || !c.houses.length) continue; if (L > top) { top = L; home = c; } const x = SX(c.x), y = SY(c.y), R = (P.ringOf(c) + 0.4) * z, hit = w.day - c.held < 4;
      if (L >= 22) { const g = ctx.createRadialGradient(x - R * 0.35, y - R * 0.75, R * 0.1, x, y - R * 0.2, R * 1.15); g.addColorStop(0, 'rgba(255,255,255,.34)'); g.addColorStop(0.5, 'rgba(170,240,255,.07)'); g.addColorStop(1, hit ? 'rgba(120,235,255,.5)' : 'rgba(150,225,255,.22)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - R, y + R * 0.35); ctx.bezierCurveTo(x - R * 1.05, y - R * 1.35, x + R * 1.05, y - R * 1.35, x + R, y + R * 0.35); ctx.quadraticCurveTo(x, y + R * 0.85, x - R, y + R * 0.35); ctx.fill(); ctx.strokeStyle = hit ? '#d6fbff' : 'rgba(205,245,255,.75)'; ctx.lineWidth = (hit ? 3 : 1.5) * k; ctx.stroke(); }
      else if (hit) { ctx.strokeStyle = '#9ff3ff'; ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.arc(x, y, R, 0, 6.2832); ctx.stroke(); }
      for (let q = 0; q < (L >= 21 ? 3 : 2); q++) { const a = t * (0.5 + 0.13 * q) + q * 2.4 + c.id, dx = x + 1.25 * R * Math.cos(a), dy = y - R * 0.5 + 0.6 * R * Math.sin(a * 1.3), s = Math.max(2.2 * k, hs * 0.5); ctx.fillStyle = '#17181f'; ctx.fillRect(dx - s, dy - s * 0.18, 2 * s, s * 0.36); ctx.fillStyle = Math.sin(t * 6 + q) > 0 ? '#ff5c5c' : '#c9d2e2'; ctx.fillRect(dx - s * 0.3, dy - s * 0.3, s * 0.6, s * 0.8); }
      if (L >= 25 && c === P.camps.find(q => q.level >= 25)) { ctx.strokeStyle = 'rgba(225,235,255,.85)'; ctx.lineWidth = 1.5 * k; ctx.beginPath(); ctx.moveTo(x, y - hs * 4); ctx.lineTo(x, 0); ctx.stroke(); const u = (t * 0.12 + c.id * 0.3) % 2, v = u > 1 ? 2 - u : u, Y = (y - hs * 5) * (1 - v); ctx.fillStyle = '#9ff3ff'; ctx.fillRect(x - 3 * k, Y, 6 * k, 9 * k); }
    }
    if (!home) return;
    if (top >= 23 && !calm) { const C = P.camps.filter(c => c.level >= 23), u = (t / 9) % 1.4, c = C[Math.floor(t / 12.6) % C.length], x = SX(c.x) + hs * 3, y0 = SY(c.y) - hs * 3, y = y0 - u * u * (y0 + 60 * k), s = Math.max(3 * k, hs * 0.8); if (u < 1) { const g = ctx.createLinearGradient(0, y, 0, y + s * 9); g.addColorStop(0, 'rgba(255,240,190,.95)'); g.addColorStop(0.3, 'rgba(255,150,60,.6)'); g.addColorStop(1, 'rgba(230,230,240,0)'); ctx.fillStyle = g; ctx.fillRect(x - s * 0.4, y, s * 0.8, s * 9); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(x, y - 2.6 * s); ctx.quadraticCurveTo(x + 0.8 * s, y - s, x + 0.55 * s, y + 0.3 * s); ctx.lineTo(x - 0.55 * s, y + 0.3 * s); ctx.quadraticCurveTo(x - 0.8 * s, y - s, x, y - 2.6 * s); ctx.fill(); } }
    if (top >= 23) for (let q = 0; q < Math.min(6, top - 20); q++) { const u = (t / (26 + 5 * q) + q * 0.37) % 1, x = cv.width * u, y = cv.height * (0.04 + 0.022 * q); ctx.fillStyle = '#e9f4ff'; ctx.fillRect(x - 1.5 * k, y - 1.5 * k, 3 * k, 3 * k); ctx.fillStyle = '#5f8fd0'; ctx.fillRect(x - 6 * k, y - 1 * k, 4 * k, 2 * k); ctx.fillRect(x + 2 * k, y - 1 * k, 4 * k, 2 * k); }
    if (top >= 24) { const x = cv.width - 24 * k, y = 24 * k, r = 13 * k; ctx.fillStyle = '#ece8d8'; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); ctx.fillStyle = 'rgba(120,115,100,.5)'; for (const [a, b, q] of [[-0.4, -0.3, 0.2], [0.35, 0.1, 0.16], [-0.1, 0.5, 0.13]]) { ctx.beginPath(); ctx.arc(x + a * r, y + b * r, q * r, 0, 6.2832); ctx.fill(); } ctx.fillStyle = '#ffcf5a'; for (let q = 0; q < Math.min(6, 3 * (top - 23)); q++) ctx.fillRect(x + (0.1 + 0.12 * (q % 3)) * r, y + (-0.45 + 0.16 * (q / 3 | 0)) * r, 1.6 * k, 1.6 * k); }
    const p = w.passed; if (p && w.day - p.day < 25) { const u = (t * 0.35) % 1, x = cv.width * (0.05 + 0.9 * u), y = cv.height * (0.16 - 0.12 * u); const g = ctx.createLinearGradient(x - 60 * k, y + 8 * k, x, y); g.addColorStop(0, 'rgba(255,170,80,0)'); g.addColorStop(1, 'rgba(255,220,150,.95)'); ctx.strokeStyle = g; ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.moveTo(x - 60 * k, y + 8 * k); ctx.lineTo(x, y); ctx.stroke(); ctx.fillStyle = '#6b5a4c'; ctx.beginPath(); ctx.arc(x, y, 4 * k, 0, 6.2832); ctx.fill(); }
  }
  /* NIGHT VIEW. One step is a whole day, so night is a way to look at the map, chosen above it, and nothing sleeps because of it. The land is dark and what gives light shines, so every age can be told by its lights. DESIGN */
  const GLOW = new Map(), glowOf = c => { if (!GLOW.has(c)) { const s = document.createElement('canvas'); s.width = s.height = 64; const g = s.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, `rgba(${c},.95)`); q.addColorStop(0.25, `rgba(${c},.5)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(0, 0, 64, 64); GLOW.set(c, s); } return GLOW.get(c); };
  function drawNight() {
    const z = cam.z * px, P = w.people, hs = homeSize(); ctx.fillStyle = 'rgba(5,9,32,.74)'; ctx.fillRect(SX(0), SY(0), w.W * z, w.H * z); ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const lamp = (x, y, r, c) => { if (x < -r || y < -r || x > cv.width + r || y > cv.height + r) return; ctx.drawImage(glowOf(c), x - r, y - r, 2 * r, 2 * r); }, FIRE = '255,140,50';
    let n = 0; for (const i of w.burning) { if (n++ > 500) break; lamp(SX(i % w.W + 0.5), SY(((i / w.W) | 0) + 0.5), z * 2.4 * flick(i), FIRE); } if (w.flowing) for (let i = 0; i < w.N; i += 2) if (w.glow[i]) lamp(SX(i % w.W + 0.5), SY(((i / w.W) | 0) + 0.5), z * 2.2, '255,80,30');
    for (const c of P.camps) {
      ctx.globalAlpha = c.level < 10 ? 0.9 : c.level < 14 ? 0.85 : 0.42; const L = Math.floor(c.level), col = L < 10 ? FIRE : L < 13 ? '255,190,105' : L < 14 ? '255,214,120' : L < 17 ? '255,240,190' : '215,238,255', r = hs * (L < 2 ? 3.2 : L < 10 ? 3.8 : L < 14 ? 4.4 : 5.2);
      if (L < 9 && c.houses.length) lamp(SX(c.x + 0.9), SY(c.y + 1.2), hs * 8 * flick(c.id), FIRE);
      for (const h of c.houses) { if (h.down > 0) continue; const x = SX(c.x + h.x), y = SY(c.y + h.y) + hs * 0.6; lamp(x, y, r * (L < 13 ? flick(h.kind + c.id) : 1), col); if (h.kind === 0 && L >= 14) lamp(x, y - hs * 2, r * 1.9, col); if (L >= 7) { ctx.fillStyle = `rgb(${col})`; for (let q = 0; q < (L > 15 ? 6 : 3); q++) if ((h.kind * 7 + q * 3 + c.id) % 4) ctx.fillRect(x + (q % 3 - 1.2) * hs * 0.7, y - (q > 2 ? 1.5 : 0.4) * hs, hs * 0.3, hs * 0.34); } }
      if (L >= 13) for (const [x, y, j] of besideAt(c)) lamp(SX(x), SY(y) - hs * 2, hs * 5, L >= 17 && j ? '255,90,210' : col); if ((c.wall || 0) > 0.3) for (const [k, [x, y]] of wallSpots(c, 6).entries()) if (k !== 4) lamp(SX(x), SY(y), hs * 2.6 * flick(k), FIRE);
      if (L >= 16 && !calm && Math.sin(performance.now() / 320 + c.id) > 0) lamp(SX(c.x), SY(c.y) - hs * 7, hs * 1.6, '255,50,50');
    }
    ctx.globalAlpha = 0.6; for (const [x, y, dx, dy, level] of P.roads || []) if (level >= 13) { const m = Math.max(2, Math.hypot(dx, dy) / 4); for (let q = 1; q < m; q++) { const X = x + dx * q / m, Y = y + dy * q / m; lamp(SX((X + w.W) % w.W), SY((Y + w.H) % w.H), Math.max(5, z * 1.5), level >= 17 ? '215,238,255' : '255,226,150'); } }
    for (const p of P.list) if (Math.hypot(p.x - p.camp.x, p.y - p.camp.y) > 5) { const L = p.camp.level, q = shown.get('p' + p.id) || [p.x, p.y]; lamp(SX(q[0]), SY(q[1]), hs * (L < 14 ? 1.9 : 2.4), L < 14 ? FIRE : '225,240,255'); }
    ctx.restore();
  }
  const homeSize = () => ROOMY * px * Math.pow(cam.z, 0.75) * (small ? 0.95 : 0.85);
  function drawPeople(f) {
    const P = w.people, hs = homeSize();
    const wreck = h => { const k = ART.RUINS[h.how] ? h.how : 'rubble'; return ART.stamp(ART.RUINS[k], 'r' + k, hs); };
    for (const r of P.ruins) { ctx.globalAlpha = Math.max(0.25, 1 - (w.day - r.day) / (5 * YEAR)); for (const h of r.houses) { const s = wreck(h); ctx.drawImage(s, Math.round(SX(r.x + h.x) - s.width / 2), Math.round(SY(r.y + h.y) - s.height * 0.55)); } } ctx.globalAlpha = 1;
    drawBrigade(); drawRoads(); if (w.ways) for (const c of P.camps) drawWall(c);
    for (const c of P.camps) {
      const L = Math.floor(c.level), all = c.houses.map(h => [inX(c.x + h.x), inY(c.y + h.y), h]).sort((a, b) => a[1] - b[1]);
      for (const [x, y, h] of all) {
        const old = L > 2 && h.kind % 4 === 3 ? L - 1 : L, mark = h.kind === 0 && ART.LANDMARKS[L], s = h.down > 0 ? wreck(h) : mark ? ART.stamp(mark, 'm' + L, hs * 1.7) : ART.stamp(ART.HOMES[old], 'h' + old, hs * (L >= EcoPeople.ROADS ? 1.15 : 1)); ctx.drawImage(s, Math.round(SX(x) - s.width / 2), Math.round(SY(y) - s.height * 0.55)); if (!calm && !h.down && L > 11 && L < 16 && h.kind % 3 === 0) smoke(SX(x), SY(y) - hs * (mark ? 6.5 : 4), hs, h.kind + c.id * 7); }
      if (w.ways) drawBeside(c, hs); ctx.globalAlpha = 1;
    }
    // Zoomed out, the people at home are one figure with a number. Those who are out are drawn one by one.
    const home = new Map(), shut = cam.z < 2.4;
    if (shut) for (const p of P.list) { const c = p.camp; if (Math.hypot(w.apart(p.x, c.x, w.W), w.apart(p.y, c.y, w.H)) < 5) { if (!home.has(c)) home.set(c, []); home.get(c).push(p); } }
    for (const p of P.list) {
      const g = home.get(p.camp); if (g && g.length > 2 && g.includes(p) && p !== g[0] && pickedPerson !== p.id) continue;
      const [sx, sy] = shown.get('p' + p.id) || [p.x, p.y], x = SX(sx), y = SY(sy); if (x < -40 || y < -40 || x > cv.width + 40 || y > cv.height + 40) continue;
      const L = Math.floor(p.camp.level), dress = coat(p), s = ART.stamp(clothes(L, dress), 'p' + L + dress, personSize(p)); if (p.sick > 0) { ctx.fillStyle = '#b6f04a'; ctx.beginPath(); ctx.arc(x, y - s.height * 0.62, Math.max(2, s.width * 0.1), 0, 6.2832); ctx.fill(); }
      const hop = p.hurt > 0.1 ? limp(p.id, p.hurt, s.height * 0.3) : 0; ctx.drawImage(s, Math.round(x - s.width / 2), Math.round(y - hop - s.height * 0.55)); if (p.hurt > 0.1) plaster(x + s.width * 0.3, y - hop - s.height * 0.42, Math.max(least * 1.5, s.height * 0.13), p.hurt);
      if (pickedPerson === p.id) { ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(2, px * 0.3); ctx.beginPath(); ctx.arc(x, y, s.height * 0.6, 0, 6.2832); ctx.stroke(); }
    }
    const kk = cv.width / cv.getBoundingClientRect().width; for (const [c, g] of home) if (g.length > 2) badge(SX(c.x), SY(c.y) + hs * 3.2, '×' + g.length, kk);
    if (!shut && P.camps.some(c => c.herd)) { ctx.strokeStyle = '#ffb3e0'; ctx.lineWidth = Math.max(1.5, px * 0.2); for (let i = 0; i < w.n; i++) if (w.a.tame[i]) { const [x, y] = placeOf(i); ctx.beginPath(); ctx.arc(SX(x), SY(y), iconSize(w.a.m[i]) * 1.7, 0, 6.2832); ctx.stroke(); } }
    if (w.sickNow) { ctx.fillStyle = '#b6f04a'; for (let i = 0; i < w.n; i++) if (w.a.sick[i] > 0) { const [x, y] = placeOf(i); ctx.beginPath(); ctx.arc(SX(x), SY(y) - iconSize(w.a.m[i]) * 1.9, Math.max(2, px * 0.35), 0, 6.2832); ctx.fill(); } }
  }
  const MARK = { flood: '#5fb4ff', tornado: '#e6ecf7', volcano: '#ff7a3a', meteor: '#ffd23a', fire: '#ff9d2e', locusts: '#c6d84a' };
  /* What a disaster looks like, for some seconds of real time, whatever the speed. DESIGN, but the fireball, the reach of the wind that flattens homes, and the path and width of a tornado are as large as in the simulation. */
  const met = new WeakSet(), fx = []; let boltDay = -1, bolts = [], boltAt = 0;
  const glow = (x, y, r, stops, a = 1) => { if (r < 1) return; const g = ctx.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([p, c]) => g.addColorStop(p, c)); ctx.globalAlpha = a; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); };
  const puffs = (x, y, r, t, n, dark) => { for (let k = 0; k < n; k++) { const u = (t * 0.45 + k / n) % 1, a = chance(k) * 6.28, q = r * (0.25 + 0.55 * u); ctx.globalAlpha = 0.5 * (1 - u); ctx.fillStyle = k & 1 ? dark : '#8a8488'; ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * 0.35 * (0.3 + u) + r * 0.5 * u, y - r * 1.7 * u, q, 0, 6.2832); ctx.fill(); } };
  function drawFx(z) {
    const now = performance.now(), k = cv.width / cv.getBoundingClientRect().width;
    for (const m of w.marks) if (!met.has(m)) { met.add(m); if (fx.length < 14) fx.push({ m, t0: now }); }
    if (show !== 'land') return; let shakeBy = 0;
    ctx.save(); ctx.beginPath(); ctx.rect(SX(0), SY(0), w.W * z, w.H * z); ctx.clip();
    for (let n = fx.length - 1; n >= 0; n--) {
      const { m, t0 } = fx[n], t = (now - t0) / 1000, X = SX(m.x), Y = SY(m.y); if (t > (m.kind === 'tornado' ? 4.5 : 7)) { fx.splice(n, 1); continue; }
      if (m.kind === 'meteor') {
        const R = Math.max(m.core * z, 9 * k), far = Math.max(m.reach, m.core * 3) * z; if (t < 0.35) { ctx.globalAlpha = 1; ctx.lineCap = 'round'; ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 5 * k; const q = 1 - t / 0.35, D = 260 * k; ctx.beginPath(); ctx.moveTo(X + D * q, Y - D * q); ctx.lineTo(X + D * (q + 0.4), Y - D * (q + 0.4)); ctx.stroke(); continue; }
        const s = t - 0.35; if (s < 0.5 && !calm) { ctx.globalAlpha = 0.85 * (1 - s / 0.5); ctx.fillStyle = '#fff6dc'; ctx.fillRect(0, 0, cv.width, cv.height); } if (s < 1.2) shakeBy = Math.max(shakeBy, 5 * (1 - s / 1.2));
        if (s < 5) puffs(X, Y, R * 1.1, s, 12, '#3a3236'); ctx.globalCompositeOperation = 'lighter'; if (s < 4) glow(X, Y, R * 2.6 * Math.min(1, 0.4 + s * 2), [[0, '#fffbe6'], [0.25, '#ffd46a'], [0.55, 'rgba(255,90,20,.7)'], [1, 'rgba(255,40,0,0)']], Math.max(0, 1 - s / 4)); ctx.globalCompositeOperation = 'source-over';
        if (s < 1.8) { const q = far * 1.4 * (s / 1.8); for (const [d, a, l] of [[0, 0.9, 5], [-10, 0.35, 12]]) { ctx.globalAlpha = a * (1 - s / 1.8); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = l * k; ctx.beginPath(); ctx.arc(X, Y, Math.max(0, q + d * k), 0, 6.2832); ctx.stroke(); } }
      } else if (m.kind === 'volcano') {
        if (t < 1.4) shakeBy = Math.max(shakeBy, 3 * (1 - t / 1.4)); const R = m.core * z; puffs(X, Y, R * 1.3, t, 16, '#4a4448'); ctx.globalCompositeOperation = 'lighter'; glow(X, Y, R * 2.2, [[0, 'rgba(255,230,140,.95)'], [0.35, 'rgba(255,110,30,.75)'], [1, 'rgba(255,40,0,0)']], Math.max(0, 1 - t / 7) * (0.8 + 0.2 * Math.sin(t * 9))); 
        ctx.fillStyle = '#ffb347'; for (let j = 0; j < 22; j++) { const u = (t * 0.7 + chance(j)) % 1, a = -1.57 + (chance(j + 0.3) - 0.5) * 1.7; ctx.globalAlpha = (1 - u) * Math.max(0, 1 - t / 6); ctx.beginPath(); ctx.arc(X + Math.cos(a) * R * 2.6 * u, Y + Math.sin(a) * R * 2.6 * u + R * 2.2 * u * u, 2.2 * k, 0, 6.2832); ctx.fill(); } ctx.globalCompositeOperation = 'source-over';
      } else if (m.kind === 'tornado') {
        const p = m.path[Math.min(m.path.length - 1, Math.floor(t / 4.5 * m.path.length))], x = SX(p[0]), y = SY(p[1]), R = Math.max(m.R * z, 7 * k), tall = Math.max(R * 3.2, 46 * k); ctx.globalAlpha = 0.35; ctx.fillStyle = '#0d1018'; ctx.beginPath(); ctx.ellipse(x, y, R * 1.3, R * 0.5, 0, 0, 6.2832); ctx.fill();
        for (let j = 0; j < 15; j++) { const u = j / 14, a = calm ? 0 : Math.sin(t * 5 + u * 4) * R * 0.35 * u; ctx.globalAlpha = 0.5; ctx.fillStyle = j & 1 ? '#5d6474' : '#9aa3b5'; ctx.beginPath(); ctx.ellipse(x + a, y - tall * u, R * (0.32 + 1.1 * u * u), R * (0.12 + 0.28 * u), 0.08, 0, 6.2832); ctx.fill(); }
        ctx.fillStyle = '#3a2d22'; for (let j = 0; j < 18; j++) { const a = t * 7 + j * 2.4, q = R * (0.7 + 0.9 * chance(j)); ctx.globalAlpha = 0.9; ctx.fillRect(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.4 - tall * 0.35 * chance(j + 0.6), 3 * k, 3 * k); }
      } else if (m.kind === 'quake') { if (t < 1.6) shakeBy = Math.max(shakeBy, (m.M - 3.5) * 1.3 * (1 - t / 1.6)); }
      else if (m.kind === 'flood') { if (t < 3) for (const d of [0, 0.25, 0.5]) { const q = t / 3 - d * 0.4; if (q <= 0) continue; ctx.globalAlpha = 0.6 * (1 - q); ctx.strokeStyle = '#a9dcff'; ctx.lineWidth = 4 * k; ctx.beginPath(); ctx.arc(X, Y, m.R * z * q, 0, 6.2832); ctx.stroke(); } }
      else if (m.kind === 'locusts') { ctx.fillStyle = '#2f3310'; const p = m.path[Math.min(m.path.length - 1, Math.floor(t / 7 * m.path.length))]; for (let j = 0; j < 130; j++) { const a = chance(j) * 6.28 + t * (0.6 + chance(j + 0.2)), q = m.R * z * Math.sqrt(chance(j + 0.7)); ctx.globalAlpha = 0.85; ctx.fillRect(SX(p[0]) + Math.cos(a) * q, SY(p[1]) + Math.sin(a) * q, 2.4 * k, 1.6 * k); } }
    }
    // the weather that you called up: a tint and an edge, lightning where it struck, hail
    for (const e of w.sky3) {
      const hot = e.kind === 'heat' || e.kind === 'drought', cold = e.kind === 'cold' || e.kind === 'blizzard' || e.kind === 'snow', c = hot ? '255,120,20' : cold ? '150,200,255' : '40,50,80', a = 0.05 + 0.2 * e.s; ctx.globalAlpha = 1; ctx.fillStyle = `rgba(${c},${a})`;
      if (e.R) { ctx.beginPath(); ctx.arc(SX(e.x), SY(e.y), e.R * z, 0, 6.2832); ctx.fill(); ctx.strokeStyle = `rgba(${c === '40,50,80' ? '190,205,235' : c},.75)`; ctx.lineWidth = 2 * k; ctx.setLineDash([8 * k, 7 * k]); ctx.stroke(); ctx.setLineDash([]); } else ctx.fillRect(0, 0, cv.width, cv.height);
      if (calm || !running) continue; ctx.save(); if (e.R) { ctx.beginPath(); ctx.arc(SX(e.x), SY(e.y), e.R * z, 0, 6.2832); ctx.clip(); }
      if (e.hail >= 1) { ctx.fillStyle = '#f3f8ff'; const r = (1 + e.hail * 0.18) * k; for (let j = 0; j < 70; j++) { ctx.beginPath(); ctx.arc(chance(j) * cv.width, ((chance(j + 0.4) + now / 500) % 1) * cv.height, r, 0, 6.2832); ctx.fill(); } }
      if (e.wind > 70) { ctx.strokeStyle = 'rgba(225,235,250,.38)'; ctx.lineWidth = 1.5 * k; ctx.beginPath(); for (let j = 0; j < e.wind / 5; j++) { const x = ((chance(j) + now / 1000 * e.wind / 150) % 1.2 - 0.1) * cv.width, y = chance(j + 0.5) * cv.height; ctx.moveTo(x, y); ctx.lineTo(x + e.wind * 0.35 * k, y + 5 * k); } ctx.stroke(); } ctx.restore();
    }
    if (w.day !== boltDay && w.bolts.length && now - boltAt > 260) { boltDay = w.day; bolts = w.bolts.slice(0, 7); boltAt = now; } const age = now - boltAt;
    if (bolts.length && age < 240 && !calm) { ctx.globalAlpha = 1 - age / 240; ctx.lineJoin = 'round'; for (const [bx, by] of bolts) { const x = SX(bx), y = SY(by); ctx.beginPath(); ctx.moveTo(x, y); for (let j = 1; j < 9; j++) ctx.lineTo(x + (chance(bx + j) - 0.5) * 26 * k, y - j * 17 * k); ctx.strokeStyle = 'rgba(150,180,255,.6)'; ctx.lineWidth = 6 * k; ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2 * k; ctx.stroke(); glow(x, y, 16 * k, [[0, 'rgba(255,255,230,.9)'], [1, 'rgba(160,190,255,0)']], 1 - age / 240); } }
    ctx.restore(); ctx.globalAlpha = 1; const tr = shakeBy > 0.1 && !calm ? `translate(${((Math.random() - 0.5) * 2 * shakeBy).toFixed(1)}px,${((Math.random() - 0.5) * 2 * shakeBy).toFixed(1)}px)` : ''; if (cv.style.transform !== tr) cv.style.transform = tr;
  }
  function drawMarks(z) {
    drawFx(z);
    for (const m of w.marks) {
      const c = MARK[m.kind], k = (w.day - m.from) / (m.days + 1); if (!c || m.kind === 'meteor' || m.kind === 'volcano') continue; ctx.globalAlpha = 0.9 * (1 - k); ctx.strokeStyle = c; ctx.lineWidth = Math.max(2, px * 0.4); ctx.beginPath();
      if (m.path) { let was = null; for (const [x, y] of m.path) { if (was && Math.hypot(x - was[0], y - was[1]) < 9) ctx.lineTo(SX(x), SY(y)); else ctx.moveTo(SX(x), SY(y)); was = [x, y]; } ctx.lineWidth = Math.max(3, m.R * z * 0.5); ctx.globalAlpha *= 0.5; ctx.lineCap = ctx.lineJoin = 'round'; ctx.stroke(); }
      else { ctx.arc(SX(m.x), SY(m.y), m.R * z, 0, 6.2832); ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
    if (w.dust > 0.03) { ctx.fillStyle = `rgba(12,10,16,${Math.min(0.55, w.dust * 0.6)})`; ctx.fillRect(0, 0, cv.width, cv.height); }
    if (show === 'land' && !calm && running && w.bolts.length && Math.random() < 0.012) { ctx.fillStyle = 'rgba(235,240,255,.35)'; ctx.fillRect(0, 0, cv.width, cv.height); }
    if (aim && hover0) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(SX(hover0[0]), SY(hover0[1]), (aim.startsWith('w:') ? callRadius() : 3) * z, 0, 6.2832); ctx.stroke(); }
  }
  let hover0 = null;
  // Vorrgash: always large, whatever the zoom, with a glow that beats. Its last run is a fading trail.
  const beastAt = new Map(), monsterAt = new Map();
  // Sweetmaw's heart: a big flower that breathes, with rings of scent while it calls. It stands where most of the plant is. DESIGN
  // A charge at a person: a red streak and a burst, for a second of real time whatever the speed. DESIGN
  let charged = [], chargeDay = -1, chargeW = null; const HITS = 14;
  function drawCharges() {
    const now = performance.now(), k = cv.width / cv.getBoundingClientRect().width; if (chargeW !== w) { chargeW = w; charged = []; chargeDay = w.day; }
    if (w.day !== chargeDay) { for (const q of w.people.charges || []) if (q.day > chargeDay && charged.length < HITS) charged.push({ q, t: now }); chargeDay = w.day; } charged = charged.filter(c => now - c.t < 1000);
    for (const { q, t } of charged) { const u = (now - t) / 1000, x = SX(q.X), y = SY(q.Y), r = (5 + 9 * u) * k; ctx.globalAlpha = 1 - u; ctx.lineCap = 'round'; ctx.strokeStyle = '#ff4040'; ctx.lineWidth = 2.5 * k; ctx.beginPath(); ctx.moveTo(SX(q.x), SY(q.y)); ctx.lineTo(x, y); for (let j = 0; j < 8; j++) { const a = j * 0.7854; ctx.moveTo(x + 0.5 * r * Math.cos(a), y + 0.5 * r * Math.sin(a)); ctx.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); } ctx.stroke(); } ctx.globalAlpha = 1;
  }
  // While it fights Sweetmaw, Vorrgash is drawn beside the flower, so that both can be seen. DESIGN
  const beside = b => b.fight && w.maw && w.beasts.length === 1 && Math.hypot(b.x - w.maw.x, b.y - w.maw.y) < 9 ? (w.maw.x < w.W / 2 ? 1 : -1) : 0;
  const aside = b => { const k = cv.width / cv.getBoundingClientRect().width, q = beside(b); return q ? [SX(w.maw.x) + q * (small ? 44 : 50) * k * Math.pow(cam.z, 0.4), SY(w.maw.y)] : [SX(b.x), SY(b.y)]; };
  // Vines from the heart to what they hold, and the green drops it spits at Vorrgash. DESIGN
  function drawVines(b, x, y, k, t) {
    const vine = (u, v, wide, bend) => { const dx = u - x, dy = v - y, s = bend * (1 + 0.25 * Math.sin(t * 5)); ctx.beginPath(); ctx.moveTo(x, y); ctx.bezierCurveTo(x + 0.3 * dx - s * dy, y + 0.3 * dy + s * dx, x + 0.7 * dx + s * dy, y + 0.7 * dy - s * dx, u, v); ctx.strokeStyle = '#1c0716'; ctx.lineWidth = (wide + 2) * k; ctx.stroke(); ctx.strokeStyle = '#a04fb8'; ctx.lineWidth = wide * k; ctx.stroke(); };
    ctx.lineCap = 'round'; for (const v of (b.vines || []).slice(-20)) vine(SX(v.x), SY(v.y), 3, 0.25); const foe = w.beasts.find(q => q.fight && Math.hypot(q.x - b.x, q.y - b.y) < 20); if (!foe) return; const [FX, FY] = aside(foe);
    if (b.hold > 0) for (const s of [-0.5, -0.2, 0.2, 0.5]) vine(FX, FY, 5, s); if (b.spat >= w.day - 1) { ctx.fillStyle = '#b6ff4a'; for (let q = 0; q < 6; q++) { const u = calm ? (q + 1) / 7 : (t * 1.5 + q / 6) % 1; ctx.beginPath(); ctx.arc(x + (FX - x) * u, y + (FY - y) * u - 30 * k * u * (1 - u), 3.5 * k, 0, 6.2832); ctx.fill(); } }
  }
  function drawMaw() {
    const b = w.maw; if (!b) return; const k = cv.width / cv.getBoundingClientRect().width, t = calm ? 0 : performance.now() / 1000, at_ = held && held.maw ? held : b, x = SX(at_.x), y = SY(at_.y), h = (small ? 30 : 34) * k * Math.pow(cam.z, 0.45) * Math.min(1.35, 0.75 + (b.kg || 200) / 1500);
    drawVines(b, x, y, k, t); const wide1 = b.big > w.day ? 2 : 1;
    if (!calm) for (let q = 0; q < 3; q++) { const u = (t / 3 + q / 3) % 1; ctx.globalAlpha = 0.45 * (1 - u); ctx.strokeStyle = '#ff9ccc'; ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.arc(x, y, h * 0.6 + u * h * 1.9 * wide1, 0, 6.2832); ctx.stroke(); }
    ctx.globalAlpha = 1; ctx.save(); ctx.translate(x, y); const s = h / 2 * (1 + 0.05 * Math.sin(t * 2.4)); ctx.scale(s, s); ctx.fillStyle = 'rgba(20,4,16,.45)'; ctx.beginPath(); ctx.ellipse(0.05, 0.75, 1.05, 0.32, 0, 0, 6.2832); ctx.fill(); ctx.lineCap = 'round';
    for (const [c, W] of [['#1c0716', 0.3], ['#6f3a86', 0.18]]) { ctx.strokeStyle = c; ctx.lineWidth = W; ctx.beginPath(); for (let q = 0; q < 6; q++) { const a = q * 1.047 + 0.3, w1 = 0.18 * Math.sin(t * 1.7 + q); ctx.moveTo(0.3 * Math.cos(a), 0.3 * Math.sin(a) + 0.1); ctx.quadraticCurveTo(1.05 * Math.cos(a + 0.35), 1.0 * Math.sin(a + 0.35) + 0.1, 1.3 * Math.cos(a + w1), 1.15 * Math.sin(a + w1) + 0.05); } ctx.stroke(); }
    for (const [n, R, len, C] of [[8, 0.62, 0.42, ['#b32a72', '#cf3d86']], [7, 0.44, 0.34, ['#ff78b8', '#ff9ccc']]]) for (let q = 0; q < n; q++) { const a = q * 6.2832 / n + (n === 7 ? 0.4 : 0); ctx.fillStyle = C[q & 1]; ctx.beginPath(); ctx.ellipse(R * Math.cos(a), R * Math.sin(a) * 0.9 - 0.05, len, 0.24, a, 0, 6.2832); ctx.fill(); }
    const gape = 0.3 + 0.07 * Math.sin(t * 2.4); ctx.fillStyle = '#22061a'; ctx.beginPath(); ctx.ellipse(0, -0.05, 0.46, gape + 0.08, 0, 0, 6.2832); ctx.fill(); ctx.fillStyle = '#7a1238'; ctx.beginPath(); ctx.ellipse(0, 0.06, 0.26, gape * 0.5, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#fff4dd'; for (let q = -3; q <= 3; q++) { const u = q * 0.125, e = (gape + 0.08) * Math.sqrt(1 - (u / 0.47) ** 2); for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(u - 0.055, -0.05 + d * e); ctx.lineTo(u + 0.055, -0.05 + d * e); ctx.lineTo(u, -0.05 + d * (e - 0.2)); ctx.fill(); } }
    ctx.restore(); ctx.font = `700 ${12 * k}px "Segoe UI",system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.lineWidth = 3 * k; ctx.strokeStyle = 'rgba(10,6,16,.85)'; ctx.strokeText(EcoPlants.NAME, x, y - h * 0.72); ctx.fillStyle = '#ffc2df'; ctx.fillText(EcoPlants.NAME, x, y - h * 0.72);
  }
  function drawMonster(f) {
    // Where it vanished: rings and sparks that fade over some days.
    const v = w.beastEnd; if (v && v.why === 'done' && w.day - v.day < 12) { const t = (w.day - v.day) / 12, k = cv.width / cv.getBoundingClientRect().width; ctx.globalAlpha = 1 - t; ctx.strokeStyle = '#ff5c8a'; ctx.lineWidth = 3 * k; for (const q of [20, 45, 70]) { ctx.beginPath(); ctx.arc(SX(v.x), SY(v.y), (8 + q * t) * k, 0, 6.2832); ctx.stroke(); } ctx.fillStyle = '#ffd6e3'; for (let q = 0; q < 14; q++) { const u = q * 2.4; ctx.beginPath(); ctx.arc(SX(v.x) + Math.cos(u) * (10 + 55 * t * (0.5 + (q % 5) / 5)) * k, SY(v.y) + Math.sin(u) * (10 + 55 * t * (0.5 + (q % 5) / 5)) * k, 2.4 * k, 0, 6.2832); ctx.fill(); } ctx.globalAlpha = 1; }
    for (const b of beastAt.keys()) if (!w.beasts.includes(b)) beastAt.delete(b);
    const k = cv.width / cv.getBoundingClientRect().width;
    for (const b of w.beasts) {
      // It is drawn where it is on today's way, not only where the day ends.
      const s = beastAt.get(b) || [b.x, b.y, 1], way = b.trail.length > 1 ? b.trail : [[b.x, b.y], [b.x, b.y]], at = Math.max(0, Math.min(1, f === undefined ? 1 : f)) * (way.length - 1), j = Math.min(way.length - 2, Math.floor(at)), r = at - j, ex = way[j + 1][0] - way[j][0], ey = way[j + 1][1] - way[j][1]; s[0] = way[j][0] + ex * r; s[1] = way[j][1] + ey * r; if (Math.abs(ex) > 0.3) s[2] = ex < 0 ? -1 : 1; beastAt.set(b, s);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(255,40,90,.5)'; ctx.lineWidth = 4 * k; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); let was = null; for (const [x, y] of b.trail) { if (was && Math.hypot(x - was[0], y - was[1]) < w.H / 2) ctx.lineTo(SX(x), SY(y)); else ctx.moveTo(SX(x), SY(y)); was = [x, y]; } ctx.stroke(); ctx.restore();
      const h = (small ? 20 : 23) * k * Math.pow(cam.z, 0.35); const beat = (b.rage > 0 ? 1.45 : 1) * (calm ? 1 : 1 + 0.12 * Math.sin(performance.now() / (b.rage > 0 ? 70 : 260))), x = Math.max(h * 1.1, Math.min(cv.width - h * 1.1, beside(b) ? aside(b)[0] : SX(s[0]))), y = Math.max(h * 0.75 + 34 * k, Math.min(cv.height - h * 0.75, beside(b) ? aside(b)[1] : SY(s[1]))); if (beside(b)) s[2] = -beside(b); if (!beside(b) && (Math.abs(x - SX(s[0])) > h * 2 || Math.abs(y - SY(s[1])) > h * 2)) continue;
      monsterAt.set(b, [x, y, h]);
      const g = ctx.createRadialGradient(x, y, h * 0.2, x, y, h * 1.35 * beat); const mad = b.rage > 0; g.addColorStop(0, mad ? 'rgba(255,240,120,1)' : 'rgba(255,60,110,.95)'); g.addColorStop(0.45, mad ? 'rgba(255,50,0,.85)' : 'rgba(230,20,90,.6)'); g.addColorStop(1, mad ? 'rgba(255,0,0,0)' : 'rgba(200,0,90,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, h * 1.35 * beat, 0, 6.2832); ctx.fill();
      ctx.save(); ctx.translate(x, y); ctx.scale(s[2] * h / 11, h / 11); ctx.lineJoin = 'round'; for (const [p, c, line] of ART.MONSTER) {  const P2 = new Path2D(p); if (line) { ctx.strokeStyle = line; ctx.lineWidth = 0.5; ctx.stroke(P2); } ctx.fillStyle = c; ctx.fill(P2); } ctx.restore();
      if (b.health < 0.999) { const bw = h * 1.3, by = y - h * 0.9; ctx.fillStyle = '#0b0e18'; ctx.fillRect(x - bw / 2 - 2 * k, by - 2 * k, bw + 4 * k, 9 * k); ctx.fillStyle = '#4bd07a'; ctx.fillRect(x - bw / 2, by, bw * b.health, 5 * k); }
    }
  }
  // Zoomed in, a word says what each one did today. Words that would lie on each other are left out.
  function drawActs(f) {
    if (cam.z < 3.2 || show !== 'land') return;
    const a = w.a, k = cv.width / cv.getBoundingClientRect().width, size = 11.5 * k, taken = []; let left = 45;
    ctx.font = `${size}px "Segoe UI",system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.lineJoin = 'round'; ctx.lineWidth = 3 * k; ctx.strokeStyle = 'rgba(11,14,24,.85)';
    const word = (x, y, t, c) => { if (left <= 0 || x < 0 || y < 0 || x > cv.width || y > cv.height) return; const h = ctx.measureText(t).width / 2 + 3 * k; if (taken.some(q => Math.abs(q[0] - x) < q[2] + h && Math.abs(q[1] - y) < size * 1.25)) return; taken.push([x, y, h]); left--; ctx.strokeText(t, x, y); ctx.fillStyle = c; ctx.fillText(t, x, y); };
    const on1 = held ? null : oneOf(seen); for (const p of w.people.list) if (p.job && p.id !== pickedPerson && !(on1 && on1[0] === 'p' + p.id)) { const [x, y] = shown.get('p' + p.id) || [p.x, p.y]; word(SX(x), SY(y) + personSize(p) * 2.3, p.job, '#ffe2b0'); }
    const order = [20, 11, 4, 19, 18, 14, 13, 16, 15, 3, 2, 9, 8, 6, 7, 12, 1, 5, 0]; for (const q of order) for (let i = 0; i < w.n && left > 0; i++) if (a.act[i] === q && a.id[i] !== picked && !(on1 && on1[0] === a.id[i])) { const [x, y] = placeOf(i); word(SX(x), SY(y) + iconSize(a.m[i]) * 1.5, Eco.ACTS[q], q === 4 ? '#ffb3a6' : q > 10 ? '#9fd8ff' : q === 2 || q === 3 ? '#ffd27a' : '#ebeef7'); }
  }
  /* What the ways of living look like: a red line between hunters of one pack, a pink line from a young one to its mother, an arrow in front of an animal that migrates, and z over a sleeping one. DESIGN
     Who belongs to whom is worked out once a day. */
  let ties = { day: -1, w: null, packs: [], young: [], going: [], naps: [] };
  function findTies() {
    const a = w.a, at = new Map(), T = ties = { day: w.day, w, packs: [], young: [], going: [], naps: [] }, packs = new Map();
    for (let i = 0; i < w.n; i++) { at.set(a.id[i], i); if (a.pack[i] > 1) { const l = packs.get(a.sp[i]); if (l) l.push(i); else packs.set(a.sp[i], [i]); } }
    for (let i = 0; i < w.n; i++) { const id = a.id[i]; if (a.nap[i]) T.naps.push(id); if (a.act[i] === 15) T.going.push(id); if (a.act[i] === 13) { const m = at.get(a.mom[i]); if (m !== undefined) T.young.push([id, a.mom[i]]); } }
    for (const l of packs.values()) for (let p = 1; p < Math.min(l.length, 150); p++) { let best = -1, bd = 8.5; for (let q = 0; q < p; q++) { const d = Math.hypot(a.x[l[p]] - a.x[l[q]], a.y[l[p]] - a.y[l[q]]); if (d < bd) { bd = d; best = l[q]; } } if (best >= 0) T.packs.push([a.id[l[p]], a.id[best]]); }
  }
  function drawTies(z, under) {
    if (ties.w !== w || ties.day !== w.day) findTies();
    const k = cv.width / cv.getBoundingClientRect().width, line = (L, c, wide) => { ctx.strokeStyle = c; ctx.lineWidth = wide * k; ctx.beginPath(); for (const [p, q] of L) { const u = shown.get(p), v = shown.get(q); if (u && v && Math.abs(u[0] - v[0]) + Math.abs(u[1] - v[1]) < 24) { ctx.moveTo(SX(u[0]), SY(u[1])); ctx.lineTo(SX(v[0]), SY(v[1])); } } ctx.stroke(); };
    if (under) { ctx.lineCap = 'round'; line(ties.packs, 'rgba(255,107,107,.8)', 2.5); if (ties.young.length < 400 || cam.z > 2) line(ties.young, 'rgba(255,190,215,.85)', 1.5); return; }
    const r = Math.max(least, 4 * k), a = w.a;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8 * k; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); if (ties.going.length < 300 || cam.z > 2) for (const id of ties.going) { const p = shown.get(id), i = p ? find(id) : -1; if (i < 0 || a.goal[i] < 0) continue; const [gx, gy] = w.zoneAt(a.goal[i]), t = Math.atan2(gy - p[1], gx - p[0]), x = SX(p[0]) + 2.6 * r * Math.cos(t), y = SY(p[1]) + 2.6 * r * Math.sin(t), h = 0.9 * r; for (const s of [2.5, -2.5]) { ctx.moveTo(x, y); ctx.lineTo(x + h * Math.cos(t + s), y + h * Math.sin(t + s)); } } ctx.stroke();
    ctx.font = `700 ${Math.max(11 * k, 1.5 * r)}px "Segoe UI",system-ui,sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.lineWidth = 3 * k; ctx.strokeStyle = 'rgba(11,14,24,.85)'; ctx.fillStyle = '#cfe0ff'; for (const id of ties.naps.slice(0, 150)) { const p = shown.get(id); if (!p) continue; const x = SX(p[0]) + r, y = SY(p[1]) - r; ctx.strokeText('z z', x, y); ctx.fillText('z z', x, y); }
  }
  const drops = Array.from({ length: 260 }, () => [Math.random(), Math.random(), Math.random()]);
  function draw(f) {
    const z = cam.z * px, W = w.W, H = w.H, a = w.a;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(land, SX(0), SY(0), W * z, H * z);
    if (show === 'land') { drawCover(); ctx.drawImage(cover, 0, 0); drawSprings(); drawCaves(); }
    if (show === 'land') {        // clouds lie under the animals, so that colors stay true
      moveClouds(); if (veil > 0) { ctx.save(); ctx.beginPath(); ctx.rect(SX(0), SY(0), W * z, H * z); ctx.clip(); for (const x of [skyAt - W, skyAt]) ctx.drawImage(air, 1, 0, W, H, SX(x), SY(0), W * z, H * z); ctx.restore(); }
    }
    const lists = w.species.map(() => null);
    for (let i = 0; i < w.n; i++) (lists[a.sp[i]] = lists[a.sp[i]] || []).push(i);
    settle(f); const ways = w.ways && show === 'land'; if (ways) drawTies(z, true);
    if (lit !== null && !(w.species[lit] && w.species[lit].n)) lit = null; if (chosen !== null && !w.species[chosen]) chosen = null;
    const order = lists.map((l, id) => id).filter(id => lists[id]).sort((p, q) => (p === lit) - (q === lit) || lists[q].length - lists[p].length);
    for (const id of order) {
      const l = lookOf(id); ctx.globalAlpha = lit === null || lit === id ? 1 : 0.18;
      for (const i of lists[id]) {
        const [u, v] = placeOf(i), x = SX(u), y = SY(v), r = iconSize(a.m[i]), e = 4 * r;
        if (x < -e || y < -e || x > cv.width + e || y > cv.height + e) continue;
        const c = stamp(l, r, facing(i)), hurt = ways ? a.hurt[i] : 0, hop = hurt > 0.1 ? limp(a.id[i], hurt, r) : 0; if (ways && lit === null) ctx.globalAlpha = a.nap[i] ? 0.6 : a.seen[i] > 0.9 ? 1 : 0.35 + 0.65 * a.seen[i]; ctx.drawImage(c, Math.round(x - c.width / 2), Math.round(y - hop - c.height / 2)); if (hurt > 0.1) { ctx.globalAlpha = lit === null || lit === id ? 1 : 0.18; plaster(x + r * 1.1, y - hop - r * 1.3, Math.max(least * 1.5, r * 0.62), hurt); }
      }
    }
    ctx.globalAlpha = 1; if (ways) drawTies(z, false);
    drawPeople(f); drawFights(); if (night) drawNight(); if (w.ways && show === 'land') drawFuture(homeSize()); drawActs(f); drawPlane(); drawMarks(z); drawWatch(); drawCharges(); drawMaw(); drawMonster(f); drawShake(); drawHand();
    if (show === 'land') {
      const wet = w.now.rain;
      if (wet > 0.05 && !calm) {            // rain or snow, where it is falling
        const n = Math.min(260, 30 + wet * 12) | 0; ctx.lineWidth = Math.max(1, px * 0.18);
        ctx.strokeStyle = 'rgba(150,195,255,.6)'; ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); const flakes = [];
        for (let k = 0; k < n; k++) {
          const p = drops[k]; if (running) { p[1] += 0.02 + 0.01 * p[2]; if (p[1] > 1) { p[1] = 0; p[0] = Math.random(); } }
          const X = p[0] * cv.width, Y = p[1] * cv.height, cx = (X - cv.width / 2) / z + cam.x, cy = (Y - cv.height / 2) / z + cam.y;
          if (cx < 0 || cy < 0 || cx >= W || cy >= H) continue;
          if (!cloudAt(cx, cy)) continue; const c = w.cellOf(cx, cy);
          if (w.tempAt(c) > 0) { ctx.moveTo(X, Y); ctx.lineTo(X - px * 0.5, Y + px * 2); } else flakes.push([X, Y]);
        }
        ctx.stroke(); ctx.beginPath(); for (const [X, Y] of flakes) { ctx.moveTo(X + px * 0.4, Y); ctx.arc(X, Y, px * 0.4, 0, 6.2832); } ctx.fill();
      }
    }
    if (picked !== null) {
      const i = find(picked);
      if (i >= 0) {
        const [u, v] = placeOf(i), x = SX(u), y = SY(v); ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(2, px * 0.3);
        ctx.beginPath(); ctx.arc(x, y, iconSize(a.m[i]) * 2.2 + 3 * px * 0.3, 0, 6.2832); ctx.stroke();
        ctx.setLineDash([6, 6]); ctx.lineWidth = Math.max(1, px * 0.2); ctx.beginPath(); ctx.arc(x, y, z * a.sight[i], 0, 6.2832); ctx.stroke(); ctx.setLineDash([]);
      }
    }
  }
  const find = id => { for (let i = 0; i < w.n; i++) if (w.a.id[i] === id) return i; return -1; };

  // ---- Time
  let last = 0, owed = 0, stepMs = 4, drawn = 0, painted = -1;
  function tick() { w.step(); if (w.day % every === 0) record(); if (w.blocked > lastBlocked) { lastBlocked = w.blocked; fullUntil = w.day + 60; } }
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (ahead) { requestAnimationFrame(frame); return; }          // the skip screen is up, and the map rests
    if (held && held.fly) soar();
    if (running && !held) {
      owed = Math.min(owed + dt * (hand ? w.events.some(e => e.R) ? 1 : Math.min(rate, 6) : rate === 6 && w.beasts.length ? 2 : rate), 40);     // with the Hand on at most 6 days a second, so that you can catch what moves, and 1 when there is weather to grab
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
    const t = ART.svg(ART.PEOPLE[top], 22) + `<b>${AGES[top].name}</b><span>like ${yearOf(w.people.camps.reduce((m, c) => Math.max(m, c.level), 0))}</span>` + (n < L.length ? `<span>${n} of ${L.length} camps</span>` : ''); if (t !== el.was) el.innerHTML = el.was = t;
  }
  /* ---- Who lives here: the split between plant eaters, hunters and so on, under the map, and a page for each group. The group comes from the food gene that a species came with, the same that chooses its icon. */
  const GROUP = [['Herbivores', '#00a888', 'eat plants'], ['Omnivores', '#d28e05', 'eat plants and some meat'], ['Carnivores', '#e24d8b', 'hunt'], ['Scavengers', '#338ced', 'eat the dead'], ['People', '#e76624', 'gather, hunt and farm']], PLANTS = 5, groupOf = id => [0, 1, 2, 2, 3][lookOf(id).shape], BODY = [0, 1, 2, 4, 5, 6];
  let byWeight = false, grp = 0, groupWas = '', mixWas = '';
  // The mean genes of each group now, for the lines of how they changed.
  function bodies() { const S = GROUP.map(() => [0, ...BODY.map(() => 0)]); for (let i = 0; i < w.n; i++) { const s = S[groupOf(w.a.sp[i])]; s[0]++; BODY.forEach((k, j) => { s[j + 1] += w.gene(i, k); }); } return S.slice(0, 4).map(s => s[0] ? s.slice(1).map(v => v / s[0]) : null); }
  function tallies() { const n = [0, 0, 0, 0, w.people.list.length], m = [0, 0, 0, 0, 0]; for (let i = 0; i < w.n; i++) { const g = groupOf(w.a.sp[i]); n[g]++; m[g] += w.a.m[i]; } for (const p of w.people.list) m[4] += p.m; const v = byWeight ? m : n, all = v.reduce((a, b) => a + b, 0); return { n, m, share: v.map(q => all ? 100 * q / all : 0), all }; }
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
        h += `<h3>Which people</h3><div class="kinds">${Object.entries(ages).map(([k, n]) => `<div class="kind">${ART.svg(ART.PEOPLE[k])}<b>${AGES[k].name}</b><span>${num(n)}</span><i>${esc(AGES[k].does)}</i></div>`).join('') || '<p>Nobody.</p>'}</div><p>${num(young)} children, ${num(L.length - young)} grown up, in ${num(w.people.camps.length)} camps or towns. ${num(w.people.births)} were born here.${D.length ? ' Died of: ' + D.map(([k, n]) => `${DIED[k] || k} ${num(n)}`).join(', ') + '.' : ''}</p><button class="btn pri" data-go="people">More about people</button>`;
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
  function refresh() { drawBeast(); drawMix2();
    ageSign();
    if (!placing && note && performance.now() > noteEnd) { note = ''; $('hint').hidden = true; }
    const live = w.species.filter(s => s.n).length;
    $('count').textContent = num(w.n) + ' animals · ' + live + ' species · ' + num(w.people.list.length) + ' people' + (w.day < fullUntil ? ' · full, so some births fail' : '');
    if (!pressing) { drawKey(); drawAtlas(); } drawMix();
    $('speedlimit').textContent = `One day now takes this device about ${num(stepMs, 1)} thousandths of a second to work out, so at most about ${num(Math.min(1000, 1000 / stepMs * 0.6))} days a second.`;
    if (tab === 'species' && !pressing && ++beat % 3 === 0) drawSpecies(); if (tab === 'people') drawFolk(); if (tab === 'weather') drawCalled(); drawNews(); if (tab === 'charts') drawCharts(); if (tab === 'lab') drawBudget(); if (tab === 'flora' && !pressing) drawPlants(); drawMaw2(); drawFollow(); if (tab === 'charts') drawBook(); endStory();
  }
  const LIKES = d => PARTS[0][3][lookFor([0, 0, 0, d, 0, 0, 0, 0]).shape];
  let keyWas = '', newsWas = '';
  function drawPeopleKey() {
    const L = [...new Set(w.people.camps.map(c => Math.floor(c.level)))].sort((a, b) => a - b);
    return `<h3>What the icons are</h3><ul class="how">${icoRow({}, 'Eats plants')}${icoRow({ shape: 2 }, 'Hunts other animals')}${icoRow({ shape: 4 }, 'Eats the dead')}`
      + L.map(k => `<li>${ART.svg(ART.PEOPLE[k])}<span>Person, ${AGES[k].name}</span></li><li>${ART.svg(ART.HOMES[k])}<span>${ART.HOME_NAMES[k]}, where they live</span></li>${ART.LANDMARKS[k] ? `<li>${ART.svg(ART.LANDMARKS[k])}<span>${ART.MARK_NAMES[k]}, in the middle of each town</span></li>` : ''}${w.ways ? ART.PROPS[Math.min(k, ART.PROPS.length - 1)].map(([n, l]) => `<li>${ART.svg(l)}<span>${n}</span></li>`).join('') : ''}`).join('')
      + (w.people.camps.some(c => (c.wall || 0) > 0.6) ? `<li>${ART.svg(ART.TOWER.wood)}<span>Watchtower on the wall</span></li>` : '') + (w.ways ? '<li><em class="many">!</em><span>Animals that chase or circle: an attack today. Red burst: caught. Green ring: got away</span></li>' : '')
      + '<li><em class="many">×5</em><span>5 people at home there</span></li>' + (w.people.camps.some(c => c.herd) ? '<li><em class="tame"></em><span>Ring, when you zoom in: tame animal</span></li>' : '') + (w.sickNow || w.people.list.some(p => p.sick > 0) ? '<li><em class="ill"></em><span>Green dot: sick</span></li>' : '') + (w.people.list.some(p => p.hurt > 0.1) || w.a.hurt && w.a.hurt.subarray(0, w.n).some(v => v > 0.1) ? '<li><em class="hurt"></em><span>Red patch: wounded</span></li>' : '') + `</ul>`;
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
    if (id === null || watching(id, person)) w.follow(null); else { const q = w.follow(id, person); freeUntil = 0; if (q.ended) { w.follow(null); say('That one has just died'); folkWas = ''; refresh(); return; } if (cam.z < 3.4) cam.z = 3.4; cam.x = q.x; cam.y = q.y; clampCam(); if (!wide.matches) cv.scrollIntoView({ block: 'nearest' }); }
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
  function drawSprings() { if (!w.thirst || show !== 'land') return; const r = Math.max(2.6 * cv.width / cv.getBoundingClientRect().width, px * cam.z * 0.75); for (const i of w.springs) { if (w.water[i] > Eco.BUCKET + 25) continue; const x = SX(i % w.W + 0.5), y = SY(((i / w.W) | 0) + 0.5); for (const [q, c] of [[1.45, 'rgba(30,40,30,.55)'], [1.1, '#a9dcff'], [0.85, '#2f7fd0']]) { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, r * q * 1.25, r * q * 0.85, 0, 0, 6.2832); ctx.fill(); } } }
  function drawWatch() { const q = w.watch; if (!q || q.ended) return; const p = shown.get(q.person ? 'p' + q.id : q.id); if (!p) return; const k = cv.width / cv.getBoundingClientRect().width, r = (17 + (calm ? 0 : 1.5 * Math.sin(performance.now() / 300))) * k * Math.pow(cam.z / 3.4, 0.4); ctx.lineWidth = 4.5 * k; ctx.strokeStyle = 'rgba(8,12,22,.7)'; ctx.beginPath(); ctx.arc(SX(p[0]), SY(p[1]), r, 0, 6.2832); ctx.stroke(); ctx.lineWidth = 2.2 * k; ctx.strokeStyle = '#ffd75e'; ctx.stroke(); }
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
    $('baricon').innerHTML = kind === 'animals' ? icon(lookFor(lab), 26) : kind === 'people' ? ART.svg(folk.kind ? clothes(KIND[folk.kind].level, KIND[folk.kind].color) : ART.PEOPLE[0], 28) : plantIcon(Object.assign({ layer: green.layer, look: green.look }, green.traits), 28);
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
  $('folkkinds').innerHTML = EcoPeople.KINDS.map(k => `<button class="chip beast" data-kind="${k.name}" aria-pressed="false">${ART.svg(clothes(k.level, k.color), 24)}${k.name}</button>`).join('');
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
  const keptIcon = q => q.k === 'animals' ? icon(lookFor(q.genes), 24) : q.k === 'people' ? ART.svg(q.folk.kind && KIND[q.folk.kind] ? clothes(KIND[q.folk.kind].level, KIND[q.folk.kind].color) : ART.PEOPLE[0], 24) : plantIcon(Object.assign({ layer: q.plant.layer, look: q.plant.look }, q.plant.traits), 24);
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
  let shook = -1e9, shookAt = [0, 0], hand = false, held = null, handful = false, landful = false;
  /* LAND IN THE HAND. The piece is cut out of the picture of the map, so what you carry looks just like what you took. */
  function outline(cells) { const inside = new Set(cells), shape = new Path2D(), edge = new Path2D(); for (const i of cells) { const u = i % w.W, v = (i / w.W) | 0, X = SX(u), Y = SY(v), a = SX(u + 1), b = SY(v + 1); shape.rect(X - 0.5, Y - 0.5, a - X + 1, b - Y + 1); if (!inside.has(i - 1) || !u) { edge.moveTo(X, Y); edge.lineTo(X, b); } if (!inside.has(i + 1) || u === w.W - 1) { edge.moveTo(a, Y); edge.lineTo(a, b); } if (!inside.has(i - w.W)) { edge.moveTo(X, Y); edge.lineTo(a, Y); } if (!inside.has(i + w.W)) { edge.moveTo(X, b); edge.lineTo(a, b); } } return [shape, edge]; }
  function cutOut(H) {
    const [shape, edge] = outline(H.land.cells), pic = document.createElement('canvas'); pic.width = cv.width; pic.height = cv.height; seen = null; hoverAt = null; draw(1); const g = pic.getContext('2d'); g.clip(shape); g.drawImage(cv, 0, 0); Object.assign(H, { pic, shape, edge, k: cv.width / cv.getBoundingClientRect().width, cam0: { x: cam.x, y: cam.y, z: cam.z } });
  }
  function drawPiece() {
    const H = held, [dx, dy] = w.fitPiece(H.land.cells, H.x - H.x0, H.y - H.y0), z = cam.z * px, q = cam.z / H.cam0.z, C = H.cam0; ctx.save(); ctx.translate(cv.width / 2 + (C.x - cam.x) * z, cv.height / 2 + (C.y - cam.y) * z); ctx.scale(q, q); ctx.translate(-cv.width / 2, -cv.height / 2); ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(10,14,26,.5)'; ctx.fill(H.shape); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.5 * H.k; ctx.stroke(H.edge); ctx.translate(dx * C.z * px, dy * C.z * px); ctx.fillStyle = 'rgba(6,8,16,.45)'; ctx.save(); ctx.translate(5 * H.k, 8 * H.k); ctx.fill(H.shape); ctx.restore(); ctx.drawImage(H.pic, 0, 0); ctx.strokeStyle = '#ffe07a'; ctx.lineWidth = 2.5 * H.k; ctx.stroke(H.edge); ctx.restore();
  }
  function drawShake() { const t = (performance.now() - shook) / 900; if (t > 1 || t < 0 || calm) return; const k = cv.width / cv.getBoundingClientRect().width, x = SX(shookAt[0]), y = SY(shookAt[1]); ctx.globalAlpha = 1 - t * t; for (let j = 0; j < 22; j++) { const a = chance(j) * 6.28, r = (8 + 26 * chance(j + 0.3)) * k; ctx.fillStyle = j % 3 ? '#8fd05a' : '#d9a441'; ctx.beginPath(); ctx.ellipse(x + r * Math.cos(a) + 4 * k * Math.sin(t * 9 + j), y + r * 0.6 * Math.sin(a) + (t * 34 - 16) * k, 3 * k, 1.8 * k, a + t * 5, 0, 6.2832); ctx.fill(); } ctx.globalAlpha = 1; }
  function jolt(x, y) { const r = w.shake && w.shake(x, y); if (!r) return false; painted = -1; coverWas = ''; shook = performance.now(); shookAt = [x, y]; say(`You shook the trees: ${num(r.kg)} kg of leaves and twigs came down${r.fed ? `, and ${r.fed} hungry animal${r.fed > 1 ? 's' : ''} came to eat` : ''}`, 6); refresh(); return true; }
  let held0 = null, hoverAt = null, seen = null, seenAt = 0, tip = null;
  function setHand(on) { if (held && held.w === w && !held.fly) drop(true); hand = on; held = null; hoverAt = seen = null; $('handshake').hidden = true; if (on) { if (brush) setBrush(null); if (placing) setPlacing(false); if (aim) setAim(null); if (marking) setMark(false); cv.scrollIntoView({ block: 'nearest' }); say(wetful ? 'Tap anywhere on the map to put water there' : landful ? 'Drag a piece of land to another place' : w.events.some(e => e.R) ? 'Drag anything, or the round handle of the weather' : 'Drag anything, or tap it and then tap where it should go', 6); } $('handbox').hidden = !on; $('hand').setAttribute('aria-pressed', String(on)); cv.classList.toggle('hand', on); }
  $('handshake').onclick = () => { const H = held; if (!H || H.plants !== 2) return; held = null; $('handshake').hidden = true; if (!jolt(H.x0, H.y0)) say('Nothing came down', 4); };
  const HANDSAYS = $('handsays').textContent; $('hand').onclick = () => { if (!ahead) setHand(!hand); }; $('handoff').onclick = () => setHand(false); $('handsize').onclick = e => { const b = e.target.closest('button'); if (!b) return; handful = b.dataset.g === '1'; landful = b.dataset.g === '2'; wetful = b.dataset.g === '3'; $('handsays').textContent = landful ? 'Drag a lake, a forest, a cave, a beach, a hill or a piece of the sea. It trades places with the land where you let go. Everyone on it comes along. Let go while moving fast to throw it.' : wetful ? 'Tap anywhere to put water there. Drag to make it longer. A hollow is dug, so that it stays. Let go while moving fast to throw some further.' : HANDSAYS; for (const q of $('handsize').children) q.setAttribute('aria-pressed', String(q === b)); setHand(true); };
  /* WHAT IS UNDER THE FINGER. The Hand takes the first of these that is there: weather by its handle, a monster, an animal or person, a home with its town, fire, water, trees, bushes, and else the ground itself. no: why it cannot be taken. */
  function under(x, y, finger) {
    if (!(x >= 0 && y >= 0 && x < w.W && y < w.H)) return null;
    const css = cv.width / cv.getBoundingClientRect().width / (cam.z * px), near = q => q * css, H = (o, name) => Object.assign({ w, x, y, x0: x, y0: y, ids: [], folk: [], n: 1, name }, o), c = w.cellOf(x, y), A = Eco.CELL * Eco.CELL;
    for (const e of w.events) if (e.R && Math.hypot(e.x - x, e.y - y) < near(26)) return H({ x0: e.x, y0: e.y, sky: e, at: [e.x, e.y, 17] }, 'the ' + CALLS[e.kind].toLowerCase());
    for (const b of w.beasts) { const q = monsterAt.get(b); if (q && Math.hypot(SX(x) - q[0], SY(y) - q[1]) < q[2] * 1.15) return H({ beast: b, at: [b.x, b.y, 26] }, EcoBeast.NAME); }
    if (w.maw && Math.hypot(w.maw.x - x, w.maw.y - y) < 4.5 / Math.pow(cam.z, 0.55)) return H({ maw: true, at: [w.maw.x, w.maw.y, 24] }, EcoPlants.NAME);
    if (landful) { const q = w.pieceAt(x, y); return pieceOf(q, x, y, landName(q)); }
    let bd = near(finger ? 24 : 16) ** 2, best = -1, who = null; const a = w.a;
    for (let i = 0; i < w.n; i++) if (!a.dead[i]) { const [u, v] = placeOf(i), d = (u - x) ** 2 + (v - y) ** 2; if (d < bd) { bd = d; best = i; } } for (const p of w.people.list) { const [u, v] = shown.get('p' + p.id) || [p.x, p.y], d = (u - x) ** 2 + (v - y) ** 2; if (d < bd) { bd = d; who = p; } }
    let home = null, hd = near(finger ? 24 : 18); for (const k of w.people.camps) for (const h of k.houses) { const e = Math.hypot(k.x + h.x - x, k.y + h.y - y); if (e < hd) { hd = e; home = k; } } if (home && hd + near(3) < Math.sqrt(bd)) return town(home);
    if (who && !handful) { const q = shown.get('p' + who.id) || [who.x, who.y]; return H({ who, folk: [[who, q[0] - x, q[1] - y]], at: [q[0], q[1], 14] }, 'one person'); }
    if (who) return town(who.camp);
    if (best >= 0) { const s = a.sp[best], L = [], q = placeOf(best); for (let i = 0; i < w.n; i++) if (i === best || (handful && !a.dead[i] && a.sp[i] === s && Math.hypot(a.x[i] - a.x[best], a.y[i] - a.y[best]) < 5)) { const [u, v] = placeOf(i); L.push([i, u - x, v - y, a.id[i]]); } return H({ ids: L, n: L.length, at: [q[0], q[1], 16] }, L.length === 1 ? w.species[s].name : num(L.length) + ' × ' + w.species[s].name); }
    function town(k) { return H({ camp: k, n: w.people.list.filter(p => p.camp === k).length, at: [k.x, k.y, Math.max(24, w.people.ringOf(k) / css)] }, 'the camp'); }
    if (home) return town(home);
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
  function flingWater() { const q = wetWay[wetWay.length - 1]; if (!q) return; const H = { w, x: q[1], y: q[2], x0: q[1], y0: q[2], ids: [], folk: [], n: 1, name: 'water', scoop: true, wet: true, up: 0, lift: 0, way: wetWay }, T = tossed(H); wetWay = []; if (T) { H.fly = { x: H.x, y: H.y, X: T[0], Y: T[1], d: T[2], t0: performance.now(), long: calm ? 1 : 260 + 14 * T[2] }; held = H; } }
  function splash(cx, cy) {
    const [x, y] = at(cx, cy); if (!(x >= 0 && y >= 0 && x < w.W && y < w.H)) return; if (splashAt && Math.hypot(splashAt[0] - x, splashAt[1] - y) < 2) return; const fresh = !splashAt; splashAt = [x, y];
    const Q = w.pond(x, y, 3); wetted(); if (Q.sea) return say('This is the sea already', 4); if (fresh) w.tell('A giant hand put water here.', x, y); w.provokeNear(x, y); say(`Water here now${w.doused ? ', and the fire is out' : ''}${Q.moved ? '. The camp moved to the shore' : ''}`, 5); refresh();
  }
  function grab(x, y, finger) {
    if (wetful) return false;
    const u = under(x, y, finger); if (!u) return false; if (u.no) { say(u.no, 5); return false; }
    if (u.land) cutOut(u); held = u; seen = null; $('handshake').hidden = u.plants !== 2; return true;
  }
  // Near the edge of a zoomed map, the map moves along while you hold something.
  function nudge(dt) { if (!held0 || cam.z <= 1) return; const r = cv.getBoundingClientRect(), v = 26 / cam.z * dt * 1.6, e = 26, [X, Y] = held0; if (X < r.left - 40 || X > r.right + 40 || Y < r.top - 40 || Y > r.bottom + 40) return; const u = X < r.left + e ? -1 : X > r.right - e ? 1 : 0, t = Y < r.top + e ? -1 : Y > r.bottom - e ? 1 : 0; if (!u && !t) return; cam.x += u * v; cam.y += t * v; clampCam(); carry(...at(X, Y)); }
  // The world waits while something is held, so the places in the lists stay right.
  function carry(x, y) {
    if (!held.fly) { const t = performance.now(); held.way = (held.way || []).filter((q, i, l) => t - q[0] < 110 || i >= l.length - 2); held.way.push([t, x, y]); }
    const H = held, a = w.a, in_ = (v, m) => Math.max(0.01, Math.min(m - 0.01, v)); H.x = in_(x, w.W); H.y = in_(y, w.H); if (H.sky) for (const e of [H.sky, ...w.sky3.filter(q => q.kind === H.sky.kind)]) { e.x = H.x; e.y = H.y; } if (H.beast) { H.beast.x = H.x; H.beast.y = H.y; H.beast.trail = [[H.x, H.y]]; beastAt.delete(H.beast); } for (const o of H.ids) if (o[3] !== undefined && a.id[o[0]] !== o[3]) o[0] = find(o[3]); H.ids = H.ids.filter(o => o[0] >= 0); const put = (id, u, v) => { const s = shown.get(id); if (s) { s[0] = u; s[1] = v; } };
    for (const [i, dx, dy] of H.ids) { a.x[i] = a.px[i] = in_(H.x + dx, w.W); a.y[i] = a.py[i] = in_(H.y + dy, w.H); put(a.id[i], a.x[i], a.y[i]); if (w.ways) a.goal[i] = -1; } for (const [p, dx, dy] of H.folk) { p.x = p.px = in_(H.x + dx, w.W); p.y = p.py = in_(H.y + dy, w.H); put('p' + p.id, p.x, p.y); }
  }
  // Let go while moving fast: a throw. Where it goes, or null.
  function tossed(H) {
    if (!H.way || H.way.length < 2) return null; const p = H.way[0], q = H.way[H.way.length - 1], dt = Math.max(0.016, (performance.now() - p[0]) / 1000), vx = (q[1] - p[1]) / dt, vy = (q[2] - p[2]) / dt, v = Math.hypot(vx, vy), css = v * cam.z * px * cv.getBoundingClientRect().width / cv.width;
    if (css <= 450) return null; const far = Math.min(50, 0.15 * v), X = Math.max(1, Math.min(w.W - 1, H.x + vx / v * far)), Y = Math.max(1, Math.min(w.H - 1, H.y + vy / v * far)), d = Math.hypot(X - H.x, Y - H.y); return d > 2 ? [X, Y, d] : null;
  }
  const loose = H => !!(H.land || H.scoop || H.plants || H.fire || H.spring >= 0);        // no animal and no person, but it can be thrown too
  // Whoever stands on a thrown piece of land falls with it.
  function ridersOn(cells) { const on = new Set(cells), ids = [], folk = []; for (let i = 0; i < w.n; i++) if (!w.a.dead[i] && on.has(w.cellOf(w.a.x[i], w.a.y[i]))) ids.push(w.a.id[i]); for (const p of w.people.list) if (on.has(w.cellOf(p.x, p.y))) folk.push(p); return { ids, folk }; }
  function landLoose(H) {
    const F = H.fly, on = H.land ? ridersOn(H.land.cells) : null; drop(false); let end = ''; if (on && on.ids.length + on.folk.length) { const L = on.ids.map(find).filter(i => i >= 0), q = w.landed_(L, on.folk, F.d); if (q.dead) end += `. ${q.dead} died`; if (q.hurt) end += `. ${q.hurt} hurt`; }
    say(`Thrown ${num(F.d * Eco.CELL)} m. ${note}${end}`, 7); refresh();
  }
  function drop(back) {
    const H = held; if (!H) return; held = null; if (back) { held = H; carry(H.x0, H.y0); held = null; return; } $('handshake').hidden = true; if (loose(H) && !H.fly) { const T = tossed(H); if (T) { H.fly = { x: H.x, y: H.y, X: T[0], Y: T[1], d: T[2], t0: performance.now(), long: calm ? 1 : 260 + 14 * T[2] }; held = H; return; } } if (H.beast) { w.tell(`A giant hand moved ${H.name}.`, H.x, H.y); say(`You put ${H.name} down`, 5); refresh(); return; } if (H.plants) { if (Math.hypot(H.x - H.x0, H.y - H.y0) < 1) return say('Put it somewhere else', 4); w.island(H.x, H.y, H.R + 1.5); const kg = w.movePlants(H.x0, H.y0, Math.max(H.R, Math.min(w.W - H.R - 0.01, H.x)), Math.max(H.R, Math.min(w.H - H.R - 0.01, H.y)), H.R, H.plants); painted = -1; coverWas = ''; say(kg > 0 ? `You planted ${H.name} here (${num(kg)} kg)` : 'It cannot stand in deep water', 5); if (kg > 0) w.tell(`A giant hand moved ${H.name}.`, H.x, H.y); refresh(); return; } if (H.fire) { const on = w.moveFire(H.x0, H.y0, H.x, H.y, H.fire); painted = -1; coverWas = ''; say(on ? 'You set the land on fire here' : 'It is too wet or bare here. The fire went out', 5); refresh(); return; } if (H.land) { const r = w.movePiece(H.land.cells, H.x - H.x0, H.y - H.y0); if (!r) return say('Drag it to another place and let go', 5); shadeLand(); landWas = []; coverWas = ''; painted = -1; shown.clear(); say(`You set down ${H.name}${r.moved ? `, with ${num(r.moved)} animal${r.moved > 1 ? 's' : ''} or people` : ''}`, 5); w.tell(`A giant hand moved ${H.name}. The two places traded.`, H.x, H.y); refresh(); return; } if (Math.hypot(H.x - H.x0, H.y - H.y0) < 0.5) return; const land = (LANDNAME[w.landAt(w.cellOf(H.x, H.y))] || Eco.LANDS[w.landAt(w.cellOf(H.x, H.y))] || '').toLowerCase();
    if (H.maw) return moveMaw(H.x, H.y);
    if (H.spring >= 0) { const ok = w.moveSpring(H.spring, w.cellOf(H.x, H.y)); painted = -1; coverWas = ''; say(ok ? 'The spring comes up here now' : 'Sea water or another spring is here already', 5); if (ok) w.tell('A giant hand moved a spring.', H.x, H.y); refresh(); return; }
    if (H.wet) { const Q = w.pond(H.x, H.y, 3); wetted(); say(Q.sea ? 'It fell into the sea' : `Water here now${w.doused ? ', and the fire is out' : ''}${Q.moved ? '. The camp moved to the shore' : ''}`, 5); if (!Q.sea) w.tell('A giant hand threw water here.', H.x, H.y); w.provokeNear(H.x, H.y); refresh(); return; }
    if (H.scoop) { const Q = w.pour(H.x0, H.y0, H.x, H.y), L = Q.liters; wetted(Q); say(L > 0 ? `You poured out ${num(L / 1000)} thousand liters${w.doused ? ' and put out fire' : ''}${Q.moved ? '. The camp moved to the shore' : ''}` : 'There was too little water to scoop up', 5); if (L > 0) w.tell(w.doused ? 'A giant hand poured water on a fire.' : 'A giant hand poured out water.', H.x, H.y); refresh(); return; }
    if (!H.fly && (H.ids.length || H.folk.length) && w.landed_ && H.way && H.way.length > 1) {        // let go while moving fast: a throw
      const T = tossed(H); if (T) { H.fly = { x: H.x, y: H.y, X: T[0], Y: T[1], d: T[2], t0: performance.now(), long: calm ? 1 : 260 + 14 * T[2] }; held = H; return; }
    }
    if (H.sky) { const e = H.sky, d = Math.hypot(H.x - H.x0, H.y - H.y0); e.dir = Math.atan2(H.y - H.y0, H.x - H.x0); e.go = Math.min(12, Math.max(1, d / 8)); w.tell(`A giant hand pushed ${H.name}.`, H.x, H.y); say(`${CALLS[e.kind]} now moves ${POINTS[Math.round(e.dir / (Math.PI / 4) + 8) % 8]}, ${num(e.go * Eco.CELL)} m a day`, 5); refresh(); return; }
    if (H.camp) { if (w.water[w.cellOf(H.x, H.y)] > Eco.BUCKET + 30) { w.island(H.x, H.y, w.people.ringOf(H.camp) + 1); wetted(); H.isle = true; } w.people.carry(H.camp, H.x, H.y); }
    w.provokeNear(H.x, H.y);
    say(w.ways && w.water[w.cellOf(H.x, H.y)] > Eco.BUCKET + 300 ? `You put ${H.name} into deep water` : `You put ${H.name} down${H.isle ? ' on a new island' : land ? ' (' + land + ')' : ''}`, 5); w.tell(`A giant hand moved ${H.name}.`, H.x, H.y); refresh();
  }
  // Whatever was thrown is in the air. The world still waits.
  function soar() {
    const H = held, F = H.fly, q = Math.min(1, (performance.now() - F.t0) / F.long); carry(mix(F.x, F.X, q), mix(F.y, F.Y, q));
    if (q < 1) { const up = Math.min(14, 0.35 * F.d) / Math.sqrt(cam.z) * Math.sin(Math.PI * q); for (const id of [...H.ids.map(([i]) => w.a.id[i]), ...H.folk.map(([p]) => 'p' + p.id)]) { const s = shown.get(id); if (s) s[1] -= up; } return; }
    if (loose(H)) return landLoose(H);
    held = null; const c = w.cellOf(H.x, H.y), r = w.landed_(H.ids.map(o => o[0]), H.folk.map(o => o[0]), F.d), end = r.dead || r.hurt ? [r.dead && `${r.dead} died`, r.hurt && `${r.hurt} hurt`].filter(Boolean).join(', ') : w.ways && w.water[c] > Eco.BUCKET + 300 && !(w.ice[c] > 4) ? 'splash' : 'nobody was hurt';
    w.provokeNear(H.x, H.y); say(`You threw ${H.name} ${num(F.d * Eco.CELL)} m: ${end}`, 6); w.tell(`A giant hand threw ${H.name} ${num(F.d * Eco.CELL)} m.${r.dead ? ` ${r.dead} died.` : ''}`, H.x, H.y); refresh();
  }
  // The mouth of a cave: a hump of rock with a dark hole.
  function drawCaves() { const k = cv.width / cv.getBoundingClientRect().width; for (const [x, y] of w.caves) { const X = SX(x), Y = SY(y), R = Math.max(8 * k, 1.7 * cam.z * px); if (X < -R || Y < -R || X > cv.width + R || Y > cv.height + R) continue; ctx.fillStyle = '#2a2830'; ctx.beginPath(); ctx.moveTo(X - 1.25 * R, Y + 0.7 * R); ctx.quadraticCurveTo(X - 1.1 * R, Y - 0.9 * R, X, Y - 1.05 * R); ctx.quadraticCurveTo(X + 1.15 * R, Y - 0.85 * R, X + 1.25 * R, Y + 0.7 * R); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#97949c'; ctx.beginPath(); ctx.moveTo(X - 1.1 * R, Y + 0.6 * R); ctx.quadraticCurveTo(X - R, Y - 0.78 * R, X, Y - 0.92 * R); ctx.quadraticCurveTo(X + R, Y - 0.72 * R, X + 1.1 * R, Y + 0.6 * R); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#c3c0c8'; ctx.beginPath(); ctx.ellipse(X - 0.35 * R, Y - 0.55 * R, 0.4 * R, 0.14 * R, -0.5, 0, 6.2832); ctx.fill(); ctx.fillStyle = '#0d0b13'; ctx.beginPath(); ctx.moveTo(X - 0.6 * R, Y + 0.62 * R); ctx.quadraticCurveTo(X - 0.6 * R, Y - 0.45 * R, X, Y - 0.48 * R); ctx.quadraticCurveTo(X + 0.6 * R, Y - 0.45 * R, X + 0.6 * R, Y + 0.62 * R); ctx.closePath(); ctx.fill(); } }
  /* WHAT THE POINTER IS ON, with or without the Hand: its name, and for one animal or person what it did today. Only the Hand can pick it up. */
  const looking = () => !hand && !brush && !aim && !placing && !marking && !ahead, cap1 = t => t ? t[0].toUpperCase() + t.slice(1) : t;
  function peek() {
    if (hand) return under(...at(...hoverAt)); const g = handful, l = landful; handful = landful = false; let u; try { u = under(...at(...hoverAt)); } finally { handful = g; landful = l; }
    if (u && u.land) { const c = w.cellOf(u.x, u.y); u.name = LANDNAME[w.landAt(c)] || Eco.LANDS[w.landAt(c)] || u.name; u.plain = true; } if (u && u.sky) u.name = u.name.replace('the ', ''); return u;
  }
  const doingOf = id => { const i = find(id); return i < 0 ? '' : Eco.ACTS[w.a.act[i]]; };
  // One animal or one person: [what to find it by, name, what it does].
  function oneOf(u) { if (!u || u.camp) return null; if (u.who) return ['p' + u.who.id, cap1(u.who.tr && u.who.tr.kind ? 'one of the ' + u.who.tr.kind.toLowerCase() : 'one person'), u.who.job || '']; if (u.ids.length !== 1) return null; const i = u.ids[0][0], id = u.ids[0][3] === undefined ? w.a.id[i] : u.ids[0][3], j = find(id); return j < 0 ? null : [id, w.species[w.a.sp[j]].name, doingOf(id)]; }
  // What the pointer is on, and what the Hand would take. Only for a mouse: a finger covers the spot.
  // A small sign: a name, and under it what that one does.
  function signAt(x, y, a, b) { const px = cv.width / cv.getBoundingClientRect().width, f = (k, s) => `${k} ${s * px}px "Segoe UI",system-ui,sans-serif`; ctx.font = f(700, 13); let wd = ctx.measureText(a).width; ctx.font = f(400, 12); if (b) wd = Math.max(wd, ctx.measureText(b).width); wd += 16 * px; const h = (b ? 38 : 22) * px, X = Math.max(wd / 2 + 2, Math.min(cv.width - wd / 2 - 2, x)), Y = Math.max(h + 2, Math.min(cv.height - 2, y)); ctx.fillStyle = 'rgba(11,14,24,.88)'; ctx.beginPath(); ctx.roundRect(X - wd / 2, Y - h, wd, h, 7 * px); ctx.fill(); ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.font = f(700, 13); ctx.fillText(a, X, Y - h + 11.5 * px); if (b) { ctx.fillStyle = '#ffe07a'; ctx.font = f(400, 12); ctx.fillText(b, X, Y - 11 * px); } ctx.restore(); }
  // The sign of one animal or person, above it. The one you tapped keeps its sign, also on a phone.
  function tagOf(one) { const id = one[0], s = shown.get(id), k = cv.width / cv.getBoundingClientRect().width; let q = s, up = 12 * k; if (typeof id === 'string') { const p = w.people.list.find(o => 'p' + o.id === id); if (!p) return; q = q || [p.x, p.y]; up = personSize(p) * 2.5; } else { const i = find(id); if (i < 0) return; q = placeOf(i); up = iconSize(w.a.m[i]) * 1.5; } const X = SX(q[0]), Y = SY(q[1]); if (X < 0 || Y < 0 || X > cv.width || Y > cv.height) return; signAt(X, Y - up - 5 * k, one[1], one[2]); }
  function drawPicked() { if (show !== 'land' || held) return; if (pickedPerson !== null) { const p = w.people.list.find(o => o.id === pickedPerson); if (p) tagOf(['p' + p.id, cap1(p.tr && p.tr.kind ? 'one of the ' + p.tr.kind.toLowerCase() : 'one person'), p.job || '']); } if (picked !== null) { const i = find(picked); if (i >= 0) tagOf([picked, w.species[w.a.sp[i]].name, doingOf(picked)]); } }
  function drawTip() {
    drawPicked();
    if (!(hand || looking()) || hand && wetful || !hoverAt || touch.size) return seen = null; const now = performance.now(); if (now - seenAt > (landful ? 180 : 60)) { seenAt = now; seen = peek(); } const u = seen; if (!u) return; const k = cv.width / cv.getBoundingClientRect().width; ctx.save(); ctx.lineWidth = 2.5 * k; ctx.strokeStyle = u.no ? '#ff8d7a' : '#ffe07a';
    if (u.plain || !hand && u.plants) ; else if (u.land) { ctx.stroke(outline(u.land.cells)[1]); } else { const [x, y, r] = u.at; ctx.beginPath(); ctx.arc(SX(x), SY(y), r * k, 0, 6.2832); ctx.stroke(); }
    ctx.restore(); const r = cv.getBoundingClientRect(), one = oneOf(u); if (one) { if (one[0] !== picked && one[0] !== 'p' + pickedPerson) tagOf(one); return; }
    const X = (hoverAt[0] - r.left) * k, Y = (hoverAt[1] - r.top) * k; signAt(X, Y + 46 * k > cv.height ? Y - 12 * k : Y + 40 * k, cap1(u.no || (u.camp ? `The camp, ${u.n} people` : u.name)), '');
  }
  function drawHand() {
    if (held && held.fly && !loose(held)) { const k = cv.width / cv.getBoundingClientRect().width; ctx.fillStyle = 'rgba(8,10,18,.4)'; ctx.beginPath(); ctx.ellipse(SX(held.x), SY(held.y) + 6 * k, 14 * k, 5 * k, 0, 0, 6.2832); ctx.fill(); return; }
    if (hand && !held) { const k = cv.width / cv.getBoundingClientRect().width; for (const e of w.events) if (e.R) { const x = SX(e.x), y = SY(e.y); ctx.beginPath(); ctx.arc(x, y, 17 * k, 0, 6.2832); ctx.fillStyle = 'rgba(14,20,38,.8)'; ctx.fill(); ctx.strokeStyle = '#ffd23a'; ctx.lineWidth = 2 * k; ctx.stroke(); ctx.beginPath(); for (let j = 0; j < 4; j++) { const c = Math.cos(j * Math.PI / 2), s = Math.sin(j * Math.PI / 2); ctx.moveTo(x + 4 * c * k, y + 4 * s * k); ctx.lineTo(x + 11 * c * k, y + 11 * s * k); ctx.moveTo(x + (8 * c - 3 * s) * k, y + (8 * s + 3 * c) * k); ctx.lineTo(x + 11 * c * k, y + 11 * s * k); ctx.lineTo(x + (8 * c + 3 * s) * k, y + (8 * s - 3 * c) * k); } ctx.stroke(); } }
    if (!held) { drawTip(); return; } if (held.land) drawPiece(); const k = cv.width / cv.getBoundingClientRect().width, x = SX(held.x), up = held.fly ? Math.min(60, 2 * held.fly.d) * k * Math.sin(Math.PI * Math.min(1, (performance.now() - held.fly.t0) / held.fly.long)) : 0, y = SY(held.y) - up, s = 1.5 * k; ctx.fillStyle = 'rgba(8,10,18,.35)'; ctx.beginPath(); ctx.ellipse(x, y + up + 10 * k, 20 * k, 7 * k, 0, 0, 6.2832); ctx.fill();
    if (!held.fly) { ctx.save(); ctx.translate(x, y - 6 * k); ctx.scale(s, s); ctx.lineJoin = ctx.lineCap = 'round'; const P2 = new Path2D('M-5-34C-6-26-13-24-13-16C-13-10-11-4-8 1Q-5 3-4-1L-5-9L-3-10L-2 3Q0 6 2 3L2-10L4-10L6 1Q8 4 10 0L9-11L11-11L13-4Q15-2 16-5C16-14 13-19 10-23L9-34Z'); ctx.strokeStyle = '#2a1a12'; ctx.lineWidth = 2.4; ctx.stroke(P2); ctx.fillStyle = '#f2c79c'; ctx.fill(P2); ctx.fillStyle = '#5fa5ff'; ctx.fillRect(-6.5, -41, 17, 8); ctx.restore(); }
    if (held.plants) { const c = plant(pictureOf(held.sort, 0, false), (handful ? 15 : 19) * k); for (const [u, v] of handful ? [[-15, -8], [14, -9], [0, 0], [-10, 9], [12, 8]] : [[0, 0]]) ctx.drawImage(c, x + u * k - c.width / 2, y + v * k - c.height / 2); }
    if (held.fire) { const c = plant('flame', 17 * k); ctx.drawImage(c, x - c.width / 2, y - c.height / 2); }
    if (held.scoop || held.spring >= 0) { ctx.fillStyle = '#3f9be8'; ctx.beginPath(); ctx.ellipse(x, y - 2 * k, 17 * k, 9 * k, 0, 0, 6.2832); ctx.fill(); ctx.fillStyle = 'rgba(220,240,255,.8)'; ctx.beginPath(); ctx.ellipse(x - 5 * k, y - 5 * k, 6 * k, 2.4 * k, 0, 0, 6.2832); ctx.fill(); }
    ctx.font = `600 ${12 * k}px "Segoe UI",system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineWidth = 3 * k; ctx.strokeStyle = 'rgba(11,14,24,.85)'; ctx.fillStyle = '#fff'; const h1 = oneOf(held), t = held.camp ? `The camp, ${held.n} people` : held.name + (h1 && h1[2] ? ', ' + h1[2] : ''); ctx.strokeText(t, x, y + 32 * k); ctx.fillText(t, x, y + 32 * k);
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
    if (one) { const y = one.age / YEAR; h += `<div class="card"><h2>${ART.svg(clothes(Math.floor(one.camp.level), coat(one)))}${one.tr && one.tr.kind ? 'One of the ' + one.tr.kind.toLowerCase() : 'One person'}</h2><p>${num(y)} years old, ${num(one.m)} kg${one.sick > 0 ? ', sick' : ''}${one.hurt > 0.05 ? one.hurt > 0.5 ? ', badly wounded' : ', wounded' : ''}${one.kids ? ', has had ' + one.kids + (one.kids > 1 ? ' children' : ' child') : ''}. They took in ${num(one.got)} MJ in their life and used ${num(one.spent)} MJ.${one.tr ? ' From the lab, or a child of someone who is: ' + TRAITS.map(t => t.name.toLowerCase() + ' ' + folkSays[t.key](one.tr[t.key])).join(', ') + '.' : ''}</p>${diary(one.id, true)}</div>`; }
    h += L ? `<p><b>${num(P.list.length)} people</b> in ${P.camps.length} ${k >= EcoPeople.ROADS ? 'settlement' : 'camp'}${P.camps.length > 1 ? 's' : ''}. ${num(P.births)} were born.${L.level >= 2 ? ` This year's harvest is ${Math.round(100 * P.harvest)}% of a normal one.` : ''}</p>` : '<p>There are no people. Bring some to start.</p>';
    const ks = P.mixed ? P.kinds() : []; if (ks.length && ks.some(q => q[0])) h += `<h3>Kinds of people</h3><ul class="kinfolk">${ks.map(([q, n]) => `<li>${ART.svg(clothes(k < 0 ? 0 : k, q ? KIND[q].color : ''), 24)}<span>${q || 'Others'}</span><b>${num(n)}</b></li>`).join('')}</ul>`;
    const mid = P.mixed && P.middle(); if (mid) h += `<p>On average they have ${TRAITS.map(t => t.name.toLowerCase() + ' ' + folkSays[t.key](mid[t.key])).join(', ')}.</p>`;
    if (L && P.era) {
      const u = P.used(), e = P.era, wild = w.n - P.camps.reduce((t, c) => t + (c.herd || 0), 0), row = (t, a, b) => `<tr><th>${t}</th><td>${a}</td><td>${b}</td></tr>`, pc = v => num(100 * v) + '%';
      h += `<h3>Since this age began</h3><table class="era"><tr><th></th><td>then</td><td>now</td></tr>${row('People', num(e.people), num(P.list.length))}${row('Wild animals', num(e.wild), num(wild))}${row('Land they use', pc(e.used), pc(u[0] + u[1]))}${row('Animals killed', '', num(P.killed() - e.killed))}</table><p>A newborn of this age can expect to live ${num(EcoPeople.expect(0, AGES[k].ill, AGES[k].old))} years.${AGES[k].brought ? ` ${pc(AGES[k].brought)} of the food comes from outside the valley.` : ''}</p>`;
    }
    const lost = Object.entries({ illness: 'Illness and accidents', wounds: 'Wounds', slide: 'Mudslides', fall: 'Falls', fever: 'Fevers', hunger: 'Hunger', childbirth: 'Giving birth', age: 'Old age', animals: 'Animals', vorrgash: EcoBeast.NAME, trap: 'Deadly plants', thirst: 'Thirst', drown: 'Drowning', rock: 'Falling rock', buried: 'Buried by snow', plague: 'Plague', fire: 'Fire', flood: 'Flood', tornado: 'Tornado', quake: 'Earthquake', volcano: 'Volcano', lava: 'Lava', meteor: 'Meteor', storm: 'Storm wind', lightning: 'Lightning', hail: 'Hail', cold: 'Cold', heat: 'Heat', you: 'Kill all' }).filter(([q]) => D[q]).sort((p, q) => D[q[0]] - D[p[0]]);
    if (lost.length) h += `<h3>What people died of</h3><p>${lost.map(([q, t]) => `${t} <b>${num(D[q])}</b>`).join(' · ')}</p>`;
    h += `<h3>The ages</h3><ol class="ages">${AGES.map((a, i) => !allAges && (i < k - 1 || i > Math.max(k, 0) + 2) ? '' : `<li class="${i < k ? 'past' : i === k ? 'now' : 'next'}">${ART.svg(ART.PEOPLE[i])}${ART.svg(ART.HOMES[i])}<div><b>${a.name}</b> <small>from ${a.from < 0 ? -a.from + ' BC' : 'AD ' + a.from}${i >= EcoPeople.NOW ? ', made up' : ''}</small>${i === k ? (k === AGES.length - 1 ? '' : `<div class="t"><div style="width:${Math.min(100, 100 * (L.level - k))}%"></div></div>`) + `<i>They ${a.does}.</i>` : ''}</div></li>`).join('')}</ol><button class="link" data-ages>${allAges ? 'Show fewer' : 'Show all ' + AGES.length}</button>`;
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
  function sprouted(b) { if (!b) return; if (cam.z > 1 && Math.hypot(b.x - cam.x, b.y - cam.y) > 20 / cam.z) { cam.x = b.x; cam.y = b.y; clampCam(); } plantsWas = null; say(`${EcoPlants.NAME} has sprouted. It smells wonderful`, 6); painted = -1; coverWas = ''; refresh(); }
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
  $('t-animals').insertAdjacentHTML('afterbegin', icon(lookFor(EcoAnimals.LIST.find(q => q.name === 'White-tailed deer').genes), 20)); $('t-people').insertAdjacentHTML('afterbegin', ART.svg(ART.PEOPLE[0], 22));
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
  const KINDLY = Object.fromEntries(EcoPeople.KINDS.map(k => [k.name, k])), beastPic = h => `<svg class="mark" width="${h * 1.5}" height="${h}" viewBox="-12.5 -9 24 15.5" aria-hidden="true">${ART.MONSTER.map(([p, c, l]) => `<path d="${p}" fill="${c}"${l ? ` stroke="${l}" stroke-width=".4"` : ''}/>`).join('')}</svg>`;
  // The picture of one side: an animal, people, a home, a monster, a plant or a material.
  function sidePic(q, h) {
    const [t, v] = q.split(':'); if (h > 40 && /people|home|kind|maw/.test(t)) h *= 1.4; if (t === 'people') return ART.svg(ART.PEOPLE[+v || 0], h); if (t === 'home') return ART.svg(ART.HOMES[+v], h); if (t === 'kind') return ART.svg(ART.PEOPLE[KINDLY[v].level || 0], h * (v === 'Giants' ? 1.35 : v === 'Tiny people' ? 0.6 : 1)); if (t === 'vorrgash') return beastPic(h); if (t === 'maw' || t === 'sweetmaw') return plantIcon(Object.assign({ look: 'maw' }, EcoPlants.BOSS), h);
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

  const clampCam = () => { cam.z = Math.max(1, Math.min(14, cam.z)); const hw = w.W / 2 / cam.z, hh = w.H / 2 / cam.z; cam.x = Math.max(hw, Math.min(w.W - hw, cam.x)); cam.y = Math.max(hh, Math.min(w.H - hh, cam.y)); };
  const at = (X, Y) => { const r = cv.getBoundingClientRect(), k = cv.width / r.width; return [((X - r.left) * k - cv.width / 2) / (cam.z * px) + cam.x, ((Y - r.top) * k - cv.height / 2) / (cam.z * px) + cam.y]; };
  function zoom(f, X, Y) { const a = at(X, Y); cam.z = Math.max(1, Math.min(14, cam.z * f)); const b = at(X, Y); cam.x += a[0] - b[0]; cam.y += a[1] - b[1]; clampCam(); }
  const touch = new Map(); let travelled = 0, many = false, panning = false; cv.addEventListener('contextmenu', e => { if (hand) e.preventDefault(); }); cv.addEventListener('pointerleave', () => { hoverAt = seen = null; });
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); if (!touch.size) { travelled = 0; many = false; } touch.set(e.pointerId, [e.clientX, e.clientY]); if (touch.size > 1) many = true; brushAt = splashAt = null; wetWay = []; if (many && held && !held.fly && !held.tapped) drop(true); held0 = [e.clientX, e.clientY]; const side = e.button === 1 || e.button === 2; panning = side; if (hand && !ahead && !many && !side) { if (held && held.fly) { held.fly.t0 = -1e9; soar(); } const p = at(e.clientX, e.clientY); if (!held) { grab(...p, e.pointerType !== 'mouse'); if (held) { held.tapped = false; } } else if (!held.fly) carry(...p); } if (brush && !ahead && !many) { const id = e.pointerId, p = [e.clientX, e.clientY]; setTimeout(() => { if (brush && !many && !brushAt) stroke(...p); }, 70); } });       // a short wait, so that two fingers can still zoom

  cv.addEventListener('pointermove', e => {
    hover0 = aim ? at(e.clientX, e.clientY) : null;
    if (e.pointerType === 'mouse') hoverAt = [e.clientX, e.clientY]; const p = touch.get(e.pointerId); if (!p) { if (held && held.tapped && !held.fly && e.pointerType === 'mouse') { held0 = [e.clientX, e.clientY]; carry(...at(e.clientX, e.clientY)); } return; }
    const q = [e.clientX, e.clientY], k = cv.width / cv.getBoundingClientRect().width / (cam.z * px);
    if (held && held.fly) return; if (held && touch.size === 1 && !panning && !many) { held0 = [e.clientX, e.clientY]; carry(...at(e.clientX, e.clientY)); }
    else if (touch.size === 1 && hand && wetful && !ahead && !panning && !many) { const t = performance.now(), W = at(e.clientX, e.clientY); wetWay = wetWay.filter((o, i, l) => t - o[0] < 110 || i >= l.length - 2); wetWay.push([t, ...W]); if (travelled > 8) splash(...q); }
    else if (touch.size === 1 && brush && !ahead) { if (!many) { const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 6)); for (let j = 1; j <= n; j++) stroke(p[0] + (q[0] - p[0]) * j / n, p[1] + (q[1] - p[1]) * j / n); } }
    else if (touch.size === 1) { freeUntil = performance.now() + 5000; cam.x -= (q[0] - p[0]) * k; cam.y -= (q[1] - p[1]) * k; }
    else if (touch.size === 2) { const o = [...touch].find(([id]) => id !== e.pointerId)[1], before = Math.hypot(p[0] - o[0], p[1] - o[1]), after = Math.hypot(q[0] - o[0], q[1] - o[1]); cam.x -= (q[0] - p[0]) / 2 * k; cam.y -= (q[1] - p[1]) / 2 * k; if (before > 10) zoom(after / before, (q[0] + o[0]) / 2, (q[1] + o[1]) / 2); }
    travelled += Math.hypot(q[0] - p[0], q[1] - p[1]); touch.set(e.pointerId, q); clampCam();
  });
  const lift = e => {
    if (ahead) { touch.clear(); held = null; return; }
    if (held) {
      touch.delete(e.pointerId); if (held.fly || panning) return; if (many && held.tapped) return;        // two fingers move the map while you hold something
      if (!held.tapped && travelled <= 8 && e.type === 'pointerup') { held.tapped = true; say(`You hold ${held.camp ? 'the camp' : held.name}. ${e.pointerType === 'mouse' ? 'Click' : 'Tap'} where it should go. The world waits`, 60); return; }
      note = ''; $('hint').hidden = true; drop(e.type === 'pointercancel'); held0 = null; return;
    }
    if (hand && wetful && !many && !panning && travelled > 8 && e.type === 'pointerup') flingWater();
    if (!touch.delete(e.pointerId) || e.type === 'pointercancel' || many || travelled > 8 || brush) return;
    const [x, y] = at(e.clientX, e.clientY); if (x < 0 || y < 0 || x >= w.W || y >= w.H) return;
    if (hand) { if (wetful && !panning) splash(e.clientX, e.clientY); return; }
    if (marking) return markPrey(x, y);
    if (aim === 'maw') { setAim(null); if (w.maw) moveMaw(x, y); else if (w.water[w.cellOf(x, y)] > Eco.BUCKET + 60) say(EcoPlants.NAME + ' cannot grow in water', 5); else sprouted(w.sprout(Math.max(3, Math.min(w.W - 3, x)), Math.max(3, Math.min(w.H - 3, y)))); return; }
    if (aim) return strike(aim, x, y);
    if (placing) return kind === 'people' ? releaseFolk(x, y) : release(x, y);
    let best = -1, bd = (18 * cv.width / cv.getBoundingClientRect().width / (cam.z * px)) ** 2;
    for (let i = 0; i < w.n; i++) { const [u, v] = placeOf(i), d = (u - x) ** 2 + (v - y) ** 2; if (d < bd) { bd = d; best = i; } }
    let who = null; for (const p of w.people.list) { const [u, v] = shown.get('p' + p.id) || [p.x, p.y], d = (u - x) ** 2 + (v - y) ** 2; if (d < bd) { bd = d; who = p; } }
    if (who) { pickedPerson = who.id; picked = lit = null; folkWas = ''; open('people'); return; }
    pickedPerson = null;
    if (best >= 0) { picked = w.a.id[best]; chosen = lit = w.a.sp[best]; open('species'); }
    else { picked = lit = null; const c = w.cellOf(x, y), g = plantAt(c), A = Eco.CELL * Eco.CELL; say(`${LANDNAME[w.landAt(c)] || Eco.LANDS[w.landAt(c)]}. ${num(w.tempAt(c))} °C, ${num(w.height[c] * 1000)} m up. ${num(w.water[c])} mm of water${w.snow[c] > 1 ? ', ' + num(w.snow[c]) + ' mm as snow' : ''}. Per m²: ${num(w.grass[c] / A, 2)} kg grass, ${num(w.shrub[c] / A, 2)} kg shrubs, ${w.tree[c] > 0 ? num(w.tree[c] / A, 2) + ' kg trees, ' : ''}${num(w.fungi[c] / A, 2)} kg fungi.`, 6); if (g !== null) { $('hint').textContent = note = `${w.sorts[g].name}. ` + note; choosePlant(g); } }
  };
  cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
  cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0025)), e.clientX, e.clientY); }, { passive: false });
  $('zoom').onclick = e => { const b = e.target.closest('[data-z]'); if (!b || ahead) return; let near0 = null; if (+b.dataset.z > 1) {          // go in where someone is: the nearest person or animal to the middle
      let near = null, bd = 1e9; const try_ = (x, y, m) => { const d = Math.hypot(x - cam.x, y - cam.y) * m; if (d < bd) { bd = d; near = [x, y]; } }; for (const p of w.people.list) try_(p.x, p.y, 0.5); for (let i = 0; i < w.n; i++) try_(w.a.x[i], w.a.y[i], 1);
      if (near && bd > 0.12 * w.W / cam.z) { near0 = near; }
    }
    const r = cv.getBoundingClientRect(); zoom(+b.dataset.z, r.left + r.width / 2, r.top + r.height / 2); if (near0) { cam.x = near0[0]; cam.y = near0[1]; clampCam(); } if (cam.z >= 3.2) say('The words say what each one did today'); };
  addEventListener('keydown', e => {
    if (/INPUT|BUTTON|SELECT|SUMMARY/.test(e.target.tagName)) return;
    if (ahead) return;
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
  const hot = window.claude && window.claude.hot;       // on claude.ai, keep your settings when a new version loads
  if (hot && hot.snapshot) hot.snapshot(() => ({ climate: w.climate, lab, anger, name: typed ? $('labname').value : '', tab }));
  if (hot && hot.ready) hot.ready(begin); else begin(hot && hot.data);
})();
