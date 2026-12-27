/* The equations to choose from, and the ones that run on V2's triangles.
   Membrane: V2's SurfaceSim as it is. Klein-Gordon adds a pull straight back to zero. Heat is first order in time.
   The two with bending are in plate.js, because triangles with one number at each corner cannot hold them. */
(function (root) {
  'use strict';
  const W2 = root.W2;
  const u = '<i>u</i>', tt = '<i>u<sub>tt</sub></i>', t = '<i>u<sub>t</sub></i>', drag = `<span class="dim"> − 2<i>γ</i>${t}</span>`, heavy = '<span class="dim"> − 2<i>γρh</i>' + t + '</span>';
  // look: what to watch for. flat: needs a flat shape. rows: its sliders.
  const EQUATIONS = {
    membrane: { name: 'Membrane', html: `${tt} = <i>c</i>²∇²${u}${drag}`, rows: ['c', 'damp'], look: 'Every wavelength travels at the same speed, c, so a pulse goes out as one ring that keeps together.' },
    stretchy: { name: 'Stretchy skin', html: `<i>ρh</i> ${tt} = (<i>T</i> + <i>S</i>)∇²${u}${heavy}<br><span class="small"><i>S</i> = <i>Eh</i> / 2(1 − <i>ν</i>²)<i>A</i> · ∫|∇${u}|² d<i>A</i></span>`, rows: ['T', 'E', 'damp'], flat: true, look: 'A big pull stretches the skin and tightens it by S, so it swings faster at first and slows down as it calms. That is the boing.' },
    plate: { name: 'Stiff plate', html: `<i>ρh</i> ${tt} = −<i>D</i>∇⁴${u}${heavy}`, rows: ['D', 'damp'], flat: true, look: 'Short waves run ahead of long ones: one pull spreads into a train of ripples, finest at the front.' },
    drumhead: { name: 'Stiff drumhead', html: `<i>ρh</i> ${tt} = <i>T</i>∇²${u} − <i>D</i>∇⁴${u}${heavy}`, rows: ['T', 'D', 'damp'], flat: true, look: 'Long waves travel like a membrane’s, but the shortest ripples slip out ahead of the ring.' },
    kg: { name: 'Klein–Gordon', html: `${tt} = <i>c</i>²∇²${u} − <i>m</i>²${u}${drag}`, rows: ['c', 'm', 'damp'], look: 'The front still goes at c, but the surface keeps ringing behind it, because every point is also pulled back to zero.' },
    heat: { name: 'Heat', html: `${t} = <i>α</i>∇²${u}`, rows: ['alpha'], look: 'No waves at all: a bump only spreads and sinks, and small details vanish first.' }
  };

  // SurfaceSim with an extra pull -mu2 u (mu = m / c, since its clock runs in units of 1 / c) and a step for heat.
  // With mu2 = 0 every number is the same as V2's.
  function EquationSim(mesh) {
    const s = W2.SurfaceSim(mesh), { fixed } = mesh, n = s.n, energy = s.energy, top = (0.9 * 2 / s.dt) ** 2;
    let next = new Float64Array(n); s.mu2 = 0; s.top = top;
    s.step = () => {
      const { u, prev, dt, mu2 } = s, g = s.damp * dt, A = 1 / (1 + g), B = 1 - g, r = dt * dt;
      s.lap(u, next);
      for (let i = 0; i < n; i++) next[i] = fixed[i] ? 0 : (2 * u[i] - B * prev[i] + r * (next[i] - mu2 * u[i])) * A;
      s.prev = u; s.u = next; next = prev; s.time += dt;
    };
    s.add = (shape, k = 1) => {
      const f = Float64Array.from(shape, (v, i) => (fixed[i] ? 0 : k * v)), a = s.lap(f, new Float64Array(n));
      for (let i = 0; i < n; i++) { s.u[i] += f[i]; s.prev[i] += f[i] + 0.5 * s.dt * s.dt * (a[i] - s.mu2 * f[i]); }
    };
    s.energy = () => { let e = 0; if (s.mu2) for (let i = 0; i < n; i++) e += s.mass[i] * s.u[i] * s.prev[i]; return energy() + s.mu2 * e / 2; };
    // Heat: forward Euler in units of 1 / alpha. `top` bounds the largest eigenvalue, so this is stable below 2 / top.
    s.heatDt = 1.5 / top;
    s.heat = () => { const { u, prev } = s, h = s.heatDt; s.lap(u, next); for (let i = 0; i < n; i++) next[i] = fixed[i] ? 0 : u[i] + h * next[i]; s.prev = u; s.u = next; next = prev; s.time += h; };
    return s;
  }

  // Leapfrog stays steady while mu < sqrt(4 / dt^2 - top), which is 53 on the coarsest surface.
  const MOST_PULL = 50;

  // A square whose corners are at distance 1, in rows shifted by half a step, like V2's sheet.
  function squareMesh(w = 118) {
    const P = [], T = [], a = Math.SQRT1_2, s = 2 * a / (w - 1), rows = 2 * Math.round(a / (s * Math.sqrt(3) / 2)) + 1, dy = 2 * a / (rows - 1), lines = [];
    for (let j = 0; j < rows; j++) { const xs = [-a]; for (let i = 0; i < w; i++) { const x = -a + (i + (j % 2 ? 0.5 : 0)) * s; if (x > -a + s / 4 && x < a - s / 4) xs.push(x); } xs.push(a); lines.push(xs.map(x => { P.push(x, j === rows - 1 ? a : -a + j * dy, 0); return P.length / 3 - 1; })); }
    // Zip neighboring rows together, always taking the shorter diagonal.
    for (let j = 0; j + 1 < rows; j++) { const L = lines[j], U = lines[j + 1]; let p = 0, q = 0; while (p < L.length - 1 || q < U.length - 1) { const low = p < L.length - 1 && (q === U.length - 1 || Math.abs(P[3 * L[p + 1]] - P[3 * U[q]]) <= Math.abs(P[3 * U[q + 1]] - P[3 * L[p]])); if (low) T.push(L[p], L[++p], U[q]); else T.push(L[p], U[q + 1], U[q++]); } }
    const n = P.length / 3, fixed = Uint8Array.from({ length: n }, (_, i) => +(Math.abs(P[3 * i]) > a - 1e-9 || Math.abs(P[3 * i + 1]) > a - 1e-9));
    return { pos: Float32Array.from(P), tri: Uint32Array.from(T), n, fixed };
  }
  const { torus, sheet, ...rest } = W2.SURFACES;
  // plate: the outline that plate.js needs. The sheet is 3 by 2 with its corners at distance 1.
  W2.SURFACES = { torus, sheet: { ...sheet, plate: { a: 1.5 / Math.hypot(1.5, 1), b: 1 / Math.hypot(1.5, 1) } }, square: { name: 'Square', make: () => squareMesh(), top: true, plate: { a: Math.SQRT1_2, b: Math.SQRT1_2 } }, ...rest };
  W2.SURFACES.drum = { ...W2.SURFACES.drum, plate: { r: 1 } };
  if (W2.FORMULA) { W2.FORMULA.square = { ...W2.FORMULA.sheet }; W2.FORMULA.square.lowest = mesh => W2.FORMULA.square.k(1, 1, mesh); }
  Object.assign(W2, { EQUATIONS, MOST_PULL, EquationSim, squareMesh });
  if (typeof module !== 'undefined') module.exports = W2;
})(typeof window === 'undefined' ? globalThis : window);
