/* hands.js: hands on the land. Pour, lift and drop water, add streams, lift a piece of land and let it fall. No page code.
   Everything here runs on the WATER CLOCK (seconds). The land's own clock (years) stands still meanwhile.

     const h = new Hands(terrain);
     h.pour(x, y, radius, 5000);  h.advance(60);  h.pour(null);     // 5,000 m3/s for a minute, spread evenly over a round patch
     h.spring(x, y, radius, 20);                                    // a source that never stops: 20 m3/s. It stays in terrain.p.springs, so it also feeds the rivers of the years
     h.scoop(x, y, radius, 0.5);  h.drop(x2, y2, 300);              // take half the water in the ring, let it go as a ball 300 m up
     h.cut(x, y, radius, 40);     h.drop(x2, y2, 300, true);        // take a piece of land, its bottom 40 m below the ring; true: it breaks up where it lands
     h.budget()                                                     // where every cubic meter of water went

   REUSED, unchanged: water.js (solver 28 of the land and water engine: shallow water, springs, moving ground), lift.js (Lift Mount Baker: skimming to one level, a ball as columns), slides.js (Voellmy rubble).
   LAWS: water and rock add up; free fall, s = g t^2 / 2; the shallow water equations; mass and momentum of the rubble.
   FIT: friction of rubble (mu 0.15, xi 500, the values of terrain.js's rock slide) and of water on ground (Manning 0.05).
   SIMPLIFIED: every column of a falling body drops straight down and stops where it lands; its downward speed is lost there. Rubble counts as broken the moment it lands.
     Rubble pushes water aside by raising its bed; the water does not push back or slow a falling piece. Rivers start at the depth that Manning's law gives their yearly mean flow, one cell wide.
   LEFT OUT: air drag, splash, spray, crater, shock wave, water soaking in or drying up, water wearing the ground.
   NOT PHYSICS: the lifting, the carrying, the hanging in the air. */
