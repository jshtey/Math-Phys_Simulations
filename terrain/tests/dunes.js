/* Tests of dunes.js against known answers. node terrain/tests/dunes.js [part]   parts: exact, barchan, winds, finger, plants */
'use strict';
const Dunes = require('../engine/dunes.js'), { check, note, rng } = require('./tools.js'), part = process.argv[2], on = p => !part || part === p, C = Dunes.C;
const flat = (n, m, r, a) => Float32Array.from({ length: n * n }, () => m + (r ? (r() - 0.5) * a : 0));
const heap = (n, cell, R, H, cx, cy) => { const s = new Float32Array(n * n); for (let i = 0; i < n * n; i++) { const r = Math.hypot(i % n - cx, (i / n | 0) - cy) * cell / R; if (r < 1) s[i] = H * Math.cos(r * Math.PI / 2) ** 2; } return s; };

if (on('exact')) {
  // 1. Growth and speed of small waves on flat sand against the exact answer of the same equations (Gadal et al. 2019)
  for (const [m1, m2, from] of [[2, 0, 270], [4, 0, 270], [2, 1, 270], [2, 2, 270], [2, 0, 90], [0, 2, 0]]) {
    const n = 128, cell = 1, L = 3, d = new Dunes({ n, cell, sand: new Float32Array(n * n), wind: 8, winds: [{ from, share: 1 }], lag: L }), f = 2 * Math.PI / (n * cell), kx = m1 * f, ky = m2 * f, a = 1e-2;
    for (let i = 0; i < n * n; i++) d.sand[i] = 5 + a * Math.cos(kx * (i % n) + ky * (i / n | 0));
    const amp = () => { let c = 0, s = 0; for (let i = 0; i < n * n; i++) { const p = kx * (i % n) + ky * (i / n | 0); c += d.sand[i] * Math.cos(p); s += d.sand[i] * Math.sin(p); } return [c, s].map(v => v * 2 / (n * n)); };
    const g = d.gale, Q = C.cs * C.air / C.g * g.ut * g.u ** 2 / C.bulk * 365.25 * 86400 * g.f, k = Math.hypot(kx, ky), W = -from * Math.PI / 180, ang = Math.abs(Math.acos(Math.min(1, Math.abs(kx * Math.sin(W) + ky * Math.cos(W)) / k)));
    d.stepOnce = dt => { d.blow(d.winds[0], dt); }; for (let t = 0; t < 3; t++) d.stepOnce(1e-4); const [c0, s0] = amp(), T = 0.005; for (let t = 0; t < 50; t++) d.stepOnce(T / 50); const [c1, s1] = amp();
    const grow = Math.log(Math.hypot(c1, s1) / Math.hypot(c0, s0)) / T, turn = Math.atan2(s1 * c0 - c1 * s0, c1 * c0 + s1 * s0) / T, e = Dunes.linear(k * L, ang, g.u / g.ut), G = e.grow * Q / (L * L), V = e.speed * Q / L * k * (from === 90 ? -1 : 1);
    check(`small wave ${m1},${m2}, wind from ${from}: growth ${grow.toFixed(2)} against ${G.toFixed(2)} a year`, Math.abs(grow - G) < 0.12 * Math.max(Math.abs(G), 0.1 * Math.abs(V))); check(`   and turning ${turn.toFixed(2)} against ${V.toFixed(2)} rad a year`, Math.abs(turn - V) < 0.12 * Math.abs(V)); }
  // 2. The gale carries what all Rayleigh winds carry together
  { const mean = 7, c = C, k = 0.4 / Math.log(10 / c.z0), g = Dunes.gale(mean); let s = 0; const du = 0.001; for (let U = du / 2; U < 60; U += du) { const p = Math.PI * U / (2 * mean * mean) * Math.exp(-Math.PI * U * U / (4 * mean * mean)); s += p * Math.max(0, (k * U) ** 2 - g.ut ** 2) * du; } check(`one gale for all winds: ${(g.f * (g.u ** 2 - g.ut ** 2)).toExponential(4)} against ${s.toExponential(4)}`, Math.abs(g.f * (g.u ** 2 - g.ut ** 2) / s - 1) < 1e-4); }
  // 3. Sand adds up, wrapping and open; and never goes below zero
  for (const open of [false, true]) { const r = rng(4), d = new Dunes({ n: 64, cell: 5, sand: flat(64, 2, r, 2), wind: 8, open, winds: [{ from: 250, share: 2 }, { from: 20, share: 1 }, { from: 137, share: 1 }] }), a = d.total(); d.advance(30); const gap = (d.total() + d.out - a) / a; let low = 0; for (const v of d.sand) low = Math.min(low, v); check(`sand after 30 years, ${open ? 'open' : 'wrapping'} edges: off by ${gap.toExponential(1)} of all sand`, Math.abs(gap) < 3e-6 && low >= 0); }
  // 4. A heap of dry sand rests at 34 degrees
  { const d = new Dunes({ n: 64, cell: 1, sand: heap(64, 1, 10, 30, 32, 32) }); while (d.slip(20)); let top = 0; for (let y = 1; y < 63; y++) for (let x = 1; x < 63; x++) { const i = y * 64 + x; if (d.sand[i] > 0) top = Math.max(top, d.sand[i] - d.sand[i + 1], d.sand[i] - d.sand[i + 64]); } check(`steepest slope left in a slumped heap: ${(Math.atan(top) * 180 / Math.PI).toFixed(1)} degrees`, top < C.repose * 1.01); }
}
if (on('barchan')) {
  // 5. One wind, one heap on bare ground: a barchan. Against La Joya, Peru: W = 8.8 + 8.6 H (Andreotti, Claudin and Douady 2002, arXiv cond-mat/0201103)
  const out = []; for (const [R, H] of [[40, 8], [70, 14]]) { const n = 128, cell = R / 10, d = new Dunes({ n, cell, sand: heap(n, cell, R, H, 64, 64), wind: 7, winds: [{ from: 270, share: 1 }] });
    // follow the dune; sand that leaks from the horns comes round and feeds it again
    const at = () => { let c = 0, s = 0, hc = 0, m = 0; for (let i = 0; i < n * n; i++) { const p = 2 * Math.PI * (i % n) / n, w = d.sand[i] > 0.5 ? d.sand[i] : 0; c += w * Math.cos(p); s += w * Math.sin(p); m += w; } return Math.atan2(s, c) / 2 / Math.PI * n * cell; };
    d.advance(12); let x0 = at(), t0 = d.year, way = 0; for (let t = 0; t < 8; t++) { d.advance(0.5); let x = at(), q = x - x0; q -= Math.round(q / n / cell) * n * cell; way += q; x0 = x; }
    const s = d.shape(); let wide = 0, rows = new Set(), mid = [], horn = []; const top = s.top;
    // the dune itself: the piece of sand over 0.5 m deep that holds the crest
    { let i0 = 0; for (let i = 0; i < n * n; i++) if (d.sand[i] > d.sand[i0]) i0 = i; const seen = new Uint8Array(n * n), todo = [i0]; seen[i0] = 1; rows.clear(); const px = i0 % n, py = i0 / n | 0, tip = new Map(); while (todo.length) { const i = todo.pop(), x = i % n, y = i / n | 0, dx = ((x - px + n * 1.5) % n - n / 2) * cell; rows.add(y); tip.set(y, Math.max(tip.has(y) ? tip.get(y) : -1e9, dx)); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = ((y + b + n) % n) * n + (x + a + n) % n; if (!seen[j] && d.sand[j] > 0.5) { seen[j] = 1; todo.push(j); } } } for (const [y, v] of tip) (Math.abs(y - py) < 3 ? mid : horn).push(v); } wide = rows.size * cell; const speed = way / (d.year - t0); out.push({ H: top, W: wide, c: speed }); const want = 8.8 + 8.6 * top; note(`heap ${H} m: dune ${top.toFixed(1)} m high, ${wide.toFixed(0)} m wide, field line gives ${want.toFixed(0)}; moves ${speed.toFixed(1)} m a year; horns ${(Math.max(...horn) - Math.max(...mid)).toFixed(0)} m ahead`);
    check(`barchan width within 35% of the Peru line`, Math.abs(wide / want - 1) < 0.35); check('its horns point downwind', Math.max(...horn) > Math.max(...mid) + cell); }
  check(`the small one is faster: ${out[0].c.toFixed(1)} against ${out[1].c.toFixed(1)} m a year (field: speed = Q / (H0 + H))`, out[0].c > out[1].c * 1.2);
}
const bimodal = th => [{ from: 270 - th / 2, share: 1 }, { from: 270 + th / 2, share: 1 }], off = (a, b) => { const d = Math.abs(((a - b) % 180 + 180) % 180); return Math.min(d, 180 - d); };
if (on('winds')) {
  // 6. Deep sand under two equal winds: crests across the mean wind when they are less than 90 degrees apart, along it when more (Rubin and Hunter 1987, in Kok et al.)
  for (const [th, want] of [[0, 0], [60, 0], [130, 90], [150, 90]]) { const n = 64, r = rng(7), d = new Dunes({ n, cell: 6, sand: flat(n, 12, r, 0.3), wind: 8, winds: th ? bimodal(th) : [{ from: 270, share: 1 }], turn: 0.5 }); d.advance(20); const s = d.shape(); note(`${th} degrees apart: crests run ${s.crest.toFixed(0)} from north, ${(s.lined * 100).toFixed(0)}% lined up, ${s.top.toFixed(1)} m of sand at the top`); check(`   expected ${want}`, off(s.crest, want) < 20 && s.lined > 0.2); }
}
if (on('finger')) {
  // 7. Little sand, two winds 120 degrees apart, one blowing twice as much: a dune grows a finger at tan a = sin th / (sqrt N + cos th) from the main wind (Courrech du Pont et al. 2014, as quoted in arXiv 1912.02722)
  { const n = 128, cell = 4, th = 120, N = 2, d = new Dunes({ n, cell, open: true, sand: heap(n, cell, 70, 18, 35, 35), wind: 7, winds: [{ from: 270, share: 2 }, { from: 270 + th, share: 1 }], turn: 0.5 }), want = Math.atan2(Math.sin(th * Math.PI / 180), Math.sqrt(N) + Math.cos(th * Math.PI / 180)) * 180 / Math.PI; d.advance(12);
    let top = 0; for (let i = 0; i < n * n; i++) if (d.sand[i] > d.sand[top]) top = i; const S = new Uint8Array(n * n), q = [top]; S[top] = 1; while (q.length) { const i = q.pop(); for (const e of [1, -1, n, -n, n + 1, n - 1, 1 - n, -n - 1]) { const j = i + e; if (j >= 0 && j < n * n && !S[j] && d.sand[j] > 0.5) { S[j] = 1; q.push(j); } } }   // the one connected dune
    let xx = 0, yy = 0, xy = 0, mx = 0, my = 0, m = 0; for (let i = 0; i < n * n; i++) if (S[i]) { m++; mx += i % n; my += i / n | 0; } mx /= m; my /= m; for (let i = 0; i < n * n; i++) if (S[i]) { const x = i % n - mx, y = (i / n | 0) - my; xx += x * x; yy += y * y; xy += x * y; }
    const dir = Math.atan2(2 * xy, xx - yy) / 2 * 180 / Math.PI, lam = Math.sqrt(((xx + yy) / 2 + Math.hypot((xx - yy) / 2, xy)) / ((xx + yy) / 2 - Math.hypot((xx - yy) / 2, xy))); note(`finger: ${dir.toFixed(0)} degrees from the main wind, theory ${want.toFixed(0)}; ${lam.toFixed(1)} times as long as wide`); check('finger within 15 degrees of theory', off(dir, want) < 15 && lam > 1.5); }
}
if (on('plants')) {
  // 8. Growing plants stop a barchan when Q / (V^(1/3) Vv) is under about 0.5 (Duran and Herrmann 2006)
  for (const th of [0.2, 1.5]) { const n = 128, cell = 5, run = green => { const d = new Dunes({ n, cell, sand: heap(n, cell, 45, 9, 40, 64), wind: 8, winds: [{ from: 270, share: 1 }], plants: green ? new Float32Array(n * n) : null }); let V = 0; for (const s of d.sand) V += s * cell * cell; const Q = d.Q * d.gale.f; d.advance(4); d.grow = Q / (Math.cbrt(V) * th); const x = () => { let c = 0, s = 0; d.sand.forEach((v, i) => { const w = v * v * v; c += w * Math.cos(2 * Math.PI * (i % n) / n); s += w * Math.sin(2 * Math.PI * (i % n) / n); }); return Math.atan2(s, c) / 2 / Math.PI * n * cell; }; d.advance(7); let a = x(), way = 0; for (let t = 0; t < 8; t++) { d.advance(0.25); const b = x(); let q = b - a; q -= Math.round(q / n / cell) * n * cell; way += q; a = b; } return way / 2; }; const bare = run(false), green = run(true); note(`fixation index ${th}: speed ${green.toFixed(1)} m a year with plants, ${bare.toFixed(1)} without`); check(th < 0.5 ? '   plants stop it (speed under 0.2 of bare)' : '   it keeps moving', th < 0.5 ? green < 0.2 * bare : green > 0.2 * bare); }
}
