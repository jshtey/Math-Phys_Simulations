/* Water light V1: sunlight in sea water, wavelength by wavelength. No drawing in here.
     page: <script src="lib/light-engine.js"></script><script src="water-light.js"></script>, then WaterLight
     Node: const WaterLight = require('./water-light.js')
   SI units; spectra are arrays of 16 values at WaterLight.NODES (nm); light is a ratio to sunlight above the air, as in LightEngine (solver 75).

   LAWS        Snell's law and Fresnel's equations at the surface; exponential loss along a path (Beer-Lambert); Duntley's contrast law for what you see through water;
               the n-squared law for brightness across the surface.
   MEASURED    absorption by pure water: Pope and Fry 1997. Index of water: Daimon and Masumura 2007, in LightEngine. Scattering by pure sea water: Morel 1974, a power-law fit.
   FITS        what tiny plants (chlorophyll) add: Morel and Maritorena 2001. Loss of daylight with depth, Kd: Gordon 1989. Brightness of the water itself: Gordon et al. 1988.
   SIMPLIFIED  no color change by fluorescence or Raman scattering; daylight fades as one exponential; particles scatter by a Henyey-Greenstein curve; light sent back up by the bottom does not light the water.
   MADE UP     only the "clarity" scale past pure water: it multiplies both losses by a number under 1. No real water can do that.  */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(require('./lib/light-engine.js')); else root.WaterLight = make(root.LightEngine); })(typeof self !== 'undefined' ? self : this, function (LE) {
'use strict';
const { sin, cos, sqrt, exp, log10, abs, max, min, PI, pow } = Math, { N, NODES } = LE;
// Pure water, absorption in 1/m, every 2.5 nm from 380 nm: Pope and Fry 1997, table 3
const PF = [.01137,.01044,.00941,.00917,.00851,.00829,.00813,.00775,.00663,.00579,.0053,.00503,.00473,.00452,.00444,.00442,.00454,.00474,.00478,.00482,.00495,.00504,.0053,.0058,.00635,.00696,.00751,.0083,.00922,.00969,.00962,.00957,.00979,.01005,.01011,.0102,.0106,.0109,.0114,.0121,.0127,.0131,.0136,.0144,.015,.0162,.0173,.0191,.0204,.0228,.0256,.028,.0325,.0372,.0396,.0399,.0409,.0416,.0417,.0428,.0434,.0447,.0452,.0466,.0474,.0489,.0511,.0537,.0565,.0593,.0596,.0606,.0619,.064,.0642,.0672,.0695,.0733,.0772,.0836,.0896,.0989,.11,.122,.1351,.1516,.1672,.1925,.2224,.247,.2577,.2629,.2644,.2665,.2678,.2707,.2755,.281,.2834,.2904,.2916,.2995,.3012,.3077,.3108,.322,.325,.335,.34,.358,.371,.393,.41,.424,.429,.436,.439,.448,.448,.461,.465,.478,.486,.502,.516,.538,.559,.592,.624,.663,.704,.756,.827,.914,1.007,1.119,1.231,1.356,1.489,1.678];
// Kd = Kw + chi * Chl^e, every 5 nm from 380 nm: Morel and Maritorena 2001, table 2
const KW = [.0151,.01376,.01271,.01208,.01042,.0089,.00812,.00765,.00758,.00768,.00771,.00792,.00885,.0099,.01148,.01182,.01188,.01211,.01251,.0132,.01444,.01526,.0166,.01885,.02188,.02701,.03385,.0409,.04214,.04287,.04454,.0463,.04846,.05212,.05746,.06053,.0628,.06507,.07034,.07801,.09038,.11076,.13584,.16792,.2231,.25838,.26506,.26843,.27612,.284,.29218,.30176,.31134,.32553,.34052,.3715,.41048,.42947,.43946,.44844,.46543,.48642,.5164,.55939,.62438];
const EE = [.685,.673,.67,.66,.64358,.64776,.65175,.65555,.65917,.66259,.66583,.66889,.67175,.67443,.67692,.67923,.68134,.68327,.68501,.68657,.68794,.68903,.68955,.68947,.6888,.68753,.68567,.6832,.68015,.67649,.67224,.66739,.66195,.65591,.64927,.64204,.64,.63,.623,.615,.61,.614,.618,.622,.626,.63,.634,.638,.642,.647,.653,.658,.663,.667,.672,.677,.682,.687,.695,.697,.693,.665,.64,.62,.6];
const CHI = [.127,.123,.119,.118,.11748,.12066,.12259,.12326,.12269,.12086,.11779,.11372,.10963,.1056,.10165,.09776,.09393,.09018,.08649,.08287,.07932,.07584,.07242,.06907,.06579,.06257,.05943,.05635,.05341,.05072,.04829,.04611,.04419,.04253,.04111,.03996,.039,.0375,.036,.034,.033,.0328,.0325,.033,.034,.035,.036,.0375,.0385,.04,.042,.043,.044,.0445,.045,.046,.0475,.049,.0515,.052,.0505,.044,.039,.034,.03];
const look = (t, start, step, x) => { const u = min(max((x - start) / step, 0), t.length - 1), i = min(u | 0, t.length - 2); return t[i] + (t[i + 1] - t[i]) * (u - i); };
const pureAbsorption = nm => look(PF, 380, 2.5, nm);
const seaScatter = nm => .00288 * pow(nm / 500, -4.32);                                        // pure sea water: Morel 1974, as fitted in Mobley 1994
const index = nm => LE.index('water', nm);
const kdMorel = (nm, chl) => look(KW, 380, 5, nm) + look(CHI, 380, 5, nm) * pow(chl, look(EE, 380, 5, nm));

/* What one meter of water does to each wavelength. chl: chlorophyll in mg/m^3. k: 1 = as in nature, 0 = perfectly clear. */
function optics({ chl = .08, k = 1 } = {}) {
  const o = { chl, k, a: [], b: [], bb: [], bsw: [], bp: [], c: [] };
  for (const nm of NODES) {
    const bsw = seaScatter(nm); let extra = 0, bp = 0, bbp = 0;
    if (chl > 0) {
      extra = look(CHI, 380, 5, nm) * pow(chl, look(EE, 380, 5, nm)); const bp550 = .416 * pow(chl, .766), v = chl < 2 ? .5 * (log10(max(chl, .02)) - .3) : 0;
      bbp = (.002 + .01 * (.5 - .25 * log10(max(chl, .02))) * pow(nm / 550, v)) * bp550; bp = bp550 * 550 / nm; extra = max(0, .9 * extra - bbp);   // absorption = 0.9 Kd less backscatter: the first step of their iteration
    }
    const a = pureAbsorption(nm) + extra; o.a.push(a * k); o.bsw.push(bsw * k); o.bp.push(bp * k); o.b.push((bsw + bp) * k); o.bb.push((bsw / 2 + bbp) * k); o.c.push((a + bsw + bp) * k);
  }
  return o;
}
/* The slider. 0: real sea; 0.5: pure water, the clearest that nature allows; 1: perfectly clear, which does not exist. */
function clarity(t, chl = .08) { t = min(max(t, 0), 1); if (t <= .5) return { chl: chl * pow(1 - 2 * t, 1.5), k: 1 }; const u = 2 * t - 1; return { chl: 0, k: u >= 1 ? 0 : (1 - u) * pow(10, -4 * u) }; }

/* ---------- the surface ---------- */
const W = index(550);                                                                          // 1.334
const critical = (n = W) => Math.asin(1 / n);                                                  // from below, a flatter look than this sees a mirror
function reflect(n1, n2, ci) { const f = LE.fresnel(n1, n2, ci); return (f.s + f.p) / 2; }       // unpolarized
/* A flat surface at height 0, seen from height h on one side, and a point a distance r away and d beyond the surface.
   t is the tangent of the ray's angle from straight down in air: r = ha t + dw t / sqrt(n^2 + (n^2 - 1) t^2). The right side bends down, so Newton's method, started low, never overshoots. */
function bend(h, d, r, n = W, steps = 5) {
  const air = h > 0, ha = max(air ? h : d, 1e-4), dw = max(air ? d : -h, 0), q = n * n - 1; let t = max(r / (ha + dw / n), (r - dw / sqrt(q)) / ha, 0);
  for (let i = 0; i < steps; i++) { const s = n * n + q * t * t, g = ha * t + dw * t / sqrt(s) - r, e = ha + dw * n * n / (s * sqrt(s)); t -= g / e; }
  const w = t / sqrt(n * n + q * t * t); return { air: t, water: w, cross: air ? ha * t : dw * w, lengthAir: ha * sqrt(1 + t * t), lengthWater: dw * sqrt(1 + w * w) };   // tangents of both angles, where it crosses, both lengths
}
/* Depth in m where a wave of height amplitude A and length L focuses straight-down light: paraxial, below a crest */
const focusDepth = (A, L, n = W) => n / (n - 1) / (A * (2 * PI / L) ** 2);

/* ---------- light in the water ---------- */
const hgBack = g => (1 - g) / (2 * g) * ((1 + g) / sqrt(1 + g * g) - 1);                        // share a Henyey-Greenstein curve sends backward
function hgFor(B) { let a = .01, b = .9999; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (hgBack(m) > B) a = m; else b = m; } return (a + b) / 2; }
const phaseSea = c => .06225 * (1 + .835 * c * c), phaseHG = (c, g) => (1 - g * g) / (4 * PI * pow(1 + g * g - 2 * g * c, 1.5));   // both add up to 1 over all directions
/* sun: height in radians. direct, sky: LightEngine.skyMap's spectra (on a surface facing the Sun; on level ground). */
function field(op, { sun, direct, sky }) {
  const s = max(sin(sun), .01), mu = sqrt(1 - (1 - s * s) / (W * W)), T = 1 - reflect(1, W, s), B = op.bp[7] ? max(1e-4, (op.bb[7] - op.bsw[7] / 2) / op.bp[7]) : .01, g = hgFor(B), f = { mu, g, dir: [], ed: [], kd: [], iso: [] };
  for (let i = 0; i < N; i++) {
    const D = direct[i] * s * T, E = D + sky[i] * .934, a = op.a[i], bb = op.bb[i], K = 1.0395 * (a + bb) / mu, u = a + bb > 0 ? bb / (a + bb) : 0, rrs = .0949 * u + .0794 * u * u;   // sky light: 6.6% is reflected
    const back = -mu, once = D / mu * (op.bsw[i] * phaseSea(back) + op.bp[i] * phaseHG(back, g));
    f.dir.push(D); f.ed.push(E); f.kd.push(K); f.iso.push(max(0, rrs * (op.c[i] + K) * E - once));   // even glow, set so that looking straight down gives Gordon's brightness
  }
  return f;
}
/* Daylight on a level surface at depth z, all 16 wavelengths */
const daylight = (f, z) => f.ed.map((e, i) => e * exp(-f.kd[i] * max(z, 0)));
/* What reaches your eye: spec is the light leaving the thing; start: your depth; len: meters; up: the look's rise per meter; cosSun: cosine between the look and the way to the Sun */
function through(op, f, spec, { start = 0, len, up = 0, cosSun = 0 }) {
  return spec.map((L, i) => { const S = f.dir[i] / f.mu * (op.bsw[i] * phaseSea(cosSun) + op.bp[i] * phaseHG(cosSun, f.g)) + f.iso[i], q = op.c[i] - f.kd[i] * up, x = q * len; return L * exp(-op.c[i] * len) + S * exp(-f.kd[i] * start) * len * (abs(x) < 1e-4 ? 1 - x / 2 : (1 - exp(-x)) / x); });
}
const brightness = spec => LE.toXYZ(spec)[1];                                                   // times 683: lux or cd/m^2
/* Secchi depth: where a white disc is lost from sight. Contrast 0.02 left along c + K (Duntley, Preisendorfer 1986: 8.0 over c + K) */
const secchi = (op, f) => { const w = LE.WEIGHTS[1]; let lo = 0, hi = 1e5; for (let n = 0; n < 60; n++) { const z = (lo + hi) / 2; let a = 0, b = 0; for (let i = 0; i < N; i++) { b += w[i] * f.ed[i]; a += w[i] * f.ed[i] * exp(-(op.c[i] + f.kd[i]) * z); } if (a / b > exp(-8)) lo = z; else hi = z; } return op.k ? lo : Infinity; };
return { N, NODES, PF, W, pureAbsorption, seaScatter, kdMorel, optics, clarity, index, critical, reflect, bend, focusDepth, hgBack, hgFor, phaseSea, phaseHG, field, daylight, through, brightness, secchi, version: '1.0' };
});
