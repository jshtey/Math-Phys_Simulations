/* The 3D shapes view: waves inside a solid. A plane cuts through the shape; the wave on it is drawn as color and height, like on the flat
   surfaces, and the wave around it as fog. You pull on the plane. The physics is in solid.js; this file shows it and reads the controls. */
(function () {
  'use strict';
  const W2 = window.W2, UNIT = 80, HIGH = 0.05, MOST = 0.45 / HIGH, TALL = 2.4, AIR = 343, SOUND = 0.8;   // AIR: m/s; the slider's 0.8 stands for it
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };

  // The cut of a plane through the shape: triangles, trimmed where f = 0, and the outline.
  function cutThrough(f, N, d, fine = 60) {
    const A = unit(Math.abs(N[2]) > 0.9 ? cross([0, 1, 0], N) : cross([0, 0, 1], N)), B = cross(N, A), R = 1.03, m = 2 * Math.round(R * fine) + 1, s = 2 * R / (m - 1), F = new Float64Array(m * m), at = (a, b) => [0, 1, 2].map(i => a * A[i] + b * B[i] + d * N[i]);
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) F[j * m + i] = f(...at(-R + i * s, -R + j * s)) || 1e-12;
    const pos = [], tri = [], rim = [], own = new Int32Array(m * m).fill(-1), edge = new Map(), add = p => { pos.push(...p); return pos.length / 3 - 1; };
    const node = q => own[q] >= 0 ? own[q] : own[q] = add(at(-R + (q % m) * s, -R + Math.floor(q / m) * s));
    const meet = (p, q) => { if (p > q) [p, q] = [q, p]; const k = p * m * m + q; if (edge.has(k)) return edge.get(k); let a = 0, b = 1, fa = F[p]; const P = [-R + (p % m) * s, -R + Math.floor(p / m) * s], Q = [-R + (q % m) * s, -R + Math.floor(q / m) * s], on = t => at(P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1])); for (let i = 0; i < 10; i++) { const t = (a + b) / 2, v = f(...on(t)); if (v * fa > 0) a = t; else b = t; } const i = add(on((a + b) / 2)); edge.set(k, i); return i; };
    for (let j = 0; j + 1 < m; j++) for (let i = 0; i + 1 < m; i++) { const q = j * m + i; for (const t of [[q, q + 1, q + m + 1], [q, q + m + 1, q + m]]) { const c = t.filter(v => F[v] < 0).length; if (!c) continue; if (c === 3) { tri.push(...t.map(node)); continue; } let k = 0; while (c === 1 ? F[t[k]] >= 0 : F[t[k]] < 0) k++; const a = t[k], b = t[(k + 1) % 3], e = t[(k + 2) % 3], x = meet(a, b), y = meet(a, e); if (c === 1) tri.push(node(a), x, y); else tri.push(node(b), node(e), x, node(e), y, x); rim.push(x, y); } }
    return { pos: Float32Array.from(pos), tri: Uint32Array.from(tri), rim: Uint32Array.from(rim), N, A, B, d };
  }
  // The wall as triangles: one point in each cube that the wall crosses ("surface nets"), pulled onto the wall.
  function wallOf({ f, half }) {
    const h = Math.max(...half) / 26, n = half.map(v => 2 * Math.ceil(v / h) + 2), lo = n.map(v => -v * h / 2), [a, b, c] = n.map(v => v + 1), F = new Float64Array(a * b * c), g = (i, j, k) => f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h) || 1e-12; for (let k = 0, q = 0; k < c; k++) for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) F[q++] = g(i, j, k);
    const id = new Int32Array(a * b * c).fill(-1), pos = [], tri = [], S = [1, a, a * b], C = []; for (let t = 0; t < 8; t++) C.push([t & 1, t >> 1 & 1, t >> 2]);
    for (let k = 0; k + 1 < c; k++) for (let j = 0; j + 1 < b; j++) for (let i = 0; i + 1 < a; i++) { const q = k * S[2] + j * S[1] + i; let m = 0, p = [0, 0, 0]; for (let u = 0; u < 8; u++) for (let e = 0; e < 3; e++) if (!C[u][e]) { const x = F[q + dot(C[u], S)], y = F[q + dot(C[u], S) + S[e]]; if ((x < 0) !== (y < 0)) { m++; const t = x / (x - y); for (let d = 0; d < 3; d++) p[d] += C[u][d] + (d === e ? t : 0); } } if (m) { id[q] = pos.length / 3; pos.push(...p.map((v, d) => lo[d] + ([i, j, k][d] + v / m) * h)); } }
    for (let k = 1; k + 1 < c; k++) for (let j = 1; j + 1 < b; j++) for (let i = 1; i + 1 < a; i++) { const q = k * S[2] + j * S[1] + i; for (let e = 0; e < 3; e++) if ((F[q] < 0) !== (F[q + S[e]] < 0)) { const u = S[(e + 1) % 3], v = S[(e + 2) % 3], [w, x, y, z] = [id[q - u - v], id[q - v], id[q], id[q - u]]; tri.push(w, x, y, w, y, z); } }
    const nrm = new Float32Array(pos.length), e = h / 3; for (let i = 0; i < pos.length; i += 3) { const p = pos.slice(i, i + 3), s = unit([f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)]); nrm.set(s, i); }
    return { shell: true, pos: Float32Array.from(pos), nrm, idx: Uint32Array.from(tri), count: tri.length };
  }

  // Walls that are known exactly: a box, or a profile [r, z] turned around the z axis (null starts a new smooth part).
  function exactWall({ box, turned }) {
    const pos = [], nrm = [], idx = [], K = 72;
    if (box) for (let d = 0; d < 3; d++) for (const s of [-1, 1]) { const o = pos.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0], n = [0, 0, 0]; p[d] = s * box[d]; p[(d + 1) % 3] = a * box[(d + 1) % 3]; p[(d + 2) % 3] = b * box[(d + 2) % 3]; n[d] = s; pos.push(...p); nrm.push(...n); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    else for (let i = 0; i + 1 < turned.length; i++) { const A = turned[i], B = turned[i + 1]; if (!A || !B) continue; const before = turned[i - 1], after = turned[i + 2], slope = (p, q) => [q[1] - p[1], p[0] - q[0]], na = slope(before || A, B), nb = slope(A, after || B), o = pos.length / 3; for (let k = 0; k <= K; k++) { const a = 2 * Math.PI * k / K, c = Math.cos(a), s = Math.sin(a); for (const [p, n] of [[A, na], [B, nb]]) { pos.push(p[0] * c, p[0] * s, p[1]); nrm.push(...unit([n[0] * c, n[0] * s, n[1]])); } if (k < K) { const q = o + 2 * k; idx.push(q, q + 1, q + 3, q, q + 3, q + 2); } } }
    return { shell: true, pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), idx: Uint32Array.from(idx), count: idx.length };
  }

  W2.Volume = function (page) {
    const { $ } = page, cams = {}, home = () => ({ yaw: -1, pitch: 0.5, zoom: 1 }), cells = matchMedia('(pointer: coarse)').matches ? 90000 : W2.CELLS, original = { id: 'cube', eq: 'membrane', held: false, size: 14, look: 'both', thick: 8, way: 'level' };
    let { id, eq, held: soft, size, look, thick, way } = original, solid, sim = null, ownText = '', ownFile = null, plane = { N: [0, 0, 1], d: 0 }, reach = [-1, 1], cut = null, lift = null, tilted = 0, wall, lines, cam;
    let disp, bytes, fills, fog, stencil, amp = 0.3, low = 0.3, owed = 0, held = null, show = 0, sliding = 0, opened = false;
    let playing = false, open = false, picks = [2, 1, 0], modes = null, work = null, mode = null;   // harmonics
    const skin = { mesh: true, glass: true }, rim = { lines: true, color: [0.9, 0.93, 1, 0.9] }, ring = { lines: true, color: [0.95, 0.95, 0.95, 1], pos: new Float32Array(6 * 96), count: 0 }, dots = { dots: true, color: [0.4, 0.95, 0.75, 1], size: 9, pos: new Float32Array(6), count: 2 };
    const plate = {}, edge_ = {}, loop = { pos: ring.pos, moves: true };   // the same for the graphics card, which adds the height itself
    const hold = { ready: {} }, wallName = () => soft ? 'held' : 'hard';

    /* ---- the room ----
       On the graphics card the same waves run on many more cubes (card.js), so the shape is `times` as wide for them. Lengths here are measured
       in the shape, so the circle is `times` smaller and a wave takes `times` longer to cross. Without a card that is up to it, or
       while harmonics play, everything runs on the grid of solid.js: a standing wave looks the same in any size. */
    const phone = matchMedia('(pointer: coarse)').matches, MOSTBYTES = phone ? 1.5e8 : (navigator.deviceMemory || 8) <= 4 ? 2.5e8 : 8e8, FRAME = 12;   // FRAME: ms of a picture that the card may spend on the wave
    let card = null, want = 'auto', cap = 4, making = null, done = 0, why = '', trust = null, each = 0, lag = 0;
    const live = () => !!card && !open && !making, times = () => live() ? card.times : 1, high = () => HIGH / Math.sqrt(times()), perFrame = () => page.law().speed / (60 * sim.dt) + 2;   // steps for one picture, and about two more for drawing it
    const drop = () => { if (card) card.free(); card = null; };
    function* prepare() {
      const gl = page.gl(); why = ''; if (!gl) { why = 'This browser can’t run the wave on a graphics card.'; return; }
      if (trust === null) try {
        trust = false; const off = yield* W2.selfTest(gl); if (!(off < 0.005)) { why = 'Your graphics card doesn’t get the same waves as the processor, so it isn’t used.'; return; }
        const small = yield* W2.CardSim(gl, W2.SOLIDS.cube, W2.SolidSim(W2.SOLIDS.cube, { cells: 100000 }), 1); each = small.time1() / small.live; small.free(); trust = true;
      } catch (e) { console.info(e.message); why = 'Your graphics card can’t run the wave.'; return; }
      if (!trust) { why = 'Your graphics card can’t run the wave.'; return; }
      let full = false; for (let t = want === 'auto' ? cap : want; t > 1; t--) {
        if (W2.cardBytes(sim, t) > MOSTBYTES) { full = true; continue; } if (want === 'auto' && each * sim.live * t ** 3 * perFrame() > 1.5 * FRAME) continue;
        let c = null; try { c = yield* W2.CardSim(gl, solid, sim, t); if (want !== 'auto' || c.time1() * perFrame() < FRAME) { card = c; break; } c.free(); } catch (e) { console.info(e.message); why = `Your graphics card couldn’t make ${t}× for this shape.`; }
      }
      if (!card && !why) why = full && want !== 'auto' ? 'This shape would need too much memory there.' : 'Your graphics card is too slow for more room.'; else if (card && want !== 'auto' && card.times < want) why = why || `${want}× needs too much memory for this shape.`;
    }
    let quiet = false;
    function begin(q = false) { quiet = q; drop(); lag = 0; calm(); if (want === 1) { making = null; after(); return; } done = 0; making = prepare(); sync(); }
    function after() { making = null; pull(); if (card && open) return; aim(); if (!quiet) start(); quiet = false; sync(); }
    const lost = () => { card = null; making = null; trust = false; why = 'The graphics card stopped, so the wave runs on the processor again.'; if (sim) { held = null; pull(); aim(); if (!open) start(); sync(); } };

    /* ---- the shape ---- */
    const shapeOf = k => k === 'own' ? W2.typedSolid(ownText || $('inside').value) : k === 'file' ? ownFile : W2.SOLIDS[k];
    function choose(k, keepPlane) {
      if (k === 'file' && !ownFile || k !== 'own' && k !== 'file' && !W2.SOLIDS[k]) k = 'cube'; const next = shapeOf(k), made = W2.SolidSim(next, { held: soft, cells });   // an error here leaves the shape as it was
      const same = k === id && solid; id = k; solid = next; sim = made; disp = new Float32Array(sim.N); bytes = new Uint8Array(sim.N).fill(128); cam = cams[k] || (cams[k] = home()); held = null; playing = false; mode = modes = work = null; amp = low = 0.1; owed = 0; hold.voice = null; making = null; drop(); pull();
      fog = { volume: true, data: bytes, n: sim.n, at: sim.at, h: sim.h, turn: 0 }; edges(); if (!same || !wall) { wall = solid.box || solid.turned ? exactWall(solid) : wallOf(solid); lines = solid.lines ? { lines: true, color: [0.62, 0.68, 0.82, 0.55], pos: Float32Array.from(solid.lines), count: solid.lines.length / 3 } : null; findEnds(); }
      if (!keepPlane) plane.d = 0; aim(); if (open) first(); else begin(); sync();
    }
    // Next to a hard wall the picture carries the wave up to it: an empty cube shows the average of its neighbors inside.
    function edges() { const { n: [nx, ny], N, mass } = sim, near = [], at = [], from = [0], list = []; for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (i || j || k) near.push(i + nx * (j + ny * k)); fills = { at, from, list }; if (soft) return; const pad = nx * ny + nx + 1; for (let q = pad; q < N - pad; q++) if (!mass[q]) { const c = list.length; for (const s of near) if (mass[q + s]) list.push(q + s); if (list.length > c) { at.push(q); from.push(list.length); } } fills = { at: Uint32Array.from(at), from: Uint32Array.from(from), list: Uint32Array.from(list) }; }

    /* ---- the plane ---- */
    function aim() {   // how far the plane can go, and its cut
      let a = Infinity, b = -Infinity; const p = wall.pos; for (let i = 0; i < p.length; i += 3) { const v = p[i] * plane.N[0] + p[i + 1] * plane.N[1] + p[i + 2] * plane.N[2]; if (v < a) a = v; if (v > b) b = v; }
      reach = [a + 0.015, b - 0.015]; plane.d = Math.max(reach[0], Math.min(reach[1], plane.d)); slice();
    }
    function slice() {
      cut = cutThrough(solid.f, plane.N, plane.d, (drag ? 36 : 60) * Math.min(2, times())); poly = corners(plane); const c = cut.pos.length / 3, { h, at, n: [nx, ny] } = sim; skin.pos = new Float32Array(cut.pos); skin.nrm = new Float32Array(3 * c); skin.val = new Float32Array(c); skin.idx = cut.tri; skin.count = cut.tri.length; rim.pos = new Float32Array(3 * cut.rim.length); rim.count = cut.rim.length;
      plate.pos = skin.pos; plate.idx = cut.tri; plate.count = cut.tri.length; edge_.count = cut.rim.length; edge_.pos = new Float32Array(3 * edge_.count); cut.rim.forEach((i, k) => { for (let d = 0; d < 3; d++) edge_.pos[3 * k + d] = cut.pos[3 * i + d]; });
      stencil = { at: new Uint32Array(c), w: new Float32Array(3 * c) }; for (let i = 0; i < c; i++) { let q = 0; for (let d = 2; d >= 0; d--) { const v = (cut.pos[3 * i + d] - at[d]) / h - 0.5, f = Math.max(0, Math.min(sim.n[d] - 2, Math.floor(v))); stencil.w[3 * i + d] = v - f; q = q * (d === 2 ? 1 : d === 1 ? ny : nx) + f; } stencil.at[i] = q; }
    }
    const value = (q, a, b, c) => { const [nx, ny] = sim.n, s = nx * ny, m = p => (1 - b) * ((1 - a) * disp[p] + a * disp[p + 1]) + b * ((1 - a) * disp[p + nx] + a * disp[p + nx + 1]); return (1 - c) * m(q) + c * m(q + s); };
    function valueAt(p) { const { h, at, n: [nx, ny] } = sim, v = p.map((x, d) => Math.max(0, Math.min(sim.n[d] - 1.001, (x - at[d]) / h - 0.5))), f = v.map(Math.floor); return value((f[2] * ny + f[1]) * nx + f[0], v[0] - f[0], v[1] - f[1], v[2] - f[2]); }
    const slide = k => { const old = plane.d; plane.d = Math.max(reach[0], Math.min(reach[1], plane.d + k)); if (plane.d !== old && !held) { slice(); } else if (held) plane.d = old; sliding = 1; sync(); };

    /* Moving the plane by hand. Around the shape is a box, clearly larger than the shape. A sheet shows the whole plane, out to that box, and the
       wave is where it cuts the shape. The sheet's corners lie on the box's edges and its sides on the box's faces. A corner slides along its
       edge while its two neighbors stay; a side slides over its face while the far side stays; anywhere else the whole plane slides. */
    const ROOM = 0.18;   // the shape reaches 1 from its middle
    let ends = [[-1, -1, -1], [1, 1, 1]], poly = [], over = null, drag = null, wanted = null, room = 0; const GOLD = [1, 0.82, 0.4, 1], PALE = [0.75, 0.8, 0.92, 0.8], sheet = { sheet: true, color: [0.62, 0.7, 0.86, 0.13], pos: new Float32Array(72), count: 0 }, outline = { lines: true, color: PALE, pos: new Float32Array(48), count: 0 }, thick4 = { lines: true, color: GOLD, pos: new Float32Array(30), count: 10 }, knobs = { dots: true, color: [0.75, 0.8, 0.92, 1], size: 9, pos: new Float32Array(24), count: 0 }, rail = { lines: true, color: [1, 0.82, 0.4, 0.45], pos: new Float32Array(24), count: 0 }, knob = { dots: true, color: GOLD, size: 15, pos: new Float32Array(3), count: 1 };
    const plus = (p, q, k) => p.map((v, i) => v + k * q[i]), axis = a => [0, 1, 2].map(i => i === a ? 1 : 0), onEnd = (p, a) => Math.abs(p[a] - ends[0][a]) < 1e-3 ? -1 : Math.abs(p[a] - ends[1][a]) < 1e-3 ? 1 : 0;
    function findEnds() { const p = wall.pos; ends = [[0, 1, 2].map(() => Infinity), [0, 1, 2].map(() => -Infinity)]; for (let i = 0; i < p.length; i++) { const a = i % 3; if (p[i] < ends[0][a]) ends[0][a] = p[i]; if (p[i] > ends[1][a]) ends[1][a] = p[i]; } ends = [ends[0].map(v => v - ROOM), ends[1].map(v => v + ROOM)]; }
    // The corners of the plane on the box, in order around it.
    function corners({ N, d }) {
      const out = []; for (let a = 0; a < 3; a++) { if (Math.abs(N[a]) < 1e-9) continue; const b = (a + 1) % 3, c = (a + 2) % 3; for (const i of [0, 1]) for (const j of [0, 1]) { const p = [0, 0, 0]; p[b] = ends[i][b]; p[c] = ends[j][c]; p[a] = (d - N[b] * p[b] - N[c] * p[c]) / N[a]; if (p[a] < ends[0][a] - 1e-6 || p[a] > ends[1][a] + 1e-6) continue; if (!out.some(q => Math.hypot(...plus(q, p, -1)) < 2e-3)) out.push(p); } }
      if (out.length < 3) return []; const mid = [0, 1, 2].map(i => out.reduce((s, p) => s + p[i], 0) / out.length), A = unit(plus(out[0], mid, -1)), B = cross(N, A), turn = p => Math.atan2(dot(plus(p, mid, -1), B), dot(plus(p, mid, -1), A)); return out.map(p => [turn(p), p]).sort((p, q) => p[0] - q[0]).map(o => o[1]);
    }
    // Where a point is on the picture, in pixels from its middle, y up; and how many pixels a step of 1 is there.
    function seen(c, p) { const v = p.map((x, i) => x - c.at[i]), deep = -dot(v, c.e), k = c.K * page.box.clientHeight / 2 / deep; return deep > 0.05 ? { x: k * dot(v, c.r), y: k * dot(v, c.u), k } : null; }
    const pixels = p => [p.x * page.box.clientWidth / 2, p.y * page.box.clientHeight / 2];
    // Which part of the plane is under the pointer: a corner, a side, or the plane itself.
    function part(p) {
      const c = page.lens(), at = poly.map(q => seen(c, q)), m = at.length; if (m < 3 || at.some(q => !q)) return null; const [x, y] = pixels(p), sideOf = i => Math.hypot(at[i].x - at[(i + 1) % m].x, at[i].y - at[(i + 1) % m].y), near = Math.min(p.touch ? 26 : 14, 0.3 * Math.max(...at.map((q, i) => sideOf(i))));
      let best = null, far = near; at.forEach((q, i) => { const d = Math.hypot(q.x - x, q.y - y); if (d < far) { far = d; best = { kind: 'corner', i, p: poly[i] }; } }); if (best) return best;
      const { from, dir } = W2.ray(c, p.x, p.y);
      far = 0.75 * near; at.forEach((q, i) => { const o = at[(i + 1) % m], ux = o.x - q.x, uy = o.y - q.y, t = Math.max(0, Math.min(1, ((x - q.x) * ux + (y - q.y) * uy) / (ux * ux + uy * uy || 1))), d = Math.hypot(q.x + t * ux - x, q.y + t * uy - y); if (d < far) { far = d; const e = plus(poly[(i + 1) % m], poly[i], -1), l = Math.hypot(...e), u = unit(e); best = { kind: 'side', i, p: plus(poly[i], u, Math.max(0, Math.min(l, along(from, dir, poly[i], u)))) }; } }); if (best) return best;
      let turn = 0; at.forEach((q, i) => { const o = at[(i + 1) % m]; turn += Math.sign((o.x - q.x) * (y - q.y) - (o.y - q.y) * (x - q.x)); }); if (Math.abs(turn) !== m) return null;
      const s = dot(plane.N, dir); return { kind: 'plane', p: Math.abs(s) < 0.02 ? poly[0] : plus(from, dir, (plane.d - dot(plane.N, from)) / s) };
    }
    // How far along the line p + t w (w of length 1) the line of sight passes closest.
    function along(from, dir, p, w) { const b = dot(dir, w), v = plus(p, from, -1), k = 1 - b * b; return k < 1e-6 ? 0 : (b * dot(dir, v) - dot(w, v)) / k; }
    // The ways that a part can go: a line p + t w, how far, and the plane for each t.
    const through = (p, u, v) => { const n = cross(u, v), l = Math.hypot(...n); if (l < 1e-4) return null; let N = n.map(x => x / l); if (dot(N, plane.N) < 0) N = N.map(x => -x); return { N, d: dot(N, p) }; };
    function ways4(g) {
      const m = poly.length, out = []; if (g.kind === 'plane') return [{ w: plane.N, lo: reach[0] - plane.d, hi: reach[1] - plane.d, to: t => ({ N: drag.N, d: drag.d + t }) }];
      if (g.kind === 'corner') { const p = poly[g.i], q = poly[(g.i + 1) % m], o = poly[(g.i + m - 1) % m]; for (let a = 0; a < 3; a++) { if (!onEnd(p, (a + 1) % 3) || !onEnd(p, (a + 2) % 3)) continue; const w = axis(a); if ([q, o].some(v => Math.hypot(...cross(w, plus(v, p, -1))) < 1e-3)) continue; out.push({ w, lo: ends[0][a] - p[a], hi: ends[1][a] - p[a], to: t => { const v = plus(p, w, t); return through(q, plus(q, v, -1), plus(o, v, -1)); } }); } return out; }
      const p = poly[g.i], q = poly[(g.i + 1) % m], u = unit(plus(q, p, -1)), off = v => Math.hypot(...cross(u, plus(v, p, -1))), hold = poly.reduce((a, b) => off(b) > off(a) ? b : a);
      for (let a = 0; a < 3; a++) { const s = onEnd(p, a); if (!s || onEnd(q, a) !== s) continue; const w = unit(cross(u, axis(a))); let lo = 0, hi = 0; for (const i of [0, 1]) for (const j of [0, 1]) { const v = [...p]; v[(a + 1) % 3] = ends[i][(a + 1) % 3]; v[(a + 2) % 3] = ends[j][(a + 2) % 3]; const t = dot(plus(v, p, -1), w); lo = Math.min(lo, t); hi = Math.max(hi, t); } const slack = [0, 1, 2].some(i => Math.abs(u[i]) > 0.9999) ? 0 : 0.02; out.push({ w, lo: Math.min(0, lo + slack), hi: Math.max(0, hi - slack), to: t => through(hold, u, plus(hold, plus(p, w, t), -1)) }); }
      return out;
    }
    function hold4(p) { const g = part(p); if (!g) return false; drag = { ...g, start: p, N: plane.N, d: plane.d, last: 0, way: null }; drag.ways = ways4(g); if (drag.ways.length === 1) drag.way = drag.ways[0]; return true; }
    const meets = q => { let a = Infinity, b = -Infinity; const p = wall.pos; for (let i = 0; i < p.length; i += 3) { const v = p[i] * q.N[0] + p[i + 1] * q.N[1] + p[i + 2] * q.N[2]; if (v < a) a = v; if (v > b) b = v; } return q.d >= a + 0.015 && q.d <= b - 0.015; };
    function moveTo(p) {
      const g = drag, c = page.lens(), s = pixels(g.start), e = pixels(p), dx = e[0] - s[0], dy = e[1] - s[1], o = seen(c, g.p); if (!o) return;
      const run = w => { const n = seen(c, plus(g.p, w, 0.01)); return n ? [(n.x - o.x) * 100, (n.y - o.y) * 100] : [0, 0]; };   // pixels for a step of 1 that way
      if (!g.way) {   // on a corner or an edge of the box there is more than one way to go: the one you start toward
        if (Math.hypot(dx, dy) < 4) return; let top = 0; for (const w of g.ways) { const r = run(w.w), l = Math.hypot(...r), k = (dx * r[0] + dy * r[1]) / (l || 1); if ((k > 0 ? w.hi : -w.lo) > 0.01 && Math.abs(k) > top) { top = Math.abs(k); g.way = w; } } if (!g.way) return;
      }
      const { w, lo, hi, to } = g.way, r = run(w), l = Math.hypot(...r); let t;
      if (l < 0.3 * o.k) t = g.kind === 'plane' ? dy / (0.3 * o.k) : (dx * r[0] + dy * r[1]) / (l || 1) / (0.3 * o.k);   // it moves nearly straight toward you or away
      else { const a = W2.ray(c, g.start.x, g.start.y), b = W2.ray(c, p.x, p.y); t = along(b.from, b.dir, g.p, w) - along(a.from, a.dir, g.p, w); }
      t = Math.max(lo, Math.min(hi, t)); let q = to(t); const good = v => v && meets(v);
      if (!good(q)) { let a = g.last, b = t; for (let i = 0; i < 10; i++) { const m = (a + b) / 2; if (good(to(m))) a = m; else b = m; } t = a; q = to(t); if (!good(q)) return; }   // it stops before it leaves the shape
      g.last = t; plane = q; if (g.kind !== 'plane') way = ''; aim(); sync();
    }
    function leave4() { if (!drag) return; if (wanted) { moveTo(wanted); wanted = null; } drag = null; if (plane.N[2] < -0.5) plane = { N: plane.N.map(v => -v), d: -plane.d }; aim(); sync(); }   // turned over: its front is the upper side again, so that pulling up still goes up
    function handles(point) {
      const c = page.lens(), items = [], m = poly.length; over = drag || (point && !page.turning() ? part(point) : null); if (!m) return items;
      poly.forEach((p, i) => { outline.pos.set(p, 6 * i); outline.pos.set(poly[(i + 1) % m], 6 * i + 3); knobs.pos.set(p, 3 * i); }); outline.count = 2 * m; knobs.count = m; outline.color = over && over.kind === 'plane' ? GOLD : PALE; items.push(outline, knobs); if (!over || over.kind === 'plane') return items;
      // While it is held, the part is found again by where it has gone.
      const w = drag && drag.way ? plus(drag.p, drag.way.w, drag.last) : over.p; let i = over.i; if (drag) { let far = Infinity; poly.forEach((p, j) => { const q = poly[(j + 1) % m], e = unit(plus(q, p, -1)), d = over.kind === 'corner' ? Math.hypot(...plus(p, w, -1)) : Math.hypot(...cross(e, plus(w, p, -1))); if (d < far) { far = d; i = j; } }); }
      // The edge or the face of the box that it moves on, as a faint line.
      const at = poly[i], next = poly[(i + 1) % m]; let k = 0; const line = (p, q) => { if (k < 24) { rail.pos.set(p, k); rail.pos.set(q, k + 3); k += 6; } }, put = (p, a, v) => p.map((x, j) => j === a ? v : x);
      if (over.kind === 'corner') { for (let a = 0; a < 3; a++) if (onEnd(at, (a + 1) % 3) && onEnd(at, (a + 2) % 3) && (!drag || !drag.way || Math.abs(drag.way.w[a]) > 0.5)) line(put(at, a, ends[0][a]), put(at, a, ends[1][a])); }
      else for (let a = 0; a < 3; a++) if (onEnd(at, a) && onEnd(at, a) === onEnd(next, a)) { const b = (a + 1) % 3, e = (a + 2) % 3, q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => put(put(at, b, ends[x][b]), e, ends[y][e])); q.forEach((p, j) => line(p, q[(j + 1) % 4])); break; }
      rail.count = k / 3; items.push(rail);
      if (over.kind === 'corner') { knob.pos.set(poly[i]); items.push(knob); }
      else { const p = poly[i], q = poly[(i + 1) % m], a = seen(c, p), b = seen(c, q); if (a && b) { const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, n = [0, 1, 2].map(i => (c.r[i] * (a.y - b.y) + c.u[i] * (b.x - a.x)) / l); for (let k = 0; k < 5; k++) { thick4.pos.set(plus(p, n, (k - 2) * 0.7 / a.k), 6 * k); thick4.pos.set(plus(q, n, (k - 2) * 0.7 / b.k), 6 * k + 3); } items.push(thick4); } }
      return items;
    }
    const spread = () => { let k = 0; for (let i = 1; i + 1 < poly.length; i++) for (const p of [poly[0], poly[i], poly[i + 1]]) { sheet.pos.set(p, k); k += 3; } sheet.count = k / 3; return sheet; };
    const WAYS = { level: () => [0, 0, 1], front: () => [0, -1, 0], side: () => [1, 0, 0], facing: () => unit(page.lens().e) };
    function turnPlane(k) { if (held) return; way = k; plane = { N: WAYS[k](), d: 0 }; aim(); sync(); }

    /* ---- hands ---- */
    // Where the line of sight meets the plane inside the shape.
    function pick(p) { const c = page.lens(), { from, dir } = W2.ray(c, p.x, p.y), s = dot(plane.N, dir); if (Math.abs(s) < 1e-4) return null; const t = (plane.d - dot(plane.N, from)) / s; if (t < 0.03) return null; const h = from.map((v, i) => v + t * dir[i]); return solid.f(...h) < 0 ? h : null; }
    const wide = () => size / UNIT / times(), bump = p => live() ? card.aim(p, wide()) : sim.bump(p, wide());
    function grab(e, sign, point) {
      if (making) return false; const p = pick(point); if (!p) return false; const f = bump(p); if (!f) return false; const c = page.lens(), pixel = 2 / page.box.clientHeight * dot(c.e, c.at.map((v, i) => v - p[i])) / c.K;
      held = { p, f, r: size, sign, y: e.clientY, now: 0, want: MOST * Math.tanh(sign / MOST), age: 0, touch: point.touch, gain: Math.max(0, pixel) / high() / Math.max(0.5, Math.abs(dot(plane.N, c.u))) }; return true;
    }
    const pullBy = e => { held.want = MOST * Math.tanh((held.sign + (held.y - e.clientY) * held.gain) / MOST); };
    const release = (f, k) => { if (live()) card.add(k, eq === 'heat'); else if (eq === 'heat') for (let q = 0; q < sim.N; q++) { sim.u[q] += k * f[q]; sim.prev[q] += k * f[q]; } else sim.add(f, k); };
    const letGo = () => { if (held) { release(held.f, held.want); if (playing) { playing = false; sync(); } } held = null; };
    const calm = () => { held = null; playing = false; owed = 0; if (card) card.reset(); sim.reset(); };
    function middle() { for (const [x, y] of [[0, 0], [0.15, 0], [-0.2, -0.1], [0.3, 0], [0, -0.3], [0.45, 0], [-0.45, 0], [0, 0.3], [0.6, 0]]) { const p = pick({ x, y }); if (p) return p; }
      let best = null, deep = 0; for (let i = 0; i < cut.pos.length; i += 21) { const p = cut.pos.slice(i, i + 3), f = solid.f(...p); if (f < deep) { deep = f; best = [...p]; } } return best; }   // off the middle of the picture: the deepest place on the plane
    function start() { const p = middle(), f = p && bump(p); if (f) release(f, 1.6); }

    /* ---- the clock ---- */
    const speed = () => page.law().speed / times(), rate = k => Math.hypot(speed() * k, eq === 'kg' ? page.law().mass : 0), pull = () => { if (sim) sim.mu2 = eq === 'kg' ? Math.min(page.law().mass / speed(), 0.95 * sim.mostPull) ** 2 : 0; if (card) card.mu2 = eq === 'kg' ? Math.min(page.law().mass * card.times / page.law().speed, 0.95 * card.mostPull) ** 2 : 0; };
    function frame(dt) {
      if (!sim) return;
      if (making) { const until = performance.now() + 25; try { let r; do r = making.next(); while (!r.done && performance.now() < until); if (r.done) after(); else done = Math.max(done, r.value || 0); } catch (e) { why = e.message; after(); } }
      const c = page.lens(), point = page.pointer(), running = page.running() && !making, grips = !held && page.grips(),  hit = point && !grips && !drag && !page.turning() && pick(point);
      if (work) { const until = performance.now() + (dt > 0.045 ? 80 : 20); try { while (work && performance.now() < until) { const r = work.next(); if (r.done) { work = null; modes = r.value; if (open) sing(); } } } catch (e) { work = null; $('about3').textContent = e.message; } }
      if (held) { held.age += dt; if (held.r !== size) { held.r = size; held.f = bump(held.p); } if (held.age > (held.touch ? 0.07 : 0)) held.now += (held.want - held.now) * (1 - Math.exp(-dt / 0.04)); }
      if (live()) { try { wave(dt, running, c, point, grips, hit); } catch (e) { const gl = page.gl(); if (gl && gl.isContextLost()) return; drop(); trust = false; why = 'The graphics card had a problem, so the wave runs on the processor again.'; after(); } return; }   // a lost card: the browser is about to say so
      if (running && eq === 'heat') { if (page.law().spread > 0) sim.heat(dt * page.law().spread); owed = 0; }
      else if (running) { sim.damp = playing ? 0 : page.law().fade / speed(); owed += dt * speed() / sim.dt; const until = performance.now() + 24; while (owed >= 1) { sim.step(); owed--; if (performance.now() > until) owed = Math.min(owed, 0.99); } }   // a slow computer shows it slower, not in jumps
      if (drag && wanted) { moveTo(wanted); wanted = null; }
      page.sound.flow(dt); const { u, prev, row } = sim, H = held && held.f, now = held ? held.now : 0; let top = 0;
      if (H) for (let r = 0; r < row.length; r += 2) for (let q = row[r]; q < row[r + 1]; q++) { const v = disp[q] = prev[q] + (u[q] - prev[q]) * owed + now * H[q]; if (v > top) top = v; else if (-v > top) top = -v; }
      else for (let r = 0; r < row.length; r += 2) for (let q = row[r]; q < row[r + 1]; q++) { const v = disp[q] = prev[q] + (u[q] - prev[q]) * owed; if (v > top) top = v; else if (-v > top) top = -v; }
      for (let i = 0; i < fills.at.length; i++) { let s = 0; const a = fills.from[i], b = fills.from[i + 1]; for (let k = a; k < b; k++) s += disp[fills.list[k]]; disp[fills.at[i]] = s / (b - a); }
      if (playing) top = TALL; amp += (Math.max(0.05, 0.6 * top) - amp) * 0.15; low = Math.max(Math.min(1, top), low + (0.1 - low) * 0.05);   // small waves are drawn stronger: up to 10 times taller
      // On the plane.
      room += ((page.byButton() ? 1 : 0) - room) * (1 - Math.exp(-dt / 0.15)); if (room < 1e-3) room = 0;
      const { pos, val, nrm } = skin, { N } = plane, flat = cut.pos, m = val.length, size_ = v => high() * Math.max(-MOST, Math.min(MOST, v / low));
      for (let i = 0; i < m; i++) { const v = val[i] = value(stencil.at[i], stencil.w[3 * i], stencil.w[3 * i + 1], stencil.w[3 * i + 2]), g = size_(v); pos[3 * i] = flat[3 * i] + g * N[0]; pos[3 * i + 1] = flat[3 * i + 1] + g * N[1]; pos[3 * i + 2] = flat[3 * i + 2] + g * N[2]; }
      W2.normals(pos, cut.tri, nrm); cut.rim.forEach((i, k) => { for (let d = 0; d < 3; d++) rim.pos[3 * k + d] = pos[3 * i + d]; });
      show -= dt; sliding = Math.max(0, sliding - dt); rim.color[0] = sliding ? 1 : 0.8; rim.color[1] = sliding ? 0.82 : 0.86; rim.color[2] = sliding ? 0.4 : 1;
      const where = held ? held.p : hit || (show > 0 ? middle() : null); ring.count = 0;
      if (where) { let k = 0, last = null; const r = wide(); for (let i = 0; i <= 96; i++) { const a = i * Math.PI / 48, p = where.map((v, d) => v + r * (Math.cos(a) * cut.A[d] + Math.sin(a) * cut.B[d])), inside = solid.f(...p) < 0; if (inside) { const g = size_(valueAt(p)) + (dot(N, c.e) < 0 ? -0.008 : 0.008); for (let d = 0; d < 3; d++) p[d] += g * N[d]; if (last && k + 6 <= ring.pos.length) { ring.pos.set(last, k); ring.pos.set(p, k + 3); k += 6; } } last = inside ? p : null; } ring.count = k / 3; }
      const items = [], far = look !== 'plane' && page.deep(); if (far) { const g = 127 / amp; for (let r = 0; r < row.length; r += 2) for (let q = row[r]; q < row[r + 1]; q++) { if (!sim.mass[q]) continue; const v = disp[q] * g; bytes[q] = 128.5 + (v > 127 ? 127 : v < -127 ? -127 : v); } fog.turn++; fog.gain = 1; fog.thick = thick; }
      const both = look !== 'fog', P = [...N, plane.d]; if (far) { fog.plane = P; fog.side = both ? 1 : 0; items.push({ ...fog }); } if (grips || drag) items.push(spread()); if (both) items.push(skin, rim); if (lines) items.push(lines); items.push(ring); if (far && both) items.push({ ...fog, side: -1 }); if (hold.voice && page.sound.state().on) { dots.pos.set(hold.voice.points.flat()); items.push(dots); } items.push(wall); if (grips || drag) items.push(...handles(point));
      page.draw(items, c, 1 / amp); if (page.sound.state().on) page.sound.frame();
    }

    // The same picture when the wave is on the graphics card, which also makes the fog and the plane.
    function wave(dt, running, c, point, grips, hit) {
      const R = card.times, heat = eq === 'heat'; if (running && heat) { if (page.law().spread > 0) card.heat(dt * page.law().spread / R ** 2); owed = 0; }
      else if (running) { card.damp = page.law().fade / speed(); owed += dt * speed() / card.dt; const n = Math.min(12, Math.floor(owed)); if (n) card.step(n); owed = Math.min(owed - n, 0.99); }
      if (card.bad) { drop(); trust = false; why = 'The numbers on the graphics card went wrong, so the wave runs on the processor again.'; after(); return; }
      if (want === 'auto' && running) { const t = performance.now(), gone = Math.min(0.5, (t - (wave.last || t)) / 1000); wave.last = t; lag += ((gone > 0.034 ? 1 : 0) - lag) * Math.min(1, gone / 2); if (lag > 0.85) { cap = R - 1; begin(); return; } }   // two pictures out of three late, for seconds: less room
      if (drag && wanted) { moveTo(wanted); wanted = null; } page.sound.flow(dt);
      const now = held ? held.now : 0, part = running && !heat || !heat ? owed : 1, top = Math.max(card.largest, Math.abs(now)); card.look(part);
      amp += (Math.max(0.05, 0.6 * top) - amp) * 0.15; low = Math.max(Math.min(1, top), low + (0.1 - low) * 0.05); room += ((page.byButton() ? 1 : 0) - room) * (1 - Math.exp(-dt / 0.15)); if (room < 1e-3) room = 0;
      show -= dt; sliding = Math.max(0, sliding - dt); const where = held ? held.p : hit || (show > 0 ? middle() : null), { N } = plane, on = { N, A: cut.A, B: cut.B }, how = { part, now, tall: high(), low, most: MOST, gain: 1 / amp }; loop.count = 0;
      if (where) { let k = 0, last = null; const r = wide(); for (let i = 0; i <= 96; i++) { const a = i * Math.PI / 48, p = where.map((v, d) => v + r * (Math.cos(a) * cut.A[d] + Math.sin(a) * cut.B[d])), inside = solid.f(...p) < 0; if (inside && last && k + 6 <= ring.pos.length) { ring.pos.set(last, k); ring.pos.set(p, k + 3); k += 6; } last = inside ? p : null; } loop.count = k / 3; } ring.count = loop.count;
      const items = [], both = look !== 'fog', far = look !== 'plane', mist = far && { ...card.fog(part, now, 1 / amp), gain: 1, thick: thick * Math.sqrt(R), fine: 36 * Math.sqrt(R), plane: [...N, plane.d] };
      if (far) items.push({ ...mist, side: both ? 1 : 0 }); if (grips || drag) items.push(spread()); if (both) items.push(card.onPlane(plate, on, how), card.onPlane(edge_, on, { ...how, color: sliding ? [1, 0.82, 0.4, 0.9] : [0.8, 0.86, 1, 0.9] })); if (lines) items.push(lines); if (loop.count) items.push(card.onPlane(loop, on, { ...how, lift: dot(N, c.e) < 0 ? -0.008 : 0.008, color: ring.color })); if (far && both) items.push({ ...mist, side: -1 });
      if (hold.voice && page.sound.state().on) { dots.pos.set(hold.voice.points.flat()); items.push(dots); } items.push(wall); if (grips || drag) items.push(...handles(point)); page.draw(items, c, 1 / amp); if (page.sound.state().on) page.sound.frame();
    }

    /* ---- harmonics ---- */
    const formula = () => W2.SOLVED[id];
    function first() { const F = formula(); picks = F ? F.first(soft) : [1, 1, 1]; calm(); if (F) sing(); else if (modes) sing(); else if (!work) work = W2.solidModes(solid, { held: soft, cells }, 40); }
    function sing() {
      const F = formula(); if (F) { for (let i = 0; i < 3; i++) { const [a, b] = F.range(soft)[i](picks); picks[i] = Math.max(a, Math.min(b, picks[i])); } if (!picks.some(Boolean)) picks[0] = 1; const f = sim.level(sim.sample(F.f(+soft, ...picks))); let t = 0; for (const v of f) if (Math.abs(v) > Math.abs(t) * (1 + 1e-9)) t = v; for (let q = 0; q < f.length; q++) f[q] /= t; mode = { f, k: F.k(+soft, ...picks) }; }
      else { if (!modes) return; picks[0] = Math.max(1, Math.min(24, picks[0])); const m = modes.modes[picks[0] - 1]; mode = m.fine || (m.fine = W2.polish(modes.big, sim, m.f, m.k)); }
      calm(); owed = 0; playing = true; release(mode.f, TALL); amp = 0.7 * TALL; low = 1; sync();
    }
    function describe() {
      $('sing3').setAttribute('aria-pressed', String(playing)); $('sing3').textContent = playing ? 'Stop' : open && work ? 'Working it out…' : 'Play a standing wave'; $('harmonics3').hidden = !open; if (!open) return;
      const F = formula(), names = F ? F.names : ['Harmonic'], ok = F || modes; ['p1', 'p2', 'p3'].forEach((e, i) => { const row = $(e).parentNode; row.hidden = !ok || !names[i]; if (row.hidden) return; $(e + 'name').textContent = names[i]; const [a, b] = F ? F.range(soft)[i](picks) : [1, 24]; $(e).min = a; $(e).max = b; $(e).value = picks[i]; $(e).disabled = a === b; $(e + 'out').textContent = picks[i]; });
      if (!ok || !mode) { $('about3').textContent = work ? 'No formula for this shape, so its harmonics are being worked out. This takes a few seconds.' : ''; return; }
      const { k } = mode, base = F ? W2.listed(id, soft, 1)[0].k : modes.modes[0].k, same = F ? W2.listed(id, soft, 900).filter(o => Math.abs(o.k / k - 1) < 1e-9).length - 1 : modes.modes.slice(0, 24).filter((o, i) => i !== picks[0] - 1 && Math.abs(o.k / modes.modes[picks[0] - 1].k - 1) < 0.002).length;
      $('about3').innerHTML = (F ? F.say(soft ? 1 : 0, ...picks) : 'Calculated from this shape') + `.<br><i>k</i> = ${k.toFixed(3)}, so ` + (eq === 'heat' ? `it fades to 37% in ${(1 / (page.law().spread * k * k)).toFixed(1)} s, without swinging.` : `${(rate(k) / (2 * Math.PI)).toFixed(2)} swings a second: ${k / base > 1.003 ? (rate(k) / rate(base)).toFixed(2) + ' times the lowest' : 'the lowest'}.`) + (same > 0 ? ` ${same} other${same > 1 ? 's have' : ' has'} the same frequency.` : '');
    }

    /* ---- the sound: two small microphones inside, each heard in one ear ---- */
    function* voice() {
      if (hold.voice) return hold.voice; const F = formula(), opt = { held: soft, cells }; let big, list;
      if (F) { big = W2.SolidSim(solid, { ...opt, coarse: 2 }); yield; list = []; for (const { n, k } of W2.listed(id, soft, 80)) { list.push({ k, f: big.level(big.sample(F.f(+soft, ...n))) }); yield; } }
      else { if (!modes) { if (!work) work = W2.solidModes(solid, opt, 40); while (!modes) { if (!work) throw new Error('no modes'); const r = work.next(); if (r.done) { work = null; modes = r.value; if (open && !playing) sing(); } else yield; } } big = modes.big; list = modes.modes; }
      const set = list.map(m => { const a = 1 / Math.sqrt(big.dot(m.f, m.f)); return { k: m.k, f: m.f.map(v => v * a) }; }), spots = [[-0.42, -0.31, 0.17], [0.42, -0.23, -0.11]].map(p => big.nearest(near(p, big))), [nx, ny] = big.n, places = spots.map(q => [big.X(q % nx), big.Y(Math.floor(q / nx) % ny), big.Z(Math.floor(q / nx / ny))]); yield;
      const mics = spots.map(q => Float64Array.from(set, m => m.f[q])), spot = near([0.23, 0.17, 0], big), slow = W2.gathering(big, sim, set), onCard = new WeakMap(), quick = () => { if (!onCard.has(card)) onCard.set(card, card.gather(big, set)); return onCard.get(card); }, zero = new Float64Array(set.length);
      return hold.voice = { flat: false, solid: true, k: set.map(m => m.k), points: places, area: 1, gather: (p, u) => live() ? quick()() : slow(p, u), usual: () => { const pullAt = big.bump(spot, 0.175); return Float64Array.from(set, m => 1.6 * big.dot(m.f, pullAt) / times() ** 3); }, ears: [[mics[0], zero], [mics[1], zero]] };
    }
    function near(p, s) { let best = null, far = Infinity; for (let q = 0; q < s.N; q++) if (s.mass[q] > 0.9) { const c = [s.X(q % s.n[0]), s.Y(Math.floor(q / s.n[0]) % s.n[1]), s.Z(Math.floor(q / s.n[0] / s.n[1]))], d = Math.hypot(c[0] - p[0], c[1] - p[1], c[2] - p[2]); if (d < far) { far = d; best = c; } } return best; }
    const source = () => sim && { solid: voice, key: live() ? card : sim, name: id };

    /* ---- controls ---- */
    function sync() {
      const press = (sel, v) => document.querySelectorAll(sel).forEach(b => b.setAttribute('aria-pressed', String((b.dataset.k || b.dataset.v) === v))); press('#solids button', id); press('#walls button', wallName()); press('#ways button', way); press('#looks button', look);
      const span = reach[1] - reach[0]; for (const e of ['plane', 'plane2']) $(e).value = Math.round(1000 * (plane.d - reach[0]) / span); $('planeout').textContent = Math.round(100 * (plane.d - reach[0]) / span) + '%'; $('fogthick').value = thick; $('typed3').hidden = id !== 'own'; $('wallwhy').textContent = soft ? 'The wave is held at zero on the wall, so it comes back upside down.' : 'Nothing passes through the wall, as for sound in a closed box. The wave comes back the same way up.';
      $('nofog').hidden = page.deep(); press('#roomy button', String(want)); $('roomsay').textContent = making ? 'Making room…' : (live() ? `Now ${card.times}×: ${Math.max(...card.n) - 8} cubes across, ${(card.live / 1e6).toFixed(1)} million in all, on your graphics card.` : `Now 1×: ${Math.max(...sim.n) - 8} cubes across, on your processor.${open && card ? ' Harmonics always play here: a standing wave looks the same in any size.' : ''}`) + (why && want !== 1 ? ' ' + why : ''); describe(); page.sound.sync();
    }
    const complain = t => { $('error3').textContent = t; $('error3').hidden = !t; if (t) page.show('shapes'); };
    function pickShape(k, text) { const old = ownText; complain(''); try { if (k === 'own') ownText = text || $('inside').value; choose(k); return true; } catch (e) { ownText = old; complain(e.message); return false; } }
    const chip = (to, k, name, go) => { const b = document.createElement('button'); b.className = 'chip'; b.dataset.k = k; b.textContent = name; b.onclick = go; $(to).append(b); };
    for (const k in W2.SOLIDS) chip('solids', k, W2.SOLIDS[k].name, () => page.go(k)); chip('solids', 'own', 'Your own', () => { $('typed3').hidden = false; page.go('own'); page.show('shapes'); });
    $('typed3').onsubmit = e => { e.preventDefault(); if (pickShape('own', $('inside').value)) $('inside').blur(); };
    async function load(file) { complain(''); try { if (file.size > 60e6) throw new Error('This file is too large: 60 MB at most.'); const made = W2.meshSolid(W2.readTriangles(await file.arrayBuffer()), file.name, cells); ownFile = made; if (![...$('solids').children].some(b => b.dataset.k === 'file')) chip('solids', 'file', '', () => page.go('file')); $('solids').lastChild.textContent = file.name.slice(0, 18); page.go('file'); } catch (e) { complain(e.message); } }
    $('openfile').onclick = () => $('file').click(); $('file').onchange = e => { if (e.target.files[0]) load(e.target.files[0]); e.target.value = ''; };
    $('walls').onclick = e => { const v = e.target.dataset.v; if (v && v !== wallName()) { soft = v === 'held'; choose(id, true); } }; $('ways').onclick = e => { const v = e.target.dataset.v; if (v) turnPlane(v); }; $('looks').onclick = e => { const v = e.target.dataset.v; if (v) { look = v; sync(); } };
    for (const e of ['plane', 'plane2']) $(e).oninput = ev => { if (held) return; plane.d = reach[0] + (reach[1] - reach[0]) * ev.target.value / 1000; slice(); sliding = 1; sync(); }; $('fogthick').oninput = e => { thick = +e.target.value; };
    $('sing3').onclick = () => { if (open) { open = false; work = hold.voice || !page.sound.state().on ? null : work; calm(); if (card || want === 1) { pull(); aim(); } else begin(true); } else { open = true; if (making) making = null; aim(); first(); } sync(); };
    $('roomy').onclick = e => { const v = e.target.dataset.v; if (!v) return; want = v === 'auto' ? v : +v; cap = 4; if (open) { drop(); why = ''; } else begin(); sync(); };
    ['p1', 'p2', 'p3'].forEach((e, i) => { $(e).oninput = () => { picks[i] = +$(e).value; sing(); }; });
    return {
      frame, grab, lost, pull: pullBy, letGo, drop: () => { held = null; }, hold: hold4, carry: p => { wanted = p; }, leave: leave4, get room() { return room; }, get carrying() { return !!drag; }, calm: () => { calm(); sync(); }, slide, sync, start, source, rate, repull: pull, pick: pickShape, load, describe,
      open(k) { if (!opened || k !== id) { opened = true; return pickShape(k); } sync(); return true; },
      reset() { ({ eq, held: soft, size, look, thick, way } = original); want = 'auto'; cap = 4; open = false; drag = over = wanted = null; plane = { N: [0, 0, 1], d: 0 }; delete cams[original.id]; $('inside').value = $('inside').defaultValue; },
      points: () => wall && wall.pos, ends: () => ends, motion: () => sim && page.running() && eq !== 'heat' ? { sim: live() ? card : sim, speed: speed(), part: owed } : null, moving: () => { if (live()) return card.largest > 1e-6; for (let q = 0; q < sim.N; q += 13) if (Math.abs(sim.u[q]) > 1e-6 || Math.abs(sim.prev[q]) > 1e-6) return true; return false; },
      resize(k) { size = Math.max(6, Math.min(40, size + k)); show = 0.9; }, object: R => ({ speed: AIR / SOUND / R * times(), lift: 1, unit: 1, h: 0, metres: AIR * page.law().speed / SOUND }),
      get held() { return held; }, get cam() { return cam; }, get size() { return size; }, get id() { return id; }, get eq() { return eq; }, set eq(v) { eq = v; pull(); }, get read() { const s = reach[1] - reach[0]; return `Plane ${Math.round(100 * (plane.d - reach[0]) / s)}% · circle ${Math.round(100 * wide())}% of its width${making ? ' · making room…' : live() ? ` · room ${card.times}×` : ''}`; },
      state: () => ({ id, eq, soft, size, plane, reach, playing, open, picks, busy: !!work, sim, held: held && held.now, skin, flat: cut && cut.pos, ring: ring.count, look, way, poly, ends, times: times(), card, making: !!making, want, why, trust, each, over: over && over.kind, dragging: drag && drag.kind, seen: p => seen(page.lens(), p), voice: hold.voice, top: (() => { if (live()) return card.largest; let t = 0; for (const v of disp || []) t = Math.max(t, Math.abs(v)); return t; })() }), hit: (x, y) => pick({ x, y })
    };
  };
  Object.assign(W2, { cutThrough, wallOf });
})();
