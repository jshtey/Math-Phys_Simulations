// The shared file: any land in, height, water, rain and warmth out.
const { M, Handoff, Region, SIZE, Sites, check, end, region, e } = require('./kit.js');
// Any land: a bowl on a slope with a notch at a known height
{ const nx = 40, ny = 30, cell = 100, z = new Float32Array(nx * ny); for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) z[y * nx + x] = 50 + Math.min(30, 0.5 * ((x - 20) ** 2 + (y - 15) ** 2)); for (let y = 0; y < 15; y++) z[y * nx + 20] = Math.min(z[y * nx + 20], 60 - 0.5 * Math.max(0, 9 - y));
  const L = Handoff.land({ nx, ny, cell, z }, { Router: M.Router, rain: 0.8, temp: 20 }), i = 15 * nx + 20; check('a map that is not square: a bowl fills to its notch at 60 m', L.level[i] === 60 && L.water[i] === 10 && L.body[i] >= 0, 'level ' + L.level[i]); check('  all rain leaves over the border', Math.abs(L.order.filter(k => L.to[k] === k).reduce((s, k) => s + L.flow[k], 0) / (nx * ny * cell * cell * 0.8) - 1) < 1e-5);
  check('  warmth falls 6.5 C a km', Math.abs(L.warmth(i) - (20 - 0.0065 * 50)) < 1e-6);
  const P = Handoff.piece(L, { x: 1600, y: 1300, ...SIZE }); let k = 0; for (const b of P.body) if (b >= 0) k++; check('  a finer window of it holds the lake', k > 0, k + ' cells'); }
let no = 0; for (const o of [{ n: 5, cell: 1 }, { nx: 3, ny: 3, cell: 10, z: new Float32Array(4) }]) try { Handoff.land(o, { Router: M.Router }); } catch (x) { no++; } check('a map without heights, or of the wrong size, is refused', no === 2);
for (const [seed, cause] of [[2, 'stretch'], [5, 'stretch'], [2, 'collide']]) {
  const r = region(seed, cause).age(40), m = r.m, L = r.land(), name = cause + ' ' + seed + ': '; let d = 0, w = 0, b = 0, leak = 0, wet = 0, worst = 0, k = 0, tilt = 0; const rand = M.rng(9);
  for (let i = 0; i < L.body.length; i++) if (i % L.nx && (i + 1) % L.nx && (L.body[i] === -2) !== (m.router.level[i] <= 0 && m.lake[i] > 0.01)) b++;
  check(name + 'sea and lakes are where the engine has them', b === 0);
  const T = Handoff.land(M.terrain(JSON.parse(JSON.stringify(m.save()))), { Router: M.Router }); for (let i = 0; i < L.body.length; i++) d = Math.max(d, Math.abs(T.ground[i] - L.ground[i])); check(name + 'a saved mountain gives the same land, to the rounding of its file', d < 0.31, d.toFixed(2) + ' m');
  for (let t = 0; t < 25; t++) { const P = Handoff.piece(L, { x: rand() * 25000, y: rand() * 25000, ...SIZE }), { gx, gy } = P;
    for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) { const c = j * gx + i, X = P.x + (i - 1) * 5, Y = P.y + (j - 1) * 5, h = m.heightAt(X, Y) + m.heightAt(X, Y, m.ice); if (P.ground[c] > h + 1e-3) tilt++; if ((i - 1) % 20 === 0 && (j - 1) % 20 === 0) { worst = Math.max(worst, Math.abs(P.ground[c] - h)); k++; } w = Math.max(w, Math.abs(P.warmth[c] - (L.temp - 0.0065 * P.ground[c])));
      if (P.body[c] !== -1) { wet++; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const a = i + p, s = j + q, n = s * gx + a; if (a < 0 || s < 0 || a >= gx || s >= gy || P.body[n] !== -1) continue; if (P.ground[n] < P.level[c] - 0.0101) leak++; } } } }
  check(name + '25 windows: on the land\'s own points the heights are the engine\'s', worst < 1e-3 && k > 900, k + ' points, worst ' + e(worst) + ' m'); check(name + 'the finer ground is never above the engine\'s; only rivers are cut in', tilt === 0); check(name + 'no lake and no sea can leak in the finer map (1 cm, the engine\'s own limit for a lake)', leak === 0 && wet > 0, wet + ' wet cells'); check(name + 'warmth fits the height', w < 1e-4); }
end();