(function (root) {
'use strict';
const node = typeof module !== 'undefined' && module.exports, need = (f, k) => node ? require(f) : root[k];
const Water = need('./reused/water.js', 'Water'), Lift = need('./reused/lift.js', 'Lift'), Slides = need('./slides.js', 'Slides');
const YEAR = 3.15576e7, ROUGH = 0.05, MU = 0.15, XI = 500, LONGEST = 600;   // s. Rubble that still creeps after this is laid down where it is (choice)

class Hands {
  constructor(t) { this.t = t; const { n, cell } = this.size = { n: t.n, cell: t.cell }, N = n * n, sea = !t.p.base; this.brim = Float64Array.from(t.lake, (v, i) => v > 0.01 && (!sea || t.z[i] + t.ice[i] + v > 0.01) ? v : 0); const top = this.top(), h = new Float64Array(N);
    for (let i = 0; i < N; i++) { const x = i % n, y = i / n | 0; h[i] = sea && top[i] < 0 && !(this.brim[i] > 0) ? -top[i] : x && y && x < n - 1 && y < n - 1 ? this.brim[i] : 0; }
    const w = this.w = new Water({ nx: n, ny: n, cell, z: top, h, manning: ROUGH, edges: sea ? 'ocean' : 'open', seaLevel: 0 }); this.sea = sea; this.held = null; this.fall = null; this.slide = null; this.jet = null; this.stormEnd = 0; this.storm = 0; this.poured = 0; this.calm = 0; this.last = null;
    // rivers, at the depth and speed that carry their yearly flow
    const R = t.m.router; for (let i = 0; i < N; i++) { const j = R.to[i], q = t.flow[i] / YEAR / cell; if (j === i || h[i] > 0.01 || !(q > 0) || sea && top[i] < 0) continue; const s = Math.max(1e-4, (top[i] - top[j]) / R.dist[i]), d = Math.pow(ROUGH * q / Math.sqrt(s), 0.6), a = j % n - i % n, b = (j / n | 0) - (i / n | 0), l = Math.hypot(a, b); w.h[i] = d; w.hu[i] = q * a / l; w.hv[i] = q * b / l; }
    w.books.start = w.volume(); this.springs(); }
  /* Top of ground and ice. The outer ring stands for the land going on: as high as the cell inside it, and where a lake touches it, as high as that lake, so the lake cannot run out over the cut.
     Water that rises higher still leaves the map */
  top() { const { z, ice, n } = this.t, a = Float64Array.from(z, (v, i) => v + ice[i]), { brim } = this; for (let k = 0; k < n; k++) for (const j of [k, (n - 1) * n + k, k * n, k * n + n - 1]) { const x = Math.max(1, Math.min(n - 2, j % n)), y = Math.max(1, Math.min(n - 2, j / n | 0)), i = y * n + x; a[j] = brim[i] > 0 ? z[i] + ice[i] + brim[i] : Math.min(a[j] , z[i] + ice[i]); } return a; }
  disc(x, y, r) { const { n, cell } = this.size, R = Math.max(r, cell * 0.5), out = []; for (let b = Math.max(1, Math.ceil((y - R) / cell)); b <= Math.min(n - 2, (y + R) / cell); b++) for (let a = Math.max(1, Math.ceil((x - R) / cell)); a <= Math.min(n - 2, (x + R) / cell); a++) if (Math.hypot(a * cell - x, b * cell - y) <= R) out.push(b * n + a);
    if (!out.length) { const k = v => Math.max(1, Math.min(n - 2, Math.round(v / cell))); out.push(k(y) * n + k(x)); } return out; }

  /* ---------- water ---------- */
  // The year's mean rain that runs off, the cloudburst, the streams and the hand that pours
  springs() { const { t, w } = this, list = t.p.springs || [], mm = Float64Array.from(t.runoff, v => v * 3.6e6 / YEAR); w.springs = [];
    for (const s of list) { const cells = this.disc(s.x, s.y, s.r), d = s.q / cells.length / w.A * 3.6e6; for (const c of cells) if (t.fed) mm[c] = Math.max(0, mm[c] - d); w.springs.push({ cells, q: s.q }); }
    this.base = mm; if (this.jet) w.springs.push(this.jet); w.setRain(this.storm ? mm.map(v => v + this.storm) : mm); }
  spring(x, y, r, q) { const { t } = this; t.p.springs = (t.p.springs || []).concat({ x, y, r, q }); t.look(); this.springs(); return this; }
  dropSprings(all) { const { t } = this; t.p.springs = all ? [] : (t.p.springs || []).slice(0, -1); t.look(); this.springs(); return this; }
  pour(x, y, r, q) { this.jet = x === null ? null : { cells: this.disc(x, y, r), q }; this.springs(); return this; }
  cloudburst(mmh, seconds) { this.storm = mmh; this.stormEnd = this.w.time + seconds; this.springs(); return this; }
  // Skim the water in the ring down to one level, until `share` of it is in hand
  scoop(x, y, r, share) { if (this.held || this.busy) return { why: 'Your hands are full.' }; const { w } = this, { n, cell } = this.size, f = this.disc(x, y, r), all = f.reduce((s, c) => s + w.h[c], 0) * w.A, most = Math.PI / 6 * ((n - 3) * cell * 0.8) ** 3, V = Math.min(all * share, most); if (!(V > 1) || all < 1e-3 * f.length * w.A) return { why: 'There is no water in the ring.' };
    const d = Lift.water({ z: w.z, h: w.h, A: w.A }, f, V); let got = 0; f.forEach((c, k) => { if (d[k] > 0) got -= w.add(c, -d[k]); }); return this.held = { kind: 'water', vol: got, R: Math.cbrt(got * 0.75 / Math.PI) }; }

  /* ---------- land ---------- */
  /* Cut loose what stands above a bowl: a smooth sheet stretched over the ring (never above the ground), pushed down by `deep` meters in the middle. deep = 0 takes only hills */
  cut(x, y, r, deep) { if (this.held || this.busy) return { why: 'Your hands are full.' }; const { t } = this, { n, cell } = this.size, { z, ice, loose, sand } = t; r = Math.max(r, 1.5 * cell); const f = this.disc(x, y, r), g = Float64Array.from(z), on = new Uint8Array(n * n), om = 2 / (1 + Math.sin(Math.PI / Math.max(4, 2 * r / cell))) * 0.985; for (const c of f) on[c] = 1;
    let s = 0, m = 0; for (const c of f) for (const e of [c - 1, c + 1, c - n, c + n]) if (!on[e]) { s += z[e]; m++; } for (const c of f) g[c] = Math.min(z[c], s / m);
    for (let k = 0; k < 260; k++) for (const c of f) g[c] = Math.min(z[c], g[c] + om * ((g[c - 1] + g[c + 1] + g[c - n] + g[c + n]) / 4 - g[c]));
    const cells = []; let low = 1e9, sum = 0, iced = 0; for (const c of f) { const a = c % n, b = c / n | 0, q = Math.hypot(a * cell - x, b * cell - y) / r, foot = g[c] - deep * Math.max(0, 1 - q * q), d = z[c] - foot; if (d < 0.01) continue; const l = Math.min(loose[c], d), k = { a, b, d, l, s: Math.min(sand[c], l), ice: ice[c], foot }; cells.push(k); sum += d; iced += ice[c]; if (foot < low) low = foot; }
    if (!cells.length) return { why: 'Nothing stands above the ring there. Cut deeper, or ring a hill.' };
    let L = 0; for (const k of cells) { const c = k.b * n + k.a; k.foot -= low; k.biome = t.biome[c]; k.cover = t.cover[c]; z[c] -= k.d; loose[c] -= k.l; sand[c] -= k.s; ice[c] = 0; L += k.l; } t.m.books.added -= sum; t.loose0 -= L; this.ground();
    return this.held = { kind: 'land', x: Math.round(x / cell), y: Math.round(y / cell), cells, vol: sum * cell * cell, iced: iced * cell * cell }; }

  // Where the body in hand would hang and land: columns as [cell, thickness, height of its foot]. The body is moved onto the map if it sticks out
  columns(x, y) { const { n, cell } = this.size, b = this.held; if (b.kind === 'water') { const m = Math.max(b.R, cell) + cell, X = Math.max(m, Math.min((n - 1) * cell - m, x)), Y = Math.max(m, Math.min((n - 1) * cell - m, y)), c = Lift.columns('ball', b.vol, 1, X + cell / 2, Y + cell / 2, cell, n, n); return { x: X, y: Y, list: c.cells.map((j, k) => ({ j, q: c.d[k], foot: c.foot[k] })), out: c.out }; }
    let a0 = n, a1 = 0, b0 = n, b1 = 0; for (const k of b.cells) { a0 = Math.min(a0, k.a); a1 = Math.max(a1, k.a); b0 = Math.min(b0, k.b); b1 = Math.max(b1, k.b); } const da = Math.max(1 - a0, Math.min(n - 2 - a1, Math.round(x / cell) - b.x)), db = Math.max(1 - b0, Math.min(n - 2 - b1, Math.round(y / cell) - b.y)); return { x: (b.x + da) * cell, y: (b.y + db) * cell, list: b.cells.map(k => ({ j: (k.b + db) * n + k.a + da, q: k.d + k.ice, foot: k.foot, k })), out: 0 }; }
  // Let go. A piece of land falls on through water to the bed. height: how far it falls before it first touches ground or water. shatter: rock runs on as rubble
  drop(x, y, height, shatter) { if (!this.held || this.busy) return { why: 'There is nothing in your hands.' }; const { w, t, held } = this, c = this.columns(x, y), wet = held.kind === 'water'; let y0 = -1e9; for (const k of c.list) { k.on = w.z[k.j] + (wet ? w.h[k.j] : 0); k.done = 0; y0 = Math.max(y0, w.z[k.j] + w.h[k.j] - k.foot); } y0 += Math.max(0, height);
    if (c.out) { w.books.added += c.out; w.books.left += c.out; } shatter = !!shatter && !wet; if (shatter) { this.bed = this.top(); this.slide = { run: new Slides({ n: this.size.n, cell: this.size.cell, z: Float32Array.from(this.bed), mu: MU, xi: XI, g: t.p.gravity }), top: 0, last: LONGEST, vol: held.vol }; for (const k of c.list) k.q -= k.k.ice; }
    this.fall = { x: c.x, y: c.y, y0, at: y0, list: c.list, time: 0, height, held, shatter, speed: 0 }; this.held = null; return this.fall; }
  // A slope of the land itself that lets go (Terrain.letGo), on the water clock: it can run into a lake
  release(e) { const { t } = this; if (this.busy) return; this.bed = Float64Array.from(e.run.z); this.slide = { run: e.run, e, top: 0, last: Infinity, vol: e.vol }; this.carry(); }
  get busy() { return !!(this.fall || this.slide); }

  // One short piece of the fall
  drops(dt) { const f = this.fall, { w, t } = this, wet = f.held.kind === 'water'; f.time += dt; const s = t.p.gravity * f.time * f.time / 2; f.at = f.y0 - s; f.speed = t.p.gravity * f.time; let left = 0; if (s >= f.height && !f.hit) f.hit = Math.sqrt(2 * t.p.gravity * f.height);
    for (const k of f.list) { const d = Math.max(0, Math.min(k.q, k.on - k.foot - f.at)) - k.done; if (d > 0) { k.done += d; if (wet) w.add(k.j, d); else if (f.shatter) { this.slide.run.h[k.j] += d; this.slide.run.rest = this.slide.run.wasRest = false; } else w.moveGround(d, k.j); } if (k.done < k.q) left++; }
    if (left) return; this.fall = null; if (!wet) this.lay(f); this.last = { kind: f.held.kind, vol: f.held.vol, hit: f.hit || 0, time: f.time, shatter: f.shatter }; this.calm = this.w.time + 20; }
  // The fallen piece becomes part of the land. Its rock goes in under whatever loose ground lay there: the land keeps rock below soil
  lay(f) { const { t } = this, m = t.m; let sum = 0, L = 0; if (f.shatter) { for (const k of f.list) t.ice[k.j] += k.k.ice; this.slide.piece = f; return; } for (const k of f.list) { const p = k.k; t.z[k.j] += p.d; t.loose[k.j] += p.l; t.sand[k.j] += p.s; t.ice[k.j] += p.ice; sum += p.d; L += p.l; } m.books.added += sum; t.loose0 += L; this.ground(); }
  runs(dt) { const s = this.slide, r = s.run; r.advance(dt); let fast = 0; if (s.e) fast = r.going() ? 1 : 0; else for (let i = 0; i < r.h.length; i++) if (r.h[i] > 0.2) fast = Math.max(fast, r.speed(i)); s.top = s.e ? r.top : Math.max(s.top, fast); s.time = (s.time || 0) + dt; this.carry(); if (this.fall || s.time < 15 && !s.e || (fast > 0.3 && s.time < s.last)) return;
    const { t } = this, k = this.size.cell ** 2; this.slide = null; if (s.e) t.land(s.e); else { let L = 0, S = 0; for (let i = 0; i < r.h.length; i++) if (r.h[i] > 0) { t.z[i] += r.h[i]; t.loose[i] += r.h[i]; } for (const c of s.piece.list) { S += c.k.d; L += c.k.l; } t.m.books.added += S; const rim = t.constructor.rim(r.h, this.size.n); t.m.books.out += r.out / k + rim; r.out += rim * k; t.loose0 += L; t.born += S - L; } this.ground(); this.last = { kind: 'rubble', vol: s.vol, top: s.top, time: s.time, still: fast <= 0.3, left: s.e ? r.gone : r.out, e: s.e }; this.calm = this.w.time + 20; }
  carry() { const { w, bed, slide } = this, h = slide.run.h, d = new Float64Array(h.length); for (let i = 0; i < d.length; i++) d[i] = bed[i] + h[i] - w.z[i]; w.moveGround(d); }
  // The land was changed by someone else (a brush): the water feels it
  ground() { if (!this.busy) { this.t.m.ring(); this.w.setGround(this.top()); } return this; }

  /* Let the water run for `seconds`, or as far as `most` milliseconds of work allow. Returns the seconds done */
  advance(seconds, most) { const t0 = Date.now(), { w } = this; let left = seconds; while (left > 1e-9) { let dt = Math.min(left, this.fall ? 0.25 : this.slide ? 1 : left); if (this.storm) dt = Math.min(dt, Math.max(1e-3, this.stormEnd - w.time));
      if (this.fall) this.drops(dt); if (this.slide) this.runs(dt); if (this.fall || this.slide) w.advance(dt); else dt = w.step(dt); if (this.jet) this.poured += this.jet.q * dt; left -= dt; if (this.storm && w.time >= this.stormEnd - 1e-3) { this.storm = 0; this.springs(); } if (most && Date.now() - t0 > most) break; } return seconds - left; }
  // Everything in the air or on its way comes to rest, before the years go on
  finish() { let k = 0; while (this.busy && k++ < 4000) { if (this.fall) this.drops(0.25); if (this.slide) this.runs(1); } return this; }
  budget() { const b = this.w.budget(); b.held = this.held && this.held.kind === 'water' ? this.held.vol : this.fall && this.fall.held.kind === 'water' ? this.fall.held.vol - this.fall.list.reduce((s, k) => s + k.done, 0) * this.w.A : 0; b.clip = this.w.books.clip; return b; }
  save() { return this.busy ? null : { w: this.w.save(), held: this.held, storm: this.storm, stormEnd: this.stormEnd, poured: this.poured }; }
  restore(s) { this.w.restore(s.w); this.held = s.held; this.storm = s.storm; this.stormEnd = s.stormEnd; this.poured = s.poured; this.springs(); return this; }
}
Hands.YEAR = YEAR;
if (node) module.exports = Hands; else root.Hands = Hands;
})(typeof self !== 'undefined' ? self : this);
