/* The ecosystem: soil, water, plants, fungi and animals on a grid. Water, seeds, spores and clouds wrap around at its edges; what walks turns back there.
   One step is one day. Nothing here knows which species ought to win.

   Units. Matter in the soil, plants, fungi and dead remains is kg of dry matter in each cell. Animals are kg of live mass.
   Energy is MJ, water is mm, temperature is °C.

   MEASURED marks a published law or number, with its source.
   CHOSEN marks a number picked for this model. It is not a measurement. */
(function (root) {
  'use strict';

  const CELL = 5;                 // CHOSEN: a cell is 5 m by 5 m
  const AREA = CELL * CELL;
  const YEAR = 365;

  // ---- Sun, air and water
  const LAT = 45 * Math.PI / 180; // CHOSEN: 45° north
  const LAPSE = 6.5;              // MEASURED: °C lost per km of height (standard atmosphere; FAO-56 eq. 7 uses the same)
  const RELIEF = 0.5;             // CHOSEN: km from the valley floor to the highest top
  const BUCKET = 150;             // CHOSEN, by Manabe (1969): mm of water that soil holds. One round value for all land, not a measurement
  const BUCKET_DRY = 0.75;        // CHOSEN, by Manabe (1969): below this share of the bucket, evaporation falls in proportion
  const MELT = 2.7;               // MEASURED: mm of snow melted per day per °C, middle of 1.8 to 3.7 (US Army Corps of Engineers EM 1110-2-1406)
  const SNOW_FULL = 20;           // CHOSEN: mm of water lying as snow that covers a cell completely
  const SNOW_DIG = 250;           // CHOSEN: mm of water lying as snow that is too deep to dig through for food. No measured cutoff was found; caribou use snow up to about 50 cm deep
  const ALB_LAND = 0.25, ALB_SNOW = 0.8;   // MEASURED: share of sunlight reflected by green grass and by fresh snow (standard tables)
  const LAKE = 3000;              // CHOSEN: mm of water that a lake you dig can hold
  const POND_MAX = 250;           // CHOSEN: mm of standing water above which it drains out of the world

  // ---- Plants and fungi
  const RUE = 1.4e-3;             // MEASURED: kg of dry matter grown per MJ of sunlight caught (Monteith 1977, crops with no shortages)
  const K_LIGHT = 0.5;            // MEASURED: how fast a grass canopy dims the light (Beer-Lambert law; mean of grasslands in Zhang et al. 2014)
  const K_SHRUB = 0.56;           // MEASURED: the same for shrubs (mean of shrublands, same paper)
  const LEAF_G = 10, LEAF_S = 4;  // CHOSEN: m² of leaf per kg of grass and of shrub
  const SHRUB_RUE = 0.45;         // CHOSEN: share of a shrub's growth left after building wood
  const DIE_G = 0.007, DIE_S = 0.0024;     // CHOSEN: share that dies back in a day at 15 °C; slower in the cold, like decay
  const CANOPY = 0.6;             // CHOSEN: shrubs never shade more than this share of a cell
  // Trees, and kinds of ground. Only leaves, twigs and living wood count as tree here. The heartwood of a real trunk, which hardly takes part, is left out. SIMPLIFIED
  const K_TREE = 0.59, LEAF_T = 4;         // MEASURED: how fast a broadleaf forest dims the light (Zhang et al. 2014). CHOSEN: m² of leaf per kg of tree
  const CANOPY_T = 0.85, TREE_RUE = 0.3, DIE_T = 0.0008;     // CHOSEN: most that trees shade, share of growth left after wood, share that dies back in a day at 15 °C
  const TWIG = 0.5 / AREA;        // CHOSEN: m² of tree leaves that a 10 kg leaf eater can crop in a day, as far up as it reaches
  const REACH_ALL = 1500;         // CHOSEN: a giraffe of 1,500 kg reaches every leaf, a smaller animal a share that falls as M^0.6. MEASURED: only the order, taller browsers eat higher up (du Toit 1990)
  const DIM = 0.5;                // CHOSEN: under full trees an animal sees half as far
  const FIX = 0.0023;             // From measured 10 to 300 kg of nitrogen per hectare a year in clover pastures (reviews): 150 kg, 3% nitrogen in dry plants (CHOSEN) and 220 days of growth. It stops where the soil is rich, as in real clover
  const LOAM = 0, SAND = 1, ROCK = 2, BOG = 3, DESERT = 4, SEA = 5;
  const HOLDS = [BUCKET, 75, 40, BUCKET, 75, BUCKET];                // mm of water the ground can hold. MEASURED: sand holds about half as much for plants as loam, 0.08 against 0.15 (LibreTexts, irrigation tables). CHOSEN: thin soil on rock
  const RAIN_SHADOW = 0.25, DESERT_WARM = 3;                 // SIMPLIFIED: a real desert is dry because of the climate over hundreds of km. Here this patch gets a quarter of the rain. CHOSEN: 3 °C warmer, since little of the sun's heat goes into drying the ground
  const TOP_COLD = 13;            // SIMPLIFIED: a snowy top is as cold as land 2 km higher (13 °C, by the standard atmosphere), for no real mountain fits on 800 m
  const SEEP = 15, BOG_WET = 40;  // CHOSEN: mm a day of ground water that rises in a wetland, and how deep it stands
  const N_HALF = 0.08 * AREA;     // CHOSEN: kg of nutrients in a cell at which growth is half as fast
  const STUB = 0.03 * AREA;       // CHOSEN: kg of grass in a cell that is too short to graze
  const GRAZE = 1.3 / AREA, BROWSE = 0.1 / AREA;     // CHOSEN: a 10 kg animal can crop 1.3 m² of grass and 0.1 m² of shrub in a day; both grow as M^0.75, like needs
  const Q10 = 1.72;               // MEASURED: soil respiration speeds up this much per 10 °C (Raich's global model, as quoted in later work)
  const CUE = 0.27;               // MEASURED: share of their food that soil microbes turn into growth (Sinsabaugh et al. 2016)
  const ROT = 0.16, ROT_HALF = 0.06 * AREA, DIE_F = 0.012;   // CHOSEN: how fast fungi feed at 15 °C, when litter is scarce for them, how fast they die

  // ---- Animals
  const E_WET = 7, E_DRY = 20;    // CHOSEN: MJ per kg of live and of dry tissue, round numbers. Cummins and Wuycheck (1971) collected measured values, but I could not check these two against it
  const DRY = E_WET / E_DRY;      // so 35% of an animal is dry matter
  const KLEIBER = 3.4 * 0.0864;   // MEASURED: resting heat 3.4 M^0.75 watts (Kleiber 1961), here in MJ a day
  const STRIDE = 10.7e-6, STRIDE_P = 0.684;  // MEASURED: cost of walking 10.7 M^-0.316 J per kg per m (Taylor, Heglund & Maloiy 1982)
  const WALK = 1000;              // CHOSEN: m a day for a 1 kg animal. MEASURED: it grows as M^0.25 (Garland 1983; Carbone et al. 2005)
  const WINDING = 900;            // CHOSEN: m walked for each cell of progress, since real paths wind about
  const SIGHT_COST = 0.05, SIGHT_REF = 5;    // MEASURED: vision takes 5 to 15% of resting energy in a cave fish's sighted relative (Moran et al. 2015). CHOSEN: 5% at 5 cells, growing with the area seen
  const BODY_T = 38, COMFORT = 10;           // CHOSEN: body temperature, and half the width of the comfortable range
  const EAT_PLANT = 0.45, EAT_FLESH = 0.85;  // MEASURED: share of food taken up from plants and from flesh (Yodzis & Innes 1992)
  const DIET_WIDTH = 0.2;         // CHOSEN: how fast a gut suited to one food gets worse at the next
  const LEFTOVERS = 0.5;          // CHOSEN: hunters also eat carcasses, half as well as fresh prey, so their young can live off kills
  const SCOPE = 5;                // CHOSEN: most energy taken in day after day, in multiples of resting heat. Guided by Peterson, Nagy & Diamond (1990): most animals spend 1.5 to 5 times, at most about 7. They measured energy spent at steady weight, not food eaten while growing, in wild animals up to about 11 kg
  const GROW = 0.25 / Math.pow(1000, 0.25);  // MEASURED: growth dm/dt = a m^0.75 (1 - (m/M)^0.25), a about 0.25 g^0.25 a day (West, Brown & Enquist 2001)
  const FAT = 1.3, STARVE = 0.6;  // CHOSEN: heaviest and lightest body, as multiples of lean mass
  const MATURE = 0.8, READY = 1.2;           // CHOSEN: share of adult mass, and fatness, needed to breed
  const BROOD = 150;              // CHOSEN: days between litters for a 1 kg animal. CHOSEN: it grows as M^0.25, the turned-over form of birth rates that fall as M^-0.25, the power that theory expects for mammals (Walker and others 2008)
  const CATCH = 0.5;              // CHOSEN: how often an attack works against prey that is much slower and smaller
  const ARRIVE = 0.4;             // CHOSEN: years between arrivals of a new random species, on average
  const KIN = 0.15;               // CHOSEN: two animals can breed if their genes differ by less than this on average

  /* The space of life. Every gene runs from 0 to 1, and to() turns it into a trait. */
  const GENES = [
    { key: 'size', name: 'Adult size', low: 'small', high: 'large', to: g => 5 * Math.pow(60, g), unit: 'kg' },
    { key: 'speed', name: 'Speed', low: 'slow', high: 'fast', to: g => 0.25 * Math.pow(16, g), unit: '× typical' },
    { key: 'sight', name: 'Sight', low: 'near', high: 'far', to: g => 1 + 9 * g, unit: 'cells' },
    { key: 'diet', name: 'Diet', low: 'plants', high: 'dead flesh', to: g => g, unit: '' },
    { key: 'temp', name: 'Best temperature', low: 'cold', high: 'warm', to: g => -15 + 45 * g, unit: '°C' },
    { key: 'young', name: 'Size at birth', low: 'many small', high: 'one large', to: g => 0.02 * Math.pow(15, g), unit: 'of adult' },
    { key: 'wary', name: 'Wariness', low: 'bold', high: 'shy', to: g => g, unit: 'of sight' },
    { key: 'marker', name: 'Marker', low: '', high: '', to: g => g, unit: '' },   // does nothing, so it only drifts
    // New since V1. At the values in PLAIN these leave an animal as it was in V1. The ranges and the price of each are CHOSEN.
    { key: 'life', name: 'Life span', low: 'short', high: 'long', to: g => 0.4 * Math.pow(6.25, g), unit: '× typical' },        // a longer life costs upkeep (the idea is Kirkwood's disposable soma, 1977)
    { key: 'range', name: 'Comfort range', low: 'narrow', high: 'wide', to: g => 4 + 12 * g, unit: '± °C' },
    { key: 'gap', name: 'Time between litters', low: 'short', high: 'long', to: g => 0.5 * Math.pow(4, g), unit: '× typical' },
    { key: 'fat', name: 'Fat store', low: 'lean', high: 'fat', to: g => 1.1 + 0.4 * g, unit: '× lean' },
    { key: 'growth', name: 'Growth', low: 'slow', high: 'fast', to: g => 0.5 * Math.pow(4, g), unit: '× typical' },
    { key: 'herd', name: 'Herding', low: 'alone', high: 'herds', to: g => g, unit: '' },
    { key: 'armour', name: 'Armor', low: 'none', high: 'heavy', to: g => g, unit: '' },
    { key: 'leaves', name: 'Grass or leaves', low: 'grass', high: 'leaves', to: g => g, unit: '' },
    { key: 'fur', name: 'Fur', low: 'bare', high: 'thick', to: g => 1.5 * Math.pow(0.2, g), unit: '× heat lost in the cold' },       // the idea is Scholander's: arctic animals lose heat more slowly. Fur costs upkeep and makes hot days harder
    { key: 'saver', name: 'Energy saving', low: 'none', high: 'strong', to: g => 0.6 * g, unit: 'less used when starved' }           // like camels and hibernating animals, a starved one slows its body down. It pays with a smaller daily limit of food
  ];
  /* How far the lab may go. Random creatures stay from 0 to 1, as before. These are the ends of the lab's sliders, on the same scales and at the same prices. CHOSEN: all of the ends.
     The diet, wariness, herding, marker and leaves genes are shares, so they stop at 0 and 1. Best temperature stops at 35 °C, because the cold line ends at body temperature. */
  const REACH = { size: [-0.6, 1.75], speed: [-0.35, 1.35], sight: [0, 2.2], temp: [-0.6, 1.11], young: [-0.5, 1], life: [-0.4, 1.4], range: [-0.15, 1.75], gap: [-0.85, 1.8], fat: [0, 2.2], growth: [-0.65, 1.8], armour: [0, 1.5], fur: [-0.3, 1.7], saver: [0, 1.4] };
  for (const g of GENES) g.reach = REACH[g.key] || [0, 1];
  const PLAIN = [0.35, 0.5, 0.5, 0.05, 0.55, 0.4, 0.4, 0.6, 0.5, 0.5, 0.5, 0.5, 0.5, 0, 0, 0.5, 0.252, 0];
  // CHOSEN prices: resting heat goes up 8% for each doubling of life span, 1% for each extra °C of comfort and 5% for full armor. Full armor also takes 30% off speed.
  const upkeep = (life, range, armour) => 1 + 0.08 * Math.log2(life) + 0.01 * (range - COMFORT) + 0.05 * armour;
  const coat = g => 1 + 0.12 * Math.max(0, g - 0.252);           // CHOSEN: what growing thick fur costs
  const slowed = armour => 1 - 0.3 * armour, SHELL = 0.6;      // CHOSEN: full armor makes 60% of attacks that would have worked fail
  const grassShare = g => Math.min(1, 2 * (1 - g)), leafShare = g => g < 0.5 ? 2 * g : 1 + 6 * (g - 0.5);        // CHOSEN
  const readyAt = fat => 1 + (fat - 1) * (READY - 1) / (FAT - 1);
  const NG = GENES.length;
  /* SIX WAYS OF LIVING, if w.ways is on: packs, baby care, migration, coat shade, winter sleep and brains. Packs use the herding gene of hunters. The others have five genes of their own, passed on in the same way.
     Without w.ways these genes do not exist, and everything runs as before. */
  const WAYS = [
    { key: 'care', name: 'Baby care', low: 'none', high: 'long', to: g => g, unit: '', reach: [0, 1] },
    { key: 'roam', name: 'Migration', low: 'stays', high: 'travels', to: g => g, unit: '', reach: [0, 1] },
    { key: 'tone', name: 'Coat shade', low: 'dark', high: 'white', to: g => g, unit: '', reach: [0, 1] },
    { key: 'sleep', name: 'Winter sleep', low: 'none', high: 'deep', to: g => g, unit: '', reach: [0, 1] },
    { key: 'brain', name: 'Brain', low: 'small', high: 'large', to: g => 0.02 + 0.1 * g, unit: 'of resting energy', reach: [0, 1] }
  ], NX = WAYS.length, NT = NG + NX, WAY0 = [0.3, 0.2, 0.4, 0, 0.33], NET = 12;
  /* MEASURED: hunting success of wolves stops rising at about 4 wolves for elk, and at 9 to 13 for bison (MacNulty and others 2012 and 2014). Black bears asleep in winter burn 25% of their normal resting energy (Tøien and others 2011).
     Brains of most vertebrates use 2 to 8% of resting energy, 5.3% on average, and those of primates over 10% (Mink, Blumenschine and Adams 1981). About 64% of the energy a cow turns to milk gets into the milk (US National Research Council 2001). */
  const MANY = 4, MANY_BIG = 11, DOZE = 0.75, BRAIN_MEAN = 0.053, MILK = 0.64;
  // CHOSEN: all of these. TEAM: how much heavier the prey may be for each further hunter, set so that 4 wolves can take an elk and 11 a bison, as in those studies. SATED: a hunter above this share of its full weight does not hunt. PACK: squares within which they hunt together. NURSE: days of care for 1 kg^¼. GUARD: how much a mother close by lowers the chance that an attack on her young works. SEEN: how far a perfect match is seen, as a share of normal. CHILL and WARM: °C at which winter sleepers fall asleep and wake. DEN: how far a sleeper is seen. BED_COST: what being able to sleep costs.
  const ENOUGH = 300, TRIES = 12, CHASE = 0.3, LONELY = 60, BACK = 10, COVER = 0.5, FEW = 60, FEW_IN = 6, NEWCOMERS = 0.2, HID = 2, CALLED = 25, TEAM = 2.2, SATED = 0.92, PACK = 6, CALL = 60, NURSE = 90, GUARD = 0.5, SEEN = 0.6, CHILL = 4, WARM = 6, DEN = 0.25, BED_COST = 0.03, ZX = 8, ZY = 5;
  const extra = (sleep, brain) => WAYS[4].to(brain) - BRAIN_MEAN + BED_COST * sleep;         // what a brain that is larger or smaller than the average one, and winter sleep, add to the upkeep
  const bell = (d, c) => Math.exp(-((d - c) * (d - c)) / (2 * DIET_WIDTH * DIET_WIDTH));

  /* What an animal of this mass spends in a day, in MJ. The lab uses the same functions as the world. */
  const resting = m => KLEIBER * Math.pow(m, 0.75);
  // Heat: below the comfortable range, resting heat rises along a line that would reach zero at body temperature
  // (Scholander et al. 1950). Above it the same slope is used in reverse, which is a simplification.
  // Fur makes the cold line flatter by the factor loss, and the hot line steeper by its square root. CHOSEN
  function heatFactor(T, best, half = COMFORT, loss = 1) {
    const lo = best - half, hi = best + half, span = BODY_T - lo;
    return T < lo ? 1 + loss * (lo - T) / span : T > hi ? 1 + (T - hi) / span / Math.sqrt(loss) : 1;
  }
  const sightShare = r => SIGHT_COST * (r / SIGHT_REF) * (r / SIGHT_REF);
  const walkCost = (m, metres) => STRIDE * Math.pow(m, STRIDE_P) * metres;
  const dayWalk = (m, speed) => WALK * Math.pow(m, 0.25) * speed;
  // Longest life in years, 4.88 M^0.153 with M in grams, from animals kept in zoos and labs (de Magalhães et al. 2007). MEASURED
  const longest = adult => 4.88 * Math.pow(adult * 1000, 0.153) * YEAR;
  const broodOf = m => BROOD * Math.pow(m, 0.25);
  const uptake = d => [EAT_PLANT * bell(d, 0), EAT_FLESH * bell(d, 0.5), EAT_FLESH * Math.max(bell(d, 1), LEFTOVERS * bell(d, 0.5))];
  // CHOSEN: how likely an attack works. Predators over 21.5 kg take prey near their own mass,
  // smaller ones take prey under about half of it (Carbone et al. 1999); the curve itself is made up.
  // The same with n hunters together, against prey that k others stand by.
  function catchPack(mHunter, sHunter, mPrey, sPrey, n, k) { const q = mPrey * k / (mHunter * n * (mHunter > 21.5 ? 1 : 0.45)), a = sHunter * Math.pow(mHunter, 0.25), b = sPrey * Math.pow(mPrey, 0.25); return CATCH * a * a / (a * a + b * b) / (1 + q * q * q * q); }
  function catchChance(mHunter, sHunter, mPrey, sPrey) {
    const q = mPrey / (mHunter * (mHunter > 21.5 ? 1 : 0.45)), a = sHunter * Math.pow(mHunter, 0.25), b = sPrey * Math.pow(mPrey, 0.25);
    return CATCH * a * a / (a * a + b * b) / (1 + q * q * q * q);
  }

  function Random(seed) {         // xorshift128, seeded by splitmix32
    let s = seed >>> 0;
    const mix = () => { s = (s + 0x9e3779b9) | 0; let t = s ^ (s >>> 16); t = Math.imul(t, 0x21f0aaad); t ^= t >>> 15; t = Math.imul(t, 0x735a2d97); return (t ^ (t >>> 15)) >>> 0; };
    let a = mix(), b = mix(), c = mix(), d = mix(), spare = null;
    const r = () => { let t = d; const u = a; d = c; c = b; b = u; t ^= t << 11; t ^= t >>> 8; a = t ^ u ^ (u >>> 19); return (a >>> 0) / 4294967296; };
    r.state = v => { if (v) [a, b, c, d, spare] = v; return [a, b, c, d, spare]; };
    r.normal = () => {
      if (spare !== null) { const v = spare; spare = null; return v; }
      const u = Math.sqrt(-2 * Math.log(1 - r())), v = 2 * Math.PI * r(); spare = u * Math.sin(v); return u * Math.cos(v);
    };
    return r;
  }

  // Smooth random ground that joins up at the edges, ranked so that its values are spread evenly from 0 to 1.
  function noise(W, H, rnd, coarse, octaves) {
    const out = new Float64Array(W * H);
    for (let o = 0, amp = 1; o < octaves; o++, amp *= 0.45) {
      const nx = coarse << o, ny = Math.max(2, Math.round(nx * H / W)), p = Array.from({ length: nx * ny }, () => rnd());
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const fx = x / W * nx, fy = y / H * ny, ix = fx | 0, iy = fy | 0, s = fx - ix, t = fy - iy;
        const u = s * s * (3 - 2 * s), v = t * t * (3 - 2 * t), jx = (ix + 1) % nx, jy = (iy + 1) % ny;
        out[y * W + x] += amp * ((p[iy * nx + ix] * (1 - u) + p[iy * nx + jx] * u) * (1 - v) + (p[jy * nx + ix] * (1 - u) + p[jy * nx + jx] * u) * v);
      }
    }
    const order = Array.from(out.keys()).sort((a, b) => out[a] - out[b]), rank = new Float64Array(W * H);
    order.forEach((i, k) => { rank[i] = (k + 0.5) / order.length; });
    return rank;
  }

  /* Sunlight on a clear day, MJ per m² (FAO-56 equations 21 to 25, and 37 for the 0.75 that reaches the ground). MEASURED */
  function clearSun(day) {
    const a = 2 * Math.PI * day / YEAR, dr = 1 + 0.033 * Math.cos(a), dec = 0.409 * Math.sin(a - 1.39);
    const ws = Math.acos(-Math.tan(LAT) * Math.tan(dec));
    return 0.75 * 1440 / Math.PI * 0.082 * dr * (ws * Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.sin(ws));
  }
  const cloudDim = n => 1 - 0.75 * Math.pow(n, 3.4);      // MEASURED: Kasten & Czeplak 1980, n is the share of sky covered
  // Water a well-watered meadow gives off, mm a day (the idea is Makkink's, 1957; this form with 0.65 is De Bruin's, 1987, as used by the Dutch weather service. Makkink himself had 0.61 and took off 0.12 mm a day). MEASURED
  const makkink = T => {
    const e = 0.6108 * Math.exp(17.27 * T / (T + 237.3)), slope = 4098 * e / ((T + 237.3) * (T + 237.3));
    return 0.65 * slope / (slope + 0.0665) / (2.501 - 0.00238 * T);
  };
  // The same law from a table with 32 points per degree, from 0 to 80 °C, with straight lines between them.
  const MAK = Float64Array.from({ length: 80 * 32 + 2 }, (_, k) => makkink(k / 32));
  function evaporation(T, sun) {
    if (!(T >= 0 && T < 80)) return makkink(T) * sun;
    const q = T * 32, k = q | 0, a = MAK[k]; return (a + (MAK[k + 1] - a) * (q - k)) * sun;
  }
  // How growth depends on warmth: the temperature half of Lieth's Miami model, from 0 to 1. MEASURED for whole years, used here day by day
  const warmth = T => 1 / (1 + Math.exp(1.315 - 0.119 * T));

  // e^−x from a table with straight lines between its points. MEASURED here: never off by more than 0.00000013, and much quicker than Math.exp.
  const FINE = 1024, EXP = Float64Array.from({ length: 16 * FINE + 2 }, (_, k) => Math.exp(-k / FINE));
  const fade = x => { if (x >= 16) return 0; const q = x * FINE, k = q | 0, a = EXP[k]; return a + (EXP[k + 1] - a) * (q - k); };

  const tally = () => ({ hunger: 0, eaten: 0, age: 0, fire: 0, flood: 0, quake: 0, volcano: 0, lava: 0, meteor: 0, tornado: 0, plague: 0, poison: 0, trap: 0, storm: 0, lightning: 0, hail: 0, cold: 0, heat: 0, thirst: 0, drown: 0, rock: 0, buried: 0, slide: 0, wounds: 0, fall: 0, people: 0, you: 0 });
  /* Weather you can call up. Each one changes today's weather c and returns today's temperature. s is how strong it is, from 0 to 1. CHOSEN amounts: the first number is at a strength of a quarter, the second at full strength.
     The full strengths are near the worst that is known: about 70 m/s of wind as in the strongest hurricanes, and 300 mm of rain in a day. */
  const upTo = (now, top, s) => s <= 0.25 ? now * s * 4 : now * Math.pow(top / now, (s - 0.25) / 0.75);
  const SKY = {
    rain: (c, T, s = 0.25) => { c.rain = Math.max(c.rain, upTo(15, 300, s)); c.cloud = Math.max(c.cloud, 0.85); return Math.max(T, 5); },
    snow: (c, T, s = 0.25) => { c.rain = Math.max(c.rain, upTo(10, 60, s)); c.cloud = Math.max(c.cloud, 0.85); return Math.min(T, -upTo(4, 20, s)); },
    storm: (c, T, s = 0.25) => { c.rain = Math.max(c.rain, upTo(30, 200, s)); c.cloud = 1; c.wind = Math.max(c.wind, s < 0.25 ? 60 + 120 * s : upTo(90, 250, s)); c.bolts = upTo(2, 60, s); c.hail = s < 0.4 ? 0 : 1 + 15 * (s - 0.4); return T; },
    blizzard: (c, T, s = 0.25) => { c.rain = Math.max(c.rain, upTo(15, 60, s)); c.cloud = 1; c.wind = Math.max(c.wind, s < 0.25 ? 50 + 120 * s : upTo(80, 170, s)); return Math.min(T, -upTo(10, 45, s)); },
    clear: (c, T) => { c.rain = 0; c.cloud = 0; return T; },
    heat: (c, T, s = 0.25) => { c.rain = 0; c.cloud = Math.min(c.cloud, 0.1); return T + upTo(12, 32, s); },
    cold: (c, T, s = 0.25) => T - upTo(15, 50, s),
    drought: (c, T, s = 0.25) => { c.rain = 0; c.cloud = Math.min(c.cloud, 0.1); return T + 12 * Math.max(0, s - 0.25); }
  };
  // The kinds of land you can paint, and what w.landAt may answer besides.
  const LANDS = { forest: 'Forest', meadow: 'Meadow', shrubland: 'Shrubland', desert: 'Desert', wetland: 'Wetland', rocky: 'Rocky hills', snowy: 'Snowy top', lake: 'Lake', beach: 'Beach', ocean: 'Ocean', cave: 'Cave' };
  function World(opt) {
    const o = Object.assign({ W: 160, H: 100, seed: 1, cap: 5000, matter: 1.05, mutation: 0.012, neutral: false, arrivals: true }, opt);
    const { W, H, cap } = o, ROOM = cap + 300, N = W * H, rnd = Random(o.seed);
    const f64 = () => new Float64Array(N);
    const w = {
      W, H, N, cap, rnd, opt: o, day: 90, n: 0, T: 0, sun: 0,
      climate: { temp: 11, swing: 9, rain: 2.2, cloud: 0.45, sun: 1, wind: 15 },
      homes: new Map(), events: [], sky3: [], dT: null, dR: null, haze: 0, dust: 0, chill: 0, now: null, extras: [], peopleMass: 0, store: 0,
      mutation: o.mutation, neutral: o.neutral, arrivals: o.arrivals, still: false,       // still: after Kill all nothing comes by itself, until Restart
     
      height: f64(), soil: f64(), grass: f64(), shrub: f64(), litter: f64(), flesh: f64(), fungi: f64(), water: f64(), snow: f64(), sky: f64(), salt: f64(), mud: f64(), salted: false, muddy: false,
      species: [], added: 0, waterIn: 0, waterOut: 0, blocked: 0, births: 0, deaths: tally(), onBirth: null, onDeath: null
    };
    const { height, soil, grass, shrub, litter, flesh, fungi, water, snow } = w;

    // Animals: parallel arrays, the living ones first.
    const A = w.a = {
      x: new Float64Array(ROOM), y: new Float64Array(ROOM), px: new Float64Array(ROOM), py: new Float64Array(ROOM), dir: new Float64Array(ROOM),
      m: new Float64Array(ROOM), lean: new Float64Array(ROOM), age: new Float64Array(ROOM), life: new Float64Array(ROOM), wait: new Float64Array(ROOM),
      got: new Float64Array(ROOM), spent: new Float64Array(ROOM), given: new Float64Array(ROOM),   // each animal's energy account, MJ
      sp: new Int32Array(ROOM), id: new Int32Array(ROOM), gen: new Int32Array(ROOM), kids: new Int32Array(ROOM), kills: new Int32Array(ROOM), dead: new Uint8Array(ROOM), dry: new Float64Array(ROOM), act: new Uint8Array(ROOM), tame: new Int32Array(ROOM), sick: new Int16Array(ROOM),
      genes: new Float64Array(ROOM * 2 * NG),      // two copies of each gene, one from each parent
      // traits worked out from the genes
      adult: new Float64Array(ROOM), speed: new Float64Array(ROOM), sight: new Float64Array(ROOM), best: new Float64Array(ROOM), young: new Float64Array(ROOM), wary: new Float64Array(ROOM), half: new Float64Array(ROOM), loss: new Float64Array(ROOM), save: new Float64Array(ROOM), reach: new Float64Array(ROOM), dose: new Float64Array(ROOM), by: new Uint8Array(ROOM), upkeep: new Float64Array(ROOM), gap: new Float64Array(ROOM), fat: new Float64Array(ROOM), growth: new Float64Array(ROOM), herd: new Float64Array(ROOM), armour: new Float64Array(ROOM), eg: new Float64Array(ROOM), es: new Float64Array(ROOM),
      ep: new Float64Array(ROOM), em: new Float64Array(ROOM), ed: new Float64Array(ROOM)
    };
    w.ways = !!o.ways; const on = w.waysOn = Object.assign({ pack: 1, care: 1, roam: 1, tone: 1, sleep: 1, brain: 1, scent: 1 }, typeof o.ways === 'object' ? o.ways : {});       // the single switches are for tests
    if (w.ways) Object.assign(A, { look: new Float64Array(ROOM), alert: new Float64Array(ROOM), care: new Float64Array(ROOM), roam: new Float64Array(ROOM), tone: new Float64Array(ROOM), sleep: new Float64Array(ROOM), brain: new Float64Array(ROOM), seen: new Float64Array(ROOM).fill(1), mom: new Int32Array(ROOM), pack: new Uint8Array(ROOM), nap: new Uint8Array(ROOM), goal: new Int8Array(ROOM).fill(-1), hurt: new Float64Array(ROOM),
      more: new Float64Array(ROOM * 2 * NX), net: new Float64Array(ROOM * NET) });
    const scalars = Object.keys(A).filter(k => k !== 'genes' && k !== 'more' && k !== 'net');
    let nextId = 1;

    // ---- The land
    w.dug = new Float64Array(N); const ground_ = w.ground = new Uint8Array(N), tree = w.tree = f64(), warm = w.warm = f64(), lift = w.lift = f64(), lapse = f64(), canopy = f64(); w.landed = false; const cave = w.cave = new Uint8Array(N);        // cave and SEA: see land.js
    /* KINDS OF PLANTS, see plants.js. Each square has one kind in each of its three layers: low plants, bushes and trees. The first three kinds are the wild grass, shrub and tree of the plain rules.
       sown: some other kind grows here. Without it everything runs as before. kgs counts kg for each kind: grown, eaten, died back, burned, crowded out, picked by people. */
    const kindG = w.kindG = new Uint8Array(N), kindS = w.kindS = new Uint8Array(N).fill(1), kindT = w.kindT = new Uint8Array(N).fill(2), kgs = w.kgs = new Float64Array(256 * 6); w.sown = false; w.calls = [];
    w.sorts = ['Wild grass', 'Wild shrub', 'Wild tree'].map((name, layer) => ({ id: layer, name, layer, plain: true, food: 1, thorns: 0, poison: 0, berries: 0, hardy: 0, wetfeet: 0, lure: 0, trap: 0, burn: 1, spread: 1, fix: 0, pace: 1, gain: 1, kills: 0, folk: 0, by: {}, since: 90 }));
    // How well a kind does in a square: warmth, water and nutrients. For the wild ones this is what grow() does anyway.
    const suits = (s, T, wet, nut, over) => { if (s.plain) return Math.min(wet, nut) * Math.max(0, 1 - Math.max(0, over) / 100); const q = (T - s.best) / s.half; return s.gain * Math.exp(-q * q) * Math.min(1, nut, wet / (1 - 0.85 * s.hardy)) * Math.max(0, Math.min(1, 1 - (over - 150 * s.wetfeet) / 100)); };
    w.suits = suits;        // landed: some ground is not plain loam, or there are trees. Without it everything runs as before
    const LOW = o.solid ? 0.45 : 1;        // solid: the world in 3D. CHOSEN: lower hills, because this map is only 1.4 km long. See land.js
    const ground = noise(W, H, rnd, 3, 4), rich = noise(W, H, rnd, 6, 3), skyMap = noise(W, H, rnd, 3, 4), bush = noise(W, H, rnd, 9, 3);
    for (let i = 0; i < N; i++) {
      height[i] = RELIEF * LOW * Math.pow(Math.max(0, ground[i] - 0.22) / 0.78, 1.6);    // the lowest fifth is a flat valley floor
      const all = AREA * o.matter * (0.6 + 0.8 * rich[i]);
      grass[i] = 0.2 * all; shrub[i] = all * 0.25 * Math.max(0, bush[i] - 0.5) * 2; litter[i] = 0.12 * all; fungi[i] = 0.05 * all;
      soil[i] = all - grass[i] - shrub[i] - litter[i] - fungi[i];
      water[i] = 0.7 * BUCKET;
    }
    const right = new Int32Array(N), down = new Int32Array(N), left = new Int32Array(N), up = new Int32Array(N);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; right[i] = y * W + (x + 1) % W; left[i] = y * W + (x + W - 1) % W; down[i] = ((y + 1) % H) * W + x; up[i] = ((y + H - 1) % H) * W + x;
    }
    /* The map has an edge for everything that walks: whoever comes to it turns back, like a ball off a wall. Water, seeds, spores and clouds still go around to the other side, so nothing is lost there. */
    const fold = (v, L) => { v = Math.abs(v); if (v >= L) v = 2 * L - v; return v < 0 ? 0 : v > L - 1e-6 ? L - 1e-6 : v; }, foldX = w.foldX = x => fold(x, W), foldY = w.foldY = y => fold(y, H);
    const cellOf = (x, y) => Math.min(H - 1, y | 0) * W + Math.min(W - 1, x | 0);
    w.cellOf = cellOf; w.skyMap = skyMap;
    w.canopy = canopy;
    /* Under trees it is cooler in the heat and milder in the cold. MEASURED, mean of 98 places: 4 °C lower at the hottest and 1 °C higher at the coldest (De Frenne et al. 2019). CHOSEN: a straight line between the two. */
    const under = (T, c) => c > 0 ? T - c * Math.max(-1, Math.min(4, 0.16 * (T - 5))) : T;
    w.tempAt = i => cave[i] ? w.climate.temp - w.chill + lapse[i] : under(w.T + lapse[i] + (w.dT ? w.dT[i] : 0), canopy[i]);

    w.matter = () => {
      let t = 0;
      for (let i = 0; i < N; i++) t += soil[i] + grass[i] + shrub[i] + litter[i] + flesh[i] + fungi[i];
      if (w.landed) for (let i = 0; i < N; i++) t += tree[i];
      for (let i = 0; i < w.n; i++) t += DRY * A.m[i];
      return t + w.peopleMass + w.store + (w.beastMass || 0) + (w.wildMass || 0);
    };
    w.waterHeld = () => { let t = 0; for (let i = 0; i < N; i++) t += water[i] + snow[i]; return t; };
    w.pools = () => {
      const p = { soil: 0, grass: 0, shrub: 0, tree: 0, litter: 0, fungi: 0, animals: 0, people: w.peopleMass + w.store };
      for (let i = 0; i < N; i++) { p.soil += soil[i]; p.grass += grass[i]; p.shrub += shrub[i]; p.tree += tree[i]; p.litter += litter[i] + flesh[i]; p.fungi += fungi[i]; }
      for (let i = 0; i < w.n; i++) p.animals += DRY * A.m[i];
      p.animals += w.beastMass || 0; if (w.weed) { let k = 0; for (let i = 0; i < N; i++) k += w.weed[i]; p.grass += k; p.animals += w.wildMass - k; } return p;
    };

    // ---- Genes
    function express(i) {
      const s = w.species[A.sp[i]], g = 2 * NG * i, v = k => w.neutral ? s.genes[k] : (A.genes[g + 2 * k] + A.genes[g + 2 * k + 1]) / 2;
      A.adult[i] = GENES[0].to(v(0)); A.speed[i] = GENES[1].to(v(1)); A.sight[i] = GENES[2].to(v(2)); A.best[i] = GENES[4].to(v(4)); A.young[i] = GENES[5].to(v(5)); A.wary[i] = v(6);
      const span = GENES[8].to(v(8)); A.half[i] = GENES[9].to(v(9)); A.gap[i] = GENES[10].to(v(10)); A.fat[i] = GENES[11].to(v(11)); A.growth[i] = GENES[12].to(v(12)); A.herd[i] = v(13); A.armour[i] = v(14); A.eg[i] = grassShare(v(15)); A.es[i] = leafShare(v(15));
      A.upkeep[i] = upkeep(span, A.half[i], A.armour[i]) * coat(v(16)); A.loss[i] = GENES[16].to(v(16)); A.save[i] = GENES[17].to(v(17)); A.reach[i] = Math.min(1, Math.pow(A.adult[i] / REACH_ALL, 0.6)); A.speed[i] *= slowed(A.armour[i]); A.life[i] = longest(A.adult[i]) * span;
      const e = uptake(v(3)); A.ep[i] = e[0]; A.em[i] = e[1]; A.ed[i] = e[2];
      if (w.ways) { const u = k => w.neutral ? s.genes[NG + k] : (A.more[2 * NX * i + 2 * k] + A.more[2 * NX * i + 2 * k + 1]) / 2; A.care[i] = on.care ? u(0) : 0; A.roam[i] = on.roam ? u(1) : 0; A.tone[i] = u(2); A.sleep[i] = on.sleep ? u(3) : 0; A.brain[i] = u(4); A.upkeep[i] += extra(A.sleep[i], on.brain ? A.brain[i] : 0.33); }
    }
    w.setNeutral = on => { w.neutral = on; for (let i = 0; i < w.n; i++) express(i); };
    w.gene = (i, k) => k >= NG ? (A.more[2 * NX * i + 2 * (k - NG)] + A.more[2 * NX * i + 2 * (k - NG) + 1]) / 2 : (A.genes[2 * NG * i + 2 * k] + A.genes[2 * NG * i + 2 * k + 1]) / 2;
    /* Genes change by small steps and turn back at the ends of their range. A gene that starts between 0 and 1 stays there, as before.
       One from the lab that lies outside may go on to the lab's own ends, and once it has come back inside it stays inside. CHOSEN */
    const reflect = (v, from = 0.5, k = 0) => {
      if (from >= 0 && from <= 1) return v < 0 ? -v : v > 1 ? 2 - v : v;
      const [lo, hi] = GENES[k].reach; return Math.min(hi, Math.max(lo, v < lo ? 2 * lo - v : v > hi ? 2 * hi - v : v));
    };
    const within = (v, k) => Math.min(GENES[k].reach[1], Math.max(GENES[k].reach[0], v));
    // Mendel: a child gets one of the two copies of each gene from each parent, at random. Each copy may change a little.
    function inherit(child, mother, father) {
      const c = 2 * NG * child, a = 2 * NG * mother, b = 2 * NG * father;
      for (let k = 0; k < NG; k++) {
        let u = A.genes[a + 2 * k + (rnd() < 0.5 ? 1 : 0)], v = A.genes[b + 2 * k + (rnd() < 0.5 ? 1 : 0)];
        if (w.mutation > 0) { u = reflect(u + w.mutation * rnd.normal(), u, k); v = reflect(v + w.mutation * rnd.normal(), v, k); }
        A.genes[c + 2 * k] = u; A.genes[c + 2 * k + 1] = v;
      }
      if (w.ways) {
        const mu = w.mutation, step = v => { v = Math.abs(v + mu * rnd.normal()); return v > 1 ? 2 - v : v; }; for (let k = 0; k < NX; k++) { const p = 2 * NX * mother + 2 * k, q = 2 * NX * father + 2 * k, r = 2 * NX * child + 2 * k; A.more[r] = step(A.more[p + (rnd() < 0.5 ? 1 : 0)]); A.more[r + 1] = step(A.more[q + (rnd() < 0.5 ? 1 : 0)]); }
        // The links in the brain. Each comes from one of the parents and changes a little. CHOSEN: 10 times the step of the other genes, for they run from -2 to 2
        for (let k = 0; k < NET; k++) A.net[NET * child + k] = Math.max(-2, Math.min(2, A.net[NET * (rnd() < 0.5 ? mother : father) + k] + 10 * mu * rnd.normal()));
      }
    }
    w.inherit = inherit;
    const alike = (i, j) => {
      if (w.neutral) return true;
      let s = 0; const a = 2 * NG * i, b = 2 * NG * j;
      for (let k = 0; k < NG; k++) { if (k === 7) continue; const d = (A.genes[a + 2 * k] + A.genes[a + 2 * k + 1] - A.genes[b + 2 * k] - A.genes[b + 2 * k + 1]) / 2; s += d * d; }
      return s < KIN * KIN * (NG - 1);
    };

    function born(x, y, sp, mass, gen) {
      const i = w.n++;
      A.x[i] = A.px[i] = x; A.y[i] = A.py[i] = y; A.dir[i] = rnd() * 2 * Math.PI; A.sp[i] = sp; A.m[i] = A.lean[i] = mass; A.age[i] = 0; A.wait[i] = 0;
      A.got[i] = mass * E_WET; A.spent[i] = A.given[i] = 0; A.id[i] = nextId++; A.gen[i] = gen; A.kids[i] = A.kills[i] = A.dead[i] = A.sick[i] = A.tame[i] = A.dose[i] = A.dry[i] = 0; if (w.ways) { A.look[i] = A.alert[i] = 0; A.mom[i] = A.pack[i] = A.nap[i] = A.hurt[i] = 0; A.goal[i] = -1; A.seen[i] = 1; A.net.fill(0, NET * i, NET * (i + 1)); }
      return i;
    }

    /* Put a species into the world: n animals of mixed ages around one place, each a little different.
       Their bodies are new matter, which w.added records.
       CHOSEN: a species is its founding genes, so a release with the same genes joins the species that has them, even one that had died out. */
    w.newName = g => nameSpecies(g, w.species.map(s => s.name), w.species.filter(s => s.n).map(s => s.name));
    const full = g => w.ways ? Array.from({ length: NT }, (_, k) => g[k] === undefined ? WAY0[k - NG] : g[k]) : g.length > NG ? Array.from(g).slice(0, NG) : g;
    w.release = (genes, n, x, y, name, spread) => {
      genes = full(genes);
      const L = longest(GENES[0].to(genes[0])) * GENES[8].to(genes[8]);
      const old = w.species.find(s => s.genes.every((v, k) => v === genes[k]));
      if (!old && !name) for (let k = 0; k < 4; k++) rnd();           // names used to be drawn by chance. This keeps every seed's world the same
      const s = old || { id: w.species.length, name: name || w.newName(genes), genes: Float64Array.from(genes), since: w.day, n: 0, peak: 0, gone: 0, born: 0, deaths: tally(),
        bin: L / 40, seen: new Float64Array(41), died: new Float64Array(41) };
      if (old) { s.gone = 0; if (s.out) s.out = 0; } else w.species.push(s);
      const sd = spread === undefined ? 0.03 : spread, R = 7;
      let count = 0;
      for (let k = 0; k < n && w.n < (w.squeeze ? ROOM : cap); k++, count++) {      // squeeze: animals from the lab still fit into a full world, up to 300. Births wait until there is room again
        const r = R * Math.sqrt(rnd()), t = 2 * Math.PI * rnd(), i = born(foldX(x + r * Math.cos(t)), foldY(y + r * Math.sin(t)), s.id, 1, 0); if (w.ways && water[cellOf(A.x[i], A.y[i])] > BUCKET + 300 && water[cellOf(x, y)] <= BUCKET + 300) { A.x[i] = A.px[i] = foldX(x); A.y[i] = A.py[i] = foldY(y); }
        for (let g = 0; g < 2 * NG; g++) { const v = within(genes[g >> 1], g >> 1); A.genes[2 * NG * i + g] = reflect(v + sd * rnd.normal(), v, g >> 1); }
        if (w.ways) for (let g = 0; g < 2 * NX; g++) { const v = Math.abs(Math.max(0, Math.min(1, genes[NG + (g >> 1)])) + sd * rnd.normal()); A.more[2 * NX * i + g] = v > 1 ? 2 - v : v; }
        express(i);
        A.lean[i] = A.adult[i] * (0.35 + 0.6 * rnd()); A.m[i] = A.lean[i] * Math.min(1.1, A.fat[i]); A.age[i] = 0.25 * A.life[i] * rnd();
        A.wait[i] = BROOD * A.gap[i] * Math.pow(A.adult[i], 0.25) * rnd();
        A.got[i] = A.m[i] * E_WET; w.added += DRY * A.m[i];
      }
      s.n += count; s.peak = Math.max(s.peak, s.n);
      return s;
    };
    // Large animals live at lower density, about M^-0.75 (Damuth 1981), so fewer of them are released. CHOSEN: 70 at 5 kg, at least 8.
    w.groupSize = g => Math.max(8, Math.round(70 * Math.pow(GENES[0].to(g[0]) / 5, -0.75)));
    /* Relatives. Most new species form while a group lives cut off from the rest (Mayr 1942). That happens outside this valley, so it cannot be seen here.
       CHOSEN: 35% of newcomers are such relatives of a species that lives here. Their genes differ from it by about 0.2 each, always too much to breed with it. */
    w.kin = list => list.length && !w.neutral && rnd() < 0.35 ? list[(rnd() * list.length) | 0] : null;
    w.genesOf = id => { const L = w.ways ? NT : NG, g = new Float64Array(L); let n = 0; for (let i = 0; i < w.n; i++) if (A.sp[i] === id) { n++; for (let k = 0; k < L; k++) g[k] += w.gene(i, k); } return n ? g.map(v => v / n) : w.species[id].genes; };
    w.cousin = from => { for (;;) { let t = 0; const g = Array.from(from, (v, k) => { const u = reflect(v + 0.2 * rnd.normal(), v, k); if (k !== 7) t += (u - v) ** 2; return u; }); if (Math.sqrt(t / (NG - 1)) > KIN) return g; } };
    // Random creatures: few of them sleep through the winter. CHOSEN
    w.randomGenes = () => { const g = Array.from({ length: NG }, () => rnd()); if (w.ways) for (let k = 0; k < NX; k++) g.push(k === 3 ? rnd() ** 3 : k === 4 ? 0.1 + 0.5 * rnd() : rnd()); return g; };

    // ---- Weather and water
    let skyX = 0;
    function weather() {
      const c = w.now = Object.assign({ sun: 1, wind: 15 }, w.climate), d = w.day % YEAR;
      w.T = c.temp + c.swing * Math.cos(2 * Math.PI * (d - 200) / YEAR) - w.chill;       // CHOSEN: warmest in the middle of July
      /* Weather that you call up, for some days. With R it is only within R cells of x and y, and it may travel. What you set by hand under More goes over the rest. sky3 says what each one is like, for danger.js. */
      w.sky3 = []; w.dT = w.dR = null; const normal = w.usual = w.T;
      for (const e of w.events) {
        const f = SKY[e.kind]; if (!f) { e.days--; continue; } const s = e.s === undefined ? 0.25 : e.s, o = e.set || {}, here = e.R ? Object.assign({ sun: 1, wind: 15 }, w.climate) : c; let T = f(here, e.R ? normal : w.T, s);
        if (o.wind !== undefined) here.wind = o.wind; if (o.rain !== undefined) { here.rain = o.rain; if (o.rain > 0) here.cloud = Math.max(here.cloud, 0.5); } if (o.temp !== undefined) T += o.temp; if (o.hail !== undefined) here.hail = o.hail; if (o.bolts !== undefined) here.bolts = o.bolts;
        e.age = (e.age || 0) + 1; e.days--;
        if (e.kind !== 'clear') w.sky3.push({ kind: e.kind, s, age: e.age, x: e.x, y: e.y, R: e.R, wind: here.wind, rain: T > 0 ? here.rain : 0, hail: here.hail || 0, bolts: here.bolts || 0, temp: o.temp });
        if (e.R) {
          if (!w.dT) { w.dT = f64(); w.dR = f64(); } const more = here.rain - w.climate.rain; w.cellsNear(e.x, e.y, e.R, i => { w.dT[i] += T - normal; w.dR[i] = more > 0 ? Math.max(0, w.dR[i]) + more : Math.min(w.dR[i], more); });
          if (e.go) { e.x += e.go * Math.cos(e.dir || 0); e.y += e.go * Math.sin(e.dir || 0); if (e.x < -e.R || e.y < -e.R || e.x > W + e.R || e.y > H + e.R) e.days = 0; }
        } else { w.T = T; c.hail = c.bolts = 0; }
      }
      w.events = w.events.filter(e => e.days > 0); const { dT, dR } = w;
      w.dust = 1 - Math.exp(-w.haze);                   // Beer-Lambert law again: the haze is an optical depth
      w.sun = clearSun(d) * cloudDim(c.cloud) * c.sun * (1 - w.dust);
      w.haze *= Math.exp(-1 / YEAR); w.chill *= Math.exp(-1 / YEAR); if (w.haze < 1e-4) w.haze = 0;      // MEASURED: volcanic haze falls to 37% in about a year (Robock 2000)
      if (w.chill < 1e-3) w.chill = 0;
      skyX = (skyX + 0.153 * c.wind) % W;      // CHOSEN: how fast clouds cross the map. They only go west to east, so some rows stay wetter and some drier (V1's clouds also drift north, which leaves no green place in a drought)
      let rained = 0, left_ = 0;
      const sx = skyX | 0, cover = c.cloud, rain1 = cover > 0 ? c.rain / cover : 0;
      for (let y = 0, i = 0; y < H; y++) {
        const row = y * W;
        for (let x = 0; x < W; x++, i++) {
          const T = w.T + lapse[i] + (dT ? dT[i] : 0), g = ground_[i], amount = g === DESERT ? rain1 * RAIN_SHADOW : rain1;
          let q = x - sx; if (q < 0) q += W;
          const over = skyMap[row + q] < cover;
          w.sky[i] = over ? Math.min(1, 0.15 + (cover - skyMap[row + q]) * 5) : 0;     // how thick the cloud looks
          if (over && amount && !(dR && dR[i] < 0)) { if (T > 0) water[i] += amount; else snow[i] += amount; rained += amount; }
          if (dR && dR[i] > 0) { if (T > 0) water[i] += dR[i]; else snow[i] += dR[i]; rained += dR[i]; w.sky[i] = 1; }
          let white = 0;
          if (snow[i] > 0) {
            if (T > 0) { const melt = Math.min(snow[i], MELT * T); snow[i] -= melt; water[i] += melt; }
            white = Math.min(1, snow[i] / SNOW_FULL);
          }
          if (T > 0 && water[i] > 0) {
            const soaked = (1 - ALB_LAND - (ALB_SNOW - ALB_LAND) * white) / (1 - ALB_LAND);
            const out = Math.min(water[i], evaporation(T, w.sun * soaked) * (1 - white) * Math.min(1, water[i] / (BUCKET_DRY * BUCKET)));
            water[i] -= out; left_ += out;
          }
          // CHOSEN: half of what sand and thin soil cannot hold sinks away each day, below the roots and out of this world. In a wetland ground water rises instead.
          if (g && w.dug[i] <= 0) { if (g === BOG) { const up = Math.min(SEEP, BUCKET + BOG_WET - water[i]); if (up > 0 && T > 0) { water[i] += up; rained += up; } } else if (water[i] > HOLDS[g]) { const d = 0.5 * (water[i] - HOLDS[g]); water[i] -= d; left_ += d; } }
        }
      }
      w.waterIn += rained; w.waterOut += left_; w.runoff();
    }

    /* Water that the soil cannot hold runs downhill. First from the highest cell to the lowest: each one shares its spare water among all neighbors with lower ground, in proportion to the slope (the idea is Freeman's and Quinn's, 1991).
       So the water of one day runs all the way down, until dry soil takes it up or it meets a hollow, flat ground or a pond. Cells are 5 m, and water on a slope covers far more than this map in a day.
       Then ponds level out. Every move of one pass is worked out from the same state, so no direction comes first. CHOSEN: LEVEL passes a day, so standing water spreads at most LEVEL cells. */
    const LEVEL = 4, order = Array.from({ length: N }, (_, i) => i), top0 = f64(), shift = f64(), sides = [right, left, down, up]; let sorted = false;
    const flow = [0, 0, 0, 0];
    w.runoff = () => {
      const inn = w.seaIn;        // open sea is level, so nothing flows there
      if (!sorted) { order.sort((p, q) => height[q] - height[p]); sorted = true; }
      let any = false; for (let i = 0; i < N; i++) { top0[i] = height[i] * 1e6 + Math.max(BUCKET, water[i]); if (water[i] > BUCKET) any = true; } if (!any) return;
      for (let r = 0; r < N; r++) {
        const i = order[r], more = water[i] - BUCKET; if (more <= 0 || inn && inn[i]) continue; let all = 0;
        for (let k = 0; k < 4; k++) { const j = sides[k][i], d = height[j] < height[i] ? height[i] * 1e6 + BUCKET - top0[j] : 0; flow[k] = d > 0 ? d : 0; all += flow[k]; }
        if (all > 0) { for (let k = 0; k < 4; k++) if (flow[k]) water[sides[k][i]] += more * flow[k] / all; water[i] = BUCKET; }
      }
      const wet = []; for (let pass = 0; pass < LEVEL; pass++) {
        wet.length = 0; for (let i = 0; i < N; i++) if (water[i] > BUCKET && !(inn && inn[i])) wet.push(i);
        for (const i of wet) {
          const h = height[i] * 1e6 + water[i], most = (water[i] - BUCKET) / 4;
          for (let k = 0; k < 4; k++) { const j = sides[k][i], d = h - height[j] * 1e6 - Math.max(BUCKET, water[j]); if (d > 0) { const move = Math.min(most, d / 5); shift[i] -= move; shift[j] += move; } }
        }
        for (let i = 0; i < N; i++) if (shift[i]) { water[i] += shift[i]; shift[i] = 0; }
      }
      // CHOSEN: a flood runs off the map by 20% a day.
      if (w.high) { let left = 0; for (let i = 0; i < N; i++) if (w.high[i]) { w.high[i] = w.high[i] < 30 ? 0 : 0.8 * w.high[i]; left += w.high[i]; } if (!left) w.high = null; }
      for (let i = 0; i < N; i++) { const most = (w.dug[i] > 0 ? BUCKET + LAKE + (w.deeper ? w.deeper[i] : 0) : BUCKET + POND_MAX) + (w.high ? w.high[i] : 0); if (water[i] > most) { w.waterOut += water[i] - most; water[i] = most; } }
    };

    // ---- Plants and fungi
    // Height lowers the temperature, so each cell's share of the two warmth laws can be worked out once: e^(a+b) = e^a e^b.
    const coolQ = f64(), coolW = f64(), shadeAll = () => { for (let i = 0; i < N; i++) canopy[i] = tree[i] > 0 ? CANOPY_T * (1 - fade(K_TREE * LEAF_T / AREA * tree[i])) : 0; };
    const heights = w.heights = () => { sorted = false; for (let i = 0; i < N; i++) { lapse[i] = warm[i] - LAPSE * height[i]; coolQ[i] = Math.pow(Q10, lapse[i] / 10); coolW[i] = Math.exp(0.119 * LAPSE * height[i]) * (warm[i] ? Math.exp(-0.119 * warm[i]) : 1); } if (w.landed) shadeAll(); };
    heights();
    // A faster kind also dies back faster (the trade-off is Wright's, 2004). CHOSEN: far outside the warmth that suits it, up to several times as fast, and a hardy one hardly minds dry ground.
    const dies = (s, T, wet) => s.plain ? 1 : s.pace * (1 + 4 * Math.max(0, Math.abs(T - s.best) / s.half - 1.6)) * (s.layer === 2 ? (1 + 3 * (1 - wet) * (1 - s.hardy)) / (1 + 3 * (1 - wet)) : 1);
    /* Two kinds that meet in the same layer. Seeds and runners of each try the other's square, about once in 4 days. The better one does there and the more there is of it, the more often it wins. What stood there dies. CHOSEN */
    const TAKES = [0.05, 0.02, 0.004];
    const contest = (pool, kind, i, j, layer) => {
      const go = (p, q) => { const a = w.sorts[kind[p]], b = w.sorts[kind[q]], m = pool[p], n = pool[q]; if (m < 0.01 * AREA) return false; const T = w.T + lapse[q], wet = Math.min(1, water[q] / (BUCKET_DRY * BUCKET)), nut = soil[q] / (soil[q] + N_HALF), over = water[q] - BUCKET - (ground_[q] === BOG ? 60 : 0), x = suits(a, T, wet, nut, over) * (a.pests || 1), y = suits(b, T, wet, nut, over) * (b.pests || 1);
        if (x <= 0 || rnd() >= TAKES[layer] * a.spread * m / (m + n + 0.02 * AREA) * 2 * x * x / (x * x + y * y)) return false; litter[q] += n; kgs[6 * b.id + 4] += n; const d = 0.15 * m; pool[p] -= d; pool[q] = d; kind[q] = a.id; return true; };
      if (T4 > 0 && !go(i, j)) go(j, i);
    };
    let T4 = 0;
    function grow() {
      T4 = w.T;
      const spread = w.day % 4 === 0, dayQ = Math.pow(Q10, (w.T - 15) / 10), dayW = Math.exp(1.315 - 0.119 * w.T), kS = K_SHRUB * LEAF_S / AREA, kG = K_LIGHT * LEAF_G / AREA, light = RUE * w.sun * AREA; if (w.landed) shadeAll();
      for (let i = 0; i < N; i++) {
        const off = w.dT ? w.dT[i] : 0, T = w.T + lapse[i] + off, wet = Math.min(1, water[i] / (BUCKET_DRY * BUCKET)), age = off ? dayQ * coolQ[i] * Math.pow(Q10, off / 10) : dayQ * coolQ[i];
        if (T > 0) {
          const white = Math.min(1, snow[i] / SNOW_FULL), pond = Math.max(0, 1 - Math.max(0, water[i] - BUCKET - (ground_[i] === BOG ? 60 : 0)) / 100), over = 1 - canopy[i];        // reeds stand in shallow water
          const shade = over * CANOPY * (1 - fade(kS * shrub[i])), sunG = 1 - fade(kG * grass[i]);
          // Liebig's law of the minimum: water or nutrients, whichever is shorter.
          const best = light * (1 - white) * pond / (1 + dayW * coolW[i] * (off ? Math.exp(-0.119 * off) : 1)) * Math.min(wet, soil[i] / (soil[i] + N_HALF));
          let gs = best * shade * SHRUB_RUE, gg = best * (over - shade) * sunG, gt = over < 1 ? best * (1 - over) * TREE_RUE * wet : 0;
          if (w.sown) { const S_ = w.sorts, a = S_[kindG[i]], b = S_[kindS[i]], c = S_[kindT[i]]; if (!(a.plain && b.plain && c.plain)) { const nut = soil[i] / (soil[i] + N_HALF), deep = water[i] - BUCKET - (ground_[i] === BOG ? 60 : 0), all = light * (1 - white) / (1 + dayW * coolW[i] * (off ? Math.exp(-0.119 * off) : 1)); if (!a.plain) gg = all * suits(a, T, wet, nut, deep) * (over - shade) * sunG; if (!b.plain) gs = all * suits(b, T, wet, nut, deep) * shade * SHRUB_RUE; if (!c.plain && over < 1) gt = all * suits(c, T, wet, nut, deep) * (1 - over) * TREE_RUE * Math.min(1, wet / (1 - 0.85 * c.hardy));
            if (a.fix > 0) { const d = FIX * AREA * a.fix * sunG * wet * Math.max(0, 1 - soil[i] / (0.3 * AREA)); soil[i] += d; w.added += d; } } }        // trees stand above the rest and need more water: wet counts twice. CHOSEN
          if (w.salted && w.salt[i] > 0.1) { const q = Math.max(0, 1 - (w.salt[i] - 0.1) / 0.9); gs *= q; gg *= q; gt *= q; }       // salt: see stuff.js
          if (w.air) { gs *= w.air.wood; gt *= w.air.wood; gg *= w.air.grass; }        // too little CO2, far in the future (jump.js)
          const want = gs + gg + gt;
          if (want > 0.5 * soil[i]) { const k = 0.5 * soil[i] / want; gs *= k; gg *= k; gt *= k; }
          soil[i] -= gs + gg + gt; tree[i] += gt; kgs[6 * kindG[i]] += gg; kgs[6 * kindS[i]] += gs; if (gt) kgs[6 * kindT[i]] += gt; shrub[i] += gs; grass[i] += gg;
          // Fungi eat what is dead, keep a quarter and give the rest back to the soil.
          const pace = age * wet, food = litter[i] + flesh[i];
          const eat = Math.min(0.5 * food, ROT * pace * fungi[i] * food / (food + ROT_HALF));
          if (eat > 0) {
            const share = eat / food; litter[i] -= share * litter[i]; flesh[i] -= share * flesh[i];
            fungi[i] += CUE * eat; soil[i] += eat - CUE * eat;
          }
          const df = DIE_F * pace * fungi[i]; fungi[i] -= df; litter[i] += df;
        }
        let pg = 1, ps = 1, pt = 1; if (w.sown) { const S_ = w.sorts; pg = dies(S_[kindG[i]], T, wet); ps = dies(S_[kindS[i]], T, wet); pt = dies(S_[kindT[i]], T, wet); }
        const dg = Math.min(0.5, DIE_G * age * pg) * grass[i], ds = Math.min(0.5, DIE_S * age * ps) * shrub[i]; kgs[6 * kindG[i] + 2] += dg; kgs[6 * kindS[i] + 2] += ds; grass[i] -= dg; shrub[i] -= ds; litter[i] += dg + ds;
        if (tree[i] > 0) { const dt = Math.min(0.5, DIE_T * age * (1 + 3 * (1 - wet)) * pt) * tree[i]; tree[i] -= dt; kgs[6 * kindT[i] + 2] += dt; litter[i] += dt; }        // CHOSEN: four times as fast on bone-dry ground
        /* Under more than 30 cm of water the plants drown. MEASURED: most trees bear deep flooding from a few days to one growing season, a few kinds more than a year (Michigan State University Extension). CHOSEN: 7% of the grass, 3% of the shrubs and 1% of the trees die each day, and those that like water are spared. */
        if (w.ways && water[i] > BUCKET + 300) { const S_ = w.sown && w.sorts, go = (pool, kind, k, share) => { if (!(pool[i] > 0) || (S_ && !S_[kind[i]].plain && S_[kind[i]].wetfeet > 0.6)) return; const q = share * pool[i]; pool[i] -= q; litter[i] += q; kgs[6 * kind[i] + 2] += q; }; go(grass, kindG, 0, 0.07); go(shrub, kindS, 1, 0.03); go(tree, kindT, 2, 0.01); }
      }
      if (spread) for (let i = 0; i < N; i++) for (let k = 0; k < 2; k++) {   // seeds, spores and seeping nutrients. CHOSEN rates
        const j = k ? down[i] : right[i]; let d = 0; if (kindG[i] !== kindG[j]) contest(grass, kindG, i, j, 0); else { d = 0.004 * (grass[i] - grass[j]); grass[i] -= d; grass[j] += d; }
        if (kindS[i] !== kindS[j]) contest(shrub, kindS, i, j, 1); else { d = 0.0004 * (shrub[i] - shrub[j]); shrub[i] -= d; shrub[j] += d; }
        if (w.landed && (tree[i] || tree[j])) { if (kindT[i] !== kindT[j]) contest(tree, kindT, i, j, 2); else { d = 0.0001 * (tree[i] - tree[j]); tree[i] -= d; tree[j] += d; } }
        d = 0.004 * (fungi[i] - fungi[j]); fungi[i] -= d; fungi[j] += d;
        d = 0.004 * (soil[i] - soil[j]); soil[i] -= d; soil[j] += d;
      }
    }

    // ---- Animals
    const B = 6, BW = Math.ceil(W / B), BH = Math.ceil(H / B), start = new Int32Array(BW * BH + 1), list = new Int32Array(ROOM), slot = new Int32Array(ROOM);
    function sortIntoBins() {
      start.fill(0);
      for (let i = 0; i < w.n; i++) { const b = Math.min(BH - 1, (A.y[i] / B) | 0) * BW + Math.min(BW - 1, (A.x[i] / B) | 0); slot[i] = b; start[b + 1]++; }
      for (let b = 0; b < BW * BH; b++) start[b + 1] += start[b];
      const at = start.slice(0, BW * BH);
      for (let i = 0; i < w.n; i++) list[at[slot[i]]++] = i;
    }
    let kinStart = new Int32Array(2);
    const kinList = new Int32Array(ROOM);
    function sortByKind() {
      const S = w.species.length; kinStart = new Int32Array(S + 1);
      for (let i = 0; i < w.n; i++) kinStart[A.sp[i] + 1]++;
      for (let s = 0; s < S; s++) kinStart[s + 1] += kinStart[s];
      const at = kinStart.slice(0, S);
      for (let i = 0; i < w.n; i++) kinList[at[A.sp[i]]++] = i;
    }
    const apart = (a, b) => b - a;
    const RAY = Array.from({ length: 8 }, (_, k) => [Math.cos(k * Math.PI / 4), Math.sin(k * Math.PI / 4)]);
    // With w.ways an animal eats only where it can stand: water up to 90 mm × (its grown weight in kg)^(1/3) deep, so 10 cm for a rabbit and 70 cm for a moose. CHOSEN
    const open = (c, i) => w.ways && i !== undefined && water[c] > BUCKET + 90 * Math.cbrt(A.adult[i]) ? 0 : 1 - Math.min(1, snow[c] / SNOW_DIG);
    // MJ an animal could take up from what lies in a cell. Snow makes plants harder to reach.
    // Other kinds of plants: thorns keep part of a bite out, berries also feed those that eat grass, and a lure makes a square look like more food than it is to all but the wary. CHOSEN
    const soft = s => 1 - 0.85 * s.thorns, leafy = (s, i) => s.berries > 0 ? Math.max(A.es[i], s.berries * A.eg[i]) : A.es[i], looks = (s, i) => s.plain ? 1 : soft(s) * s.food * (1 - 0.6 * s.poison) * (1 + 5 * s.lure * (1 - A.wary[i])), worth = (s, i) => Math.min(0.8, A.ep[i] * s.food);
    const sownIn = (i, c, bite) => { const a = w.sorts[kindG[c]], b = w.sorts[kindS[c]], t = w.sorts[kindT[c]]; return (Math.max(0, grass[c] - STUB) * Math.min(0.5, GRAZE * bite * A.eg[i]) * looks(a, i) + Math.min(0.05 + 0.1 * b.berries, BROWSE * bite * leafy(b, i) * (1 + 3 * b.berries)) * shrub[c] * looks(b, i) + (tree[c] > 0 ? Math.min(0.15, TWIG * bite * leafy(t, i)) * A.reach[i] * tree[c] * looks(t, i) : 0)) * open(c, i); };
    // Takes up to `left` MJ from the plants of square c. Used only where other kinds grow.
    const cropSown = (i, c, bite, left) => {
      let all = 0; const see = open(c, i), take = (pool, kind, part, rich) => { const s = w.sorts[kind[c]], e = worth(s, i), kg = Math.min(part * soft(s) * see * rich, left / (E_DRY * e)); if (!(kg > 0)) return; pool[c] -= kg; litter[c] += kg * (1 - e); all += kg * E_DRY * e; left -= kg * E_DRY * e; bitten(i, s, kg); if (s.poison > 0) { A.dose[i] += s.poison * kg / (0.025 * A.m[i]); A.by[i] = s.id; }
        if (s.berries > 0 && rnd() < 0.02 * s.berries) { const x = A.x[i] + 12 * (rnd() - 0.5), y = A.y[i] + 12 * (rnd() - 0.5), q = cellOf(foldX(x), foldY(y)); if (pool[q] < 0.05 * AREA && kind[q] !== s.id && pool[c] > 0.02 * AREA && water[q] < BUCKET + 5) { litter[q] += pool[q]; pool[q] = 0.01 * AREA; pool[c] -= 0.01 * AREA; kind[q] = s.id; } } };        // seeds travel in the animals that eat the fruit
      const b = w.sorts[kindS[c]], t = w.sorts[kindT[c]]; take(grass, kindG, Math.min(0.5, GRAZE * bite * A.eg[i]), Math.max(0, grass[c] - STUB)); if (left > 1e-9) take(shrub, kindS, Math.min(0.05 + 0.1 * b.berries, BROWSE * bite * leafy(b, i) * (1 + 3 * b.berries)), shrub[c]); if (tree[c] > 0 && left > 1e-9) take(tree, kindT, Math.min(0.15, TWIG * bite * leafy(t, i)) * A.reach[i], tree[c]); return all;
    };
    const bitten = (i, s, kg) => { kgs[6 * s.id + 1] += kg; const k = A.sp[i]; s.by[k] = (s.by[k] || 0) + kg; };
    const plantsIn = (i, c, bite) => w.sown ? sownIn(i, c, bite) : (Math.max(0, grass[c] - STUB) * Math.min(0.5, GRAZE * bite * A.eg[i]) + Math.min(0.05, BROWSE * bite * A.es[i]) * shrub[c] + (tree[c] > 0 ? Math.min(0.15, TWIG * bite * A.es[i]) * A.reach[i] * tree[c] : 0)) * open(c, i);
    // With w.ways an animal does not stop for food that it cannot use. Without it, hunters could stand on grass and starve; that is kept only so that older worlds run the same.
    /* FRESH MEAT. What is left of a kill is as good as the kill itself for some days, so hunters stay with it and come back. After that only those that eat remains get much from it. CHOSEN: a quarter of it turns each day. fresh is a part of flesh, not more of it. */
    const fresh = w.fresh = new Float64Array(N), TURNS = 0.25, freshAt = c => Math.min(fresh[c], flesh[c]);
    const meatIn = (i, c) => { const f = freshAt(c); return A.em[i] > A.ed[i] ? A.em[i] * f + A.ed[i] * (flesh[c] - f) : A.ed[i] * flesh[c]; };
    const mealAt = (i, c, bite) => w.ways ? E_DRY * ((A.ep[i] > 0.05 ? A.ep[i] * plantsIn(i, c, bite) : 0) + (A.ed[i] > 0.05 || A.em[i] > 0.2 ? meatIn(i, c) : 0)) : E_DRY * (A.ep[i] * plantsIn(i, c, bite) + A.ed[i] * flesh[c]);

    const kill = w.kill = (i, why) => { if (w.watch && !w.watch.person && w.watch.id === A.id[i]) w.watch.why = why; A.dead[i] = 1; w.deaths[why]++; w.species[A.sp[i]].deaths[why]++; if (w.onDeath) w.onDeath(i, why); };

    /* THIRST, if w.thirst is on.
       MEASURED: a mammal of M kg takes in 0.099 M^0.90 liters of water a day (US EPA, Wildlife Exposure Factors Handbook 1993). Most die when they have lost about 12% of their weight as water, and camels bear about 30%. Growing grass is up to 80% water and hay 10 to 15%.
       CHOSEN: energy savers bear more, up to the camel's 30%, and use up to half as much. Heat above 25 °C adds 4% a degree. One that is short of water loses it at half the speed. They know the nearest water anywhere on the map, and walk up to twice their usual day to get there. Body and gut hold up to 8% extra. A plant is dry like hay only where the ground is nearly dry. An animal too full to graze counts as eating its daily need.
       CHOSEN: 20 springs, each at the lowest point of its part of the map, give ground water until it has not rained for 90 days. That water comes from outside.
       SIMPLIFIED: rain and snow give enough for everybody. What they drink leaves the square and then this world, as breath and sweat. */
    const OPEN = 3, SPRING = 90, toWater = w.toWater = new Int32Array(N).fill(-1), queue = new Int32Array(N); w.thirst = !!w.opt.thirst; w.dryDays = 0; w.springs = [];
    let raining = false; const { sky } = w, wetAt = c => water[c] > BUCKET + OPEN && ground_[c] !== SEA || snow[c] > 1 || (raining && sky[c] > 0);
    function findWater() {          // for each square the nearest one with open water, spreading out from all of them at once
      let a = 0, b = 0; for (let i = 0; i < N; i++) if (water[i] > BUCKET + OPEN && ground_[i] !== SEA) { toWater[i] = i; queue[b++] = i; } else toWater[i] = -1;
      w.springs = []; if (w.dryDays < SPRING) for (let v = 0; v < 4; v++) for (let u = 0; u < 5; u++) { let low = -1; for (let y = (v * H / 4) | 0; y < (((v + 1) * H / 4) | 0); y++) for (let x = (u * W / 5) | 0; x < (((u + 1) * W / 5) | 0); x++) { const i = y * W + x; if (ground_[i] !== SEA && (low < 0 || w.height[i] < w.height[low])) low = i; } if (w.springAt && w.springAt[5 * v + u] >= 0 && ground_[w.springAt[5 * v + u]] !== SEA) low = w.springAt[5 * v + u]; if (low < 0) continue; w.springs.push(low); if (toWater[low] < 0) { toWater[low] = low; queue[b++] = low; } }
      while (a < b) { const i = queue[a++], x = i % W, from = toWater[i]; if (x > 0 && toWater[i - 1] < 0) { toWater[i - 1] = from; queue[b++] = i - 1; } if (x < W - 1 && toWater[i + 1] < 0) { toWater[i + 1] = from; queue[b++] = i + 1; } if (i >= W && toWater[i - W] < 0) { toWater[i - W] = from; queue[b++] = i - W; } if (i < N - W && toWater[i + W] < 0) { toWater[i + W] = from; queue[b++] = i + W; } }
    }
    w.findWater = findWater;
    // The Hand carries a spring somewhere else, and there the ground water comes up from then on. MADE UP.
    w.moveSpring = (i, j) => { if (ground_[j] === SEA || w.springs.includes(j)) return false; const at = w.springAt || new Array(20).fill(-1), part = (q, n, size) => { for (let k = n - 1; k > 0; k--) if (q >= ((k * size / n) | 0)) return k; return 0; }; let k = at.indexOf(i); if (k < 0) k = 5 * part((i / W) | 0, 4, H) + part(i % W, 5, W); at[k] = j; w.springAt = at; findWater(); return true; };
    w.bears = i => 0.12 + 0.3 * A.save[i];
    const daily = (i, T) => 0.099 * Math.pow(A.m[i], 0.9) * (1 + 0.04 * Math.max(0, T - 25)) * (1 - 0.8 * A.save[i]);
    // Water in and out for the day. ate: kg of dry food. It returns true if the animal dies.
    function sip(i, cell, T, ate, green) {
      if (snow[cell] > 1 || (raining && sky[cell] > 0)) { A.dry[i] = -0.08; return false; }
      const most = 0.12 + 0.3 * A.save[i], m = A.m[i], wet = green ? 0.15 + 0.65 * Math.min(1, water[cell] / (0.3 * BUCKET)) : 1 - DRY; let lack = A.dry[i] * m + daily(i, T) * (A.dry[i] > 0 ? w.ways && A.em[i] > 0.2 ? 0.3 : 0.5 : 1) - ate * wet / (1 - wet);
      if (lack > 0) { let c = -1; if (water[cell] > BUCKET + OPEN && ground_[cell] !== SEA || toWater[cell] === cell) c = cell; else { const q = toWater[cell]; if (q >= 0 && Math.abs(q % W - cell % W) < 2 && Math.abs(((q / W) | 0) - ((cell / W) | 0)) < 2) c = q; } if (c >= 0) { const want = lack + 0.08 * m, own = Math.min(want, Math.max(0, water[c] - BUCKET) * AREA), d = water[c] <= BUCKET + OPEN && toWater[c] === c && w.dryDays < SPRING ? want : own; water[c] -= own / AREA; w.waterOut += d / AREA; w.waterIn += (d - own) / AREA; lack -= d; if (d > 0.02 * m) A.act[i] = 12; } }
      A.dry[i] = Math.max(-0.08, lack / m); return A.dry[i] > most;
    }

    /* THE SIX WAYS, worked out before the animals move.
       PACKS: grown hunters of one kind that herd, within PACK squares, hunt together. Prey can be as many times heavier as there are useful hunters. They share the meat, and are harder to attack themselves.
       COAT SHADE: an animal whose coat matches the ground is seen from less far, by hunters and by prey. CHOSEN: the shade of each kind of ground, and how much a match helps. Real hares that did not match the snow had up to 7% lower survival each week (Zimova and others 2016).
       MIGRATION: every 5 days the map is looked at in 40 parts. Those that migrate know which part has the most food for each mouth, less for a longer way. When they get thin they go there, if it is at least two to three times better. SIMPLIFIED: real herds travel hundreds of km, up to 1,200 there and back for some caribou (Joly and others 2019). This valley is 800 m wide. */
    const SIZES = [2, 8, 30, 110, 320, 900, 4000], sizeOf = m => m < 4 ? 0 : m < 15 ? 1 : m < 60 ? 2 : m < 190 ? 3 : m < 550 ? 4 : m < 2000 ? 5 : 6;        // prey is counted in seven sizes, in kg
    const nurses = new Map(), zoneFood = w.zoneFood = new Float64Array(ZX * ZY), zonePrey = w.zonePrey = new Float64Array(ZX * ZY * SIZES.length), zoneT = w.zoneT = new Float64Array(ZX * ZY), zoneXY = w.zoneXY = new Float64Array(2 * ZX * ZY).fill(-1), zoneAt_ = new Int32Array(ZX * ZY); w.zoned = -9;      // on w, so that a saved world has them
    const shadeAt = w.shadeAt = c => snow[c] > 3 ? 0.95 : canopy[c] > 0.5 ? 0.15 : ground_[c] === 1 || ground_[c] === 4 ? 0.7 : ground_[c] === 2 ? 0.5 : ground_[c] === 3 ? 0.2 : 0.4;
    const zoneOf = (x, y) => Math.min(ZY - 1, (y / H * ZY) | 0) * ZX + Math.min(ZX - 1, (x / W * ZX) | 0);
    w.zoneAt = z => [(z % ZX + 0.5) * W / ZX, (((z / ZX) | 0) + 0.5) * H / ZY];
    const gang = (i, heavy) => A.pack[i] > 1 ? 1 + TEAM * Math.min(1, 1.5 * A.herd[i]) * (Math.min(A.pack[i], heavy ? MANY_BIG : MANY) - 1) : 1;
    const momOf = i => { if (!A.mom[i] || A.age[i] > NURSE * A.care[i] * Math.pow(A.adult[i], 0.25) || A.lean[i] >= MATURE * A.adult[i]) return -1; const j = nurses.get(A.mom[i]); return j === undefined || A.dead[j] ? -1 : j; }; w.momOf = momOf;
    function prepare() {
      for (let c = 0; c < N; c++) if (fresh[c] > 0) { fresh[c] = Math.min(fresh[c] * (1 - TURNS), flesh[c]); if (fresh[c] < 1e-4) fresh[c] = 0; }
      countCrowd();
      nurses.clear(); if (on.care) for (let i = 0; i < w.n; i++) if (A.kids[i] > 0 && A.care[i] > 0.05) nurses.set(A.id[i], i);
      for (let i = 0; i < w.n; i++) {
        if (on.tone) { const d = Math.abs(A.tone[i] - shadeAt(cellOf(A.x[i], A.y[i]))); A.seen[i] = SEEN + (1 - SEEN) * Math.min(1, d / 0.45); } if (A.nap[i]) A.seen[i] = Math.min(A.seen[i], DEN); if (A.hurt[i] > REST && A.act[i] === 19) A.seen[i] = Math.min(A.seen[i], 0.6);
        if (!on.pack || !(A.em[i] > 0.2 && A.herd[i] > 0.2) || A.lean[i] < 0.5 * A.adult[i]) { A.pack[i] = 0; continue; }
        let n = 1; const lo = kinStart[A.sp[i]], hi = kinStart[A.sp[i] + 1]; for (let k = lo; k < hi && n < MANY_BIG; k++) { const j = kinList[k]; if (j !== i && Math.abs(A.x[j] - A.x[i]) < PACK && Math.abs(A.y[j] - A.y[i]) < PACK && A.lean[j] >= 0.5 * A.adult[j] && !A.nap[j]) n++; } A.pack[i] = n;
      }
      if ((on.roam || on.scent) && w.day - w.zoned >= 5 || w.day < w.zoned) {
        w.zoned = w.day; zoneFood.fill(0); zonePrey.fill(0); zoneT.fill(0); const mouths = new Float64Array(ZX * ZY), jaws = new Float64Array(ZX * ZY), cells = new Float64Array(ZX * ZY), herds_ = new Float64Array(ZX * ZY); zoneAt_.fill(-1); zoneXY.fill(-1);
        for (let c = 0; c < N; c += 3) { const z = zoneOf(c % W, (c / W) | 0); cells[z]++; zoneT[z] += w.tempAt(c); if (water[c] < BUCKET + 100) zoneFood[z] += (Math.max(0, grass[c] - STUB) + 0.3 * shrub[c] + 0.1 * tree[c]) * open(c); }
        for (let i = 0; i < w.n; i++) { const z = zoneOf(A.x[i], A.y[i]), q = Math.pow(A.m[i], 0.75); mouths[z] += q * A.ep[i]; jaws[z] += q * A.em[i]; if (A.em[i] < 0.2 && !hides(i)) { zonePrey[z * SIZES.length + sizeOf(A.m[i])]++; if (rnd() * ++herds_[z] < 1) zoneAt_[z] = A.id[i]; } }
        { const want = new Map(); for (let z = 0; z < ZX * ZY; z++) if (zoneAt_[z] >= 0) want.set(zoneAt_[z], z); for (let i = 0; i < w.n; i++) { const z = want.get(A.id[i]); if (z !== undefined) { zoneXY[2 * z] = A.x[i]; zoneXY[2 * z + 1] = A.y[i]; } } }
        for (let z = 0; z < ZX * ZY; z++) { zoneFood[z] /= cells[z] * (1 + mouths[z] / 400); for (let k = 0; k < SIZES.length; k++) zonePrey[z * SIZES.length + k] /= 1 + jaws[z] / 60; zoneT[z] /= cells[z]; }
        for (let i = 0; i < w.n; i++) {
          if (A.roam[i] < 0.25 || (A.em[i] > A.ep[i] && on.scent) || A.nap[i] || A.tame[i] || momOf(i) >= 0 || (A.goal[i] < 0 && A.m[i] > 0.9 * A.fat[i] * A.lean[i])) { A.goal[i] = -1; continue; } const at = zoneOf(A.x[i], A.y[i]), meat = A.em[i] > A.ep[i], worth = z => { const h = heatFactor(zoneT[z], A.best[i], A.half[i], A.loss[i]); return (meat ? preyIn(i, z) : zoneFood[z]) / (h * h); }, here = worth(at); let top = here * (3 - A.roam[i]) + 1e-9, goal = -1;
          for (let z = 0; z < ZX * ZY; z++) if (z !== at) { const far = Math.hypot(z % ZX - at % ZX, ((z / ZX) | 0) - ((at / ZX) | 0)), v = worth(z) / (1 + 0.12 * far); if (v > top) { top = v; goal = z; } } A.goal[i] = goal;
        }
      }
    }
    // SCENT. A hunter that sees no prey goes to the part of the map with the most prey for each hunter, less for a longer way. CHOSEN: how well it knows that. Real hunters follow tracks and scent, and know their territory
    // Its nose leads it to where the prey stood when the map was last looked at, not only to the right part of the map: to one of the animals there, picked by chance, so mostly to the biggest herd.
    // What the prey there is worth to this hunter: how likely it could take each size, times what it could eat of it.
    const preyIn = (i, z) => { const m = A.m[i], few = gang(i, false), lots = gang(i, true); let v = 0; for (let k = 0; k < SIZES.length; k++) { const n = zonePrey[z * SIZES.length + k]; if (n) { const p = SIZES[k], q = p / (m * (p > 10 * m ? lots : few) * (m > 21.5 ? 1 : 0.45)); v += n * Math.min(p, 0.4 * m) / (1 + q * q * q * q); } } return v; };
    /* TERRITORY. Hunters have no young where there is too little prey for those that are there already. MEASURED: how many hunters live somewhere follows the prey, about 90 kg of one kind for each 10,000 kg of prey (Carbone and Gittleman 2002).
       CHOSEN: ENOUGH kg of prey for each kg^0.75 of all hunters on the map, which is about 120 kg for each kg of wolves and 80 for each kg of lions. The young count with the weight they will have. */
    // Only prey that it can take counts: up to 1.5 times its weight, or up to 8 times with a pack.
    const roomFor = i => landFeeds(A.adult[i], A.herd[i]), landFeeds = (adult, herd, more = 0) => { const most = adult * (on.pack && herd > 0.2 ? 8 : 1.5); let food = 0, jaws = more * Math.pow(adult, 0.75); for (let j = 0; j < w.n; j++) if (!A.dead[j]) { if (A.em[j] < 0.2) { if (A.adult[j] < most) food += A.m[j]; } else if (A.em[j] > A.ep[j]) jaws += Math.pow(A.adult[j], 0.75); } return food > (more ? NEWCOMERS : 1) * ENOUGH * jaws; };
    /* HIDING. Small animals have burrows and cover. CHOSEN: under 20 kg, one that has its square of 5 m to itself is out of reach on 8 days in 10. Where they are crowded, the rest are in the open. So hunters thin out a crowd and rarely get the last ones, which is how prey and hunters last together in experiments with hiding places (Huffaker 1958). */
    const crowd = new Uint8Array(N), hides = j => A.adult[j] < 20 && crowd[cellOf(A.x[j], A.y[j])] < 2 && (A.id[j] * 7 + w.day) % 10 >= HID;
    const countCrowd = () => { crowd.fill(0); for (let j = 0; j < w.n; j++) if (A.adult[j] < 20) { const c = cellOf(A.x[j], A.y[j]); if (crowd[c] < 9) crowd[c]++; } };
    /* WANDERERS. The home of one real pack is hundreds of times as large as this map, so its neighbors live outside. When a hunter is the last of its kind here and there is enough prey, another one finds it, after about LONELY days. Its body is new matter, which w.added records. CHOSEN
       When plant eaters fill the world up to the most animals it can hold, hunters may still be born and arrive, up to 300 more. Otherwise they would die out where the most prey is.
       A kind of hunter that has died out comes back in the same way: 2 of them, or 4 of a kind that lives in packs, if there is a fifth of the prey (NEWCOMERS) that hunters need here to have young. After BACK years without that, or if you killed them all, it stays away. */
    const comeBack = (s, herd) => { let x = 0, y = 0, top = -1; for (let k = 0; k < 8; k++) { const side = (rnd() * 4) | 0, u = side === 0 ? 2 : side === 1 ? W - 2 : rnd() * W, v = side === 2 ? 2 : side === 3 ? H - 2 : rnd() * H; if (w.tooDeep && w.tooDeep(cellOf(u, v), herd ? 1 : 0.5 * s.hunts[0])) continue; let q = 1; const z = zoneOf(u, v); if (herd) q += zoneFood[z]; else for (let j = 0; j < SIZES.length; j++) q += zonePrey[z * SIZES.length + j]; if (q > top) { top = q; x = u; y = v; } } if (top < 0) return;
      const n0 = w.n, tight = w.squeeze; w.squeeze = true; w.release(s.genes, herd ? FEW_IN : on.pack && s.hunts[1] > 0.2 ? 4 : 2, x, y, s.name); w.squeeze = tight; for (let i = n0; i < w.n; i++) { w.added -= DRY * A.m[i]; A.lean[i] = Math.max(A.lean[i], 0.85 * A.adult[i]); A.m[i] = 1.1 * A.lean[i]; A.got[i] = A.m[i] * E_WET; A.age[i] = Math.max(A.age[i], YEAR); w.added += DRY * A.m[i]; } s.back = (s.back || 0) + 1; if (w.tell && herd) w.tell(`${s.name}: ${w.n - n0} have wandered in from outside.`, x, y); else if (w.tell) w.tell(`${s.name}: ${w.n - n0} have come back from outside.`, x, y); };
    /* The same holds for plant eaters. When fewer than FEW are left on the map, some of a kind that lives here, or did in the last BACK years, wander in from the herds outside, FEW_IN at a time, about every LONELY days. CHOSEN */
    const wander = () => { if (!w.ways || w.match || w.neutral || w.n > ROOM - 5) return;
      if (!w.still && rnd() < 1 / LONELY) { let left = 0; const kinds = new Set(); for (let i = 0; i < w.n; i++) if (!A.dead[i] && A.em[i] < 0.2) left++; if (left < FEW) { for (const s of w.species) if (uptake(s.genes[3])[1] < 0.2 && !s.out && (s.n || s.gone && w.day - s.gone < BACK * YEAR)) kinds.add(s); if (kinds.size) comeBack([...kinds][(rnd() * kinds.size) | 0], true); } } const last = new Map(); for (let i = 0; i < w.n; i++) if (!A.dead[i] && A.em[i] > 0.2 && A.em[i] > A.ep[i]) { const q = A.sp[i]; if (last.has(q)) last.set(q, -1); else { last.set(q, i); w.species[q].hunts = [A.adult[i], A.herd[i]]; } }
      if (!w.still) for (const s of w.species) if (s.hunts && !s.n && s.gone && !s.out && w.day - s.gone < BACK * YEAR && rnd() < 1 / LONELY && landFeeds(s.hunts[0], s.hunts[1], on.pack && s.hunts[1] > 0.2 ? 4 : 2)) { comeBack(s); break; }
      for (const [sp, i] of last) if (i >= 0 && !A.tame[i] && rnd() < 1 / LONELY && roomFor(i)) { const side = (rnd() * 4) | 0, x = side === 0 ? 0.5 : side === 1 ? W - 0.5 : rnd() * W, y = side === 2 ? 0.5 : side === 3 ? H - 0.5 : rnd() * H, c = born(x, y, sp, 0.9 * A.adult[i], A.gen[i]); w.added += DRY * A.m[c]; inherit(c, i, i); express(c); A.lean[c] = Math.min(A.m[c], 0.85 * A.adult[c]); A.age[c] = 2 * YEAR; A.x[c] = A.px[c] = x; A.y[c] = A.py[c] = y; if (w.tell) w.tell(`Another ${w.species[sp].name} has come from outside.`, x, y); } };
    const here_ = i => preyIn(i, zoneOf(A.x[i], A.y[i])) > 2 * A.m[i];      // enough prey around it to stay
    // A pack travels together, so that it can take big prey: the others go after the oldest one within CALL squares that is not hunting by itself far away. CHOSEN
    function follow(i) { if (!on.pack || !(A.herd[i] > 0.2)) return false; let to = -1; for (let k = kinStart[A.sp[i]], hi = kinStart[A.sp[i] + 1]; k < hi; k++) { const j = kinList[k]; if (A.dead[j] || A.lean[j] < 0.5 * A.adult[j] || A.id[j] >= (to < 0 ? A.id[i] : A.id[to])) continue; if (Math.hypot(A.x[j] - A.x[i], A.y[j] - A.y[i]) < CALL) to = j; } if (to < 0) return false; const dx = A.x[to] - A.x[i], dy = A.y[to] - A.y[i]; if (Math.hypot(dx, dy) < 3) return false; trail[0] = dx; trail[1] = dy; return true; }
    // On a scent it walks up to twice its usual day, and pays for it.
    const trail = [0, 0]; function scent(i) {
      const at = zoneOf(A.x[i], A.y[i]); let top = 0, goal = -1; for (let z = 0; z < ZX * ZY; z++) { const v = preyIn(i, z) / (1 + 0.35 * Math.hypot(z % ZX - at % ZX, ((z / ZX) | 0) - ((at / ZX) | 0))); if (v > top) { top = v; goal = z; } }
      if (goal < 0) return false; const p = zoneXY[2 * goal] >= 0 ? [zoneXY[2 * goal], zoneXY[2 * goal + 1]] : [(goal % ZX + 0.5) * W / ZX, (((goal / ZX) | 0) + 0.5) * H / ZY], dx = p[0] - A.x[i], dy = p[1] - A.y[i], q = Math.hypot(dx, dy) < 6 ? 6 : 0; trail[0] = dx + q * rnd.normal(); trail[1] = dy + q * rnd.normal(); return true;
    }
    // A young one drinks milk while its mother cares for it. She pays more than it gets.
    // Milk is mostly water: 0.17 kg of it for each MJ, from 87% water and 5 MJ in a kg. CHOSEN, round numbers near cow's milk
    function suckle(i, j, need) { const spare = 0.25 * (A.m[j] - 0.95 * A.lean[j]) * E_WET, give = Math.min(need, spare * MILK); if (!(give > 0)) return 0; const lost = give / MILK; A.m[j] -= lost / E_WET; A.given[j] += give; A.spent[j] += lost - give; soil[cellOf(A.x[j], A.y[j])] += (lost - give) / E_DRY; return give; }
    /* WINTER SLEEP. When it is colder than CHILL and it is not thin, it sleeps: no walking, no food, no water, and up to 75% less energy. It wakes when it is warm, or too thin. SIMPLIFIED: cold and heat do not reach the den. */
    function nap(i, s, rest) {
      const c = cellOf(A.x[i], A.y[i]), usual = w.usual + lapse[c], thin = A.m[i] < (STARVE + 0.1) * A.lean[i];
      if (A.nap[i] ? usual > WARM || thin : !(usual < CHILL && A.m[i] > 0.95 * A.lean[i] && (w.day % YEAR > 200 || w.day % YEAR < 60))) { A.nap[i] = 0; return false; }
      A.nap[i] = 1; const cost = rest * A.upkeep[i] * (1 - DOZE * Math.min(1, 1.2 * A.sleep[i])); A.spent[i] += cost; A.m[i] -= cost / E_WET; soil[c] += cost / E_DRY; A.wait[i]--; A.act[i] = 16; A.px[i] = A.x[i]; A.py[i] = A.y[i]; A.goal[i] = -1;
      s.seen[Math.min(40, (A.age[i] / s.bin) | 0)]++; A.age[i]++; if (A.age[i] > A.life[i]) kill(i, 'age'); return true;
    }
    /* BRAINS. A small net of links decides three things: whether to run from a hunter, whether to stay with the food here or move on, and whether to stay with its kind. It takes in how hungry the animal is, how near the danger, how crowded the place, and a constant.
       All links start at zero, which leaves the plain rules as they are. Every change comes from chance and selection. A larger brain makes the links count for more, and costs energy. MADE UP: the net itself. */
    const think = (i, k, a, b, c) => { const n = NET * i + 4 * k, q = 1.5 * A.brain[i]; return q * (A.net[n] * a + A.net[n + 1] * b + A.net[n + 2] * c + A.net[n + 3]); };

    /* DEEP WATER. Only in worlds with ways of living. An animal stands in water up to 20 cm × (its weight in kg)^(1/3): 1 m for a deer, 3.4 m for an elephant. CHOSEN, near real heights at the shoulder.
       Deeper than that it must swim to where it can stand. How far it gets: 0.25 km × kg^(1/3). CHOSEN: that power. FITTED to one number, the longest swim known of lions, 1.1 to 1.5 km (Braczkowski and others 2024). A polar bear has swum 687 km (Guinness).
       A square stands for 900 m of real walking, as everywhere here, so 1.5 km are under 2 squares. Up to half its range it is safe, at 1.5 times its range it surely drowns. CHOSEN.
       SIMPLIFIED: water up to 30 cm drowns nobody, since a square is 5 m wide and has drier spots. On their own, animals do not go in deeper than they can safely swim. */
    w.ice = f64(); w.iced = false;        // cm of ice on standing water, see nature.js
    const SHALLOW = 300, shoreD = w.shore = new Uint8Array(N); w.deepNow = false;
    const swimsFar = id => { const s = w.species[id]; if (s.swims === undefined) { const Z = root.EcoAnimals, real = Z && Z.same(Array.from(s.genes)); s.swims = s.split && s.parent !== undefined ? swimsFar(s.parent) : (real && real.swims) || 0; } return s.swims; };
    w.swimRange = (m, km) => Math.max(0.25 * Math.cbrt(m), km || 0) * 1000 / WINDING; w.tooDeep = (c, m) => shoreD[c] > 0 && water[c] - BUCKET > 200 * Math.cbrt(m) && !(w.iced && w.ice[c] > 0 && 3.52 * w.ice[c] * w.ice[c] >= m); w.drowns = (D, range) => Math.max(0, Math.min(1, D / range - 0.5));
    w.sound = () => {        // how many squares from each deep square to the nearest shallow one
      let b = 0, a = 0; shoreD.fill(0); w.deepNow = false; if (!w.ways) return; for (let i = 0; i < N; i++) if (water[i] > BUCKET + SHALLOW) { shoreD[i] = 255; w.deepNow = true; } if (!w.deepNow) return;
      const next = [1, -1, W, -W], ok = (i, k) => { const x = i % W; return k === 0 ? x < W - 1 : k === 1 ? x > 0 : k === 2 ? i < N - W : i >= W; };
      for (let i = 0; i < N; i++) if (shoreD[i]) for (let k = 0; k < 4; k++) if (ok(i, k) && !shoreD[i + next[k]]) { shoreD[i] = 1; queue[b++] = i; break; }
      while (a < b) { const i = queue[a++]; for (let k = 0; k < 4; k++) if (ok(i, k) && shoreD[i + next[k]] === 255) { shoreD[i + next[k]] = Math.min(254, shoreD[i] + 1); queue[b++] = i + next[k]; } }
    };
    // The nearest place where something of m kg can stand.
    w.ashore = (x, y, m) => { for (let r = 1; r < W; r++) { let bd = 1e9, at = null; for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) { if (Math.max(Math.abs(u), Math.abs(v)) !== r) continue; const X = Math.floor(x) + u, Y = Math.floor(y) + v; if (X < 0 || Y < 0 || X >= W || Y >= H || w.tooDeep(Y * W + X, m)) continue; const q = Math.hypot(u, v); if (q < bd) { bd = q; at = [X + 0.5, Y + 0.5, q]; } } if (at) return at; } return null; };
    function swim(i, s, rest) {
      const m = A.m[i], to = w.ashore(A.x[i], A.y[i], A.lean[i]), bin = Math.min(40, (A.age[i] / s.bin) | 0); A.act[i] = 17; A.px[i] = A.x[i]; A.py[i] = A.y[i]; s.seen[bin]++; A.age[i]++; A.wait[i]--; A.nap[i] = 0; if (w.thirst) A.dry[i] = -0.08;
      if (!to || rnd() < w.drowns(to[2], w.swimRange(m, swimsFar(A.sp[i])))) return kill(i, 'drown');
      A.x[i] = to[0]; A.y[i] = to[1]; const cost = Math.min(rest + walkCost(m, to[2] * WINDING), 0.5 * m * E_WET); A.spent[i] += cost; A.m[i] -= cost / E_WET; soil[cellOf(to[0], to[1])] += cost / E_DRY; if (A.m[i] < STARVE * A.lean[i]) kill(i, 'hunger');
    }
    // How much of a way can be walked without going in too deep: a share from 0 to 1.
    function dryWay(i, x0, y0, tx, ty) { const d = Math.hypot(tx, ty), n = Math.ceil(d), safe = 0.5 * w.swimRange(A.m[i], swimsFar(A.sp[i])); for (let k = 1; k <= n; k++) { const f = Math.min(1, k / d), c = cellOf(foldX(x0 + tx * f), foldY(y0 + ty * f)); if (shoreD[c] > safe && w.tooDeep(c, A.lean[i])) return Math.max(0, (k - 1) / d); } return 1; }

    /* On a long way it drinks at water ahead of it, not at the water behind it. Without this, hunters walked back and forth between a drink and far prey until they starved. It looks up to three days ahead, and goes only where it can get before thirst kills it. */
    // When water is far, a hunter leaves for it while it can still get there, with a day to spare.
    const farDrink = (i, c, x0, y0, reach) => { const q = toWater[c]; if (q < 0) return false; const days = Math.hypot(q % W + 0.5 - x0, ((q / W) | 0) + 0.5 - y0) / (2 * reach + 0.01); return days > 0.7 && A.dry[i] + (days + 1) * 0.5 * daily(i, w.T) / A.m[i] > 0.12 + 0.3 * A.save[i]; };
    function waterAhead(i, cell0, x0, y0, tx, ty, step) {
      const d = Math.hypot(tx, ty) || 1, near = toWater[cell0], can = (0.85 * (0.12 + 0.3 * A.save[i]) - A.dry[i]) * A.m[i] / daily(i, w.T) * step; let best = near, gain = 0;
      for (let k = 1; k <= 6; k++) { const f = Math.min(1, 0.5 * k * step / d), q = toWater[cellOf(foldX(x0 + tx * f), foldY(y0 + ty * f))]; if (q < 0) continue; const u = q % W + 0.5 - x0, v = ((q / W) | 0) + 0.5 - y0, far = Math.hypot(u, v), on = (u * tx + v * ty) / d; if (far <= can && on > gain) { gain = on; best = q; } }
      return best;
    }

    /* WOUNDS. Only in worlds with ways of living, and never for the monster. hurt runs from 0, sound, to 1. MADE UP: all the numbers, for none could be found for wild animals.
       Who escapes a hunter is wounded 1 time in 6, and a hunter that attacks prey over half its own weight up to 1 time in 14. Disasters and falls wound as well.
       A wounded animal is slower, by up to 60%, and easier to catch, and a wounded hunter misses more. When it is badly hurt, not thin and not in danger, it lies still in cover, where it is harder to see. It heals in some weeks: small ones faster, by kg^(-1/4), and twice as fast when it rests and has fat. Healing costs up to 20% more resting energy. The worst wounds kill up to 1 in 100 a day. */
    const LAME = 0.6, REST = 0.35, HEAL = 0.02;
    w.wound = (i, q) => { if (w.ways && q > 0) A.hurt[i] = Math.min(1, A.hurt[i] + q); };
    const mend = (i, lying) => { const q = HEAL * Math.pow(70 / A.adult[i], 0.25) * (A.m[i] > 0.85 * A.lean[i] ? 1 : 0.4) * (lying ? 2 : 1); A.hurt[i] = Math.max(0, A.hurt[i] - q); };
    /* For the map: who attacked whom today, from where, and whether it worked. Nothing in the world reads this list. */
    if (w.ways) { w.fights = []; w.fightDay = -1; }
    const noteFight = (i, j, got) => { if (w.fightDay !== w.day) { w.fightDay = w.day; w.fights = []; } if (w.fights.length < 40) w.fights.push({ x0: A.px[i], y0: A.py[i], x: A.x[j], y: A.y[j], sp: A.sp[i], prey: A.sp[j], m: A.m[i], q: A.m[j], got, n: Math.min(6, A.pack[i] || 1) }); };
    const fray = (i, j, got) => { if (!w.ways) return; noteFight(i, j, got); if (!got && rnd() < 1 / 6) w.wound(j, 0.15 + 0.4 * rnd()); const r = A.m[j] ? A.m[j] / A.m[i] : 0; if (r > 0.5 && rnd() < 0.035 * Math.min(2, r)) w.wound(i, 0.15 + 0.45 * rnd()); };

    function live(i) {
      const s = w.species[A.sp[i]], m = A.m[i], frame = w.ways ? Math.max(m, A.lean[i]) : m, cell0 = cellOf(A.x[i], A.y[i]), T = w.tempAt(cell0), rest = resting(m), x0 = A.x[i], y0 = A.y[i];
      if (w.deepNow && w.tooDeep(cell0, A.lean[i])) return swim(i, s, rest);
      if (w.ways && A.sleep[i] > 0.3 && nap(i, s, rest)) return;
      const ways = w.ways, mom = ways && on.care ? momOf(i) : -1, team = ways ? gang(i, false) : 1;
      A.px[i] = x0; A.py[i] = y0;
      const full = A.fat[i] * A.lean[i], readyM = readyAt(A.fat[i]) * A.lean[i], hungry = m < 0.98 * full, adult = A.lean[i] >= MATURE * A.adult[i], ready = adult && A.wait[i] <= 0 && m >= readyM;
      const room = Math.max(0, (full - m) * E_WET) + rest, r = canopy[cell0] > 0 ? A.sight[i] * (1 - DIM * canopy[cell0]) : A.sight[i], hunter = A.em[i] > 0.2, bite = Math.pow(m / 10, 0.75);

      // Look around.
      let tx = 0, ty = 0, go = 0, best = 0, prey = -1, mate = -1, mateD = 1e9, threatD = 1e9, fx = 0, fy = 0, hx = 0, hy = 0, hn = 0, kept = 0, calves = 0;
      const aX = A.x, aY = A.y, aSp = A.sp, aDead = A.dead, aEm = A.em, aM = A.m, mySp = aSp[i], herds = A.herd[i] > 0.2, seeks = hunter && hungry && !(ways && m > SATED * full && A.ep[i] < 0.3), rr = r * r * 1.000001; let mateDD = Infinity;
      const bx0 = Math.max(0, Math.floor((x0 - r) / B)), bx1 = Math.min(BW - 1, Math.floor((x0 + r) / B)), by0 = Math.max(0, Math.floor((y0 - r) / B)), by1 = Math.min(BH - 1, Math.floor((y0 + r) / B));
      for (let by = by0; by <= by1; by++) for (let bx = bx0; bx <= bx1; bx++) {
        const b = by * BW + bx;
        for (let k = start[b], z = start[b + 1]; k < z; k++) {
          const j = list[k];
          if (j === i || aDead[j]) continue;
          const kin = aSp[j] === mySp; let danger = false, food = false;
          if (kin) { if (!herds && !ready) continue; }
          else { danger = aEm[j] > 0.2 && m * team < 1.5 * aM[j] * (ways ? gang(j, true) : 1) && !(ways && A.nap[j]); food = seeks && aM[j] * (ways && A.pack[j] > 1 ? gang(j, false) : 1) < 1.5 * frame * (team > 1 && aM[j] > 10 * frame ? gang(i, true) : team); if (!danger && !food) continue; }
          const dx = aX[j] - x0, dy = aY[j] - y0;
          const dd = dx * dx + dy * dy;
          if (kin) {
            if (herds) { hx += dx; hy += dy; hn++; if (ways) { if (A.look[j]) kept = 1; if (A.lean[j] < 0.5 * A.adult[j]) calves++; } }
            if (!ready || dd > rr || dd > mateDD || A.lean[j] < MATURE * A.adult[j]) continue;        // the exact distance only for those that can matter
            const d = Math.hypot(dx, dy);
            if (d <= r && d < mateD && alike(i, j)) { mateD = d; mateDD = d * d * 1.000001; mate = j; }
          } else {
            if (dd > rr) continue;
            const d = Math.hypot(dx, dy); if (d > (ways ? r * A.seen[j] : r)) continue; if (w.sees && !w.sees(x0, y0, 0.23 * Math.cbrt(m), aX[j], aY[j], 0.23 * Math.cbrt(aM[j]))) continue;
            if (danger && d < r * A.wary[i] && d < threatD) { threatD = d; fx = -dx; fy = -dy; }
            if (food && !(ways && hides(j))) {
              const most = Math.min(room, aM[j] * E_WET * aEm[i]) / (1 + d); if (most <= best) continue;                     // even a sure catch would not be better
              const v = (1 - SHELL * A.armour[j]) * (ways ? hits(i, j) : catchChance(m, A.speed[i], aM[j], A.speed[j])) * Math.min(room, aM[j] * E_WET * aEm[i]) / (1 + d); if (v > best) { best = v; prey = j; tx = dx; ty = dy; }
            }
          }
        }
      }
      let still = 0, together = 0; if (ways && on.brain) { const h = Math.max(0, Math.min(1, (full - m) / (full - STARVE * A.lean[i]))), b = threatD < 1e9 ? 1 - threatD / (r * A.wary[i] + 1e-9) : 0, c = Math.min(1, (start[slot[i] + 1] - start[slot[i]]) / 15); if (threatD < 1e9 && think(i, 0, h, b, c) < -0.5) { threatD = 1e9; } still = think(i, 1, h, b, c); together = think(i, 2, h, b, c); }
      let onTrail = false, act = 0;         // what it did today, for the map: the numbers are in Eco.ACTS
      let reach = dayWalk(m, A.speed[i]) / WINDING, moved = 0.3 * reach;    // CHOSEN: even an animal that stays put walks a third of its day
      if (w.muddy && w.mud[cell0] > 0) reach *= 1 - w.mud[cell0] * Math.min(0.85, 0.35 + 0.12 * Math.log(1 + m / 5));       // mud holds the heavy ones back most. CHOSEN
      // DRIFTS. Snow that lies deeper than its legs are long holds it back, up to nine tenths. Published: walking in snow costs deer and elk more the deeper and denser it is (Parker, Robbins and Hanley 1984). CHOSEN: how much slower. A drift is taken as 3 mm deep for each mm of water, and those under 5 kg walk on top.
      if (ways && m > 5 && snow[cell0] > 60) { const sink = 3 * snow[cell0] / (90 * Math.cbrt(A.adult[i])); if (sink > 1) reach *= Math.max(0.1, 1 / (sink * sink)); }
      const lame = ways ? A.hurt[i] : 0; if (lame > 0) reach *= 1 - LAME * lame;
      if (threatD < 1e9) { const d = Math.hypot(fx, fy) || 1; tx = fx / d * reach; ty = fy / d * reach; go = 1; prey = -1; act = 4; }
      else if (hungry) {
        let here = Math.min(room, mealAt(i, cell0, bite)); if (still) here *= Math.exp(still);
        if (here > best) { best = here; prey = -1; tx = ty = 0; }
        if (here < rest * 1.5) for (let k = 0; k < 8; k++) for (let q = 1 + rnd() * 0.99; q <= r; q += r > 5 ? 2 : 1) {     // look along eight lines
          const lx = x0 + RAY[k][0] * q, ly = y0 + RAY[k][1] * q; if (lx < 0 || ly < 0 || lx >= W || ly >= H) break;
          const c = cellOf(lx, ly), v = Math.min(room, mealAt(i, c, bite)) / (1 + q);
          if (v > best) { best = v; prey = -1; tx = RAY[k][0] * q; ty = RAY[k][1] * q; }
        }
        const apart_ = ways && hunter && best <= 0.15 * rest && A.pack[i] < 4 && follow(i); if (!apart_ && (best > 0.15 * rest || (ways && prey >= 0 && best > 0.01 * rest))) go = tx || ty ? 1 : 0; else if (apart_ || (ways && hunter && on.scent && scent(i))) { go = 1; prey = -1; onTrail = true; tx = trail[0]; ty = trail[1]; reach *= 2; } else { go = 1; prey = -1; A.dir[i] += 0.5 * rnd.normal(); tx = Math.cos(A.dir[i]) * reach; ty = Math.sin(A.dir[i]) * reach; }
      }
      if (ready && mate < 0 && threatD === 1e9 && prey < 0) {        // head for a partner by scent or call: the nearest of up to 24 of its kind
        const lo = kinStart[A.sp[i]], count = kinStart[A.sp[i] + 1] - lo, tries = Math.min(24, count);
        let far = 1e9;
        for (let k = 0, at = (rnd() * count) | 0; k < tries; k++) {
          const j = kinList[lo + (at + k) % count];
          if (j === i || A.dead[j] || A.lean[j] < MATURE * A.adult[j]) continue;
          const dx = apart(x0, A.x[j], W), dy = apart(y0, A.y[j], H), d = Math.hypot(dx, dy);
          if (d < far && alike(i, j)) { far = d; tx = dx; ty = dy; go = 1; act = 6; }
        }
      }

      // A plant that lures: it draws those that are not fleeing, not on prey and not wary. CHOSEN
      if (w.calls.length && threatD === 1e9 && prey < 0) for (const c of w.calls) { const dx = c.x - x0, dy = c.y - y0, d = Math.hypot(dx, dy); if (d < c.R && d > 0.7 && rnd() < c.s * (1 - 0.9 * A.wary[i]) * (1 - d / c.R / 2)) { tx = dx; ty = dy; go = 1; act = 5; mate = -1; break; } }

      // A group of migrants on its way. It eats where the day ends.
      if (ways && A.goal[i] >= 0 && threatD === 1e9 && prey < 0 && mate < 0 && !(seeks && (best > 0.15 * rest || prey >= 0 || hunter && here_(i)))) { const z = A.goal[i], dx = (z % ZX + 0.5) * W / ZX - x0, dy = (((z / ZX) | 0) + 0.5) * H / ZY - y0; if (zoneOf(x0, y0) === z) A.goal[i] = -1; else { tx = dx; ty = dy; go = 1; act = 15; reach *= 1 + A.roam[i]; } }
      // Its brain may keep it with its kind even when it is hungry, or away from them.
      /* LOOKOUTS. In a herd of six or more plant eaters one grown, full animal looks out instead of eating. When it gets hungry another takes over. Published: in some mammals a few watch while the rest feed, and they take turns (sentinels). Plant-eating herds more often all look up now and then. CHOSEN: that herds here have a sentinel, all the numbers, and that an attack on a warned animal works 10% less often. */
      if (ways) { A.look[i] = herds && !hunter && adult && !ready && !kept && hn >= 5 && threatD === 1e9 && mate < 0 && lame === 0 && act !== 15 && act !== 11 && m > (A.look[i] ? 0.93 : 0.97) * full ? 1 : 0; A.alert[i] = kept || A.look[i]; if (A.look[i]) { go = tx = ty = 0; act = 20; } }
      if (!(ways && A.look[i]) && !(together < -0.5) && (!go || together > 0.5) && hn && threatD === 1e9 && prey < 0 && act !== 15 && !(hungry && best > 0 && !(together > 0.5))) {     // herding: a fed animal walks toward the middle of the kin it sees
        const d = Math.hypot(hx / hn, hy / hn); if (ways && herds && !hunter && calves && hn >= 4) {        // THE YOUNG IN THE MIDDLE. They walk to the middle of the herd, and the grown stand round them. Published: musk oxen do this when wolves come. CHOSEN: that every herding plant eater does it, and the distances
          const out = A.lean[i] < 0.5 * A.adult[i] ? 0 : 2; if (Math.abs(d - out) > 0.6) { const f = out ? (d - out) / Math.max(0.1, d) : 1; tx = d > 0.1 ? hx / hn * f : 1; ty = d > 0.1 ? hy / hn * f : 0; go = 1; act = 7; }
        } else if (d > 1.5) { tx = hx / hn * A.herd[i]; ty = hy / hn * A.herd[i]; go = 1; act = 7; }
      }

      /* BAD WEATHER. In a storm, hail, heavy rain, great cold or heat, an animal that is not thin stops what it is doing. If it can walk out of the weather today it does. Otherwise it goes under the nearest trees it can see and stays there, and small ones stay in their holes. CHOSEN: all of it */
      const woe = ways && w.rough.length && threatD === 1e9 && mom < 0 && m > 0.9 * A.lean[i] ? w.rough.find(e => !e.R || Math.hypot(x0 - e.x, y0 - e.y) < e.R + (e.go ? 6 : 0)) : null;
      const lying = !woe && lame > REST && threatD === 1e9 && mom < 0 && m > 0.85 * A.lean[i] && !(w.thirst && A.dry[i] > 0.05) && !(shoreD[cell0] && w.deepNow); if (lying) { tx = ty = go = 0; prey = mate = -1; act = 19; }
      if (woe) {
        const dx = x0 - woe.x, dy = y0 - woe.y, d = Math.hypot(dx, dy) || 1, out = woe.R ? woe.R + 7 - d : 1e9; tx = ty = go = 0; prey = mate = -1; act = 18;
        if (out < reach) { tx = dx / d * out; ty = dy / d * out; go = 1; }
        else if (m >= 10 && canopy[cell0] < COVER && !cave[cell0]) { let near = 1e9; for (let k = 0; k < 8; k++) for (let q = 1; q <= Math.min(r + 3, 14) && q < near; q++) { const lx = x0 + RAY[k][0] * q, ly = y0 + RAY[k][1] * q; if (lx < 0 || ly < 0 || lx >= W || ly >= H) break; if (canopy[cellOf(lx, ly)] >= COVER || cave[cellOf(lx, ly)]) { near = q; tx = RAY[k][0] * q; ty = RAY[k][1] * q; go = 1; } } }
      }

      // The young stay with their mother.
      if (mom >= 0 && threatD === 1e9) { const dx = A.x[mom] - x0, dy = A.y[mom] - y0, d = Math.hypot(dx, dy); if (d > 2 || prey >= 0) { tx = dx; ty = dy; go = d > 1 ? 1 : 0; prey = -1; act = 7; reach = Math.max(reach, d - 1); } }

      // A pack hunter that has lost the others goes to the nearest of its kind, as wolves find each other by howling. CHOSEN: within CALL squares
      if (ways && on.pack && A.pack[i] === 1 && m > 0.85 * full && threatD === 1e9 && prey < 0 && mate < 0 && mom < 0) { let far = CALL, to = -1; for (let k = kinStart[mySp], hi = kinStart[mySp + 1]; k < hi; k++) { const j = kinList[k]; if (j === i || A.dead[j] || A.pack[j] < 1) continue; const d = Math.hypot(A.x[j] - x0, A.y[j] - y0); if (d < far) { far = d; to = j; } } if (to >= 0 && far > 2) { tx = A.x[to] - x0; ty = A.y[to] - y0; go = 1; act = 7; reach = Math.max(reach, 2 * dayWalk(m, A.speed[i]) / WINDING); } }

      if (A.tame[i] && threatD === 1e9 && w.homes.has(A.tame[i])) {      // a tame animal goes back when it is more than 9 cells from its camp. CHOSEN
        const h = w.homes.get(A.tame[i]), dx = apart(x0, h.x, W), dy = apart(y0, h.y, H); if (dx * dx + dy * dy > 81) { tx = dx; ty = dy; go = 1; prey = -1; act = 10; }
      }

      // A thirsty one goes to the nearest water, unless something is after it.
      if (w.thirst && threatD === 1e9 && (A.dry[i] > 0.03 && A.dry[i] > 0.25 * (0.12 + 0.3 * A.save[i]) && !(onTrail && A.dry[i] < 0.35 * (0.12 + 0.3 * A.save[i])) || ways && hunter && farDrink(i, cell0, x0, y0, reach)) && !wetAt(cell0) && toWater[cell0] >= 0) { const q = (onTrail || act === 15) && ways ? waterAhead(i, cell0, x0, y0, tx, ty, onTrail ? reach : 2 * reach) : toWater[cell0], dx = q % W + 0.5 - x0, dy = ((q / W) | 0) + 0.5 - y0; if (Math.abs(dx) > 1 || Math.abs(dy) > 1) { tx = dx; ty = dy; go = 1; prey = -1; mate = -1; act = 11; reach *= 2; } }

      // Move.
      let near = true;
      if (go) {
        const d = Math.hypot(tx, ty); let f = d > reach ? reach / d : 1; near = d <= reach + 1; moved = Math.max(moved, d * f);
        if (w.deepNow) {        // water in the way: along the shore, by the smallest turn that is free
          let ok = dryWay(i, x0, y0, tx * f, ty * f); if (ok < 1) { near = false; const a = Math.atan2(ty, tx), L = d * f; let best = ok, turn = 0; for (const q of A.id[i] & 1 ? [0.6, -0.6, 1.2, -1.2, 1.8, -1.8] : [-0.6, 0.6, -1.2, 1.2, -1.8, 1.8]) { const v = dryWay(i, x0, y0, L * Math.cos(a + q), L * Math.sin(a + q)); if (v > best + 0.2) { best = v; turn = q; if (v === 1) break; } } f *= best; tx = d * Math.cos(a + turn); ty = d * Math.sin(a + turn); }
        }
        const nx = x0 + tx * f, ny = y0 + ty * f; A.x[i] = foldX(nx); A.y[i] = foldY(ny);
        if (threatD < 1e9 || d > 1) A.dir[i] = Math.atan2(ty, tx);
        if (nx < 0 || nx >= W) A.dir[i] = Math.PI - A.dir[i]; if (ny < 0 || ny >= H) A.dir[i] = -A.dir[i];
      }
      const cell = cellOf(A.x[i], A.y[i]);

      /* A day is long enough for more than one hunt. A hunter that is still hungry goes for the next prey that it can see from there, until it is full, has walked its day's walk, or has tried TRIES times. Each walk is paid for. CHOSEN: TRIES, and that it runs at prey it can see on a way CHASE times as long as when it searches. */
      function again(from) {
        let left = reach - moved;
        for (let k = from; k < TRIES && left > 0; k++) {
          const space = room - got; if (space < 0.1 * rest) break; const x1 = A.x[i], y1 = A.y[i]; let v1 = 0, p1 = -1, d1 = 0;
          for (let by = Math.max(0, Math.floor((y1 - r) / B)), b1 = Math.min(BH - 1, Math.floor((y1 + r) / B)); by <= b1; by++) for (let bx = Math.max(0, Math.floor((x1 - r) / B)), b2 = Math.min(BW - 1, Math.floor((x1 + r) / B)); bx <= b2; bx++) for (let q = start[by * BW + bx], z = start[by * BW + bx + 1]; q < z; q++) {
            const j = list[q]; if (j === i || A.dead[j] || A.sp[j] === mySp || hides(j)) continue; const D = Math.hypot(A.x[j] - x1, A.y[j] - y1); if (D > r * A.seen[j] || CHASE * D > left + 0.3) continue; const v = (1 - SHELL * A.armour[j]) * hits(i, j) * Math.min(space, A.m[j] * E_WET * A.em[i]) / (1 + D); if (v > v1) { v1 = v; p1 = j; d1 = D; }
          }
          if (p1 < 0 || v1 <= 0.02 * rest) break; if (w.deepNow && dryWay(i, x1, y1, A.x[p1] - x1, A.y[p1] - y1) < 1) break;
          const go = CHASE * Math.max(0.5, d1); left -= go; moved += go; A.x[i] = A.x[p1]; A.y[i] = A.y[p1];
          if (rnd() < (1 - SHELL * A.armour[p1]) * hits(i, p1) * guarded(p1)) { fray(i, p1, true); take(p1, cellOf(A.x[i], A.y[i])); } else fray(i, p1, false);
        }
      }
      function take(prey, cell) {
        const whole = A.m[prey], mates = A.pack[i] > 1 && whole > 0.3 * m ? callPack(i, whole) : [], kg = Math.min(whole / (1 + mates.length), Math.max(0, room - got) / (E_WET * A.em[i])) * DRY;
        flesh[cell] += DRY * whole; A.m[prey] = 0; kill(prey, 'eaten'); A.kills[i]++; act = 3; if (mates.length) feedPack(i, mates, whole / (1 + mates.length), cell);
        const q = Math.min(kg, flesh[cell]); flesh[cell] -= q; fresh[cell] = Math.min(flesh[cell], fresh[cell] + Math.max(0, DRY * whole - q)); got += q * E_DRY * A.em[i]; litter[cell] += q * (1 - A.em[i]);
      }

      // Eat. What is not taken up falls as dung.
      let got = 0;
      const eat = (pool, kg, e) => { if (kg <= 0 || e <= 0) return; pool[cell] -= kg; got += kg * E_DRY * e; litter[cell] += kg * (1 - e); };
      if (prey >= 0) act = 2; else if (!act && hungry && go) act = 5;
      if (prey >= 0 && near && !A.dead[prey]) {
        if (rnd() < (1 - SHELL * A.armour[prey]) * (ways ? hits(i, prey) * guarded(prey) : catchChance(m, A.speed[i], A.m[prey], A.speed[prey]))) {
          fray(i, prey, true); // One big meal may exceed the daily limit, which is an average over many days.
          const whole = A.m[prey], mates = ways && A.pack[i] > 1 && whole > 0.3 * m ? callPack(i, whole) : [], kg = Math.min(whole / (1 + mates.length), room / (E_WET * A.em[i])) * DRY;
          flesh[cell] += DRY * A.m[prey]; A.m[prey] = 0; kill(prey, 'eaten'); A.kills[i]++; act = 3; if (mates.length) feedPack(i, mates, whole / (1 + mates.length), cell);
          eat(flesh, Math.min(kg, flesh[cell]), A.em[i]); if (ways) fresh[cell] = Math.min(flesh[cell], fresh[cell] + Math.max(0, DRY * whole - kg));
        } else fray(i, prey, false);
      } else if (hungry && threatD === 1e9) {
        let left = Math.min(room, SCOPE * rest * (1 - 0.25 * A.save[i]));
        if (ways && A.em[i] > A.ed[i] && freshAt(cell) > 0) { const kg = Math.min(freshAt(cell), left / (E_DRY * A.em[i])); fresh[cell] -= kg; eat(flesh, kg, A.em[i]); left -= got; act = 8; }
        if (A.ed[i] > 0.05 && left > 0) { const had = got, kg = Math.min(flesh[cell], left / (E_DRY * A.ed[i])); eat(flesh, kg, A.ed[i]); left -= got - had; }
        if (A.ep[i] > 0.05 && left > 0 && w.sown) {
          got += cropSown(i, cell, bite, left); if (A.adult[i] > 300) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { left = Math.min(room, SCOPE * rest * (1 - 0.25 * A.save[i])) - got; if (left > 1e-9 && (dx || dy)) got += cropSown(i, cellOf(foldX(A.x[i] + dx), foldY(A.y[i] + dy)), bite, left); } if (got > 0) act = 1;
        } else if (A.ep[i] > 0.05 && left > 0) {
          const see = open(cell, i), g = Math.min(Math.max(0, grass[cell] - STUB) * Math.min(0.5, GRAZE * bite * A.eg[i]) * see, left / (E_DRY * A.ep[i])); if (g > 0) { eat(grass, g, A.ep[i]); bitten(i, w.sorts[0], g); } left -= g * E_DRY * A.ep[i]; if (g > 0) act = 1;
          if (left > 0) { const q = Math.min(Math.min(0.05, BROWSE * bite * A.es[i]) * shrub[cell] * see, left / (E_DRY * A.ep[i])); if (q > 0) { eat(shrub, q, A.ep[i]); bitten(i, w.sorts[1], q); } }
          if (tree[cell] > 0) { left = Math.min(room, SCOPE * rest * (1 - 0.25 * A.save[i])) - got; if (left > 0) { const q = Math.min(Math.min(0.15, TWIG * bite * A.es[i]) * A.reach[i] * tree[cell], left / (E_DRY * A.ep[i])); eat(tree, q, A.ep[i]); bitten(i, w.sorts[2], q); act = act || 1; } }
          /* One square cannot fill an animal of more than 300 kg, which only the lab can make. It also crops the 8 squares around it, by the same rule, until it is full. CHOSEN */
          if (A.adult[i] > 300) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            left = Math.min(room, SCOPE * rest * (1 - 0.25 * A.save[i])) - got; if (left <= 1e-9 || (!dx && !dy)) continue; const c = cellOf(foldX(A.x[i] + dx), foldY(A.y[i] + dy)), most = left / (E_DRY * A.ep[i]);
            const a = Math.min(Math.max(0, grass[c] - STUB) * Math.min(0.5, GRAZE * bite * A.eg[i]) * open(c, i), most), b = Math.min(Math.min(0.05, BROWSE * bite * A.es[i]) * shrub[c] * open(c, i), most - a), t = tree[c] > 0 ? Math.min(Math.min(0.15, TWIG * bite * A.es[i]) * A.reach[i] * tree[c], most - a - b) : 0;
            grass[c] -= a; shrub[c] -= b; tree[c] -= t; if (a > 0) bitten(i, w.sorts[0], a); if (b > 0) bitten(i, w.sorts[1], b); if (t > 0) bitten(i, w.sorts[2], t); got += (a + b + t) * E_DRY * A.ep[i]; litter[c] += (a + b + t) * (1 - A.ep[i]); if (a + b + t > 0) act = 1;
          }
        }
      }

      if (seeks && ways && threatD === 1e9 && mom < 0 && act !== 18 && act !== 19) again(prey >= 0 && !near ? TRIES : 1);
      if (w.thirst && mom >= 0 && A.dry[i] > 0 && Math.hypot(A.x[mom] - A.x[i], A.y[mom] - A.y[i]) < 3) { A.dry[mom] += A.dry[i] * m / A.m[mom]; A.dry[i] = 0; }      // milk gives the young the water they lack, and the mother pays with hers
      if (mom >= 0 && hungry && threatD === 1e9 && Math.hypot(A.x[mom] - A.x[i], A.y[mom] - A.y[i]) < 3) { const need = Math.min(room, SCOPE * rest) - got; if (need > 0) { const e = suckle(i, mom, need); if (e > 0) { got += e; act = 13; if (w.thirst) { A.dry[i] -= 0.17 * e / m; A.dry[mom] += 0.17 * e / A.m[mom]; } } } }
      if (got > 0 && act !== 3 && act !== 13 && act !== 15 && act !== 18 && act !== 19) act = act === 1 || A.ep[i] > A.ed[i] ? 1 : 8;

      // Pay. The matter that is burned goes back to the soil as nutrients.
      // CHOSEN: slowing down begins below 90% of full weight and is complete near starvation.
      const thin = A.save[i] > 0 ? Math.max(0, Math.min(1, (0.9 * full - A.m[i]) / Math.max(1e-9, 0.9 * full - STARVE * A.lean[i]))) : 0;
      const cost = rest * (1 - A.save[i] * thin) * (A.upkeep[i] * heatFactor(T, A.best[i], A.half[i], A.loss[i]) + sightShare(r)) * (1 + 0.2 * lame) + walkCost(m, moved * WINDING) + (w.climb ? w.climb(m, cell0, cell) : 0);
      A.got[i] += got; A.spent[i] += cost; A.m[i] += (got - cost) / E_WET; soil[cell] += cost / E_DRY;
      if (A.m[i] > A.lean[i] && A.lean[i] < A.adult[i])
        A.lean[i] += Math.min(A.m[i] - A.lean[i], GROW * A.growth[i] * Math.pow(A.lean[i], 0.75) * (1 - Math.pow(A.lean[i] / A.adult[i], 0.25)));

      // Breed.
      A.wait[i]--;
      if (ready && mate >= 0 && A.m[i] >= readyM && !(ways && hunter && A.ed[i] < A.em[i] && !roomFor(i))) {
        const baby = A.young[i] * A.adult[i], count = Math.min(12, Math.floor((A.m[i] - 0.95 * A.lean[i]) / baby));
        for (let k = 0; k < count; k++) {
          if (w.n >= (ways && hunter && A.ed[i] < A.em[i] ? ROOM : cap)) { w.blocked++; break; } if (ways && hunter && A.ed[i] < A.em[i]) { if (k && !roomFor(i)) break; }
          const c = born(A.x[i], A.y[i], A.sp[i], baby, Math.max(A.gen[i], A.gen[mate]) + 1);
          inherit(c, i, mate); express(c); if (ways) A.mom[c] = A.id[i]; if (w.deepNow && w.tooDeep(cell, baby)) { const to = w.ashore(A.x[c], A.y[c], baby); if (to) { A.x[c] = A.px[c] = to[0]; A.y[c] = A.py[c] = to[1]; } } A.tame[c] = A.tame[i]; if (w.onBirth) w.onBirth(c, i, mate); if (A.lean[c] > A.adult[c]) A.lean[c] = A.adult[c];
          A.m[i] -= baby; A.given[i] += baby * E_WET; A.kids[i]++; A.kids[mate]++; w.births++; s.born++;
          A.wait[i] = BROOD * A.gap[i] * Math.pow(A.adult[i], 0.25);
        }
      }

      if (ready && A.wait[i] > 0 && act !== 18 && act !== 19) act = 9;
      if (lying && act !== 11) act = 19; if (woe && act !== 11) act = 18;        // it may eat what grows where it waits
      A.act[i] = act;
      if (ways && A.look[i] && (act === 1 || act === 0)) A.act[i] = act = 20; const greens = act === 1 || (act !== 3 && act !== 8 && A.ep[i] > A.ed[i]), parched = w.thirst && sip(i, cell, T, Math.max(got, hungry ? 0 : rest) / (E_DRY * Math.max(0.2, greens ? A.ep[i] : A.ed[i])), greens);

      // Life tables: days lived and deaths, by age.
      const bin = Math.min(40, (A.age[i] / s.bin) | 0); s.seen[bin]++;
      A.age[i]++;
      if (lame > 0) { mend(i, act === 19); if (lame > 0.6 && rnd() < 0.025 * (lame - 0.6)) return kill(i, 'wounds'); }
      if (A.m[i] < STARVE * A.lean[i]) kill(i, 'hunger'); else if (parched) kill(i, 'thirst'); else if (A.age[i] > A.life[i]) kill(i, 'age');
    }

    // How likely an attack works, with packs on either side. Prey that matches the ground is missed more often. A good match of the coat also lets a hunter come closer unseen. CHOSEN: up to a quarter better
    // A thin hunter keeps its frame, so it counts with its lean weight. Otherwise hunger alone would make it a hunter of small prey only.
    const hits = (i, j) => { const f = Math.max(A.m[i], A.lean[i]), big = A.m[j] > 10 * f; return Math.min(0.95, (A.alert[j] ? 0.9 : 1) * A.seen[j] * catchPack(f, A.speed[i], A.m[j], A.speed[j], gang(i, big), A.nap[j] ? 1 : gang(j, false)) * (on.tone ? 1 + 0.25 * (1 - A.seen[i]) / (1 - SEEN) : 1) * (1 - 0.5 * A.hurt[i]) * (1 + 0.6 * A.hurt[j])); };
    const guarded = j => { const q = on.care ? momOf(j) : -1; return q >= 0 && Math.hypot(A.x[q] - A.x[j], A.y[q] - A.y[j]) < 4 ? 1 - GUARD * A.care[q] : 1; };
    // The hungry ones of the pack within CALLED squares come to the kill, and so do their young. Each walks there and gets an equal part, as far as it is hungry.
    function callPack(i, whole) { const out = [], lo = kinStart[A.sp[i]], hi = kinStart[A.sp[i] + 1], most = Math.min(14, Math.floor(whole / (0.04 * A.m[i]))); for (let k = lo; k < hi && out.length < most; k++) { const j = kinList[k]; if (j !== i && !A.dead[j] && !A.nap[j] && A.em[j] > 0.2 && Math.abs(A.x[j] - A.x[i]) < CALLED && Math.abs(A.y[j] - A.y[i]) < CALLED && A.m[j] < 0.95 * A.fat[j] * A.lean[j]) out.push(j); } return out; }
    function feedPack(i, mates, part, cell) {
      for (const j of mates) {
        const d = Math.hypot(A.x[j] - A.x[i], A.y[j] - A.y[i]), pay = walkCost(A.m[j], d * WINDING); A.spent[j] += pay; A.m[j] -= pay / E_WET; soil[cell] += pay / E_DRY; A.x[j] = foldX(A.x[i] + 1.5 * (rnd() - 0.5)); A.y[j] = foldY(A.y[i] + 1.5 * (rnd() - 0.5)); if (w.deepNow && w.tooDeep(cellOf(A.x[j], A.y[j]), A.lean[j])) { A.x[j] = A.x[i]; A.y[j] = A.y[i]; }
        const kg = Math.min(flesh[cell], DRY * Math.min(part, (A.fat[j] * A.lean[j] - A.m[j]) / A.em[j])); if (!(kg > 0)) continue; flesh[cell] -= kg; const e = kg * E_DRY * A.em[j]; litter[cell] += kg * (1 - A.em[j]); A.got[j] += e; A.m[j] += e / E_WET; A.act[j] = 14; if (w.thirst) A.dry[j] = Math.max(-0.08, A.dry[j] - kg / DRY * (1 - DRY) / A.m[j]);
      }
    }

    /* When a species splits. Two animals can only breed when their genes are close (KIN). Once a year each species is sorted into the two groups that differ most.
       If the middles of the groups are too far apart to breed, they are two species by the biological species concept (Mayr 1942). CHOSEN: at least 8 animals in each. */
    function split() {
      const S0 = w.species.length;
      for (let q = 0; q < S0; q++) {
        const s = w.species[q]; if (s.n < 16) continue; const who = []; for (let i = 0; i < w.n; i++) if (A.sp[i] === q && !A.dead[i]) who.push(i);
        const G = who.map(i => Array.from({ length: NG }, (_, k) => w.gene(i, k))), far = (a, b) => { let t = 0; for (let k = 0; k < NG; k++) if (k !== 7) t += (a[k] - b[k]) ** 2; return Math.sqrt(t / (NG - 1)); }, farthest = c => G.reduce((m, g) => far(g, c) > far(m, c) ? g : m, G[0]);
        let c1 = farthest(G[0]), c2 = farthest(c1), side = []; if (far(c1, c2) < KIN) continue;
        for (let t = 0; t < 6; t++) { side = G.map(g => far(g, c1) <= far(g, c2) ? 0 : 1); const mid = z => { const M = G.filter((_, k) => side[k] === z); return M.length ? Array.from({ length: NG }, (_, k) => M.reduce((a, g) => a + g[k], 0) / M.length) : G[0]; }; c1 = mid(0); c2 = mid(1); }
        const n2 = side.reduce((t, v) => t + v, 0); if (far(c1, c2) < KIN || n2 < 8 || who.length - n2 < 8) continue;
        const part = far(c1, s.genes) > far(c2, s.genes) ? 0 : 1, g = part ? c2 : c1;       // the group that is more like the founders keeps the name
        const t = { id: w.species.length, name: w.newName(g), genes: Float64Array.from(g), since: w.day, n: 0, peak: 0, gone: 0, born: 0, deaths: tally(), bin: s.bin, seen: new Float64Array(41), died: new Float64Array(41), parent: q, split: true };
        w.species.push(t); who.forEach((i, k) => { if (side[k] === part) { A.sp[i] = t.id; t.n++; s.n--; } }); t.peak = t.n; w.splits = (w.splits || 0) + 1; w.tell && w.tell(`${s.name} has split in two. ${t.name} is a new species.`, A.x[who[0]], A.y[who[0]]);
      }
    }
    /* Real animals from the list (animals.js) keep their name as long as they could still breed with the first ones. CHOSEN, after the biological species concept (Mayr 1942):
       once a year, if the middle of a group's genes has moved further than KIN from the genes it was released with, it gets a new name and those genes become its own. */
    w.rename = () => {
      if (w.neutral) return;
      for (const s of w.species) {
        if (!s.real || !s.n) continue; const g = w.genesOf(s.id); let t = 0; for (let k = 0; k < NG; k++) if (k !== 7) t += (g[k] - s.genes[k]) ** 2;
        if (Math.sqrt(t / (NG - 1)) < KIN) continue;
        const was = s.name; s.was = s.real; s.real = null; s.genes = Float64Array.from(g); s.name = w.newName(s.genes);
        w.tell && w.tell(`${was}: they have changed so much that they could no longer breed with the first ones. Now they are called ${s.name}.`, W / 2, H / 2);
      }
    };
    w.step = () => {
      w.day++;
      weather(); grow();
      if (w.ways) { w.sound(); w.rough = w.sky3.filter(e => e.wind >= 75 || e.hail >= 1 || e.rain >= 60 || e.kind === 'cold' || e.kind === 'blizzard' || e.kind === 'heat'); if (w.people && w.people.look) w.people.look(); }
      if (w.thirst) { raining = w.climate.rain > 0; w.dryDays = w.now.rain > 0 ? 0 : w.dryDays + 1; if (w.day % 3 === 0 || !w.springs.length && !w.dryDays) findWater(); }
      sortIntoBins(); sortByKind(); if (w.ways) prepare();
      const n = w.n, first = (rnd() * n) | 0;                 // nobody is always first to the food
      for (let k = 0; k < n; k++) { const i = (first + k) % n; if (!A.dead[i]) live(i); }
      for (const f of w.extras) f();             // disasters and people
      w.bury(); wander();
      if (w.day % YEAR === 0 && !w.neutral) { split(); w.rename(); }
      if (w.arrivals && !w.still && rnd() < 1 / (ARRIVE * YEAR) && w.n < 0.9 * cap) { const from = w.kin(w.species.filter(s => s.n)), g = from ? w.cousin(w.genesOf(from.id)) : w.randomGenes(), eats = w.ways && !w.neutral && uptake(g[3])[1] > 0.2 && uptake(g[3])[1] > uptake(g[3])[0], few = g[13] > 0.2 ? 4 : 2; if (!eats || landFeeds(GENES[0].to(g[0]), g[13], few)) { const n = eats ? few : w.groupSize(g), at = [rnd() * W, rnd() * H], s = w.release(g, n, ...(w.ashoreSpot ? w.ashoreSpot(...at) : at)); if (from) s.parent = from.id; } }      // a new kind of hunter comes in small numbers, and only if there is prey for it
    };
    function remove(i) {
        const s = w.species[A.sp[i]]; s.died[Math.min(40, (A.age[i] / s.bin) | 0)]++;
        flesh[cellOf(A.x[i], A.y[i])] += DRY * A.m[i];
        const z = --w.n;
        if (z !== i) { for (const key of scalars) A[key][i] = A[key][z]; A.genes.copyWithin(2 * NG * i, 2 * NG * z, 2 * NG * (z + 1)); if (w.ways) { A.more.copyWithin(2 * NX * i, 2 * NX * z, 2 * NX * (z + 1)); A.net.copyWithin(NET * i, NET * z, NET * (z + 1)); } }
        A.dead[z] = 0;
    }
    function recount() {
      for (const s of w.species) s.n = 0;
      for (let i = 0; i < w.n; i++) w.species[A.sp[i]].n++;
      for (const s of w.species) { if (s.n > s.peak) s.peak = s.n; if (!s.n && !s.gone) s.gone = w.day; }
    };
    w.near = (x, y, R, f) => { for (let i = 0; i < w.n; i++) if (!A.dead[i]) { const dx = apart(x, A.x[i], W), dy = apart(y, A.y[i], H); if (dx * dx + dy * dy <= R * R) f(i, Math.hypot(dx, dy)); } };
    w.cellsNear = (x, y, R, f) => { for (let a = -Math.ceil(R); a <= R; a++) for (let b = -Math.ceil(R); b <= R; b++) { const d = Math.hypot(a, b), X = x + b, Y = y + a; if (d <= R && X >= 0 && Y >= 0 && X < W && Y < H) f(cellOf(X, Y), d); } };
    w.apart = apart; w.bury = () => { for (let i = w.n - 1; i >= 0; i--) if (A.dead[i]) remove(i); recount(); };
    /* What you put on the map. It comes from outside, so w.added and w.waterIn record it, and what you clear is taken out again.
       After that it follows the same rules as everything else. CHOSEN: how much one touch puts down, and that a lake's level bed lies 8 m under the lowest ground there. dug remembers the depth, so that clearing can fill it up again. */
    /* KINDS OF LAND. Laying one changes the ground, the plants and the local climate once. After that nothing holds it in place: a forest that is grazed or dries out thins, and plants move in from the sides. e runs from 0 at the rim to 1.
       w.landAt names what a square is now, from what is there, not from what was painted. CHOSEN: all amounts and the lines between the names. */
    const lay = (i, kind, e, low) => {
      const keep = (pool, most) => { const d = pool[i] - most * AREA; if (d > 0) { pool[i] -= d; w.added -= d; } }, least = (pool, amount) => { const d = amount * AREA - pool[i]; if (d > 0) { pool[i] += d; w.added += d; } };
      cave[i] = 0; const old = lift[i], cold = kind === 'snowy' && warm[i] < 0; height[i] += w.dug[i] - (cold ? 0 : old); w.dug[i] = 0; if (!cold) { lift[i] = 0; warm[i] = 0; } ground_[i] = LOAM; w.landed = true; if (kind !== 'wetland' && water[i] > BUCKET) { w.waterOut += water[i] - BUCKET; water[i] = BUCKET; }        // dry land on top of water
      const rise = h0 => { const h = h0 > 0 ? h0 * LOW : h0; const d = Math.max(-height[i], h - lift[i]); if (h < 0 || d > 0) { lift[i] += d; height[i] += d; } };
      if (kind === 'forest') { least(tree, 0.45 + 0.45 * rnd()); keep(shrub, 0.15); least(soil, 0.25); }
      else if (kind === 'meadow') { keep(tree, 0); keep(shrub, 0.02); least(grass, 0.3); least(soil, 0.3); }
      else if (kind === 'shrubland') { keep(tree, 0); least(shrub, 0.45); keep(grass, 0.15); }
      else if (kind === 'desert') { ground_[i] = DESERT; warm[i] = DESERT_WARM; keep(tree, 0); keep(shrub, 0.05 * rnd()); keep(grass, 0.02); keep(litter, 0.02); keep(soil, 0.25); const d = Math.max(0, water[i] - 20); water[i] -= d; w.waterOut += d; }
      else if (kind === 'beach') { ground_[i] = SAND; keep(tree, 0); keep(shrub, 0.02); keep(grass, 0.03); keep(litter, 0.02); keep(soil, 0.15); }
      else if (kind === 'rocky') { ground_[i] = ROCK; keep(tree, 0.05); keep(shrub, 0.06); keep(grass, 0.05); keep(soil, 0.2); rise(0.12 * e * (0.7 + 0.3 * rnd())); }
      else if (kind === 'cave') { ground_[i] = ROCK; keep(tree, 0.05); keep(shrub, 0.04); keep(grass, 0.03); keep(soil, 0.2); rise(0.03 * e); if (e > 0.5) cave[i] = 1; }
      else if (kind === 'snowy') { ground_[i] = ROCK; keep(tree, 0); keep(shrub, 0.02); keep(grass, 0.03); keep(soil, 0.15); rise(0.25 * e); warm[i] = Math.min(warm[i], -TOP_COLD * Math.min(1, 1.6 * e)); const d = 120 - snow[i]; if (d > 0 && e > 0.3) { snow[i] += d; w.waterIn += d; } }
      else if (kind === 'wetland') { ground_[i] = BOG; keep(tree, 0.1); keep(shrub, 0.1); least(grass, 0.4); rise(Math.min(0, low - height[i])); const d = BUCKET + BOG_WET - water[i]; if (d > 0) { water[i] += d; w.waterIn += d; } }
    };
    w.lay = lay;
    w.landAt = i => {
      const A = AREA, g = ground_[i], wet = water[i] - BUCKET, near = j => w.dug[j] > 0.002 && water[j] > BUCKET + 60;
      if (cave[i]) return 'cave'; if (w.dug[i] > 0.002 && wet > 60) return g === SEA ? 'ocean' : 'lake'; if (g === BOG && wet > -40) return 'wetland'; if (warm[i] < -3 && (snow[i] > 5 || warm[i] < -7)) return 'snowy'; if (canopy[i] > 0.3) return 'forest'; if (wet > 60) return 'flooded';
      if (g === DESERT && canopy[i] < 0.3) return 'desert'; if (g === SAND) return 'beach'; if (g === ROCK) return 'rocky'; if (shrub[i] / A > 0.15) return 'shrubland'; return grass[i] / A > 0.05 ? 'meadow' : 'bare';
    };
    /* A map of many lands for a new world. Its own random numbers, so that a world without it is as before. The lowest ground gets lakes, beaches and wetland, the highest rocks and snow, and the rest forest, shrubs, desert or meadow in patches. CHOSEN: the shares. */
    w.mixLands = () => {
      const r = Random(o.seed * 7 + 5), patch = noise(W, H, r, 3, 3), order = Array.from(height.keys()).sort((p, q) => height[p] - height[q]), rank = new Float64Array(N); order.forEach((i, k) => { rank[i] = k / N; });
      const kind = new Array(N), spots = []; for (let i = 0; i < N; i++) kind[i] = patch[i] > 0.66 ? 'forest' : patch[i] < 0.13 ? 'desert' : patch[i] < 0.25 ? 'shrubland' : 'meadow';
      const put = (share, R, name, f) => { for (let k = 0; k < 400; k++) { const x = R + (W - 2 * R) * r(), y = R + (H - 2 * R) * r(); if (f(rank[cellOf(x, y)], patch[cellOf(x, y)]) && !(w.offshore && w.offshore(cellOf(x, y))) && !spots.some(s => Math.hypot(s[0] - x, s[1] - y) < s[2] + R + 3)) { spots.push([x, y, R, name]); return; } } };
      const s = Math.sqrt(N / 16000); put(0, 11 * s, 'snowy', q => q > 0.85); for (let k = 0; k < 3; k++) put(0, (7 + 3 * r()) * s, 'rocky', q => q > 0.65); put(0, 8 * s, 'lake', (q, p) => q < 0.4 && p > 0.2); put(0, 5 * s, 'lake', (q, p) => q < 0.5 && p > 0.2); for (let k = 0; k < 2; k++) put(0, 8 * s, 'wetland', (q, p) => q < 0.45 && p > 0.25);
      for (let i = 0; i < N; i++) lay(i, kind[i], 1, height[i]);
      for (const [x, y, R, name] of spots) {        // three circles that overlap, so that no lake or hill is round
        const parts = [[x, y, R * 0.8]]; for (let k = 0, a = 6.28 * r(); k < 2; k++, a += 1.6 + 2 * r()) parts.push([x + 0.6 * R * Math.cos(a), y + 0.6 * R * Math.sin(a), R * (0.45 + 0.25 * r())]);
        const all = (kind, grow, times) => { for (const [u, v, q] of parts) w.paint(kind, u, v, q * times + grow); };
        if (name === 'snowy') all('rocky', 1, 1.4); if (name === 'lake') all('beach', 2, 1); all(name, 0, 1);
      }
      heights();
    };
    w.paint = (kind, x, y, R) => {
      if (typeof kind === 'string' && kind.startsWith('plant:')) return w.plant(+kind.slice(6), x, y, R);
      if (kind === 'tree') w.landed = true; const salty = kind === 'ocean'; if (salty) { kind = 'lake'; w.landed = true; }
      if (kind in LANDS && kind !== 'lake') { let low = Infinity; w.cellsNear(x, y, R, i => { low = Math.min(low, height[i]); }); w.cellsNear(x, y, R, (i, d) => lay(i, kind, 1 - Math.pow(d / (R + 0.5), 2), low)); heights(); return; }
      let bed = Infinity, was = false; if (kind === 'lake') { w.cellsNear(x, y, R, i => { bed = Math.min(bed, height[i]); if (w.dug[i] > 0) was = true; }); if (!was) bed -= 0.008; }        // the bed is level, or the water would run out at the low end
      w.cellsNear(x, y, R, i => {
        const pour = to => { const d = Math.max(0, to - water[i]); water[i] += d; w.waterIn += d; }, plant = (pool, to, step) => { const d = Math.max(0, Math.min(step, to - pool[i])); pool[i] += d; w.added += d; };
        if (kind === 'water') pour(Math.min(Math.max(water[i], BUCKET + POND_MAX), water[i] + 150));
        else if (kind === 'lake') { const d = height[i] - bed; if (d > 0) { w.dug[i] += d; height[i] -= d; } if (w.landed) { ground_[i] = salty ? SEA : LOAM; cave[i] = 0; warm[i] = 0; const t = tree[i]; tree[i] = 0; w.added -= t; } pour(BUCKET + LAKE); }
        else if (kind === 'grass') plant(grass, 0.5 * AREA, 0.25 * AREA);
        else if (kind === 'shrub') plant(shrub, 0.8 * AREA, 0.4 * AREA);
        else if (kind === 'tree') { plant(tree, 0.9 * AREA, 0.45 * AREA); }
        else if (kind === 'clear') {
          if (w.landed) { w.added -= tree[i]; tree[i] = 0; ground_[i] = LOAM; cave[i] = 0; warm[i] = 0; height[i] -= lift[i]; lift[i] = 0; }
          w.added -= grass[i] + shrub[i]; grass[i] = shrub[i] = 0; const d = Math.max(0, water[i] - BUCKET); water[i] -= d; w.waterOut += d; height[i] += w.dug[i]; w.dug[i] = 0;
        }
      });
      heights();
    };
    // For the jump (jump.js). bare: weather, and plants if asked, with no animals but with kg of plants eaten evenly each day. settle: new animals from index i0 on, with their genes moved and any age.
    w.bare = (days, kg, plants) => {
      for (let d = 0; d < days; d++) {
        w.day++; weather(); if (!plants) continue; grow(); if (kg <= 0) continue;
        let g = 0; for (let i = 0; i < N; i++) g += Math.max(0, grass[i] - STUB); if (g <= 0) continue; const f = Math.min(0.05, kg / g);
        for (let i = 0; i < N; i++) if (grass[i] > STUB) { const v = f * (grass[i] - STUB); grass[i] -= v; soil[i] += 0.5 * v; litter[i] += 0.5 * v; }
      }
    };
    w.settle = (i0, shift) => {
      for (let i = i0; i < w.n; i++) {
        for (let g = 0; g < 2 * NG; g++) { const v = A.genes[2 * NG * i + g]; A.genes[2 * NG * i + g] = reflect(v + shift[g >> 1], v, g >> 1); }
        if (w.ways && shift.length > NG) for (let g = 0; g < 2 * NX; g++) A.more[2 * NX * i + g] = Math.max(0, Math.min(1, A.more[2 * NX * i + g] + shift[NG + (g >> 1)]));
        const part = A.lean[i] / A.adult[i]; express(i); A.lean[i] = part * A.adult[i]; A.m[i] = A.lean[i] * (1 + 0.8 * (A.fat[i] - 1)); A.age[i] = 0.75 * A.life[i] * rnd(); A.got[i] = A.m[i] * E_WET;
      }
    };
    // Back to the founders of a species: every living one gets their genes at once. Made up. Their bodies change with it, and w.added records that matter.
    w.devolve = id => { const s = w.species[id]; let n = 0; for (let i = 0; i < w.n; i++) if (A.sp[i] === id && !A.dead[i]) { const was = A.adult[i]; for (let g = 0; g < 2 * NG; g++) A.genes[2 * NG * i + g] = s.genes[g >> 1]; if (w.ways) { for (let g = 0; g < 2 * NX; g++) A.more[2 * NX * i + g] = s.genes[NG + (g >> 1)]; A.net.fill(0, NET * i, NET * (i + 1)); } const lean = A.lean[i], m = A.m[i]; express(i); const f = A.adult[i] / was; A.lean[i] = lean * f; A.m[i] = m * f; A.got[i] += (A.m[i] - m) * E_WET; w.added += DRY * (A.m[i] - m); n++; } return n; };
    w.start = kinds => { if (o.lands) { w.mixLands(); if (w.plantMix) w.plantMix(); } for (let k = 0; k < kinds; k++) { const g = w.randomGenes(), [x, y] = o.lands ? goodSpot(g) : [rnd() * W, rnd() * H]; w.release(g, w.groupSize(g), x, y); } };
    // With many kinds of land, a first group settles at the best of 12 places for its food and its warmth. CHOSEN. Later newcomers land anywhere, as before.
    const goodSpot = g => {
      let top = -Infinity, best; const leaf = g[15], reach = Math.min(1, Math.pow(GENES[0].to(g[0]) / REACH_ALL, 0.6)), likes = GENES[4].to(g[4]), half = GENES[9].to(g[9]);
      for (let k = 0; k < 12; k++) { const x = rnd() * W, y = rnd() * H; let v = 0, n = 0; w.cellsNear(x, y, 5, i => { n++; if (water[i] < BUCKET + 60) v += Math.max(0, grass[i] - STUB) * (1 - 0.7 * leaf) + leaf * (0.3 * shrub[i] + reach * tree[i]); }); v = v / n / AREA - 0.02 * Math.max(0, Math.abs(w.tempAt(cellOf(x, y)) - likes) - half); if (v > top) { top = v; best = [x, y]; } }
      return best;
    };
    weather(); w.waterIn = w.waterOut = 0;

    /* Everything that changes, so that another thread can carry on from the same day. The land's shape and cloud pattern come from the seed.
       The result holds the world's own arrays: send it with postMessage, which copies it, or copy it with structuredClone. */
    const plain = (from, skip = []) => Object.fromEntries(Object.entries(from).filter(([k, v]) => typeof v !== 'function' && !skip.includes(k)));
    const put = (to, from) => { for (const k in from) if (ArrayBuffer.isView(from[k]) && to[k] && to[k].length === from[k].length) to[k].set(from[k]); else to[k] = from[k]; };
    w.save = () => ({ w: plain(w, ['a', 'opt', 'extras', 'people']), a: w.a, people: w.people ? plain(w.people) : null, ids: w.people ? w.people.ids() : null, rnd: rnd.state(), sky: skyX, nextId });
    w.load = s => { put(w, s.w); put(A, s.a); if (s.people && w.people) { put(w.people, s.people); w.people.ids(s.ids); } rnd.state(s.rnd); skyX = s.sky; nextId = s.nextId; heights(); };
    return w;
  }

  // Survival to each age from a species' life table: multiply together the shares that get through each age class.
  function survival(s) {
    const out = [1]; let l = 1;
    for (let b = 0; b < 40; b++) { if (s.seen[b] < 1) break; l *= Math.exp(-s.died[b] / s.seen[b] * s.bin); out.push(l); }
    return out;
  }

  // The daily budget of a grown animal with these genes at temperature T, for the lab.
  function budget(genes, T) {
    const t = GENES.map((G, k) => G.to(genes[k])), m = t[0], base = resting(m), rest = base * (upkeep(t[8], t[9], t[14]) * coat(genes[16]) + (genes.length > NG ? extra(genes[NG + 3], genes[NG + 4]) : 0)), e = uptake(genes[3]), speed = t[1] * slowed(t[14]);
    const cold = rest * (heatFactor(T, t[4], t[9], t[16]) - 1), see = base * sightShare(t[2]), walk = walkCost(m, dayWalk(m, speed)), total = rest + cold + see + walk;
    return { rest, cold, see, walk, total, uptake: e, plants: total / (E_DRY * e[0]), meat: total / (E_WET * e[1]), dead: total / (E_WET * e[2]), life: longest(m) * t[8] / YEAR, baby: t[5] * m, brood: BROOD * t[10] * Math.pow(m, 0.25), day: dayWalk(m, speed) / 1000,
      litter: Math.max(1, Math.min(12, Math.floor(0.3 / t[5]))), limit: SCOPE * base * (1 - 0.25 * t[17]) };
  }

  /* The climate that suits a species best, on its own and without seasons.
     Warmth: the warm side of its comfortable range, where its body spends nothing on heat or cold and most grass grows. Never under 5 °C, or nothing would grow.
     Rain: what grew the most grazed grass at that warmth in this model, worked out by the harvest test in test.js. Not a measurement. */
  const BEST_RAIN = [[5, 1.8], [10, 2.2], [15, 2.2], [20, 2.6], [25, 2.6], [30, 3]];
  function bestClimate(genes) {
    const best = GENES[4].to(genes[4]), half = GENES[9].to(genes[9]), temp = Math.round(Math.max(5, Math.min(30, best + half - 2)));
    let k = 1; while (k < BEST_RAIN.length - 1 && temp > BEST_RAIN[k][0]) k++;
    const [a, p] = BEST_RAIN[k - 1], [b, q] = BEST_RAIN[k];
    return { temp, swing: 0, rain: Math.round((p + (q - p) * (temp - a) / (b - a)) * 10) / 10, cloud: 0.3, low: best - half, high: best + half };
  }
  // What it takes to keep a species going at temperature T. Everything follows from the rules above.
  function needs(genes, T) {
    const b = budget(genes, T), m = GENES[0].to(genes[0]);
    return Object.assign(b, { fast: (GENES[11].to(genes[11]) - STARVE) * m * E_WET / b.total, prey: m > 21.5 ? m : 0.45 * m });
  }

  function describe(genes) {
    const m = GENES[0].to(genes[0]), d = genes[3], sp = genes[1];
    const eats = d < 0.17 ? 'plant eater' : d < 0.35 ? 'eats plants and some meat' : d < 0.65 ? 'hunter' : d < 0.83 ? 'hunter and scavenger' : 'scavenger';
    return `${m < 10 ? m.toFixed(1) : Math.round(m)} kg, ${sp < 0.33 ? 'slow' : sp > 0.67 ? 'fast' : 'medium pace'}, ${eats}`;
  }
  /* A nickname from what the genes do, such as "Moseying pig" or "Lone donkey". These animals are invented: a "pig" here is only a big plant eater.
     The animal word is picked by food and size, the word before it by the genes that are furthest from the middle. The marker gene decides between words that fit equally well.
     No two species in a world share a name. Words that a living species has are left for last, so that names look different. */
  const BEASTS = [
    [['bunny', 'hamster', 'gopher', 'beaver', 'guinea pig', 'marmot', 'squirrel', 'wombat'], ['goat', 'sheep', 'deer', 'llama', 'kangaroo', 'capybara', 'donkey', 'antelope'], ['pig', 'cow', 'moose', 'horse', 'buffalo', 'camel', 'yak', 'hippo', 'rhino', 'elk']],
    [['raccoon', 'hedgehog', 'possum', 'chipmunk', 'mouse', 'skunk'], ['boar', 'monkey', 'badger', 'baboon', 'sloth', 'anteater'], ['bear', 'hog', 'panda', 'gorilla', 'warthog', 'tusker']],
    [['fox', 'weasel', 'ferret', 'wildcat', 'mongoose', 'stoat'], ['wolf', 'lynx', 'dingo', 'cheetah', 'bobcat', 'coyote'], ['tiger', 'lion', 'jaguar', 'panther', 'leopard', 'puma']],
    [['jackal', 'mink', 'polecat', 'marten'], ['hyena', 'wolverine', 'wild dog', 'devil'], ['sabertooth', 'grizzly', 'dire wolf', 'fang beast']],
    [['rat', 'shrew', 'mole', 'bone mouse'], ['ghoul dog', 'bone badger', 'grave hog', 'crypt cat'], ['bone bear', 'ghoul ox', 'grave beast', 'crypt lion']]
  ];
  // [gene, words for a low value, words for a high one]. The body size has no word, because the animal word shows it already.
  const WORDS = [[1, ['Dawdling', 'Moseying', 'Snoozy', 'Tea-break', 'Pottering', 'Sunday'], ['Skittering', 'Whizzing', 'Bolting', 'Windborne', 'Runaway', 'Quicksilver']], [2, ['Lost', 'Bumbling', 'Squinting', 'Foggy', 'Whiskery'], ['Moonwatch', 'Stargazing', 'Lantern-eyed', 'Watchtower', 'Beady']],
    [4, ['Icicle', 'Frostbitten', 'Snowdrift', 'Midwinter', 'Mitten', 'Aurora'], ['Ember', 'Saffron', 'Sunbaked', 'Cinnamon', 'Mirage', 'Noonday']], [5, ['Rowdy', 'Nursery', 'Confetti', 'Bustling'], ['Doting', 'Heirloom', 'Cradle', 'Careful']],
    [6, ['Reckless', 'Daydreaming', 'Swaggering', 'Unbothered', 'Cheeky'], ['Suspicious', 'Tiptoe', 'Whispering', 'Twitchy', 'Shy']], [8, ['Mayfly', 'Fleeting', 'Candle', 'Firework'], ['Mossy', 'Old-timer', 'Weathered', 'Timeless', 'Fossil']],
    [9, ['Homesick', 'Dainty', 'Hothouse', 'Grumbling'], ['Vagabond', 'Easygoing', 'Weatherproof', 'Wayfaring']], [10, ['Restless', 'Springtime', 'Impatient'], ['Unhurried', 'Brooding', 'Pondering', 'Leap-year']],
    [11, ['Lanky', 'Hollow', 'Wispy', 'Twiggy'], ['Dumpling', 'Buttery', 'Pudding', 'Well-fed', 'Wobbling']], [12, ['Slow-blooming', 'Dawdle-grown', 'Late-spring'], ['Mushroom', 'Bramble', 'Overnight', 'Weedy']],
    [13, ['Lone', 'Hermit', 'Solitary', 'Drifting', 'Wandering', 'Exiled'], ['Gossiping', 'Choir', 'Parade', 'Huddling', 'Marching']], [14, ['Velvet', 'Marshmallow', 'Paper', 'Tender'], ['Thimble', 'Cobblestone', 'Barnacled', 'Copperplate', 'Knobbly']],
    [15, ['Meadow', 'Clover', 'Prairie'], ['Hedgerow', 'Thicket', 'Orchard']], [16, ['Bare-kneed', 'Polished', 'Shorn', 'Pebble'], ['Scruffy', 'Tousled', 'Thistledown', 'Tangled', 'Mophead']], [17, ['Spendthrift', 'Gluttonous'], ['Hoarding', 'Rationing', 'Penny-wise', 'Drowsing']]];
  function nameSpecies(genes, all = [], living = []) {
    const g = genes, d = g[3], size = g[0] < 0.33 ? 0 : g[0] < 0.67 ? 1 : 2, pick = Math.floor(g[7] * 997), turn = l => l.map((_, k) => l[(k + pick) % l.length]), used = new Set(all), busy = living.map(t => t.toLowerCase());
    const beasts = turn(BEASTS[d < 0.17 ? 0 : d < 0.35 ? 1 : d < 0.65 ? 2 : d < 0.83 ? 3 : 4][size]);
    const words = WORDS.filter(([k]) => k !== 15 || d < 0.35).map(([k, low, high]) => [Math.abs(g[k] - 0.5), turn(g[k] < 0.5 ? low : high)]).sort((a, b) => b[0] - a[0]);
    const freeB = b => !busy.some(t => t.endsWith(' ' + b)), freeW = v => !busy.some(t => t.startsWith(v.toLowerCase() + ' ')), top = words.slice(0, 3).filter(v => v[0] > 0.6 * words[0][0]), list5 = [...turn(top), ...words.slice(top.length, 6)];
    for (const strict of [2, 1, 0]) for (const [, list] of list5) for (const v of list) for (const b of beasts) if ((strict < 1 || freeB(b)) && (strict < 2 || freeW(v)) && !used.has(v + ' ' + b)) return v + ' ' + b;
    for (let k = 2; ; k++) { const t = words[0][1][0] + ' ' + beasts[0] + ' ' + k; if (!used.has(t)) return t; }
  }

  const ACTS = ['resting', 'eating plants', 'hunting', 'caught prey', 'running away', 'looking for food', 'looking for a mate', 'joining its herd', 'eating the dead', 'having young', 'staying with people', 'going to drink', 'drinking', 'drinking milk', 'sharing a kill', 'migrating', 'asleep for the winter', 'swimming ashore', 'sheltering from the weather', 'resting a wound', 'keeping a lookout'];

  root.Eco = { World, LANDS, ACTS, ARRIVE, BUCKET, POND_MAX, SNOW_DIG, STARVE, PLAIN, resting, longest, broodOf, KIN, SKY, STUB, AREA, GENES, NG, WAYS, NX, NT, NET, WAY0, NURSE, Random, survival, budget, bestClimate, needs, describe, nameSpecies, heatFactor, walkCost, uptake, evaporation, clearSun, cloudDim, catchChance, YEAR, BUCKET, SNOW_FULL, E_WET, E_DRY, DRY, CELL, MATURE };
  if (typeof module !== 'undefined') module.exports = root.Eco;
})(typeof window === 'undefined' ? globalThis : window);
