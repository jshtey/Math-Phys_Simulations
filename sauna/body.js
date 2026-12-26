/* body.js: one bather. Core, skin in three patches (head, upper body, legs), sweat, water on the skin, hat, ice bath. No page code.

   LAWS      Heat balance of core and skin. Radiation (Stefan-Boltzmann). Water evaporates when the skin's vapor pressure is above the air's, and air's water condenses on the skin when it is below:
             the two are the same law with the sign turned, and are counted apart. Evaporation and heat go through the same thin air layer (Lewis relation, 16.5 K/kPa).
   FITS      Skin blood flow and shivering: Gagge's two-node model (Gagge, Fobelets & Berglund 1986, ASHRAE Trans. 92), as in ASHRAE 55. Sweat command: Fiala, Lomas & Stohrer 1999, J. Appl. Physiol. 87, 1957.
             Air to skin: still air 2.38 dT^0.25 (Fanger 1970), moving air 8.3 v^0.6 (ASHRAE). Water to skin: 110 W/m2/K (106 to 112 measured in cold water, J. Appl. Physiol. 2002, 01195). Body surface: DuBois 1916.
             Breath: Fanger 1970, used far above the temperatures it was made for.
   CHOICES   How much people differ (see person()). Patch sizes, 35 g/m2 of water before skin drips, 5 mm of felt.
   LEFT OUT  Blood pressure, thirst, fat layers (so the ice bath cools the core of a heavier person too much), heat through the bench, sunlight. This is not medical advice. */
