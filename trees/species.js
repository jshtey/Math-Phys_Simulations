/* Reads from a grown tree what a forester measures on a real one, and says how close the two are. No growth and no genes in here.
   measure(t): numbers.   compare(m, wants): one line for each measurement.   Used by the page and by species-search.js; the published numbers are in species-data.js. */
(function (root) {
  'use strict';
  const PI = Math.PI, DEG = 180 / PI;
  /* height, wide: m.  trunk: m across at 1.3 m above the ground (all stems together, as foresters add them: root of the summed squares).  base: height of the lowest leaves over the height (5% of the leaves are lower).
     widest: how high the widest part of the crown is, 0 to 1 of the crown.  top: width near the top of the crown over the greatest width.  angle: of the main branches where they leave the trunk, degrees from straight up.
     hang: share of the leaves on shoots that point down.  wood: kg dry over m3 fresh.  leaf: m2.  life: years.  lai: leaf area over ground under the crown.  side: number of living branches on the trunk.
     lean: how far the top is off to the side, over the height.  straight: length of the trunk over the height.  even: least over greatest reach of the crown in 8 directions.  stems: at 45% of the height.  poles: the same with every thin shoot counted.  cone, dome, egg: mean difference from that outline. */
  function measure(t) {
    const n = t.n, A = new Float64Array(n), { p, x, y, z, dz, len, area, many, span, axis } = t; let H = 0.01, sum = 0, hang = 0, size = 0, life = 0, vol = 0, kg = 0, best = 0, blades = 0;
    for (let i = 0; i < n; i++) { const b = t.flat[i] * len[i]; A[i] = t.leaf[i] + b; blades += b; sum += A[i]; if (z[i] > H) { H = z[i]; best = i; } if (dz[i] < -0.2) hang += A[i]; size += t.leaf[i] * Math.log(t.size[i] || 1); life += t.leaf[i] * t.life[i] / 4; const v = area[i] * len[i]; vol += v; kg += v * t.rho[i]; }
    const leafy = sum - blades || 1e-9, order = Array.from({ length: n }, (_, i) => i).filter(i => A[i] > 0).sort((a, b) => z[a] - z[b]); let c = 0, low = 0; for (const i of order) { c += A[i]; if (c >= 0.05 * sum) { low = z[i]; break; } }
    const reach = new Float64Array(8), rows = Array.from({ length: 6 }, () => []); for (let i = 0; i < n; i++) { const s = span[i] * 1.2 + (A[i] ? 0.5 * Math.sqrt(t.size[i]) : 0); for (let k = 0; k < 8; k++) reach[k] = Math.max(reach[k], x[i] * Math.cos(k * PI / 4) + y[i] * Math.sin(k * PI / 4) + s); if (A[i] && z[i] >= low) rows[Math.min(5, Math.floor((z[i] - low) / (H - low + 1e-6) * 6))].push([Math.hypot(x[i], y[i]) + s * 0.7, A[i]]); }
    const edge = rows.map(r => { let a = 0, f = 0; r.sort((p, q) => p[0] - q[0]); for (const e of r) a += e[1]; for (const e of r) { f += e[1]; if (f >= 0.9 * a) return e[0]; } return 0; }), most = Math.max(...edge, 1e-6); let wide = 0; for (const r of reach) wide += r / 4;
    let stem = 0; const cut = 1.3; for (let i = 0; i < n; i++) { const z0 = p[i] < 0 ? 0 : z[p[i]]; if (z0 <= cut && z[i] > cut) stem = Math.max(stem, area[i]); } let sq = 0; for (let i = 0; i < n; i++) { const z0 = p[i] < 0 ? 0 : z[p[i]]; if (z0 <= cut && z[i] > cut && area[i] > 0.05 * stem) sq += area[i]; }
    const trunk = new Uint8Array(n); for (let i = best; i >= 0; i = p[i]) trunk[i] = 1; const far = new Float64Array(n), first = new Map(); for (let i = n - 1; i >= 0; i--) { far[i] += len[i]; if (p[i] >= 0) far[p[i]] = Math.max(far[p[i]], far[i]); }
    let w = 0, ang = 0, side = 0; const fork = new Set(); for (let i = 1; i < n; i++) if (!trunk[i] && trunk[p[i]] && far[i] > 0.12 * H * 0.5 && z[i] > 0.3) { let k = i, L = 0, ex = x[i], ey = y[i], ez = z[i]; ex -= x[p[i]]; ey -= y[p[i]]; ez -= z[p[i]]; ang += Math.atan2(Math.hypot(ex, ey), ez) * DEG; w++; side += Math.max(1, many[i]); }
    let r0 = 1e9, r1 = 1e-6; for (const r of reach) { r0 = Math.min(r0, r); r1 = Math.max(r1, r); } let mid = 0, stems = 0, poles = 0; const half = 0.45 * H, over = i => (p[i] < 0 ? 0 : z[p[i]]) <= half && z[i] > half; for (let i = 0; i < n; i++) if (over(i)) { mid = Math.max(mid, area[i] / many[i]); poles += many[i]; } for (let i = 0; i < n; i++) if (over(i) && area[i] / many[i] > 0.15 * mid) stems += many[i];
    let L = 0; for (let i = best; i >= 0; i = p[i]) L += len[i]; const leafRow = rows.map(r => r.reduce((a, e) => a + e[1], 0) / (sum || 1)), out = edge.map((e, k) => leafRow[k] < 0.02 ? 0 : e / most), shape = k => OUTLINE[k].reduce((a, v, j) => a + Math.abs(v - out[j]) / 6, 0);
    return { lean: Math.hypot(x[best], y[best]) / H, straight: L / H, even: r0 / r1, stems, poles, cone: shape('cone'), dome: shape('dome'), egg: shape('egg'), height: H, trunk: 2 * Math.sqrt(sq / PI), wide, base: low / H, widest: (edge.indexOf(most) + 0.5) / 6, top: edge[5] / most, edge, angle: w ? ang / w : NaN, hang: sum ? hang / sum : 0, wood: vol ? kg / vol : 0, leaf: blades > leafy ? NaN : Math.exp(size / leafy), life: life / leafy, area: sum, lai: sum / (PI * wide * wide / 4 + 1e-6), side, kg: t.mass() };
  }
  /* Crown outlines, from the lowest leaves to the top in six steps, 1 is the greatest width. CHOSEN, for pages that give only a word. */
  const OUTLINE = { cone: [1, 0.85, 0.68, 0.5, 0.32, 0.14], dome: [0.75, 0.97, 1, 0.97, 0.85, 0.55], egg: [0.8, 1, 0.95, 0.8, 0.6, 0.3] };
  const SHARE = new Set(['lean', 'even', 'cone', 'dome', 'egg', 'base', 'widest', 'top', 'hang']);            // compared by difference; all others by ratio
  /* How far a value is outside the published range: 0 inside it; for sizes ln(ratio) to the nearer end; for shares the difference; for angles degrees / 60. */
  function miss(key, v, lo, hi) { if (!isFinite(v)) return 9; if (SHARE.has(key)) return Math.max(0, lo - v, v - hi) * 1.5; if (key === 'angle') return Math.max(0, lo - v, v - hi) / 60; v = Math.max(v, 1e-9); return Math.max(0, Math.log(lo / v), Math.log(v / hi)); }
  /* inside: in the range.  close: within about 15% of it (shares 0.1, angles 8 degrees).  far: more. */
  const word = d => d <= 1e-9 ? 'inside' : d <= 0.14 ? 'close' : 'far';
  /* The published range for this tree. A curve gives the crown width for the trunk it has. */
  function range(w, m) { if (Array.isArray(w)) return [w[0], w[1], w[2]]; const D = m.trunk, [a, b, c, p] = w.curve, v = a + b * Math.pow(D, p) + c * D * D; return [v * (1 - w.spread), v * (1 + w.spread), w.note]; }
  function compare(m, wants) { return Object.keys(wants).map(k => { const [lo, hi, note] = range(wants[k], m), d = miss(k, m[k], lo, hi); return { key: k, got: m[k], lo, hi, note, off: d, word: word(d) }; }); }
  const api = { measure, compare, range, miss, word };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TreeSpecies = api;
})(typeof self !== 'undefined' ? self : globalThis);
