/* fart.js: the space of all possible farts, and how much of one you would smell.

   MEASURED   Sulfur gases of flatus after pinto beans and lactulose, 16 people: hydrogen sulfide 1.06, methanethiol 0.21, dimethyl sulfide 0.08 micromol/l, and odor went with hydrogen sulfide
              (Suarez, Springfield & Levitt 1998, Gut 43, 100). Volumes, 10 people on their usual diet plus 200 g of baked beans: 476 to 1491 ml a day, median 705; hydrogen 361 ml/day, carbon dioxide
              68 ml/day (25 to 116), methane in 3 of 10 people at 3, 26 and 120 ml/day; 34 ml/h awake, 16 ml/h asleep; a fiber-free diet cut the day's volume to 214 ml and nearly ended the hydrogen
              (Tomlin, Lowis & Read 1991, Gut 32, 665). About 10 passages a day, up to 20 (Furne & Levitt 1996), 17 to 375 ml each as reviewed later. Smell thresholds by the triangle odor bag method:
              hydrogen sulfide 0.41 ppb, dimethyl sulfide 3.0 ppb (Nagata 2003); a panel of about 96 judgements each gives 0.42, 0.021 and 1.8 ppb with a spread of 0.44, 0.51 and 0.28 in log10
              (Wu et al. 2018, Sensors 18, 788). Identical twins share methane-making gut microbes more often than fraternal twins (Hansen et al. 2011, Environ. Microbiol. 13, 1656).
   CHOICES    Everything about how one person's farts differ from another's: the shape of the spread, how diet moves it, and that the gene-like part is one number per person. No study gives a
              gene-to-fart rule, and diet and gut microbes matter at least as much. The twin paper supports only the methane part, and even there it says more often, not always.
   WHAT %     "How much will you smell it" here is: of a hundred people with a nose like most people's, how many would notice the air as smelling of anything at all. It is worked out from each gas's
              own threshold spread (log-normal, Wu et al. 2018) and then combined, taking the gases as adding up (one gas at half its threshold plus another at half reaches the threshold together).
   LEFT OUT   Short-chain fatty acids, indole, skatole and ammonia, which are in flatus and smell; how unpleasant it is, as apart from noticing it; getting used to a smell; a nose made dull by heat. */