(function (root) {
'use strict';
const MA = typeof module !== 'undefined' && module.exports ? require('./lib/moist-air.js') : root.MoistAir;
const th = new MA.Thermo(), SB = 5.670374e-8, { tanh, max, min, sqrt, pow, exp } = Math, K0 = 273.15;
const psat = T => th.es(T + K0);                                          // Pa, T in C (solver 82)
const latent = T => th.L(T + K0);                                         // J/kg
const PATCH = [{ name: 'head', share: .07 }, { name: 'upper body', share: .54 }, { name: 'legs', share: .39 }];
const HAT = { name: 'felt hat', thick: .005, k: .04, rho: 200, c: 1360, covers: .55 };      // wool felt; covers this share of the head
const SEATED = .85;                                                       // share of the body's skin that air reaches when sitting on a towel (CHOICE)
const BEADS = .010;                                                       // kg/m2 of sweat on the upper body when it shows: called the start of sweating here (CHOICE)
const FILM = .035;                                                        // kg/m2 of water that skin holds before it drips
// activities: heat made by the body in met (1 met = 58.2 W/m2), rounded from the Compendium of Physical Activities (Ainsworth et al. 2011)
const MET = { sit: 1, talk: 1.3, mobility: 2.8, dynamic: 3.8, static: 2.3, balance: 2.5, plank: 3.8, sideplank: 3.8, wallsit: 3.5, walk: 2.5, bath: 1.2, out: 1.1 };

const gauss = r => { let s = 0; for (let i = 0; i < 12; i++) s += r(); return s - 6; };
function traits(r, o = {}) {                                              // a random grown-up. CHOICES, sized after what the papers call usual
  const sex = o.sex || (r() < .5 ? 'f' : 'm'), height = o.height || (sex === 'f' ? 1.65 : 1.78) + .07 * gauss(r), bmi = 23.5 + 2.6 * gauss(r), mass = o.mass || Math.max(45, bmi * height * height), age = o.age || Math.round(20 + 45 * pow(r(), 1.4)), fit = o.fit ?? r(), regular = o.regular ?? r() < .5;
  return { sex, height, mass, age, fit, regular, onset: +(gauss(r) * .12 + (regular ? -.25 : 0) - .1 * (fit - .5)).toFixed(2), gain: +(exp(.25 * gauss(r)) * (regular ? 1.15 : 1) * (sex === 'f' ? .8 : 1) * (age > 60 ? .8 : 1)).toFixed(2) }; }

class Body {
  constructor(t) { this.t = t; this.area = .202 * pow(t.mass, .425) * pow(t.height, .725); this.core = 36.8; this.skin = [33.7, 33.7, 33.4]; this.film = [0, 0, 0]; this.hat = !!t.hat; this.hatT = 22; this.act = 'sit';
    this.sweat = this.evap = this.cond = this.drip = 0; this.rate = 0; this.time = 0; this.began = this.dripped = null; this.flow = {}; this.wash = 0; }
  signal() { const m = this.skin[0] * .07 + this.skin[1] * .54 + this.skin[2] * .39; return { sk: m - 34.4 - this.t.onset, co: this.core - 37 - this.t.onset, mean: m }; }
  /* Fiala's sweat command, g/min for a standard body of 1.86 m2, up to 30. Shifted by when this person starts, scaled by how much they sweat */
  command() { const { sk, co } = this.signal(); const s = (.8 * tanh(.59 * sk - .19) + 1.2) * sk + (5.7 * tanh(1.98 * co - 1.03) + 6.3) * co; return min(30, max(0, s)) * this.t.gain; }
  /* dt s; around: for each patch { T C, pv Pa, v m/s, Tr C }; water: temperature of a bath, or null. Returns heat (W) taken from the air by each patch and vapor (kg/s) given to it */
  step(dt, around, water = null) {
    const A = this.area, M = MET[this.act] * 58.2, { mean } = this.signal(), Cs = .1 * this.t.mass * 3490, Cc = .9 * this.t.mass * 3490; this.time += dt;
    const cmd = water == null ? this.command() / 6e4 * (A / 1.86) : 0; this.rate = cmd; this.sweat += cmd * dt; 
    const cold = max(0, 33.7 - mean), warm = max(0, this.core - 36.8), flow = min(90, (6.3 + 200 * warm) / (1 + .5 * cold)), shiver = 19.4 * cold * max(0, 36.8 - this.core); this.blood = flow; const K = 5.28 + 1.163 * flow;
    const a1 = around[1], breathS = .0014 * M * (34 - a1.T), breathL = .0173 * M * (5.87 - a1.pv / 1000);
    let into = 0, conv = 0, rad = 0, wet = 0, dew = 0; const back = [];
    for (let i = 0; i < 3; i++) { const S = A * PATCH[i].share, a = around[i], open = i && !this.standing ? SEATED : 1; let T = this.skin[i], q = 0, vap = 0, take = 0;
      if (water != null && i) { q = 110 * (water - T); this.film[i] = 0; this.wash += q * S * dt; }
      else { const hc = max(2.38 * pow(Math.abs(a.T - T), .25), 8.3 * pow(a.v, .6), 3.1), he = .0165 * hc, body = i ? (this.standing ? .77 : .70) : .85;      // share of the skin that sees the room and not other skin (Fanger: 0.70 sitting, 0.73 to 0.77 standing)
        const h2 = share => { const sh = a.Tr + K0, sk = T + K0, qr = .95 * SB * body * (sh ** 4 - sk ** 4) * share, qc = hc * (a.T - T) * share * open, dp = psat(T) - a.pv; let e;
          if (dp > 0) { e = he * dp * min(1, max(.06, this.film[i] / FILM)) * share * open / latent(T); } else { e = he * dp * share * open / latent(T); dew += -e * latent(T) * S; this.cond -= e * S * dt; }
          rad += qr * S; conv += qc * S; take += qc * S; vap += e * S; q += qr + qc - e * latent(T); if (e > 0) { wet += e * latent(T) * S; const u = min(e * dt, this.film[i]); this.film[i] -= u; this.evap += e * S * dt; } else this.film[i] -= e * dt; };
        if (i || !this.hat) h2(1); else { h2(1 - HAT.covers); const G = HAT.k / HAT.thick, sh = a.Tr + K0, ho = this.hatT + K0, C = HAT.thick * HAT.rho * HAT.c; const outq = hc * (a.T - this.hatT) + .95 * SB * .85 * (sh ** 4 - ho ** 4), inq = G * (this.hatT - T); this.hatT += dt * (outq - inq) / C; q += inq * HAT.covers; take += hc * (a.T - this.hatT) * S * HAT.covers; } 
        this.film[i] += cmd * dt / A; if (this.film[i] > FILM) { this.drip += (this.film[i] - FILM) * S; this.film[i] = FILM; if (this.dripped == null && this.sweat > this.cond) this.dripped = this.time; } }
      into += q * S; this.skin[i] = T + dt * (q + K * (this.core - T)) * S / (Cs * PATCH[i].share); back.push({ heat: take, vapor: vap }); }
    if (this.began == null && this.sweat > this.cond && this.film[1] > BEADS) this.began = this.time;
    let toSkin = 0; for (let i = 0; i < 3; i++) toSkin += K * (this.core - this.skin[i]) * A * PATCH[i].share;
    this.core += dt * ((M + shiver - breathS - breathL) * A - toSkin) / Cc; this.shiver = shiver * A;
    back[1].vapor += max(0, breathL) * A / 2.4e6;
    this.flow = { conv: conv / A, rad: rad / A, dew: dew / A, evap: wet / A, net: into / A, onto: (conv + rad + dew) / A, made: M + shiver, breath: breathS + breathL, blood: flow }; return back; }
  wetness() { return PATCH.reduce((s, p, i) => s + p.share * min(1, max(.06, this.film[i] / FILM)), 0); }
}
Object.assign(Body, { traits, PATCH, HAT, MET, psat, latent, FILM, gauss });
if (typeof module !== 'undefined' && module.exports) module.exports = Body; else root.SaunaBody = Body;
})(typeof self !== 'undefined' ? self : this);
