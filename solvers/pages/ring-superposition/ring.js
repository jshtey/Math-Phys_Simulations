/* Solver 18 on the Solver map. Global Ring, or require() in Node.
   Lines 173 to 259 of Ring (index.html) (private page, version 1798100605-7999), unchanged.
   Only this note, the wrapper around the copy and the export at the end were added. */
(function (root) {
//PHYS-BEGIN
// psi(phi, tau) = (1/sqrt(2 pi)) sum_m c_m exp(i(m phi - m^2 tau)),  tau = eps t / hbar,  eps = hbar^2 / 2I
const TAU = 2*Math.PI, ISQ = 1/Math.sqrt(TAU), M = 10, NM = 2*M + 1;
const gcd = (a, b) => b ? gcd(b, a % b) : a;
const wrap2 = t => { t %= TAU; return t < 0 ? t + TAU : t; };
const wrapPi = t => { t = wrap2(t); return t > Math.PI ? t - TAU : t; };
const tabs = new Map();
const tab = N => {
  let t = tabs.get(N);
  if (!t){ t = {c:new Float64Array(N), s:new Float64Array(N)}; for (let j = 0; j < N; j++){ t.c[j] = Math.cos(TAU*j/N); t.s[j] = Math.sin(TAU*j/N); } tabs.set(N, t); }
  return t;
};
const Q = {
  coeffs(a, th){
    let n2 = 0; for (let k = 0; k < NM; k++) n2 += a[k]*a[k];
    const C = {act:[], cr:new Float64Array(NM), ci:new Float64Array(NM), p:new Float64Array(NM), th:Float64Array.from(th)};
    if (n2 < 1e-12) return C;
    const r = 1/Math.sqrt(n2);
    for (let k = 0; k < NM; k++) if (a[k] > 0){ C.act.push(k); C.cr[k] = a[k]*r*Math.cos(th[k]); C.ci[k] = a[k]*r*Math.sin(th[k]); C.p[k] = a[k]*a[k]/n2; }
    return C;
  },
  buf: N => ({re:new Float64Array(N), im:new Float64Array(N), dre:new Float64Array(N), dim:new Float64Array(N)}),
  frame(C, tau, N, o){ // psi and dpsi/dphi at phi_j = 2 pi j / N
    const T = tab(N);
    o.re.fill(0); o.im.fill(0); o.dre.fill(0); o.dim.fill(0);
    for (const k of C.act){
      const m = k - M, w = -m*m*tau, cw = Math.cos(w), sw = Math.sin(w);
      const cr = C.cr[k]*cw - C.ci[k]*sw, ci = C.cr[k]*sw + C.ci[k]*cw, step = ((m % N) + N) % N;
      for (let j = 0, i = 0; j < N; j++){
        const r = cr*T.c[i] - ci*T.s[i], q = cr*T.s[i] + ci*T.c[i];
        o.re[j] += r; o.im[j] += q; o.dre[j] -= m*q; o.dim[j] += m*r;
        i += step; if (i >= N) i -= N;
      }
    }
    for (let j = 0; j < N; j++){ o.re[j] *= ISQ; o.im[j] *= ISQ; o.dre[j] *= ISQ; o.dim[j] *= ISQ; }
    return o;
  },
  carpet(C, tau0, tau1, W, H){ // rows of sqrt(2pi)*psi at pixel centres; maxP is the true max of |psi|^2
    const re = new Float32Array(W*H), im = new Float32Array(W*H), T = tab(W), n = C.act.length, ms = C.act.map(k => k - M);
    const br = new Float64Array(n), bi = new Float64Array(n), rr = new Float64Array(W), ri = new Float64Array(W);
    C.act.forEach((k, j) => { const h = Math.PI*ms[j]/W, c = Math.cos(h), s = Math.sin(h); br[j] = C.cr[k]*c - C.ci[k]*s; bi[j] = C.cr[k]*s + C.ci[k]*c; });
    let maxP = 0;
    for (let y = 0; y < H; y++){
      const tau = tau0 + (tau1 - tau0)*(y + 0.5)/H;
      rr.fill(0); ri.fill(0);
      for (let j = 0; j < n; j++){
        const m = ms[j], w = -m*m*tau, cw = Math.cos(w), sw = Math.sin(w);
        const cr = br[j]*cw - bi[j]*sw, ci = br[j]*sw + bi[j]*cw, step = ((m % W) + W) % W;
        for (let x = 0, i = 0; x < W; x++){ rr[x] += cr*T.c[i] - ci*T.s[i]; ri[x] += cr*T.s[i] + ci*T.c[i]; i += step; if (i >= W) i -= W; }
      }
      const o = y*W;
      for (let x = 0; x < W; x++){ re[o + x] = rr[x]; im[o + x] = ri[x]; const P = rr[x]*rr[x] + ri[x]*ri[x]; if (P > maxP) maxP = P; }
    }
    return {re, im, W, H, maxP:maxP/TAU};
  },
  stats(C, maxD, coarse){ // scales over one full revival period, on a grid that includes t = 0, T/2 and phi = pi
    if (!C.act.length) return {maxP:1/TAU, maxA:ISQ, maxJ:0};
    const N = coarse ? 64 : 96, rows = maxD ? 2*Math.max(coarse ? 40 : 80, Math.min(coarse ? 128 : 512, 8*maxD)) : 1, o = Q.buf(N);
    let maxP = 0, maxJ = 0;
    for (let r = 0; r < rows; r++){
      Q.frame(C, TAU*r/rows, N, o);
      for (let j = 0; j < N; j++){
        const P = o.re[j]*o.re[j] + o.im[j]*o.im[j], J = Math.abs(o.re[j]*o.dim[j] - o.im[j]*o.dre[j]);
        if (P > maxP) maxP = P;
        if (J > maxJ) maxJ = J;
      }
    }
    return {maxP, maxA:Math.sqrt(maxP), maxJ};
  },
  summary(C){
    const ms = C.act.map(k => k - M), n = ms.length, S = {n, Lz:0, L2:0, g:0, maxD:0, speeds:0, kind:'empty', two:null};
    C.act.forEach((k, j) => { S.Lz += ms[j]*C.p[k]; S.L2 += ms[j]*ms[j]*C.p[k]; });
    S.E = S.L2; S.dL = Math.sqrt(Math.max(0, S.L2 - S.Lz*S.Lz));
    const sp = new Set();
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++){
      const d = Math.abs(ms[i]*ms[i] - ms[j]*ms[j]); sp.add(ms[i] + ms[j]);
      if (d){ S.g = gcd(S.g, d); S.maxD = Math.max(S.maxD, d); }
    }
    S.speeds = sp.size;
    S.kind = !n ? 'empty' : !S.g ? (n === 1 ? 'eigen' : 'standing') : n === 2 ? 'travel' : 'shape';
    if (n === 2){
      const [k1, k2] = C.act, m1 = k1 - M, m2 = k2 - M, c1 = Math.sqrt(C.p[k1]), c2 = Math.sqrt(C.p[k2]);
      S.two = {m1, m2, c1, c2, th:wrapPi(C.th[k2] - C.th[k1]), A:2*c1*c2, k:m2 - m1, D:m2*m2 - m1*m1, v:m1 + m2};
    }
    return S;
  }
};

const solverApi = { Q, NM, M };
if (typeof module !== 'undefined' && module.exports) module.exports = solverApi; else root.Ring = solverApi;
})(typeof self !== 'undefined' ? self : globalThis);
