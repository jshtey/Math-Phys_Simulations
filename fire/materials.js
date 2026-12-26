/* materials.js: the numbers for wood, bark, brush, liquids and extinguishers, each with its source. Global FireMaterials; Node: require.
   how: 'read' the source itself was read; 'seen' the number was seen in search results quoting the source, because the site was closed to the build session;
        'choice' picked for the sim, not measured. If a number was not found, the material was left out or the gap is named in missing.
   Units: SI. Heating values are for oven-dry fuel, higher heating value (hhv), unless named net. */
(function (root) {
'use strict';
const src = {
  briggs: ['Briggs, Forest Products Measurements and Conversion Factors, ch. 9', 'seen'],
  handbook: ['USDA Wood Handbook, ch. 4 and 5', 'seen'],
  chart: ['Wood weight chart built on Wood Handbook figures', 'seen'],
  brown: ['Brown 1970, Forest Science 16(1), 1', 'seen'],
  rothermel: ['Rothermel fire model inputs, USDA Forest Service (8000 Btu/lb)', 'seen'],
  oak: ['Bhattacharjee, Valdivia & Urban 2026, arXiv 2611.38470', 'read'],
  diblasi: ['Di Blasi & Branca 2001, one-step kinetics of wood', 'seen'],
  babrauskas: ['Babrauskas pool-fire table, in the PE Fire Protection Reference Handbook', 'seen'],
  toolbox: ['Engineering Toolbox, heats of evaporation', 'seen'],
  wiki: ['Wikipedia, page of the substance', 'read'],
  tewarson: ['Tewarson, SFPE Handbook table, in Quintiere, Fundamentals of Fire Phenomena', 'seen'],
  birch: ['Chemical Engineering Transactions 39 (2014), 255', 'seen'],
  chamise: ['Cohen 1986 and USDA INT-RP-243', 'seen'],
  canola: ['Buda-Ortins, Auto-Ignition of Cooking Oils, Univ. of Maryland; Wikipedia', 'seen'],
  firelog: ['Wikipedia, Firelog (Duraflame Easy Time, 14,420 Btu/lb)', 'read'],
  uc: ['UC Cooperative Extension: wood-wax fire logs are about 50% wax', 'seen'],
  paraffin: ['Wikipedia, Paraffin wax: 42 MJ/kg net, 900 kg/m3, C31H64', 'read'],
  choice: ['Chosen for this sim', 'choice']
};
/* solids. G: oven-dry mass over volume at 12% moisture (kg/L); hhv MJ/kg; green: moisture when freshly cut, % of dry mass (heartwood) */
const soft = [52.9, 6.3, 39.7], hard = [50.8, 6.4, 41.8], barkA = [53.1, 5.9, 37.9];
const solids = {
  fir: { name: 'Douglas-fir', G: 0.48, hhv: 20.7, green: 37, atoms: soft, from: { G: 'chart', hhv: 'briggs', green: 'handbook', atoms: 'briggs' } },
  cedar: { name: 'Western redcedar', G: 0.32, hhv: 22.56, green: 58, atoms: soft, from: { G: 'chart', hhv: 'briggs', green: 'handbook', atoms: 'briggs' } },
  birch: { name: 'Paper birch', G: 0.55, hhv: null, green: 89, atoms: hard, from: { G: 'handbook', green: 'handbook', atoms: 'briggs' } },
  oak: { name: 'White oak', G: 0.68, hhv: 18.84, green: 64, atoms: hard, from: { G: 'chart', hhv: 'briggs', green: 'handbook', atoms: 'briggs' } },
  birchbark: { name: 'Birch bark', G: 0.681, hhv: 26.4, green: 72, atoms: barkA, from: { G: 'birch', hhv: 'birch', green: 'handbook', atoms: 'briggs' } },
  pinebark: { name: 'Ponderosa bark', G: 0.378, hhv: 22.33, green: 72, atoms: barkA, from: { G: 'handbook', hhv: 'briggs', green: 'choice', atoms: 'briggs' } },
  grass: { name: 'Dry grass', G: 0.34, hhv: 18.61, green: 150, sav: 14400, atoms: hard, from: { G: 'brown', sav: 'brown', hhv: 'rothermel', green: 'choice', atoms: 'choice' } },
  needles: { name: 'Pine needles', G: 0.51, hhv: 18.61, green: 130, sav: 5760, atoms: soft, from: { G: 'brown', sav: 'brown', hhv: 'rothermel', green: 'choice', atoms: 'choice' } },
  brush: { name: 'Chamise brush', G: 0.5126, hhv: 20.7, green: 60, sav: 6560, atoms: soft, from: { G: 'rothermel', sav: 'chamise', hhv: 'chamise', green: 'chamise', atoms: 'choice' } }
};
/* store-bought log: half wax, half sawdust, so half the char of wood */
solids.firelog = { name: 'Store-bought fire log', G: 0.95, hhv: 33.5, green: 10, char: 0.095, atoms: [68, 10.6, 19.9], from: { hhv: 'firelog', atoms: 'uc', G: 'choice' }, note: 'Wax and sawdust. Density chosen. Real wax melts and soaks through the log; here it turns to gas along with the wood.' };
solids.birch.hhv = 18.84; solids.birch.from.hhv = 'briggs'; solids.birch.note = 'No heating value found for paper birch wood; white oak\u2019s is used for it.';
solids.birchbark.note = '749 kg/m3 at 10% moisture, turned into dry mass.';
/* liquids. Tb boiling point K, L heat of vaporization J/kg, net heat J/kg, M g/mol, flash and auto K, minf and kb: Babrauskas pool numbers, soot and rad: shares of fuel mass and of heat */
const liquids = {
  canola: { name: 'Cooking oil', rho: 915, cp: 1913, k: 0.184, Tb: null, L: 0.4e6, heat: 39.2e6, M: 282.5, atoms: [0.7645, 0.1212, 0.1133], flash: 600, auto: 629, soot: 0.037, rad: 0.35, minf: 0.0462, kb: null, lfl: 0.01, color: [0.75, 0.55, 0.1],
    note: 'Oil breaks up instead of boiling. Its vapor is drawn as oleic acid, on a vapor curve through the measured flash point (where vapor just reaches the lean limit, taken as 1%). Heat of vaporization 0.4 MJ/kg is what one cooking-oil fire model used; other papers use up to 0.97. Soot: heptane\u2019s value, none found for oil.' },
  gasoline: { name: 'Gasoline', rho: 740, cp: 2400, k: 0.14, Tb: 371, L: 0.33e6, heat: 43.7e6, M: 100.2, atoms: [0.839, 0.161, 0], flash: 230, auto: 537, soot: 0.037, rad: 0.33, minf: 0.055, kb: 2.1, color: [0.8, 0.7, 0.3], note: 'A blend boils over a range; heptane\u2019s boiling point and formula stand in for it.' },
  kerosene: { name: 'Kerosene', rho: 820, cp: 2010, k: 0.14, Tb: 485, L: 0.251e6, heat: 43.2e6, M: 170.3, atoms: [0.846, 0.154, 0], flash: 324, auto: 493, soot: 0.037, rad: 0.35, minf: 0.039, kb: 3.5, color: [0.75, 0.75, 0.85], note: 'Boiling point: the middle of the 150 to 275 \u00b0C range. Formula of dodecane. Soot: heptane\u2019s value.' },
  heptane: { name: 'Heptane', rho: 675, cp: 2242, k: 0.14, Tb: 371.5, L: 0.318e6, heat: 44.6e6, M: 100.2, atoms: [0.839, 0.161, 0], flash: 269, auto: 488, soot: 0.037, rad: 0.33, minf: 0.101, kb: 1.1, color: [0.8, 0.85, 0.9] },
  ethanol: { name: 'Alcohol', rho: 789, cp: 2440, k: 0.17, Tb: 351.4, L: 0.838e6, heat: 26.8e6, M: 46.07, atoms: [0.5214, 0.1313, 0.3473], flash: 287, auto: 638, soot: 0.008, rad: 0.25, minf: 0.015, kb: null, color: [0.8, 0.9, 1], note: 'Burns nearly without soot, so its flame is pale and blue.' }
};
/* wood as a material, the same for every species */
const wood = {
  A: Math.exp(22.2), E: 141.2e3, heat: 533e3, char: 0.19, cpA: 103.1, cpB: 3.867, kA: 0.01864, kB: 0.1941, kC: 0.004064, eps: 0.9,
  charK: 0.065, charCp: 1219, charHeat: 32.8e6, oxA: 9.79e13, oxE: 192.4e3, M: 30, rad: 0.35, soot: 0.015, Tign: 600, Tcrit: 1700,
  from: { 'pyrolysis rate A, E': 'diblasi', 'heat to break wood down 0.533 MJ/kg': 'oak', 'char left, 19% of dry mass': 'oak', 'heat capacity, conductivity of wood': 'handbook', 'char conductivity, heat capacity, burning rate': 'oak', 'soot 0.015 (red oak)': 'tewarson', 'molar mass of wood gas 30 g/mol': 'choice' }
};
/* extinguishers: rates in kg/s are the measured charge over the measured discharge time */
const agents = {
  water: { name: 'Water', rate: 0.175, max: 0.6, d: 1.0e-3, speed: 7, from: 'Buckeye 2.5 gal water can: 54 s', how: 'seen' },
  co2: { name: 'CO\u2082', rate: 0.252, max: 0.45, T: 195, speed: 9, from: 'Amerex 5 lb and 10 lb CO2: 9 and 11 s', how: 'seen' },
  powder: { name: 'Dry powder', rate: 0.162, max: 0.3, speed: 9, from: 'Amerex 5 lb ABC: 14 s', how: 'seen' },
  foam: { name: 'Foam', rate: 0.1, max: 0.3, d: 4e-3, speed: 5, from: 'Chosen; NFPA 11 asks for 4.1 L of solution per m2 and minute on fuel oil', how: 'choice' },
  sand: { name: 'Sand', rate: 0.5, max: 2, d: 5e-4, speed: 3, from: 'Chosen: a shovel every few seconds', how: 'choice' }
};
const missing = ['char yield, one species at a time (19% of white oak is used for all)', 'bark density for Douglas-fir and oak (left out)', 'heat of vaporization measured for burning cooking oil', 'oil thrown up per kg of water', 'sparks per kg of campfire wood', 'heat output of a match (a candle\u2019s 77 W is used)', 'temperature and mass of glowing char cloth and of a bow drill ember (estimated)', 'mass of metal scraped off a fire steel (30 mg a strike, estimated)', 'heat a lightning strike leaves in wood (10 kJ, estimated)', 'air speed from bellows and from waving a hand fan (estimated)', 'density of store-bought fire logs (chosen)', 'soot from gasoline, kerosene and cooking oil', 'heat capacity of kerosene and heat conductivity of the liquid fuels (usual textbook values, not checked against a source)', 'moisture of bark and live grass (chosen)'];
const R = 8.314462;
// everything the solid model needs for one material, with fuel gas made from what is left when char is taken out: atoms and energy balance by construction
function solid(key) { const m = solids[key], s = m.atoms[0] + m.atoms[1] + m.atoms[2], a = m.atoms.map(x => x / s), y = m.char ?? wood.char, net = m.hhv * 1e6 - 2.442e6 * 8.936 * a[1];
  return { key, ...m, char: y, rho: m.G * 1000, net, gas: [(a[0] - y) / (1 - y), a[1] / (1 - y), a[2] / (1 - y)], gasHeat: (net - y * wood.charHeat) / (1 - y) }; }
function liquid(key) { const l = { key, ...liquids[key] }; if (!l.Tb) l.Tb = 1 / (1 / l.flash + R * Math.log(l.lfl) / (l.L * l.M / 1000)); return l; }   // Clausius-Clapeyron from the flash point up to one atmosphere
/* a made-up fuel. o: name, base (a key of solids), G density kg/L, r radius m, wax: mass share of candle wax mixed in, char: share of the dry mass left as char. The heat and the atoms follow from the mix, so nothing burns hotter than its atoms allow */
const WAX = { hhv: 45.2, atoms: [0.852, 0.148, 0] };
function mix(o) { const b = solids[o.base], s = b.atoms[0] + b.atoms[1] + b.atoms[2], x = o.wax; return { name: o.name, base: o.base, G: o.G, r: o.r, wax: x, moisture: o.moisture, made: true, green: b.green, char: o.char, hhv: +(b.hhv * (1 - x) + WAX.hhv * x).toFixed(1), sav: o.r < 0.0015 ? 2 / o.r : undefined, atoms: b.atoms.map((a, i) => a / s * (1 - x) + WAX.atoms[i] * x), from: {} }; }
const vapor = (l, T) => Math.min(0.999999, Math.exp(-l.L * l.M / 1000 / R * (1 / T - 1 / l.Tb)));     // share of the vapor in the air touching the liquid, by volume
const api = { src, solids, liquids, wood, agents, missing, mix, solid, liquid, vapor, Tcrit: 1905, powderK: 2.57 };
if (typeof module === 'object' && module.exports) module.exports = api; else root.FireMaterials = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
