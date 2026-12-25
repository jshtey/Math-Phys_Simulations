/* The wave equation in an empty box with its edges held at zero,
     u_tt + 2 g u_t - 2 h ∇²u_t = c² ∇²u,
   solved exactly as a sum of standing waves sin(mπx/A) sin(nπy). The box is A wide and 1 high.
   Each one swings on its own at f(m,n) = (c/2) sqrt((m/A)² + n²) and fades at the rate g + h k².
   The same box makes the picture (slowed down) and the sound (see engine.js). */
(function (root) {
  'use strict';
  function Box(A = 1.5, top = 24) {
    const ms = [], ns = [], r = [], base = 1 / (A * A) + 1;
    // Every standing wave up to `top` half-waves across the short side
    for (let n = 1; n <= top; n++) for (let m = 1; (m / A) ** 2 + n * n <= top * top; m++) {
      ms.push(m); ns.push(n); r.push(Math.sqrt(((m / A) ** 2 + n * n) / base));
    }
    const N = ms.length, mMax = Math.max(...ms);
    // re, im: a point turning in a circle for each standing wave. Its height im is how far that wave is swung out.
    const b = { A, N, m: ms, n: ns, ratio: r, re: new Float64Array(N), im: new Float64Array(N) };

    b.shape = (k, x, y) => Math.sin(ms[k] * Math.PI * x / A) * Math.sin(ns[k] * Math.PI * y);

    // A tap: a round patch (a Gaussian of radius s) gets a sudden upward speed. The surface itself doesn't jump, so the
    // sound has no click. These are the sizes of the standing waves it sets off. Dividing the speed by s keeps the
    // bump equally tall for every finger size, and the speed scales with the pitch so every pitch is equally strong.
    b.tap = (x, y, s, strength = 1) => {
      const out = new Float32Array(N), v = 0.62 * strength / s, area = 4 / A * 2 * Math.PI * s * s;
      for (let k = 0; k < N; k++) {
        const k2 = Math.PI ** 2 * ((ms[k] / A) ** 2 + ns[k] ** 2);
        out[k] = v * area * Math.exp(-k2 * s * s / 2) * b.shape(k, x, y) / r[k];
      }
      return out;
    };
    b.kick = a => { for (let k = 0; k < N; k++) b.re[k] += a[k]; };
    b.calm = () => { b.re.fill(0); b.im.fill(0); };

    // Fading rates per second. `ring` is the time the lowest note takes to fade by 60 dB (to a thousandth);
    // `tone` is the share of its fading that comes from the second loss term, which grows as frequency squared.
    b.rates = (ring, tone) => Float64Array.from(r, q => Math.log(1000) / ring * (1 - tone + tone * q * q));
    b.freqs = lowest => Float64Array.from(r, q => lowest * q);

    // Move the picture on by dt seconds, with the lowest standing wave at f swings a second; all fade together.
    b.step = (dt, f, fade) => {
      const e = Math.exp(-fade * dt);
      for (let k = 0; k < N; k++) {
        const a = 2 * Math.PI * f * r[k] * dt, c = Math.cos(a) * e, s = Math.sin(a) * e, x = b.re[k], y = b.im[k];
        b.re[k] = c * x - s * y; b.im[k] = s * x + c * y;
      }
    };
    b.at = (x, y) => { let u = 0; for (let k = 0; k < N; k++) if (b.im[k]) u += b.im[k] * b.shape(k, x, y); return u; };

    // The whole surface on a grid, corner to corner. Sum over m first and then over n: far fewer sums.
    let grid = null;
    b.field = (nx, ny, out) => {
      if (!grid || grid.nx !== nx || grid.ny !== ny) {
        grid = { nx, ny, sx: new Float32Array((mMax + 1) * nx), sy: new Float32Array((top + 1) * ny), row: new Float32Array((top + 1) * nx) };
        for (let m = 0; m <= mMax; m++) for (let i = 0; i < nx; i++) grid.sx[m * nx + i] = Math.sin(m * Math.PI * i / (nx - 1));
        for (let n = 0; n <= top; n++) for (let j = 0; j < ny; j++) grid.sy[n * ny + j] = Math.sin(n * Math.PI * j / (ny - 1));
      }
      const { sx, sy, row } = grid; row.fill(0); out.fill(0);
      for (let k = 0; k < N; k++) {
        const a = b.im[k]; if (Math.abs(a) < 1e-6) continue;
        for (let i = 0, p = ns[k] * nx, q = ms[k] * nx; i < nx; i++) row[p + i] += a * sx[q + i];
      }
      for (let n = 1; n <= top; n++) for (let j = 0; j < ny; j++) {
        const s = sy[n * ny + j];
        for (let i = 0, p = n * nx, q = j * nx; i < nx; i++) out[q + i] += s * row[p + i];
      }
      return out;
    };
    return b;
  }
  root.WaveBox = Box;
  if (typeof module !== 'undefined') module.exports = Box;
})(typeof window === 'undefined' ? globalThis : window);
