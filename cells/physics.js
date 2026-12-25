/* The laws and numbers of Cells, apart from the genes and the page.
   Units: micrometers (um), seconds, picograms of carbon (pg C) or nitrogen (pg N). Energy is counted as the carbon that holds it.

   LAW       solved from a known law
   MEASURED  a published number
   CHOSEN    picked for this model, not a measurement
   SIMPLE    a simplification */
(function (root) {
  'use strict';
  const DAY = 86400, KB = 1.380649e-23, EV = 8.617333e-5, T0 = 293.15;
  const P = {
    // The drop
    R: 800,                // CHOSEN: um. A small drop is a round cap, because surface tension beats gravity below about 2.7 mm. Here half a circle
    DEEP: 60,              // CHOSEN: um, how thick the slice is that we look at
    H: 25,                 // um, one box of the grid for food, minerals and dead matter
    DT: 600,               // s, one step
    MIX: 100,              // CHOSEN: um^2/s, slow stirring by flows in the drop. It moves everything alike
    // Matter
    ENERGY: 39e-9,         // MEASURED: J in 1 pg of carbon as sugar (glucose, 2805 kJ/mol). SIMPLE: the same for all living and dead matter
    CARBON: 0.2,           // about MEASURED: pg C in 1 um^3 of cell (protists have roughly 0.1 to 0.2). One value for all sizes is SIMPLE
    CN: 106 * 12 / (16 * 14), // MEASURED: Redfield ratio 106:16, g C for each g N
    HEAVY: 20,             // CHOSEN: kg/m^3 that a cell is heavier than water, on the light side for real cells
    WET: 1.05e-15,         // kg in 1 um^3 of cell
    D_FOOD: 600,           // MEASURED: um^2/s, glucose in water at 25 C
    D_MIN: 1700,           // MEASURED: um^2/s, about that of ammonium and nitrate in water
    // Light
    PHOTONS: 10,           // MEASURED: photons for each carbon fixed, at best about 8 to 10
    PHOTON_J: 217e3,       // LAW: J in a mole of photons of 550 nm
    PIGMENT: 0.2,          // CHOSEN: how strongly a cell of nothing but light catchers absorbs, 1/um
    FIX: 10 / DAY,         // CHOSEN: most carbon fixed, in cell weights a day, if all protein caught light
    // Surface
    PUMP: 3e-5,            // CHOSEN: pg C each s through 1 um^2 full of pumps
    HALF: 1.2e-7,          // CHOSEN: pg/um^3 at which pumps run at half speed (10 uM carbon)
    ENZYME: 3e-5,          // CHOSEN: pg C of dead matter freed each s by 1 um^2 full of enzymes
    HALF_DEAD: 2e-5,       // CHOSEN: pg C/um^3 of dead matter at which enzymes work at half speed
    REACH: 2,              // CHOSEN: um from the cell at which enzymes free the food
    // Living costs
    REST: 1,               // MEASURED range: W/kg at rest; groups of living things average 0.3 to 9 (Makarieva and others 2008). 1 is CHOSEN inside it
    KEEP: 0.1 / DAY,       // CHOSEN: share of a machine's weight spent each s to keep it running
    CARRY: 0.004,          // CHOSEN: protein share taken by each gene that a cell carries
    CARRY_REST: 0.02,      // CHOSEN: rise of the resting cost for each gene
    MINOR: 0.03,           // CHOSEN: protein share of dividing, turning and signalling at level 1
    YIELD: 0.6,            // MEASURED: about the best share of food carbon that microbes build in (del Giorgio and Cole 1998)
    GROW: 6 / DAY,         // CHOSEN: growth of a cell if all its protein built cell, at 20 C
    CORE: 10,              // CHOSEN: um^3 that every cell needs before it can work. It keeps cells as large as yeast, not bacteria, so that a computer can follow them all
    GENE_ROOM: 0.2,        // CHOSEN: um^3 more for each gene
    TRADE: 0.5 / DAY,      // CHOSEN: 1/s at which the drop trades dissolved food with the broth around it
    DEATH: 0.35 / DAY,     // CHOSEN: accidental death, alike for every cell
    ROT: 0.05 / DAY,       // CHOSEN: dead matter that falls apart by itself
    DEAD_SINK: 0.2,        // CHOSEN: um/s, how fast dead matter sinks
    // Swimming
    THRUST: 0.127e-12,     // From MEASURED: N for each um^2 of surface full of swimming gear; it makes a cell of 5 um radius with 30% gear swim 127 um/s, the median of flagellates (Lisicki and others 2019)
    SWIM_EFF: 0.01,        // MEASURED: about 1% of the fuel becomes motion in small swimmers
    RUN: 2,                // CHOSEN: s that a swimmer keeps its direction
    // Hunting
    FIT: 0.7,              // CHOSEN: a cell can swallow what is less than 0.7 of its own radius. Real hunters take prey from 1:1 to 1:8 in length (Hansen and others 1994)
    BEST: 1 / 3,           // MEASURED: hunting flagellates catch prey best at a third of their own length (Hansen and others 1994; 1:1 in dinoflagellates, 1:8 in ciliates)
    WIDTH: 0.6,            // CHOSEN: how fast that falls off for smaller and larger prey; half as good at 0.5 and 2 times the best size
    CATCH_HALF: 0.1,       // CHOSEN: protein share with which half of the meetings succeed
    GUT: 0.5,              // CHOSEN: most food held inside, against own weight
    GUT_SPEED: 10 / DAY,   // CHOSEN: digesting, in own weights a day if all protein did it
    DRAIN: 3e-5,           // CHOSEN: pg C each s drained through 1 um^2, from a cell too large to swallow
    KEPT: 0.7,             // about MEASURED: share of eaten carbon kept; the rest goes out as waste
    // Sticking
    LOOSE: 1 / 3600,       // CHOSEN: 1/s at which cells without glue come apart
    GLUE: 0.03,            // CHOSEN: protein share of glue that makes a bond last e times longer
    SHARE: 0.5 / 3600,     // CHOSEN: 1/s at which stuck cells even out their stores
    STORE: 1               // CHOSEN: most sugar stored, against own weight
  };

  /* MEASURED fit: Pa s, water at T kelvin (Vogel form) */
  const viscosity = T => 2.414e-5 * Math.pow(10, 247.8 / (T - 140));
  /* LAW: Stokes-Einstein, D goes as T / viscosity */
  const diffusion = (D25, T, eta) => D25 * (T / 298.15) * (viscosity(298.15) / eta);
  /* LAW: Arrhenius. MEASURED: 0.65 eV for respiration and 0.32 eV for photosynthesis, means used in the metabolic theory of ecology */
  const warm = (E, T) => Math.exp(-E / EV * (1 / T - 1 / T0));
  /* LAW: Stokes drag. Force in N for r in um, v in um/s */
  const drag = (eta, r, v) => 6 * Math.PI * eta * r * 1e-6 * v * 1e-6;
  /* LAW: Stokes speed in um/s for a force in N */
  const speed = (eta, r, F) => F / (6 * Math.PI * eta * r * 1e-6) * 1e6;
  /* LAW: weight in water, N, of a volume in um^3 */
  const weight = V => P.HEAVY * 9.81 * V * 1e-18;
  /* LAW: share of the light on its shadow that a sphere of even pigment absorbs (Beer-Lambert through a ball; Duysens, van de Hulst). q = absorption * diameter */
  const caught = q => q < 1e-3 ? 2 * q / 3 - q * q / 4 : 1 + 2 * Math.exp(-q) / q + 2 * (Math.exp(-q) - 1) / (q * q);
  /* MEASURED fit to simulations: how much swimming speeds up diffusion to a sphere (Karp-Boss and others 1996), 1 at rest */
  const stirred = pe => 0.5 * (1 + Math.cbrt(1 + 2 * pe));
  /* LAW: diffusion to a sphere, 4 pi D r (C - Cs), equal to what the pumps take, Vmax Cs / (K + Cs). Returns the uptake. */
  function uptake(C, k, Vmax, K) {            // k = 4 pi D r * factors
    if (C <= 0 || Vmax <= 0) return 0;
    const b = Vmax + k * (K + C), c = Vmax * k * C;
    return 2 * c / (b + Math.sqrt(Math.max(0, b * b - 4 * c)));
  }
  /* LAW: volume in which two cells meet each s: straight swimming (kinetic theory), sinking at different speeds, and Brownian motion (Smoluchowski). r is the sum of both radii.
     The slow stirring of the drop carries neighbors along together, so it is left out. */
  const meet = (r, v1, v2, dv, D) => Math.PI * r * r * (Math.sqrt(v1 * v1 + v2 * v2) + Math.abs(dv)) + 4 * Math.PI * D * r;

  /* MEASURED peak, CHOSEN width: how well a hunter handles prey of this length against its own */
  const grasp = ratio => { const z = Math.log(ratio / P.BEST) / P.WIDTH; return Math.exp(-0.5 * z * z); };

  /* LAW: one step of drift v and random motion D between two walls, 0 and h.
     One wall is exact (Skorokhod's reflection: the lowest point of a Brownian path given its ends). A step long enough to forget its start draws from the resting profile exp(v y / D). */
  function wander(y, v, D, h, dt, rnd) {
    if (h <= 0) return 0;
    if (2 * D * dt > h * h) {
      const a = v / D * h, u = rnd();
      if (Math.abs(a) < 1e-6) return u * h;
      return a > 0 ? h + Math.log(u + (1 - u) * Math.exp(-a)) / a * h : -Math.log(u + (1 - u) * Math.exp(a)) / -a * h;
    }
    const flip = v > 0, x0 = flip ? h - y : y, w = flip ? -v : v, s2 = 2 * D * dt, x1 = x0 + w * dt + Math.sqrt(s2) * rnd.normal();
    const low = 0.5 * (x0 + x1 - Math.sqrt((x1 - x0) * (x1 - x0) - 2 * s2 * Math.log(1 - rnd())));
    let x = low < 0 ? x1 - low : x1;
    x = Math.abs(x) % (2 * h); if (x > h) x = 2 * h - x;
    return flip ? h - x : x;
  }

  /* Food, minerals and dead matter in the half-round drop. LAW: Fick's second law with no way out through the edge, solved with an implicit step in x and then in y.
     What cells take is part of the same step, so nothing can go below zero and nothing is lost. */
  function Field(D, C0, geo) {
    const n = geo.W * geo.Hn, c = new Float64Array(n), a = new Float64Array(n), sink = new Float64Array(n);
    for (let i = 0; i < n; i++) if (geo.inside[i]) c[i] = C0;
    const cp = new Float64Array(Math.max(geo.W, geo.Hn)), dp = new Float64Array(cp.length);
    /* fall: speed downwards, um/s */
    function line(first, step, m, lam, dt, down) {
      // (1 + dt sink/2) c + flux out - flux in = old
      let i = first;
      const f = down;                          // down = dt * speed / h, from box j to j - 1
      for (let j = 0; j < m; j++, i += step) {
        const lo = j > 0 ? lam : 0, up = j < m - 1 ? lam : 0;
        const A = -lo, B = 1 + 0.5 * dt * sink[i] + lo + up + (j > 0 ? f : 0), C = -up - (j < m - 1 ? f : 0);
        const q = j ? B - A * cp[j - 1] : B;
        cp[j] = C / q; dp[j] = (c[i] - (j ? A * dp[j - 1] : 0)) / q;
      }
      i -= step; let x = c[i] = dp[m - 1];
      for (let j = m - 2; j >= 0; j--) { i -= step; x = c[i] = dp[j] - cp[j] * x; }
    }
    return {
      c, sink, seen: a,                        // seen: the level that sinks took from, over the last step
      D,
      step(dt, D, fall) {
        const lam = D * dt / (geo.h * geo.h), W = geo.W;
        for (let y = 0; y < geo.Hn; y++) if (geo.rowN[y]) line(y * W + geo.row0[y], 1, geo.rowN[y], lam, dt, 0);
        a.set(c);
        for (let x = 0; x < W; x++) if (geo.colN[x]) line(x, W, geo.colN[x], lam, dt, (fall || 0) * dt / geo.h);
        for (let i = 0; i < n; i++) a[i] = 0.5 * (a[i] + c[i]);
      },
      total() { let s = 0; for (let i = 0; i < n; i++) s += c[i]; return s * geo.vol; }
    };
  }

  /* The boxes of the half circle. y = 0 is the floor. */
  function geometry(R, h, deep) {
    const W = Math.round(2 * R / h), Hn = Math.round(R / h), inside = new Uint8Array(W * Hn), row0 = new Int32Array(Hn), rowN = new Int32Array(Hn), colN = new Int32Array(W), near = new Int32Array(W * Hn);
    for (let y = 0; y < Hn; y++) for (let x = 0; x < W; x++) {
      const X = (x + 0.5) * h - R, Y = (y + 0.5) * h; if (X * X + Y * Y >= R * R) continue;
      inside[y * W + x] = 1; if (!rowN[y]) row0[y] = x; rowN[y]++; colN[x]++;
    }
    let boxes = 0; for (const v of inside) boxes += v;
    for (let y = 0; y < Hn; y++) for (let x = 0; x < W; x++) {
      if (inside[y * W + x]) { near[y * W + x] = y * W + x; continue; }
      let best = 1e9; for (let j = 0; j < Hn; j++) for (let i = 0; i < W; i++) if (inside[j * W + i]) { const d = (i - x) * (i - x) + (j - y) * (j - y); if (d < best) { best = d; near[y * W + x] = j * W + i; } }
    }
    return { W, Hn, h, R, deep, vol: h * h * deep, inside, row0, rowN, colN, near, boxes,
      box(x, y) { let i = Math.floor((x + R) / h), j = Math.floor(y / h); i = i < 0 ? 0 : i >= W ? W - 1 : i; j = j < 0 ? 0 : j >= Hn ? Hn - 1 : j; return near[j * W + i]; } };
  }

  const api = { P, DAY, KB, T0, viscosity, diffusion, warm, drag, speed, weight, caught, stirred, uptake, meet, grasp, wander, Field, geometry };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CellPhysics = api;
})(typeof self !== 'undefined' ? self : globalThis);
