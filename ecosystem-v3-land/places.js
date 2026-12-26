/* places.js: cuts a land into places where herds can live. No page code.

     const P = Places(land, { block: 4 });       // land from handoff.js. block: land points along one side of a square. where(i), if given: which points count at all

   A place is not a square but one connected piece of dry land inside a square. A strait inside a square makes two places of it, so nobody can leak
   through deep water. Two land points are connected when they lie side by side and both can be walked on: no ice, and water under WADE m.
   Points that touch only at a corner are not connected. Each land point stands for the ground halfway to its neighbors.

   count           number of places
   place[i]        place of land point i, -1: deep water, ice, or the outer two rows of the land (a mountain's outer ring is not land)
   points[p]       land points in place p               squares[p]   the same in the ecosystem's squares of 25 m2
   height, rain    means over its points, m and m a year                x, y      its middle, in land points
   links           pairs of neighboring places [a, b, ...]              width     meters of border that can be walked over, far: meters between their middles */
(function (root) {
'use strict';
const WADE = 0.6, ICE = 5, RIM = 2;          // CHOSEN. 0.6 m is where the ecosystem's rule stops an animal of 300 kg, its largest. Under 5 m of ice something may still live
function Places(L, o) {
  const { nx, ny, cell } = L, N = nx * ny, block = o && o.block || 4, where = o && o.where, place = new Int32Array(N).fill(-1), points = [], height = [], rain = [], X = [], Y = [], queue = new Int32Array(block * block);
  const dry = i => { const x = i % nx, y = i / nx | 0; return (!where || where(i)) && x >= RIM && y >= RIM && x < nx - RIM && y < ny - RIM && L.ice[i] <= ICE && !(L.body[i] !== -1 && L.water[i] > WADE); };
  const squareOf = i => ((i / nx | 0) - RIM) / block | 0, columnOf = i => (i % nx - RIM) / block | 0;
  for (let v = 0; RIM + v * block < ny - RIM; v++) for (let u = 0; RIM + u * block < nx - RIM; u++) for (let b = 0; b < block; b++) for (let a = 0; a < block; a++) {
    const s = (RIM + v * block + b) * nx + RIM + u * block + a; if (RIM + u * block + a >= nx - RIM || RIM + v * block + b >= ny - RIM || place[s] >= 0 || !dry(s)) continue; const p = points.length; let n = 0, q = 0, h = 0, r = 0, x = 0, y = 0; place[s] = p; queue[n++] = s;
    while (q < n) { const i = queue[q++]; h += L.ground[i]; r += L.rain[i]; x += i % nx; y += i / nx | 0; for (const j of [i - 1, i + 1, i - nx, i + nx]) if (dry(j) && place[j] < 0 && columnOf(j) === u && squareOf(j) === v) { place[j] = p; queue[n++] = j; } }
    points.push(n); height.push(h / n); rain.push(r / n); X.push(x / n); Y.push(y / n); }
  const open = new Map(), links = [], width = [], far = [];
  for (let i = 0; i < N; i++) { const p = place[i]; if (p < 0) continue; for (const j of [i + 1, i + nx]) { const q = place[j]; if (q === undefined || q < 0 || q === p) continue; const a = Math.min(p, q), b = Math.max(p, q), key = a * 1e6 + b; open.set(key, (open.get(key) || 0) + cell); } }
  for (const [key, w] of open) { const a = Math.floor(key / 1e6), b = key % 1e6; links.push(a, b); width.push(w); far.push(Math.max(cell, Math.hypot(X[a] - X[b], Y[a] - Y[b]) * cell)); }
  return { count: points.length, block, cell, nx, ny, place, points: Float64Array.from(points), squares: Float64Array.from(points, v => v * cell * cell / 25), height: Float64Array.from(height), rain: Float64Array.from(rain), x: Float64Array.from(X), y: Float64Array.from(Y), links: Int32Array.from(links), width: Float64Array.from(width), far: Float64Array.from(far) };
}
Object.assign(Places, { WADE, ICE, RIM });
if (typeof module !== 'undefined' && module.exports) module.exports = Places; else root.Places = Places;
})(typeof self !== 'undefined' ? self : this);
