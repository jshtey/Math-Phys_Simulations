/* Solver 19 on the Solver map. Global Hydrogen, or require() in Node.
   Lines 840 to 891 of hydrogen_visualizer.html (main, 9bc1cab), unchanged.
   Only this note, the wrapper around the copy and the export at the end were added. */
(function (root) {
/* ================= hydrogen: the radial part =================
   A bound state is ψ_nlm(r, θ, φ) = R_nl(r)·Y_lm(θ, φ), with the harmonics above. Lengths are in Bohr radii
   a₀ and energies in hartree:
     R_nl(r) = (2/n²) √[(n−l−1)!/(n+l)!] · e^{−r/n} (2r/n)^l L(2r/n),     ∫ R² r² dr = 1,     E_n = −1/(2n²)
   where L is the associated Laguerre polynomial of degree k = n−l−1 and order a = 2l+1, with
   L(0) = C(k+a, k) > 0: every R_nl starts out positive. */
const NMAX = 10, NSTATE = NMAX * (NMAX + 1) * (2 * NMAX + 1) / 6;      // n up to 10: 385 bound states
const FACT = [1];
for (let k = 1; k < 2 * NMAX; k++) FACT[k] = FACT[k - 1] * k;
function radial(n, l, r) {
  const x = 2 * r / n, k = n - l - 1, a = 2 * l + 1;
  let below = 1, L = k ? 1 + a - x : 1;
  for (let j = 1; j < k; j++) { const next = ((2 * j + 1 + a - x) * L - (j + a) * below) / (j + 1); below = L; L = next; }
  return 2 / (n * n) * Math.sqrt(FACT[k] / FACT[n + l]) * Math.exp(-x / 2) * Math.pow(x, l) * L;
}
// What the chart, the facts and the size of the picture need from one R_nl: the radius `out` that holds all
// but 0.05% of the probability and `edge` that holds 99.9%, the most probable radius `peak`, the mean
// radius, the radial `nodes`, and the largest |R| and r²R².
const shellCache = new Map();
function shell(n, l) {
  const key = n * 32 + l;
  if (shellCache.has(key)) return shellCache.get(key);
  // sampled evenly in √r, which is how the lobes of R_nl are spaced
  const M = 6000, far = 4 * n * n + 30 * n, cum = new Float64Array(M + 1), prob = new Float64Array(M + 1), nodes = [];
  let was = 0, rWas = 0, g0 = 0, rBig = 0, kBig = 0;
  for (let k = 0; k <= M; k++) {
    const s = k / M, r = far * s * s, v = radial(n, l, r), g = v * v * r * r * 2 * far * s;       // dr = 2·far·s ds
    prob[k] = v * v * r * r;
    if (k) cum[k] = cum[k - 1] + (g0 + g) / (2 * M);
    if (was * v < 0) {                            // a node since the last sample that was not zero: close in on it
      let a = rWas, b = r;
      for (let it = 0; it < 60; it++) { const c = (a + b) / 2; if (radial(n, l, c) * was > 0) a = c; else b = c; }
      nodes.push((a + b) / 2);
    }
    if (Math.abs(v) > rBig) rBig = Math.abs(v);
    if (prob[k] > prob[kBig]) kBig = k;
    if (v !== 0) { was = v; rWas = r; }           // a sample can land on a node exactly: the 6f state has one at r = 36
    g0 = g;
  }
  // the summit of r²R², from the parabola through the three samples around it
  const pm = prob[kBig - 1], p0 = prob[kBig], pp = prob[kBig + 1], d = (pm - pp) / (2 * (pm - 2 * p0 + pp));
  const holds = share => {
    let k = 1;
    while (cum[k] < share * cum[M]) k++;
    return far * ((k - 1 + (share * cum[M] - cum[k - 1]) / (cum[k] - cum[k - 1])) / M) ** 2;
  };
  const it = { out: holds(0.9995), edge: holds(0.999), peak: far * ((kBig + d) / M) ** 2, mean: (3 * n * n - l * (l + 1)) / 2,
    nodes, rBig, pBig: p0 - (pm - pp) * d / 4 };
  shellCache.set(key, it);
  return it;
}
// R_nl in whole numbers: (a/b)·√(p/q) · r^l · (c₀ + c₁r + …) · e^{−r/n}, with r in Bohr radii.

const solverApi = { radial, shell };
if (typeof module !== 'undefined' && module.exports) module.exports = solverApi; else root.Hydrogen = solverApi;
})(typeof self !== 'undefined' ? self : globalThis);
