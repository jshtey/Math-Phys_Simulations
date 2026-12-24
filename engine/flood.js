/* flood.js: where the land meets the water. Opens a saved mountain terrain and floods it. No page code, no libraries.
   Load mountain.js and water.js first (in Node: Flood.use(Mountain, Water)).

     const f = Flood.open(json, { storm: 30, season: 'summer' });          // the whole map, on its own cells
     const f = Flood.open(json, { x: 20000, y: 16000, size: 8000, cell: 40, storm: 30 });   // a finer piece of it
     f.water.advance(3600);              // f.water is a Water, ready for WaterGPU.start too
     f.storm(0);                         // the rain stops; ice melt goes on
     Flood.toTerrain(f.water, json)      // the flooded ground back in the mountain-terrain format (whole map, own cells)

   A terrain from V2 has a sea at height 0. It is held there, unless sea: false (then it can slosh) or another level is given.
   Its map can be a slice of a longer range: then no water leaves on the two cut sides. The file does not say which they are
   (unless it has `wall`), so they are found as mountain.js finds them, from the first random number of the seed.
   Rain keeps the pattern of the terrain's yearly rain, scaled so its map mean is the storm asked for (chosen). It falls as
   snow and stays where the air is below 0 C, with a mix up to 2 C, the rule of mountain.js. Bare ice melts by degree-days
   with the numbers of mountain.js. Water runs on top of the ice. Snow on the ground does not melt: the format does not hold it.
   Rivers that enter a piece bring the steady flow of all rain and melt upstream (chosen: no delay, and lakes upstream are full).
   SOURCE: snow and melt numbers are mountain.js's own (its header names the papers). CHOSEN: 0.91, ice over water density. */
