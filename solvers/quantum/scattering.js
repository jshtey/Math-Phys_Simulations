/* scattering.js: what theory says about a packet hitting a target (global SC). No DOM, no time stepping.
 *
 * Units: hbar = m = 1. The packet comes from the left, where V = 0.
 * For one energy E = k^2/2 the stationary equation psi'' = 2(V - E) psi is solved exactly:
 *   flat pieces (barrier, well, step, two barriers): psi and psi' are carried across each piece with cos/sin or cosh/sinh
 *   -l(l+1)/2 sech^2 x: the closed Poschl-Teller formula
 * A packet is a spread of energies, so its share is the average of T over |phi(k)|^2.
 * The simulated wave never uses any of this. It is only what the run is compared with. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api; else root.SC = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const P = (k, label, min, max, step, def) => ({ k, label, min, max, step, def });
  /* pieces: [from, to, V]; edge: the target is |x| < edge; E, s: the packet it opens with */
  const TARGETS = [
    { id: "barrier", name: "Barrier", E: 4, s: 1.5, q: [P("U", "Height", 0.5, 20, 0.1, 5), P("w", "Width", 0.1, 4, 0.05, 0.6)],
      pieces: (p) => [[-p.w / 2, p.w / 2, p.U]], edge: (p) => p.w / 2,
      note: "A classical ball with less energy than the barrier always bounces back. Part of this packet tunnels through." },
    { id: "well", name: "Well", E: 1, s: 2, q: [P("U", "Depth", 1, 30, 0.5, 10), P("w", "Width", 0.5, 6, 0.05, 1.7)],
      pieces: (p) => [[-p.w / 2, p.w / 2, -p.U]], edge: (p) => p.w / 2,
      note: "A classical ball rolls through a dip every time. A wave partly reflects off both edges, except where the reflections cancel." },
    { id: "step", name: "Step", E: 4, s: 1.5, q: [P("U", "Height", -15, 15, 0.1, 3)],
      pieces: (p) => [[0, Infinity, p.U]], edge: () => 0, right: (p) => p.U,
      note: "The ground changes height once. Even with enough energy to climb it, or going down, part of the wave turns back." },
    { id: "double", name: "Two barriers", E: 2.9, s: 3, q: [P("U", "Height", 2, 12, 0.1, 7), P("w", "Each one's width", 0.1, 0.6, 0.02, 0.3), P("d", "Gap", 1, 5, 0.05, 2)],
      pieces: (p) => [[-p.d / 2 - p.w, -p.d / 2, p.U], [p.d / 2, p.d / 2 + p.w, p.U]], edge: (p) => p.d / 2 + p.w,
      note: "At a few energies the waves between the barriers add up and nearly everything gets through. Some of the packet stays trapped and leaks out slowly." },
    { id: "sech", name: "No-echo well", E: 3, s: 1.2, q: [P("l", "Strength λ", 0.5, 5, 0.1, 2)],
      f: (x, p) => -0.5 * p.l * (p.l + 1) / Math.cosh(x) ** 2, edge: () => 3,
      note: "When λ is a whole number nothing bounces back, at any energy. Try 2, then 2.5 with a low energy." },
  ];

  const cover = (x, a, b, h) => Math.max(0, Math.min(x + h / 2, b) - Math.max(x - h / 2, a)) / h; // share of a grid cell inside [a, b]
  const V = (tg, p, x, h) => (tg.f ? tg.f(x, p) : tg.pieces(p).reduce((s, [a, b, v]) => s + v * cover(x, a, b, h), 0));

  /* share of a wave of energy E that gets through */
  function T(tg, p, E) {
    if (!(E > 0)) return 0;
    const k = Math.sqrt(2 * E);
    if (tg.f) { const s = Math.sinh(Math.min(300, Math.PI * k)) ** 2, c = Math.sin(Math.PI * p.l) ** 2; return s / (s + c); }
    const E2 = E - (tg.right ? tg.right(p) : 0); if (E2 <= 0) return 0;
    const k2 = Math.sqrt(2 * E2), L = tg.pieces(p).filter((q) => Number.isFinite(q[1]));
    // start on the right with psi = exp(i k2 x) and go left, one flat piece at a time
    let a = 1, b = 0, da = 0, db = k2, x = L.length ? L[L.length - 1][1] : 0;
    const back = (d, v) => { // psi(x - d) and psi'(x - d) from psi(x) and psi'(x)
      const z = 2 * (E - v), q = Math.sqrt(Math.abs(z)); let c, s, r;
      if (q * d < 1e-7) { c = 1; s = d; r = 0; } else if (z > 0) { c = Math.cos(q * d); s = Math.sin(q * d) / q; r = q * Math.sin(q * d); } else { c = Math.cosh(q * d); s = Math.sinh(q * d) / q; r = -q * Math.sinh(q * d); }
      [a, b, da, db] = [c * a - s * da, c * b - s * db, r * a + c * da, r * b + c * db];
    };
    for (let i = L.length - 1; i >= 0; i--) { if (x > L[i][1]) back(x - L[i][1], 0); back(L[i][1] - L[i][0], L[i][2]); x = L[i][0]; }
    const u = (a + db / k) / 2, v = (b - da / k) / 2; // incoming amplitude: (psi + psi'/ik)/2
    return k2 / k / (u * u + v * v);
  }

  /* |phi(k)|^2 of a Gaussian packet with position spread s and central momentum k0 */
  const phi2 = (k, k0, s) => s * Math.sqrt(2 / Math.PI) * Math.exp(-2 * (s * (k - k0)) ** 2);
  /* what must end up right and left of the target; away: the part with k < 0, which never meets it */
  function shares(tg, p, k0, s) {
    const w = 8 / (2 * s), a = Math.max(0, k0 - w), N = 6000, h = (k0 + w - a) / N; let right = 0, on = 0;
    for (let i = 0; i <= N; i++) { const k = a + i * h, f = (i === 0 || i === N ? 1 : i % 2 ? 4 : 2) * phi2(k, k0, s); on += f; right += f * T(tg, p, k * k / 2); }
    on *= h / 3; right *= h / 3; return { right, left: 1 - right, away: Math.max(0, 1 - on) };
  }
  const spreadE = (k0, s) => { const d = 1 / (2 * s); return Math.sqrt(k0 * k0 * d * d + d ** 4 / 2); };

  function erfc(x) { const z = Math.abs(x), t = 1 / (1 + 0.5 * z), r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))); return x >= 0 ? r : 2 - r; }
  /* share of the packet that would not have reached x = at by time t if nothing were in its way (it spreads as a free Gaussian) */
  const notYet = (at, x0, k0, s, t) => 0.5 * erfc((x0 + k0 * t - at) / (Math.SQRT2 * s * Math.sqrt(1 + (t / (2 * s * s)) ** 2)));

  return { TARGETS, V, T, phi2, shares, spreadE, notYet };
});
