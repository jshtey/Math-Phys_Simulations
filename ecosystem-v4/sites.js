/* sites.js: finds places on a land worth visiting. Each answer is { x, y } in meters for the window's corner, or null when the land has none now.
     Sites.lake(land, size)   the deepest lake with its outlet in the middle        Sites.river(land, size)   the largest river on land
     Sites.strait(land, size) sea through the window with land on both sides that nobody can walk round, and dry room for a herd on each: a, b in cells of the window */
(function (root) {
'use strict';
const Handoff = typeof module !== 'undefined' && module.exports ? require('./handoff.js') : root.Handoff;
const at = (L, i, S) => { const f = Handoff.fit(L, Object.assign({ x: i % L.nx * L.cell - S.width / 2, y: (i / L.nx | 0) * L.cell - S.height / 2 }, S)); return { x: f.left * L.cell, y: f.top * L.cell }; };
const free = (L, i, m = 8) => { const x = i % L.nx, y = i / L.nx | 0; return x > m && y > m && x < L.nx - m && y < L.ny - m; };
function lake(L, S) { let best = null, top = 1; const deep = new Map(), size = new Map(); for (let i = 0; i < L.body.length; i++) if (L.body[i] >= 0) { const b = L.body[i]; size.set(b, (size.get(b) || 0) + 1); deep.set(b, Math.max(deep.get(b) || 0, L.water[i])); }
  for (const [b, n] of size) { if (n < 6 || !free(L, b)) continue; const v = Math.min(deep.get(b), 40) * Math.min(1, n / 60); if (v > top) { top = v; best = b; } } return best === null ? null : Object.assign(at(L, L.to[best], S), { lake: best, deep: deep.get(best), points: size.get(best) }); }
function river(L, S) { let best = null, top = 0; for (let i = 0; i < L.body.length; i++) if (L.body[i] === -1 && L.ground[i] > 2 && free(L, i, 12) && L.flow[i] > top) { top = L.flow[i]; best = i; } return best === null ? null : Object.assign(at(L, best, S), { flow: top }); }
// Pieces of the window that walking animals cannot leave: 4-connected cells with less than `wade` m of sea or lake
function shores(P, wade) { const { nx, ny, gx } = P, id = new Int32Array(nx * ny), out = [], q = []; const dry = k => { const c = ((k / nx | 0) + 1) * gx + k % nx + 1; return P.body[c] === -1 || P.level[c] - P.ground[c] < wade; };
  for (let s = 0; s < id.length; s++) { if (id[s] || !dry(s)) continue; const cells = [s]; id[s] = out.length + 1; q.push(s); while (q.length) { const k = q.pop(), x = k % nx; for (const j of [x > 0 ? k - 1 : -1, x < nx - 1 ? k + 1 : -1, k - nx, k + nx]) if (j >= 0 && j < id.length && !id[j] && dry(j)) { id[j] = id[s]; q.push(j); cells.push(j); } } out.push(cells); } return out.sort((a, b) => b.length - a.length); }
// The cell of a shore furthest from its rim, so that a herd has room
function heart(cells, nx, ny) { const set = new Uint8Array(nx * ny), far = new Int32Array(nx * ny).fill(-1); for (const k of cells) set[k] = 1; let now = cells.filter(k => { const x = k % nx, y = k / nx | 0; return x === 0 || y === 0 || x === nx - 1 || y === ny - 1 || !set[k - 1] || !set[k + 1] || !set[k - nx] || !set[k + nx]; }), last = now[0]; for (const k of now) far[k] = 0;
  while (now.length) { const next = []; for (const k of now) { last = k; for (const j of [k - 1, k + 1, k - nx, k + nx]) if (set[j] && far[j] < 0) { far[j] = far[k] + 1; next.push(j); } } now = next; } return { x: last % nx + 0.5, y: (last / nx | 0) + 0.5, room: far[last] }; }
function strait(L, S) { const w = Math.round(S.width / L.cell), h = Math.round(S.height / L.cell), list = [];
  for (let y = 3; y < L.ny - h - 4; y++) for (let x = 3; x < L.nx - w - 4; x++) { let sea = 0, high = 0; for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const p = (y + j) * L.nx + x + i; if (L.body[p] === -2) sea++; else if (L.body[p] === -1) high++; } const all = (w + 1) * (h + 1); if (sea < 0.08 * all || high < 0.35 * all) continue;
      // dry points joined side by side or corner to corner: at least two groups of a tenth each
      const seen = new Set(), groups = []; for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const s = j * (w + 1) + i; if (seen.has(s) || L.body[(y + j) * L.nx + x + i] !== -1) continue; let n = 0; const q = [s]; seen.add(s); while (q.length) { const k = q.pop(), a = k % (w + 1), b = k / (w + 1) | 0; n++; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const X = a + u, Y = b + v, t = Y * (w + 1) + X; if (X < 0 || Y < 0 || X > w || Y > h || seen.has(t) || L.body[(y + Y) * L.nx + x + X] !== -1) continue; seen.add(t); q.push(t); } } groups.push(n); }
      groups.sort((a, b) => b - a); if (groups.length > 1 && groups[1] >= 0.12 * all) list.push([groups[1], x, y]); }
  list.sort((a, b) => b[0] - a[0]); for (const [, x, y] of list.slice(0, 60)) { const P = Handoff.piece(L, Object.assign({ x: x * L.cell, y: y * L.cell }, S)), s = shores(P, 0.6); if (s.length < 2 || s[1].length < 0.1 * P.nx * P.ny) continue; const a = heart(s[0], P.nx, P.ny), b = heart(s[1], P.nx, P.ny); if (b.room >= 8) return { x: P.x, y: P.y, a, b }; }
  return null; }
const Sites = { lake, river, strait, shores, heart };
if (typeof module !== 'undefined' && module.exports) module.exports = Sites; else root.Sites = Sites;
})(typeof self !== 'undefined' ? self : this);