(function (root) {
'use strict';
const { exp, log, log10, sqrt, min, max, abs, PI } = Math, LN10 = Math.LN10;
/* Each gas: molar mass kg/mol, threshold in ppb (triangle odor bag), spread of log10 threshold, how much of a person's own level it makes */
const GAS = {
  h2s:  { name: 'hydrogen sulfide', smell: 'rotten egg',   M: .03408, thr: .42,  sd: .44, umol: 1.06, spread: 1.0 },
  ch4s: { name: 'methanethiol',     smell: 'rotten cabbage', M: .04811, thr: .021, sd: .51, umol: .21, spread: 1.1 },
  dms:  { name: 'dimethyl sulfide', smell: 'sweet, canned corn', M: .06213, thr: 1.8, sd: .28, umol: .08, spread: 1.2 }
};
const BULK = { n2: .02801, co2: .04401, h2: .002016, ch4: .01604, o2: .032 };
const DIET = {                                                            // CHOICES, with the direction each one takes from the papers above
  usual:   { name: 'usual food',             vol: 1,   h2: 1,   ch4: 1, sulfur: 1 },
  beans:   { name: 'beans and lentils',      vol: 2.1, h2: 2.4, ch4: 1.2, sulfur: 1.5 },
  fibrefree: { name: 'liquid, no fiber',     vol: .3,  h2: .05, ch4: .5, sulfur: .7 },   // Tomlin: 705 -> 214 ml a day, hydrogen nearly gone
  brassica: { name: 'cabbage, eggs, garlic', vol: 1.2, h2: 1.1, ch4: 1, sulfur: 2.6 },
  meat:    { name: 'meat heavy',             vol: .8,  h2: .7,  ch4: .9, sulfur: 2.0 }
};
const gauss = r => { let s = 0; for (let i = 0; i < 12; i++) s += r(); return s - 6; };

/* A person's own corner of the space. 'genes' is one number from 0 to 1: CHOICE. Twins share it; the rest is diet and chance */
function person(r, o = {}) {
  const genes = o.genes ?? r(), g = n => exp(.45 * gauss(r));
  return { genes, methane: (o.methane ?? (genes > .62 ? 1 : 0)) ? 1 : 0,        // about 1 person in 3 makes methane (3 of 10 in Tomlin); here it is the gene-like number
    size: exp(.35 * gauss(r)), sulfur: exp(.5 * gauss(r)) * (.6 + .8 * genes), rate: exp(.3 * gauss(r)), diet: o.diet || 'usual' }; }
function twin(p, r, same) { const q = person(r, { genes: same ? p.genes : min(1, max(0, p.genes + .3 * gauss(r))), diet: p.diet, methane: same ? p.methane : (r() < .33 ? 1 : 0) }); return q; }

/* One fart from that person. Volume in ml at body temperature; the gases as shares by volume; the sulfur gases in micromol per liter */
function draw(p, r, o = {}) {
  const d = DIET[p.diet] || DIET.usual, vol = min(900, max(5, 60 * p.size * d.vol * exp(.75 * gauss(r)))) * (o.volume ? o.volume / 60 : 1);
  let h2 = max(0, (.18 * d.h2 * p.size) * exp(.5 * gauss(r))), ch4 = p.methane ? max(0, .07 * d.ch4 * exp(.5 * gauss(r))) : 0, co2 = max(.01, .09 * exp(.4 * gauss(r)));
  const s = h2 + ch4 + co2; if (s > .92) { const k = .92 / s; h2 *= k; ch4 *= k; co2 *= k; }
  const n2 = 1 - h2 - ch4 - co2, umol = {}; for (const k in GAS) umol[k] = max(0, GAS[k].umol * p.sulfur * d.sulfur * exp(GAS[k].spread * .8 * gauss(r)));
  return make({ vol, h2, ch4, co2, n2, umol, loud: min(1, max(0, .5 + .3 * gauss(r))), T: 37 }); }

function make(f) {
  const mol = f.vol * 1e-6 / (8.314462 * (273.15 + f.T) / 101325);       // mol of gas, ideal gas law (m3 / molar volume)
  let M = f.n2 * BULK.n2 + f.co2 * BULK.co2 + f.h2 * BULK.h2 + f.ch4 * BULK.ch4;
  const sm = {}; for (const k in GAS) sm[k] = f.umol[k] * 1e-6 * (f.vol / 1000);     // mol of each sulfur gas (micromol per liter, times liters)
  return Object.assign({}, f, { mol, M, sulfurMol: sm, mass: mol * M + Object.keys(GAS).reduce((s, k) => s + sm[k] * GAS[k].M, 0) }); }

/* Smelled by how many out of a hundred. share: how much of the fart's own gas is in the air you breathe (mol of fart gas per mol of air there, so 1 is the fart undiluted) */
function noticed(f, share) {
  if (!(share > 0)) return 0;
  let z = 0, parts = [];                                                  // each gas's level as a multiple of the usual person's threshold
  for (const k in GAS) { const g = GAS[k], ppb = f.sulfurMol[k] / f.mol * 1e9 * share; parts.push({ gas: k, ppb, over: ppb / g.thr }); }
  const tot = parts.reduce((s, p) => s + p.over, 0);                      // gases add up (CHOICE, usual in odor work)
  if (!(tot > 0)) return 0;
  // One person notices if their own threshold is under the level. Thresholds are log-normal; several gases at once are combined by weighting each gas's spread by its share of the total
  let sd = 0; for (const p of parts) sd += p.over / tot * GAS[p.gas].sd;
  const x = log10(tot) / sd;                                              // how many spreads above the usual person's threshold
  return 100 * .5 * (1 + erf(x / sqrt(2)));
}
function erf(x) { const s = x < 0 ? -1 : 1; x = abs(x); const t = 1 / (1 + .3275911 * x);
  return s * (1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - .284496736) * t + .254829592) * t * exp(-x * x)); }
const strength = (f, share) => { let tot = 0; for (const k in GAS) tot += f.sulfurMol[k] / f.mol * 1e9 * share / GAS[k].thr; return tot; };

const API = { GAS, BULK, DIET, person, twin, draw, make, noticed, strength, erf, gauss };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Farts = API;
})(typeof self !== 'undefined' ? self : this);
