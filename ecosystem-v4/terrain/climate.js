/* climate.js: what the air is like at a place, whether the ground is frozen, and which plants can live there. No page code, no libraries.

     const cl = new Climate({ latitude: 47, warmer: 0, seaside: 0.7, rain: 2, rainSeason: 0.4 });
     cl.at(500, 2.0, 1)    // height m, rain m a year, soil m -> { temp, coldest, warmest, gdd5, pet, aet, alpha, npp, biome, cover, snow, thaw, frozen, ... }
     cl.table()            // the same for every height and rain, looked up fast by the land engine

   FROM LAWS: the Sun's height and daylight through the year; water adds up in the soil through the year (steps of 5 days); energy needed to evaporate water
     and the heat that the surface has to spare; heat needed to thaw ice (Stefan).
   FITS: temperature by latitude; loss of heat to the sky; snow and melt per warm day; plant growth from warmth and rain (Miami model);
     which plants stand what cold, warmth and drought (BIOME charts); thaw and frost under snow and moss (n-factors).
   CHOSEN: how strong the seasons are for a given distance from the sea; how much water a meter of soil holds.
   Left out: slopes that face the Sun, fog, fire, grazing, soil chemistry, plants competing for light.   UNITS: m, degrees C, m of water a year. */
(function (root) {
'use strict';
const RAD = Math.PI / 180, DAY = 86400;
const C = {
  mean: 14.97, tilt: -28,          // sea-level temperature = mean + tilt * P2(sin latitude): two-term fit to the yearly means round the Earth (North 1975; from memory, not read)
  lapse: 0.0065, scatter: 5,       // cooling with height, C/m; day to day scatter, C (as in mountain.js)
  solar: 1360, albedo: 0.17, clear: 0.25, sunny: 0.5, sky: 107, skyMin: 0.2,   // radiation: the numbers of BIOME4's code (Kaplan 1999, subroutine ppeett, read)
  hold: 0.15,                      // water that plants can draw from a meter of soil, m (choice inside the usual 0.1 to 0.2)
  deep: 1,                         // roots reach this deep, m (choice)
  supply: 0.001 / 1 * 24,          // most water that wet soil gives plants, m a day (1 mm an hour: BIOME; from memory)
  snowMelt: 0.003,                 // m of water per degree-day, as in mountain.js
  // frozen ground
  kThaw: 1.1, kFrost: 1.9,         // heat conduction of thawed and frozen wet soil, W/m/K (choice, usual values for wet silt)
  water: 0.35, latent: 3.34e8,     // share of water in the soil; heat to melt a cubic meter of ice, J/m3
  nThaw: 0.8, nBare: 0.9           // share of the air's warmth and frost that reaches the ground (n-factors; choices inside the published spread). Snow lowers the second: see frost()
};
// Plant types and what they stand. tc: coldest month, C. gdd: warmth over 5 C, degree-days. dry: AET over what the energy could evaporate. tw: warmest month at least
// Temperatures and dryness: BIOME (Prentice et al. 1992). The original was not open: rows with a star were checked in a paper that quotes it (Szelepcsenyi et al. 2022), the others are from memory
const PLANTS = [
  { id: 'tropical evergreen trees', tc: [15.5, 99], gdd: 0, dry: 0.8, rank: 1 },             // *
  { id: 'tropical trees that drop leaves', tc: [15.5, 99], gdd: 0, dry: 0.45, wet: 0.95, rank: 1 },   // *
  { id: 'warm evergreen trees', tc: [5, 15.5], gdd: 0, dry: 0.65, rank: 2 },                 // *
  { id: 'summer-green trees', tc: [-15, 15.5], gdd: 1200, dry: 0.65, rank: 3 },
  { id: 'cool conifers', tc: [-19, 5], gdd: 900, dry: 0.65, rank: 3 },                       // *
  { id: 'northern conifers', tc: [-35, -2], gdd: 350, dry: 0.75, rank: 3 },                  // *
  { id: 'northern summer-green trees', tc: [-99, 5], gdd: 350, dry: 0.65, rank: 3 },
  { id: 'dry-leaved shrubs', tc: [5, 99], gdd: 0, dry: 0.28, rank: 4 },
  { id: 'warm grass', tc: [-99, 99], gdd: 0, tw: 22, dry: 0.18, rank: 5 },
  { id: 'cool grass', tc: [-99, 99], gdd: 500, dry: 0.33, rank: 6 },
  { id: 'cold grass and shrubs', tc: [-99, 99], gdd: 0, gdd0: 100, dry: 0.33, rank: 6 },
  { id: 'hot desert shrubs', tc: [-99, 99], gdd: 0, tw: 22, dry: 0.02, rank: 7 },
  { id: 'cold desert shrubs', tc: [-99, 99], gdd: 0, gdd0: 100, dry: 0.02, rank: 8 }
];
const BIOMES = ['bare rock, sand or ice', 'tropical rainforest', 'tropical seasonal forest', 'savanna', 'warm evergreen forest', 'temperate leafy forest', 'mixed forest', 'temperate rainforest', 'cool conifer forest', 'taiga', 'cold leafy forest (larch, birch)', 'dry woodland and scrub', 'warm grassland', 'cool grassland', 'tundra', 'hot desert scrub', 'cold desert scrub', 'mangrove or marsh'];
const FOREST = new Set([1, 2, 4, 5, 6, 7, 8, 9, 10]);

class Climate {
  constructor(o) { this.c = Object.assign({}, C, o && o.constants); this.set(Object.assign({ latitude: 45, warmer: 0, seaside: 0.5, rain: 1, rainSeason: 0 }, o)); }
  // latitude: degrees, south negative. warmer: C added everywhere. seaside: 1 on a coast, 0 far inland. rain: m a year. rainSeason: 1 all in summer, -1 all in winter, 0 even
  set(p) { for (const k of ['latitude', 'warmer', 'seaside', 'rain', 'rainSeason']) if (p[k] !== undefined) this[k] = p[k]; const x = Math.sin(this.latitude * RAD);
    this.sea = this.c.mean + this.c.tilt * (3 * x * x - 1) / 2 + this.warmer; this.swing = 1 + Math.abs(this.latitude) * (0.12 + 0.35 * (1 - this.seaside)); this.made = null; return this; }   // sea: yearly mean at sea level. swing: half of warmest minus coldest month (choice: about 7 C on a coast at 50 degrees, 24 C deep inland)
  // Net heat of a day, J/m2, and what the air of temperature t would do with it: equilibrium evaporation, m of water a day
  energy(day, t, sun) { const c = this.c, lat = Math.abs(this.latitude) * RAD, dec = -23.4 * RAD * Math.cos(2 * Math.PI * (day + 10) / 365), rs = c.solar * (1 + 2 * 0.01675 * Math.cos(2 * Math.PI * day / 365)) * (c.clear + c.sunny * sun) * (1 - c.albedo), rl = (c.skyMin + (1 - c.skyMin) * sun) * (c.sky - t), v = rs * Math.cos(lat) * Math.cos(dec), u = rs * Math.sin(lat) * Math.sin(dec) - rl, h = u >= v ? Math.PI : u <= -v ? 0 : Math.acos(-u / v);
    const heat = 2 * (u * h + v * Math.sin(h)) * DAY / (2 * Math.PI), sat = 2.5e6 * Math.exp(17.27 * t / (237.3 + t)) / (237.3 + t) ** 2, psy = 66, L = (2.501 - 0.00236 * t) * 1e6; return Math.max(0, heat) * sat / (sat + psy) / L / 1000; }
  /* One place through the year. h: height, m. rain: m a year. soil: m of loose ground that roots can use */
  at(h, rain, soil, again) { const c = this.c, temp = this.sea - c.lapse * h, A = this.swing, wetDays = Math.min(0.95, 0.12 + 0.35 * Math.min(1.6, rain)), sun = 1 - 0.75 * wetDays;   // clouds from rain: a choice, so that wet places are dull
    const o = { temp, coldest: temp - A, warmest: temp + A, gdd5: 0, gdd0: 0, thawing: 0, freezing: 0, pet: 0, aet: 0, snow: 0, snowDays: 0, rain }; let pack = 0, ice = 0;
    const step = 5, days = 365 / step, T = [], shareSnow = []; for (let k = 0; k < days; k++) { const d = (k + 0.5) * step; const t = temp - A * Math.cos(2 * Math.PI * (d - 14) / 365); T.push(t); let s = 0, q = 0, w = 0, m = 0; for (let e = -2; e <= 2; e += 0.5) { const p = Math.exp(-e * e / 2), x = t + e * c.scatter; w += p; s += p * Math.min(1, Math.max(0, 1 - x / 2)); q += p * Math.max(0, x); m += p * Math.max(0, -x); } shareSnow.push([s / w, q / w, m / w]); o.gdd5 += step * Math.max(0, t - 5); o.gdd0 += step * Math.max(0, t); o.thawing += step * q / w; o.freezing += step * m / w; }
    let room = c.hold * Math.min(c.deep, Math.max(0.02, soil)), w = room; const season = d => Math.max(0, 1 + 1.6 * this.rainSeason * -Math.cos(2 * Math.PI * (d - 14) / 365)); let sum = 0; for (let k = 0; k < days; k++) sum += season((k + 0.5) * step);
    const E = T.map((t, k) => step * this.energy((k + 0.5) * step, t, sun));
    for (let turn = 0; turn < 3; turn++) { o.pet = o.aet = o.run = 0; o.snow = 0; o.snowDays = 0; const w0 = w + pack; let inn = 0, lost = 0;
      for (let k = 0; k < days; k++) { const p = rain * season((k + 0.5) * step) / sum, [s, q] = shareSnow[k]; pack += p * s; inn += p; const melt = Math.min(pack, step * q * c.snowMelt); pack -= melt; w += p * (1 - s) + melt; const e = E[k], a = pack > 0.01 ? 0 : Math.min(w, e, step * c.supply * Math.min(1, w / room)); w -= a; o.pet += e; o.aet += a; if (w > room) { o.run += w - room; w = room; } if (pack > o.snow) o.snow = pack; if (pack > 0.005) o.snowDays += step; if (pack > 3) { lost += pack - 3; pack = 3; } }
      o.gap = inn - o.aet - o.run - (w + pack - w0) - lost; }
    o.glacier = o.snowDays >= 365; const f = this.frost(o.thawing, o.freezing, o.snowDays > 0 ? o.snow * 3.3 : 0); o.frozen = f.frozen; o.thaw = f.thaw; o.top = f.top;
    if (f.frozen === 2 && f.thaw < soil && !again) return this.at(h, rain, Math.max(0.05, f.thaw), true);    // roots and water stay above the frozen ground
    o.alpha = o.pet > 1e-6 ? Math.min(1, o.aet / o.pet) : 1; o.dry = o.pet > 1e-6 ? rain / o.pet : 9;          // dry: rain over what could evaporate, the aridity index
    o.npp = Math.min(3 / (1 + Math.exp(1.315 - 0.119 * temp)), 3 * (1 - Math.exp(-0.000664 * rain * 1000)));   // Miami model (Lieth 1975; from memory), kg of dry matter per m2 a year
    this.live(o); return o; }
  /* Frozen ground. Air's warmth and frost over the year, passed to the ground by n-factors. Temperature at the top of the frozen ground: TTOP (Smith and Riseborough 1996).
     Depth of summer thaw: Stefan's law, heat in = heat to melt the ice above. frozen: 0 none, 1 in places (top within 2 C of thawing), 2 throughout */
  frost(thawing, freezing, snow) { const c = this.c, nf = c.nBare * Math.exp(-snow / 0.6) + 0.25 * (1 - Math.exp(-snow / 0.6)), it = c.nThaw * thawing, is = nf * freezing, top = (c.kThaw / c.kFrost * it - is) / 365;    // how snow keeps frost out: a curve through 0.9 bare and about 0.4 under half a meter to a meter (choice)
    return { top, frozen: top > 0 ? 0 : top > -2 ? 1 : 2, thaw: top > 0 ? 99 : Math.sqrt(2 * c.kThaw * it * DAY / (c.latent * c.water)) }; }
  // Which plants can live here, and the biome they make. The names follow BIOME's rule: of the types that can live here, the one with the lowest rank rules
  live(o) { const ok = PLANTS.filter(p => o.coldest >= p.tc[0] && o.coldest <= p.tc[1] && o.gdd5 >= p.gdd && (!p.tw || o.warmest >= p.tw) && (!p.gdd0 || o.gdd0 >= p.gdd0) && o.alpha >= p.dry && (!p.wet || o.alpha <= p.wet)); let b = 0, best = 99; for (const p of ok) best = Math.min(best, p.rank); const has = s => ok.some(p => p.id === s && p.rank === best);
    if (o.glacier) b = 0; else if (best === 1) b = has('tropical evergreen trees') ? 1 : o.alpha > 0.6 ? 2 : 3; else if (best === 2) b = 4;
    else if (best === 3) { const leaf = has('summer-green trees'), con = has('cool conifers'), north = has('northern conifers'); b = con && !north && o.rain > 1.4 && o.coldest > -3 && o.warmest < 19 ? 7 : leaf && con ? (o.coldest > -2 ? 5 : 6) : leaf ? 5 : con && !north ? 8 : north ? (con ? 8 : 9) : 10; }
    else if (best === 4) b = 11; else if (best === 5) b = 12; else if (best === 6) b = o.gdd5 >= 500 ? 13 : 14; else if (best === 7) b = 15; else if (best === 8) b = o.gdd5 < 500 && o.alpha > 0.33 ? 14 : 16;
    o.plants = ok.map(p => p.id); o.biome = b; o.forest = FOREST.has(b);
    const grow = o.npp / 3, wet = Math.min(1, o.alpha / 0.65); o.cover = b === 0 ? 0 : Math.min(1, FOREST.has(b) ? 0.75 + 0.25 * grow : b === 3 || b === 11 ? 0.35 + 0.5 * wet : b === 15 || b === 16 ? Math.min(0.3, o.alpha * 1.2) : 0.95 * wet * Math.min(1, o.gdd0 / 700));   // share of the ground under leaves: chosen, to follow water and warmth
    return o; }
  /* Everything above for a grid of temperatures (by height) and rain, three soil depths. look(h, rain, soil) gives whole numbers for biome and smooth ones for the rest */
  table() { if (this.made) return this.made; const nT = 40, nR = 28, H0 = -200, dH = 200, soils = [0.05, 0.4, 1.2], keys = ['alpha', 'npp', 'cover', 'pet', 'snow', 'thaw', 'top', 'dry'], T = { nT, nR, H0, dH, biome: new Uint8Array(nT * nR * 3), frozen: new Uint8Array(nT * nR * 3) }; for (const k of keys) T[k] = new Float32Array(nT * nR * 3);
    const rainOf = r => 0.01 * Math.pow(10, r / (nR - 1) * 3); for (let s = 0; s < 3; s++) for (let t = 0; t < nT; t++) for (let r = 0; r < nR; r++) { const a = this.at(H0 + t * dH, rainOf(r), soils[s]), i = (s * nT + t) * nR + r; for (const k of keys) T[k][i] = Math.min(99, a[k]); T.biome[i] = a.biome; T.frozen[i] = a.frozen; }
    T.index = (h, rain, soil) => { const s = soil < 0.15 ? 0 : soil < 0.7 ? 1 : 2, t = Math.max(0, Math.min(nT - 1, Math.round((h - H0) / dH))), r = Math.max(0, Math.min(nR - 1, Math.round(Math.log10(Math.max(0.01, rain) / 0.01) / 3 * (nR - 1)))); return (s * nT + t) * nR + r; };
    T.smooth = (k, h, rain, soil) => { const s = soil < 0.15 ? 0 : soil < 0.7 ? 1 : 2, a = T[k], u = Math.max(0, Math.min(nT - 1.001, (h - H0) / dH)), v = Math.max(0, Math.min(nR - 1.001, Math.log10(Math.max(0.01, rain) / 0.01) / 3 * (nR - 1))), i = u | 0, j = v | 0, p = u - i, q = v - j, o = (s * nT + i) * nR + j; return (a[o] * (1 - q) + a[o + 1] * q) * (1 - p) + (a[o + nR] * (1 - q) + a[o + nR + 1] * q) * p; };
    return this.made = T; }
}
/* The climate part of the World Terrestrial Ecosystems map (Sayre et al. 2020): six bands of warmth, three of moisture */
Climate.region = function (o) { const t = o.temp, w = t > 24 ? 'Tropical' : t > 18 ? 'Subtropical' : t > 10 ? 'Warm temperate' : t > 0 ? 'Cool temperate' : o.warmest >= 10 ? 'Boreal' : 'Polar'; return w + ' ' + (o.dry > 0.65 ? 'moist' : o.dry > 0.05 ? 'dry' : 'desert'); };
Object.assign(Climate, { C, PLANTS, BIOMES, FOREST });
if (typeof module !== 'undefined' && module.exports) module.exports = Climate; else root.Climate = Climate;
})(typeof self !== 'undefined' ? self : this);