(function (root) {
'use strict';
let M = root.Mountain, W = root.Water;
const SEASONS = { summer: 1, mean: 0, winter: -1 };
// The cut sides of a V2 map: 'x' (west and east), 'y' (north and south) or null
function cut(json) { return json.wall !== undefined ? json.wall : json.low === undefined || !json.cause || json.cause === 'none' || json.cause === 'hotspot' || !M.rng ? null : M.rng(json.seed)() < 0.5 ? 'y' : 'x'; }
// Which cells of the whole map are sea: ground below the level that joins the map's edge, not counting the cut sides
function seaCells(z, n, level, wall) { const r = new Uint8Array(n * n), q = [], take = c => { if (!r[c] && z[c] < level) { r[c] = 1; q.push(c); } }; for (let k = 1; k < n - 1; k++) { if (wall !== 'y') { take(k); take(n * n - 1 - k); } if (wall !== 'x') { take(k * n); take(k * n + n - 1); } }
  for (let k = 0; k < q.length; k++) { const c = q[k], i = c % n; if (i) take(c - 1); if (i < n - 1) take(c + 1); if (c >= n) take(c - n); if (c < n * n - n) take(c + n); } return r; }
// The outermost cells of the cut sides and their neighbors inside. mountain.js makes them copies (its ring()), but later steps leave odd heights there that it never uses
function rim(n, wall) { const r = [], N = n * n; if (wall) for (let k = 0; k < n; k++) r.push(...(wall === 'x' ? [[k * n, k * n + 1], [k * n + n - 1, k * n + n - 2]] : [[k, k + n], [N - n + k, N - 2 * n + k]])); return r; }
// Refuse a file this engine or the loaded mountain.js cannot read right. V1 reads a V2 file about 11 km too high without a word
function known(json) { if (json.heightAt) return; if (json.format !== 'mountain-terrain') throw new Error('Not a saved mountain terrain'); if (json.version !== 1 && json.version !== 2) throw new Error('This terrain is version ' + json.version + ', and this engine knows versions 1 and 2'); if (json.version === 2 && !M.causes) throw new Error('This terrain is from V2 of the mountain simulator: load its plates.js and mountain.js'); }
function open(json, o) {
  M = M || root.Mountain; W = W || root.Water; if (!M || !W) throw new Error('Load mountain.js and water.js first');
  o = Object.assign({ storm: 0, season: 'summer', lakes: true, melt: true, inflow: true }, o); known(json); const T = json.heightAt ? json : M.terrain(json), wall = cut(json), n = T.n, C = M.constants, N = n * n, top = T.z.map((v, i) => v + T.ice[i]);
  const whole = !o.size && !o.cell, cell = o.cell || T.cell, x0 = o.x || 0, y0 = o.y || 0, size = o.size || (n - 1) * T.cell - Math.max(x0, y0), nx = whole ? n : Math.floor(size / cell + 1e-6) + 1, at = whole ? a => Float64Array.from(a) : a => { const r = new Float64Array(nx * nx); for (let j = 0; j < nx; j++) for (let i = 0; i < nx; i++) r[j * nx + i] = M.sample(a, n, T.cell, x0 + i * cell, y0 + j * cell); return r; };
  const lake = Float32Array.from(T.lake); if (wall) for (const [e, i] of rim(n, wall)) { top[e] = top[i]; lake[e] = lake[i]; }   // before anything reads them
  const far = (n - 1) * T.cell - cell, closed = (a, low) => wall === a && (whole || (low ? (a === 'x' ? x0 : y0) <= 0 : (a === 'x' ? x0 : y0) + (nx - 1) * cell >= far)) ? 'wall' : 'open';
  // rain and melt over the whole map, mm/h
  let mean = 0; for (const p of T.rainfall) mean += p / N; const warm = SEASONS[o.season] * C.season, wet = new Float32Array(N), melt = new Float32Array(N);
  for (let i = 0; i < N; i++) { const t = T.temp - T.lapse * top[i] + warm; wet[i] = T.rainfall[i] / mean * Math.min(1, Math.max(0, t / 2)); if (o.melt && T.ice[i] > 0) melt[i] = Math.max(0, t) * C.ddIce * 0.91 / 24 * 1000; }   // m of ice a day per degree, as water
  const w = new W(Object.assign({ edges: { west: closed('x', true), east: closed('x'), north: closed('y', true), south: closed('y') } }, o.water, { nx, ny: nx, cell, z: at(top) })), v2 = json.low !== undefined, sea = o.sea === undefined ? (v2 ? 0 : false) : o.sea, faint = 2 * (json.scale ? json.scale.lake : 0.2), rainHere = at(wet), meltHere = at(melt), f = { water: w, terrain: T, x: x0, y: y0, springs: [] };
  if (o.lakes) { let v = 0; for (let j = 0; j < nx; j++) for (let i = 0; i < nx; i++) { const c = j * nx + i; let l = -Infinity; const u = whole ? i : Math.min(n - 1.001, (x0 + i * cell) / T.cell), s = whole ? j : Math.min(n - 1.001, (y0 + j * cell) / T.cell), a = u | 0, b = s | 0;
      for (const p of whole ? [c] : [b * n + a, b * n + a + 1, b * n + n + a, b * n + n + a + 1]) if (lake[p] > faint) l = Math.max(l, top[p] + lake[p]); if (l > w.z[c]) { w.h[c] = l - w.z[c]; v += w.h[c]; } } f.lakes = v * w.A; }   // faint: two steps of the file's rounding
  let route = null, enter = []; if (!whole && o.inflow) { route = new M.Router(n, T.cell, wall); route.run(Float32Array.from(top)); const inside = i => { const x = (i % n) * T.cell, y = (i / n | 0) * T.cell; return x >= x0 && y >= y0 && x <= x0 + size && y <= y0 + size; };
    for (let i = 0; i < N; i++) if (route.to[i] !== i && !inside(i) && inside(route.to[i])) enter.push(i); }
  f.storm = mm => { f.rate = mm; w.setRain(rainHere.map((v, c) => v * mm + meltHere[c])); if (enter.length) { const q = new Float32Array(N), a = new Float32Array(N); for (let i = 0; i < N; i++) a[i] = wet[i] * mm + melt[i]; route.collect(a, q);
      for (const s of f.springs) w.springs.splice(w.springs.indexOf(s), 1); f.springs = enter.map(i => { const t = route.to[i], X = Math.min(nx - 1, Math.max(0, Math.round(((t % n) * T.cell - x0) / cell))), Y = Math.min(nx - 1, Math.max(0, Math.round(((t / n | 0) * T.cell - y0) / cell))); return { cells: [Y * nx + X], q: q[i] / 3.6e6 }; }).filter(s => s.q > 0); w.springs.push(...f.springs); w.mix(); } return f; };
  f.melting = meltHere.reduce((a, b) => a + b, 0) / 3.6e6 * w.A; w.books.start = w.volume(); f.storm(o.storm); if (sea !== false) { const all = seaCells(top, n, sea, wall), mask = whole ? all : new Uint8Array(w.n); if (!whole) for (let j = 0; j < nx; j++) for (let i = 0; i < nx; i++) { const c = j * nx + i; mask[c] = w.z[c] < sea && all[Math.min(n - 1, Math.round((y0 + j * cell) / T.cell)) * n + Math.min(n - 1, Math.round((x0 + i * cell) / T.cell))]; } w.setSea(sea, mask); w.books.start = w.volume(); w.books.added = 0; } return f; }

// The ground of a flooded whole map, back in the format, with the water still standing as lakes. Ice stays as it was
function toTerrain(w, json) { known(json); if (w.nx !== json.n || w.ny !== json.n || w.cell !== json.cell) throw new Error('Only a whole map on its own cells can go back into the file'); const T = M.terrain(json), pack = (a, scale, low) => { const u = new Uint16Array(a.length); for (let i = 0; i < u.length; i++) u[i] = Math.max(0, Math.min(65535, Math.round((a[i] - low) / scale))); const b = new Uint8Array(u.buffer); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return btoa(s); };
  const z = w.z.map((v, i) => v - T.ice[i]); for (const [e] of rim(json.n, cut(json))) z[e] = T.z[e];
  const more = json.loose ? { loose: pack(z.map((v, i) => T.loose[i] + v - T.z[i]), json.scale.loose, 0) } : {};     // what the flood laid down is loose, and it takes loose rock first
  return Object.assign({}, json, more, { z: pack(z, json.scale.z, json.low === undefined ? -1000 : json.low), lake: pack(w.h, json.scale.lake, 0) }); }
const Flood = { open, toTerrain, SEASONS, use: (a, b) => { M = a; W = b; return Flood; } };
if (typeof module !== 'undefined' && module.exports) module.exports = Flood; else root.Flood = Flood;
})(typeof self !== 'undefined' ? self : this);
