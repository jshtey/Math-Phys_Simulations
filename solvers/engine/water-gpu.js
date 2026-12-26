/* water-gpu.js: the same water as water.js, on the graphics card through WebGPU. No page code, no libraries.
   Works in a page and in a Web Worker, wherever navigator.gpu exists. Load water.js first.

     const run = await WaterGPU.start(w);     // w is a Water. Falls back to the plain engine by itself; run.kind says which
     await run.advance(60);                   // seconds
     await run.read();                        // copies the state back into w: w.h, w.z, w.hu, w.budget() ...
     await run.edit(w => w.setRain(40));      // reads, changes, and sends back: the way to change anything while it runs

   The equations, limits and order of work are those of water.js, line for line. The card counts in 32-bit numbers and
   water.js in 64-bit ones, so the last digits differ. Three things keep that small: only differences of height are
   used, the ground is kept as a height plus a small change, and rain waits until there is enough of it to register. */
(function (root) {
'use strict';
const WG = 8, code = `
struct U { nx: i32, ny: i32, cell: f32, dry: f32, cfl: f32, slowest: f32, sea: f32, sed: u32, kinds: vec4<i32>, ws: f32, tauE: f32, lift: f32, solid: f32, sub: f32, big: f32, p0: f32, p1: f32 }
struct P { top: atomic<u32>, dt: f32, left: f32, steps: u32 }
@group(0) @binding(0) var<storage, read> S: array<vec4f>;            // state read by this pass: depth, flow east, flow south, mud in the water
@group(0) @binding(1) var<storage, read> S0: array<vec4f>;           // state at the start of the step
@group(0) @binding(2) var<storage, read_write> SO: array<vec4f>;     // state written
@group(0) @binding(3) var<storage, read_write> bed: array<vec4f>;    // ground, change by mud, change by gravel, and how much of each may go
@group(0) @binding(4) var<storage, read_write> work: array<vec4f>;   // west faces, north faces, then per cell: share, manning (-1: sea), rain waiting, rain given
@group(0) @binding(5) var<storage, read_write> misc: array<vec4f>;   // rain and springs, and water out over the edge, into the sea, sediment out
@group(0) @binding(6) var<storage, read_write> P_: P;
@group(0) @binding(7) var<uniform> u: U;
@group(0) @binding(8) var<storage, read> gate: array<vec2f>;          // open share of each cell's west and north face
const G = 9.81;
fn cell(i: i32, j: i32) -> i32 { return j * u.nx + i; }
fn fx(i: i32, j: i32) -> i32 { return j * (u.nx + 1) + i; }
fn fy(i: i32, j: i32) -> i32 { return (u.nx + 1) * (u.ny + 1) + j * (u.nx + 1) + i; }
fn ex(c: i32) -> i32 { return 2 * (u.nx + 1) * (u.ny + 1) + c; }
fn isSea(c: i32) -> bool { return work[ex(c)].y < 0; }
fn mann(c: i32) -> f32 { return max(0, work[ex(c)].y); }
fn rise(a: i32, b: i32) -> f32 { let p = bed[a]; let q = bed[b]; return (p.x - q.x) + ((p.y - q.y) + (p.z - q.z)); }   // ground at a minus ground at b
fn half_(a: f32, b: f32) -> f32 { if (a * b <= 0) { return 0; } return 0.5 * select(b, a, abs(a) < abs(b)); }
fn deep(h: f32) -> f32 { return select(0, h, h > u.dry); }
fn vel(c: i32) -> vec2f { let s = S[c]; if (s.x <= u.dry || isSea(c)) { return vec2f(0); } return s.yz / s.x; }
fn third(h: f32) -> f32 { return pow(h, 1.0 / 3.0); }

// half the limited change across a cell along one axis: depth, surface, speed east, speed south
fn slopes(c: i32, y: bool) -> vec4f {
  let s = S[c]; if (s.x <= u.dry || isSea(c)) { return vec4f(0); }
  let i = select(c % u.nx, c / u.nx, y); let n = select(u.nx, u.ny, y); let st = select(1, u.nx, y);
  if (i > 0 && i < n - 1) {
    let l = c - st; let r = c + st; if (min(select(gate[c].x, gate[c].y, y), select(gate[r].x, gate[r].y, y)) < 1) { return vec4f(0); }      // beside a gate nothing slopes, as in water.js
    let hl = deep(S[l].x); let hr = deep(S[r].x); var o = vec4f(half_(s.x - hl, hr - s.x), half_((s.x - hl) + rise(c, l), (hr - s.x) + rise(r, c)), 0, 0);
    if (hl > 0 && hr > 0) { let a = vel(c); let b = a - vel(l); let d = vel(r) - a; o.z = half_(b.x, d.x); o.w = half_(b.y, d.y); } return o; }
  let side = select(0, 1, i > 0) + select(0, 2, y); let k = u.kinds[side]; if (k == 0) { return vec4f(0); }
  let p = select(c + st, c - st, i > 0); let sg = select(-1.0, 1.0, i > 0); if (S[p].x <= u.dry) { return vec4f(0); }
  return vec4f(0, sg * half_((s.x - S[p].x) + rise(c, p), select(rise(c, p), (u.sea - bed[c].x) - (bed[c].y + bed[c].z) - s.x, k == 3 || k == 5)), 0, 0); }
fn hll(hl: f32, ul: f32, hr: f32, ur: f32) -> vec2f {
  let cl = sqrt(G * hl); let cr = sqrt(G * hr); var a = min(ul - cl, ur - cr); var b = max(ul + cl, ur + cr);
  if (hl <= 0) { a = ur - 2 * cr; b = ur + cr; } else if (hr <= 0) { a = ul - cl; b = ul + 2 * cl; }
  let ql = hl * ul; let qr = hr * ur; let ml = ql * ul + 0.5 * G * hl * hl; let mr = qr * ur + 0.5 * G * hr * hr;
  if (a >= 0) { return vec2f(ql, ml); } if (b <= 0) { return vec2f(qr, mr); }
  let w = 1 / (b - a); return vec2f((b * ql - a * qr + a * b * (hr - hl)) * w, (b * ml - a * mr + a * b * (qr - ql)) * w); }
// a gate: narrow() and push() of water.js. Fewer halvings, as many as 32-bit numbers can use. narrow gives the flow and the depth of a free jet
fn narrow(O: f32, h: f32, v: f32, over: f32, hd: f32, vd: f32, D: f32, tail: f32) -> vec2f {
  if (!(O > 0 && h > 0 && over > 0 && D > 0)) { return vec2f(0); } let c = sqrt(G * h); let w = abs(v) + c; let k0 = O * sqrt(8.0 / 27.0 * G); var lo = 0.0; let m = max(0, v + 2 * c); var hi = select(m * m * m / (27 * G), h * v, v > c); var e = 0.0;
  for (var k = 0; k < 26; k++) { let q = 0.5 * (lo + hi); let y = max(h + (h * v - q) / w, third(q * q / G)); let E = over - q / w + q * q / (2 * G * y * y); if (E > 0 && k0 * E * sqrt(max(0, E)) > q) { lo = q; e = E; } else { hi = q; } }
  if (!(lo > 0)) { return vec2f(0); } let crit = third(lo * lo / (O * O * G)); var jet = crit; if (e > 1.5001 * crit) { var a = 0.0; for (var k = 0; k < 26; k++) { let t = 0.5 * (a + jet); if (t + lo * lo / (2 * G * O * O * t * t) > e) { a = t; } else { jet = t; } } }
  if (!(hd > 0 && tail > 0)) { return vec2f(lo, jet); } let wd = abs(vd) + sqrt(G * max(hd, crit)); let b = 1 / w + 1 / wd; if (tail + lo / wd <= crit) { return vec2f(lo, jet); } var q = 0.0;
  for (var k = 0; k < 8; k++) { let t = O * (tail + q / wd); let y = max(h + (h * v - q) / w, 0.1 * h); let K = max(0, (1 / (t * t) - 1 / (y * y)) / (2 * G)); q = 2 * D / (b + sqrt(b * b + 4 * K * D)); }
  return vec2f(min(q, lo), jet); }
fn push(O: f32, q: f32, jet: f32, h: f32, v: f32, tail: f32, into: bool) -> f32 {
  if (!into || q == 0) { if (h <= 0) { return 0; } return h * v * v + (abs(v) + sqrt(G * h)) * (h * v - q); }
  let crit = third(q * q / (O * O * G)); let H = max(h, crit); let w = abs(v) + sqrt(G * H); let t = max(0, tail); let far = select(0, t + (h * v + q) / w, h > 0);
  if (far <= crit) { return q * q / (O * jet) + 0.5 * G * O * (jet - t) * (jet + t); } return q * q / (O * far) + (w - (q - h * v) / H) * (h * v + q); }
// a face between cells: water across, momentum taken from the first and given to the second, sideways speed carried
fn inner(p: i32, c: i32, y: bool) -> vec4f {
  let Hp = S[p].x; let Hc = S[c].x; let wp = Hp > u.dry; let wc = Hc > u.dry; if ((!wp && !wc) || (isSea(p) && isSea(c))) { return vec4f(0); }
  let A = slopes(p, y); let B = slopes(c, y); let up = vel(p); let uc = vel(c); let lift = rise(c, p);           // heights from the bed of the first cell
  let hp = select(0, Hp + A.x, wp); let hq = select(0, Hc - B.x, wc); let sp = select(0, Hp + A.y, wp); let sc = select(lift, lift + (Hc - B.y), wc);
  let zp = sp - hp; let zc = sc - hq; let zf = min(max(zp, zc), min(sp, sc)); let hl = max(0, min(sp - zf, hp)); let hr = max(0, min(sc - zf, hq)); if (hl <= 0 && hr <= 0) { return vec4f(0); }
  let un = select(up.x, up.y, y); let uk = select(uc.x, uc.y, y);
  let ul = select(0, un + select(A.z, A.w, y) * (Hp - A.x) / Hp, wp); let ur = select(0, uk - select(B.z, B.w, y) * (Hc + B.x) / Hc, wc);
  let O = select(gate[c].x, gate[c].y, y); var f = vec3f(hll(hl, ul, hr, ur), 0); var t = 0.0;
  if (O < 1) { let sill = max(zp, zc); var bp = 0.0; if (hp > 0) { bp = hp * ul / (abs(ul) + sqrt(G * hp)); } var bc = 0.0; if (hq > 0) { bc = -hq * ur / (abs(ur) + sqrt(G * hq)); } let tp = sp - sill; let tc = sc - sill; let D = (sp - sc) + (bp - bc); var g: vec2f;
    if (D > 0) { g = narrow(O, hp, ul, tp + bp, hq, -ur, D, tc + bc); f.x = g.x; } else { g = narrow(O, hq, -ur, tc + bc, hp, ul, -D, tp + bp); f.x = -g.x; } f = vec3f(f.x, push(O, g.x, g.y, hp, ul, tp, D <= 0), push(O, g.x, g.y, hq, -ur, tc, D > 0)); }
  else { f = vec3f(f.x, f.y - 0.5 * G * ((hl + hp) * (zp - zf) + hp * hp), f.y - 0.5 * G * ((hr + hq) * (zc - zf) + hq * hq)); }
  if (f.x > 0) { if (wp) { t = select(up.y + A.w, up.x + A.z, y); } } else if (wc) { t = select(uc.y - B.w, uc.x - B.z, y); }
  return vec4f(f, t); }
// a face on the map's edge, seen from its one cell
fn rim(c: i32, side: i32) -> vec4f {
  let y = side > 1; let kind = u.kinds[side]; let sg = select(-1.0, 1.0, (side & 1) == 1); let H = S[c].x; let wet = H > u.dry; if (isSea(c) || (!wet && kind != 3 && kind != 5)) { return vec4f(0); }
  let sl = select(0, sg * slopes(c, y).y, wet); let hi = select(0, H, wet); let v = vel(c); let ui = sg * select(v.x, v.y, y); var ho = hi; var uo = ui;
  if (kind == 0 || (kind == 1 && ui < 0)) { uo = -ui; } else if (kind == 3 || kind == 5) { ho = max(0, (u.sea - bed[c].x) - (bed[c].y + bed[c].z) - sl); if (ui < 0 || kind == 5) { uo = 0; } } else if (kind == 4) { ho = 0; }
  if (hi <= 0 && ho <= 0) { return vec4f(0); } var f = hll(hi, ui, ho, uo);
  if (kind == 3 && ui >= 0 && hi > 0 && ho > 0) { let co = sqrt(G * ho); let ci = sqrt(G * hi); let us = ui + 2 * (G * (hi - ho) / (ci + co)); if (abs(us) < co && ui < ci) { f.x = ho * us; f.y = ho * us * us + 0.5 * G * ho * ho; } }
  if (kind == 0 || (kind == 1 && ui < 0)) { f.x = 0; }
  let M = sg * (f.y - 0.5 * G * hi * hi); let t = select(0, select(v.y, v.x, y), f.x > 0 || kind == 2); return vec4f(sg * f.x, M, -M, t); }

@compute @workgroup_size(${WG}, ${WG}) fn faces(@builtin(global_invocation_id) g: vec3u) { let i = i32(g.x); let j = i32(g.y); if (i > u.nx || j > u.ny) { return; }
  if (j < u.ny) { var f: vec4f; if (i == 0) { f = rim(cell(0, j), 0); } else if (i == u.nx) { f = rim(cell(i - 1, j), 1); } else { f = inner(cell(i - 1, j), cell(i, j), false); } work[fx(i, j)] = f; }
  if (i < u.nx) { var f: vec4f; if (j == 0) { f = rim(cell(i, 0), 2); } else if (j == u.ny) { f = rim(cell(i, j - 1), 3); } else { f = inner(cell(i, j - 1), cell(i, j), true); } work[fy(i, j)] = f; } }
fn parts(c: i32) { let i = c % u.nx; let j = c / u.nx; var e = work[ex(c)]; let H = S[c].x; e.x = 1;
  let away = max(0, -work[fx(i, j)].x) + max(0, work[fx(i + 1, j)].x) + max(0, -work[fy(i, j)].x) + max(0, work[fy(i, j + 1)].x); let R = P_.dt / u.cell; if (e.y >= 0 && away * R > H) { e.x = H / (away * R); } work[ex(c)] = e; }
@compute @workgroup_size(${WG}, ${WG}) fn share1(@builtin(global_invocation_id) g: vec3u) { let i = i32(g.x); let j = i32(g.y); if (i >= u.nx || j >= u.ny) { return; } let c = cell(i, j); let k = ex(c);
  work[k].z += P_.dt * misc[c].x; if (work[k].z > 1e-5 * S[c].x) { work[k].w = work[k].z; work[k].z = 0; } else { work[k].w = 0; } parts(c); }
@compute @workgroup_size(${WG}, ${WG}) fn share2(@builtin(global_invocation_id) g: vec3u) { let i = i32(g.x); let j = i32(g.y); if (i >= u.nx || j >= u.ny) { return; } parts(cell(i, j)); }

struct D { d: vec4f, sea: f32, gone: f32, sed: f32 }
// what crosses one face, as gained by cell c (sg = 1: the face is on its west or north). q is the donor cell, or -1 beyond the map
fn cross_(o: ptr<function, D>, c: i32, k: i32, sg: f32, other: i32, side: i32, y: bool) {
  var f = work[k]; let g = select(c, other, f.x * sg > 0); var m = select(f.y, f.z, sg > 0); var r = 1.0;
  if (g >= 0) { r = work[ex(g)].x; if (r < 1) { let v = vel(g); m -= (1 - r) * f.x * select(v.x, v.y, y); } } let F = f.x * r; let t = F * f.w; var x = 0.0; if (u.sed > 0 && g >= 0) { let s = S[g]; if (s.x > u.dry && !isSea(g)) { x = F * s.w / s.x; } }
  if (isSea(c)) { (*o).sea += sg * F; (*o).sed += sg * x; return; }
  (*o).d += sg * select(vec4f(F, m, t, x), vec4f(F, t, m, x), y);
  if (other < 0) { if (u.kinds[side] == 3 || u.kinds[side] == 5) { (*o).sea -= sg * F; } else { (*o).gone -= sg * F; } (*o).sed -= sg * x; } }
fn change(c: i32) -> D { var o = D(vec4f(0), 0, 0, 0); let i = c % u.nx; let j = c / u.nx;
  cross_(&o, c, fx(i, j), 1, select(-1, c - 1, i > 0), 0, false); cross_(&o, c, fx(i + 1, j), -1, select(-1, c + 1, i < u.nx - 1), 1, false);
  cross_(&o, c, fy(i, j), 1, select(-1, c - u.nx, j > 0), 2, true); cross_(&o, c, fy(i, j + 1), -1, select(-1, c + u.nx, j < u.ny - 1), 3, true);
  let H = S[c].x; if (H > u.dry && !isSea(c)) { o.d.y -= 2 * G * H * slopes(c, false).y; o.d.z -= 2 * G * H * slopes(c, true).y; } return o; }
fn book(c: i32, o: D) { let w = 0.5 * P_.dt * u.cell; misc[c] += vec4f(0, o.gone * w, o.sea * w, o.sed * w); }
fn stage(c: i32, o: D) -> vec4f { let s = S[c]; if (isSea(c)) { return vec4f(s.x, 0, 0, 0); } let R = P_.dt / u.cell; let H = max(0, s.x + R * o.d.x + work[ex(c)].w); let C = max(0, s.w + R * o.d.w); if (H <= u.dry) { return vec4f(H, 0, 0, C); }
  let q = s.yz + R * o.d.yz; let n = mann(c); let f = 2 / (1 + sqrt(1 + 4 * P_.dt * G * n * n * (length(q) / H) / (H * third(H)))); return vec4f(H, q * f, C); }
@compute @workgroup_size(${WG}, ${WG}) fn stage1(@builtin(global_invocation_id) g: vec3u) { let i = i32(g.x); let j = i32(g.y); if (i >= u.nx || j >= u.ny) { return; } let c = cell(i, j); let o = change(c); book(c, o); SO[c] = stage(c, o); }
@compute @workgroup_size(${WG}, ${WG}) fn stage2(@builtin(global_invocation_id) g: vec3u) { let i = i32(g.x); let j = i32(g.y); if (i >= u.nx || j >= u.ny) { return; } let c = cell(i, j); let o = change(c); book(c, o); let e = stage(c, o);
  if (isSea(c)) { SO[c] = e; return; } var s = 0.5 * (S0[c] + e); if (s.x <= u.dry) { SO[c] = vec4f(s.x, 0, 0, s.w); return; }
  let m = S[c]; let q = length(m.yz); let n = mann(c);                                                          // the friction order fix of water.js, with its limit
  if (m.x > u.dry && s.x < 2 * m.x && q > 0 && n > 0) { let dt = P_.dt; let R = dt / u.cell; let k = G * n * n * q / (m.x * m.x * third(m.x)) * dt; let r = s.x / m.x; let w = 7.0 / 6.0 * (o.d.x * R + work[ex(c)].w) / m.x; let e1 = m.yz / q; let e2 = vec2f(-e1.y, e1.x); let X = R * o.d.yz - m.yz * w;
    let al = (dot(s.yz, e1) + 2 * k * r * dot(X, e1)) / (1 + 2 * k * k); let ac = (dot(s.yz, e2) + k * r * dot(X, e2)) / (1 + k * k); s = vec4f(s.x, al * e1 + ac * e2, s.w); }
  SO[c] = s; }
// end of the step: mud goes up and down in each cell, and the gravel on the move is worked out
@compute @workgroup_size(${WG}, ${WG}) fn finish(@builtin(global_invocation_id) g: vec3u) { let i = i32(g.x); let j = i32(g.y); if (i >= u.nx || j >= u.ny) { return; } let c = cell(i, j); var s = S[c]; if (u.sed == 0) { SO[c] = s; return; }
  var roll = vec4f(0); if (!isSea(c)) { if (s.x <= u.dry) { bed[c].y += s.w / u.solid; s.w = 0; } else { let have = unpack2x16float(bitcast<u32>(bed[c].w)); let q = length(s.yz); let n = mann(c); let tau = 1000 * G * n * n * q * q / (s.x * s.x * third(s.x));
      let full = select(0, u.lift * (tau / u.tauE - 1), tau > u.tauE) * s.x / u.ws; let x = u.ws * P_.dt / s.x; let gain = select(1 - exp(-x), x - 0.5 * x * x, x < 1e-3);
      let up = min((full - s.w) * gain, max(0, have.x + bed[c].y) * u.solid); s.w += up; bed[c].y -= up / u.solid;
      let over = tau / u.sub - 0.0495; let loose = max(0, have.y + bed[c].z); if (over > 0 && loose > 0) { let b = 3.97 * over * sqrt(over) * u.big; let t = abs(s.y) + abs(s.z); roll = vec4f(b / q * min(1, loose * u.solid * u.cell / (P_.dt * b * t / q)) * s.yz, 0, 0); } } }
  SO[c] = s; work[fx(i, j)] = roll; }
@compute @workgroup_size(${WG}, ${WG}) fn gravel(@builtin(global_invocation_id) g: vec3u) { let i = i32(g.x); let j = i32(g.y); if (u.sed == 0 || i >= u.nx || j >= u.ny) { return; } let c = cell(i, j); let q = work[fx(i, j)].xy; var come = 0.0; var go = 0.0; var out = 0.0;
  let o = gate[c]; if (i > 0) { come += o.x * max(0, work[fx(i - 1, j)].x); go += o.x * max(0, -q.x); } else if (u.kinds.x > 0) { out += max(0, -q.x); } if (i < u.nx - 1) { let e = gate[c + 1].x; come += e * max(0, -work[fx(i + 1, j)].x); go += e * max(0, q.x); } else if (u.kinds.y > 0) { out += max(0, q.x); }
  if (j > 0) { come += o.y * max(0, work[fx(i, j - 1)].y); go += o.y * max(0, -q.y); } else if (u.kinds.z > 0) { out += max(0, -q.y); } if (j < u.ny - 1) { let e = gate[c + u.nx].y; come += e * max(0, -work[fx(i, j + 1)].y); go += e * max(0, q.y); } else if (u.kinds.w > 0) { out += max(0, q.y); }
  if (isSea(c)) { misc[c].w += come * P_.dt * u.cell; return; } misc[c].w += out * P_.dt * u.cell; bed[c].z += P_.dt / u.cell * (come - go - out) / u.solid; }
// the fastest wave to expect during the next step, as in water.js. enter: held sea at c about to enter cell k
fn enter(c: i32, k: i32) -> f32 { if (isSea(k)) { return 0; } let H = S[c].x; let r = rise(c, k); let D = H + min(0, r); let drop = H - S[k].x + r; if (D <= u.dry || drop <= 0) { return 0; } return sqrt(G * D) + sqrt(G * min(D, drop)); }
// water arriving from rain or a spring at r m/s
fn arrive(wave: f32, r: f32) -> f32 { let K = 4 * G * r * u.cfl * u.cell; let w2 = wave * wave; return sqrt(w2 + K / sqrt(w2 + K / (wave + third(K)))); }
@compute @workgroup_size(${WG}, ${WG}) fn fastest(@builtin(global_invocation_id) g: vec3u) { let i = i32(g.x); let j = i32(g.y); if (i >= u.nx || j >= u.ny) { return; } let c = cell(i, j); let H = S[c].x; let r = misc[c].x; if (H <= u.dry) { if (r > 0 && !isSea(c)) { atomicMax(&P_.top, bitcast<u32>(arrive(0, r))); } return; } if (isSea(c)) { var x = 0.0; if (i > 0) { x = max(x, enter(c, c - 1)); } if (i < u.nx - 1) { x = max(x, enter(c, c + 1)); } if (j > 0) { x = max(x, enter(c, c - u.nx)); } if (j < u.ny - 1) { x = max(x, enter(c, c + u.nx)); } atomicMax(&P_.top, bitcast<u32>(x)); return; } var d = vec2f(0);
  if (i > 0) { d.x = H - S[c - 1].x + rise(c, c - 1); } if (i < u.nx - 1) { d.x = max(d.x, H - S[c + 1].x + rise(c, c + 1)); } if (j > 0) { d.y = H - S[c - u.nx].x + rise(c, c - u.nx); } if (j < u.ny - 1) { d.y = max(d.y, H - S[c + u.nx].x + rise(c, c + u.nx)); }
  let s = length(max(d, vec2f(0))) / u.cell; let q = length(vel(c)); let wave = sqrt(G * H); let n = mann(c); var x = q + G * s * u.cfl * u.cell / max(u.slowest, q + wave); if (n > 0) { x = min(x, max(q, third(H * H) * sqrt(s) / n)); } atomicMax(&P_.top, bitcast<u32>(select(x, q, s < 1e-12) + select(wave, arrive(wave, max(r, 1e-30)), r > 0))); }`;
const plan = `struct P { top: atomic<u32>, dt: f32, left: f32, steps: u32 }
@group(0) @binding(0) var<storage, read_write> p: P; @group(0) @binding(1) var<storage, read_write> args: array<u32, 8>; @group(0) @binding(2) var<uniform> u: array<vec4f, 5>; @group(0) @binding(3) var<uniform> size: vec4u;
@compute @workgroup_size(1) fn main() { let top = max(u[1].y, bitcast<f32>(atomicLoad(&p.top))); atomicStore(&p.top, 0); let dt = min(p.left, u[1].x * u[0].z / top); p.dt = dt; p.left -= dt; var a = size; if (dt > 0) { p.steps += 1; } else { a = vec4u(0); } args[0] = a.x; args[1] = a.y; args[2] = 1; args[4] = a.z; args[5] = a.w; args[6] = 1; }`;

const f16 = new Float32Array(1), i32 = new Uint32Array(f16.buffer);
// A 16-bit float at or just below v >= 0
function down16(v) { f16[0] = Math.min(65504, Math.max(0, v)); const b = i32[0], e = (b >>> 23) - 112; return e <= 0 ? 0 : (e << 10) | ((b >>> 13) & 1023); }
const back16 = b => b ? 2 ** ((b >> 10) - 15) * (1 + (b & 1023) / 1024) : 0;

class Card {
  constructor(w, dev) { this.w = w; this.dev = dev; this.kind = 'webgpu'; this.batch = 8; this.fresh = true; this.lost = false; dev.lost.then(() => { this.lost = true; });
    const n = w.n, faces = (w.nx + 1) * (w.ny + 1), B = GPUBufferUsage, S = B.STORAGE | B.COPY_DST | B.COPY_SRC, buf = (size, usage) => dev.createBuffer({ size: Math.ceil(size / 16) * 16, usage });
    this.b = { S0: buf(16 * n, S), S1: buf(16 * n, S), S2: buf(16 * n, S), bed: buf(16 * n, S), gate: buf(8 * n, S), work: buf(48 * faces, S), misc: buf(16 * n, S), P: buf(16, S), args: buf(32, S | B.INDIRECT), U: buf(80, B.UNIFORM | B.COPY_DST), size: buf(16, B.UNIFORM | B.COPY_DST), peek: buf(16, B.MAP_READ | B.COPY_DST), out: buf(48 * n + 16 * n, B.MAP_READ | B.COPY_DST) }; this.faces = faces; }
  async build() { const { dev, b, w } = this, C = GPUShaderStage.COMPUTE, types = ['read-only-storage', 'read-only-storage', 'storage', 'storage', 'storage', 'storage', 'storage', 'uniform', 'read-only-storage'];
    const layout = dev.createBindGroupLayout({ entries: types.map((type, binding) => ({ binding, visibility: C, buffer: { type } })) }), module = dev.createShaderModule({ code }), pl = dev.createPipelineLayout({ bindGroupLayouts: [layout] }), pipe = {};
    const info = await module.getCompilationInfo(), err = info.messages.filter(m => m.type === 'error'); if (err.length) throw new Error('WGSL ' + err[0].lineNum + ': ' + err[0].message);
    for (const e of ['fastest', 'faces', 'share1', 'share2', 'stage1', 'stage2', 'finish', 'gravel']) pipe[e] = await dev.createComputePipelineAsync({ layout: pl, compute: { module, entryPoint: e } });
    this.pipe = pipe; this.planner = await dev.createComputePipelineAsync({ layout: 'auto', compute: { module: dev.createShaderModule({ code: plan }), entryPoint: 'main' } });
    const group = (...s) => dev.createBindGroup({ layout, entries: [...s, 'bed', 'work', 'misc', 'P', 'U', 'gate'].map((k, binding) => ({ binding, resource: { buffer: b[k] } })) });
    this.first = group('S0', 'S0', 'S1'); this.second = group('S1', 'S0', 'S2'); this.third = group('S2', 'S1', 'S0');
    this.planned = dev.createBindGroup({ layout: this.planner.getBindGroupLayout(0), entries: ['P', 'args', 'U', 'size'].map((k, binding) => ({ binding, resource: { buffer: b[k] } })) }); this.write(); return this; }

  // Everything from w to the card
  write() { const { w, dev, b } = this, n = w.n, q = dev.queue, s = new Float32Array(4 * n), g = new Float32Array(4 * n), gi = new Uint32Array(g.buffer), k = new Float32Array(12 * this.faces), m = new Float32Array(4 * n), low = this.low = new Float64Array(n), S = w.sed;
    for (let c = 0; c < n; c++) { const p = 4 * c; s[p] = w.h[c]; s[p + 1] = w.hu[c]; s[p + 2] = w.hv[c]; s[p + 3] = S ? w.hc[c] : 0; g[p] = w.z[c]; g[p + 1] = low[c] = w.z[c] - g[p]; if (S) gi[p + 3] = down16(w.mud[c] - low[c]) | (down16(w.gravel[c]) << 16); k[8 * this.faces + p + 1] = w.fixed[c] ? -1 : w.manning[c]; m[p] = w.source[c]; }
    if (S) { this.mud0 = w.mud.slice(); this.gravel0 = w.gravel.slice(); }
    const u = new ArrayBuffer(80), f = new Float32Array(u), i = new Int32Array(u); i[0] = w.nx; i[1] = w.ny; f[2] = w.cell; f[3] = w.dry; f[4] = w.cfl; f[5] = w.slowest; f[6] = w.seaLevel; i[7] = S ? 1 : 0; i.set(w.edges, 8); if (S) { f[12] = S.ws; f[13] = S.tauE; f[14] = S.M / S.density; f[15] = 1 - S.pores; f[16] = (S.density - 1000) * 9.81 * S.gravelSize; f[17] = Math.sqrt((S.density / 1000 - 1) * 9.81 * S.gravelSize ** 3); }
    q.writeBuffer(b.S0, 0, s); q.writeBuffer(b.bed, 0, g); q.writeBuffer(b.gate, 0, Float32Array.from({ length: 2 * n }, (_, k) => (k & 1 ? w.openY : w.openX)[k >> 1])); q.writeBuffer(b.work, 0, k); q.writeBuffer(b.misc, 0, m); q.writeBuffer(b.U, 0, u); const x = v => Math.ceil(v / WG); this.groups = [x(w.nx), x(w.ny), x(w.nx + 1), x(w.ny + 1)]; q.writeBuffer(b.size, 0, new Uint32Array(this.groups));
    this.touched = w.touched; this.fresh = true; this.since = 0; }

  // Run for some seconds of water time. Returns when the card is done
  async advance(seconds, budget) { const { w, dev, b, pipe } = this; if (w.touched !== this.touched) { if (!this.fresh) throw new Error('Call read() before changing the water, or use edit()'); this.write(); }
    let left = seconds; const t0 = performance.now();
    while (left > 0) { const [gx, gy, hx, hy] = this.groups, piece = left; dev.queue.writeBuffer(b.P, 0, new Uint32Array([0, 0, new Uint32Array(new Float32Array([piece]).buffer)[0], 0])); dev.queue.writeBuffer(b.args, 0, new Uint32Array([gx, gy, 1, 0, hx, hy, 1, 0]));
      const e = dev.createCommandEncoder(), p = e.beginComputePass(), go = (name, group, at = 0) => { p.setPipeline(pipe[name]); p.setBindGroup(0, group); p.dispatchWorkgroupsIndirect(b.args, at); };
      for (let k = 0; k < this.batch; k++) { go('fastest', this.first); p.setPipeline(this.planner); p.setBindGroup(0, this.planned); p.dispatchWorkgroups(1);
        go('faces', this.first, 16); go('share1', this.first); go('stage1', this.first); go('faces', this.second, 16); go('share2', this.second); go('stage2', this.second); go('finish', this.third); if (w.sed) go('gravel', this.third); }
      p.end(); e.copyBufferToBuffer(b.P, 0, b.peek, 0, 16); const t = performance.now(); dev.queue.submit([e.finish()]); this.fresh = false; await b.peek.mapAsync(GPUMapMode.READ); const v = new DataView(b.peek.getMappedRange()), rest = v.getFloat32(8, true), steps = v.getUint32(12, true); if (steps) w.dt = v.getFloat32(4, true) || w.dt; b.peek.unmap();
      if (this.lost) throw new Error('The graphics card stopped'); if (!(rest < piece)) throw new Error('The water on the graphics card is no longer a number'); left = rest; w.steps += steps; this.since += piece - rest; w.time += piece - rest;
      const ms = performance.now() - t; if (rest > 0) this.batch = Math.max(2, Math.min(128, ms < 12 ? this.batch * 2 : ms > 40 ? this.batch >> 1 : this.batch)); if (budget && performance.now() - t0 > budget) break; }
    return seconds - left; }

  // Everything from the card back to w, with its books
  async read() { const { w, dev, b } = this, n = w.n; if (this.fresh) return w; const e = dev.createCommandEncoder(); e.copyBufferToBuffer(b.S0, 0, b.out, 0, 16 * n); e.copyBufferToBuffer(b.bed, 0, b.out, 16 * n, 16 * n); e.copyBufferToBuffer(b.misc, 0, b.out, 32 * n, 16 * n); e.copyBufferToBuffer(b.work, 32 * this.faces, b.out, 48 * n, 16 * n); dev.queue.submit([e.finish()]);
    await b.out.mapAsync(GPUMapMode.READ); const a = new Float32Array(b.out.getMappedRange()), B = w.books, S = w.sed; let owed = 0, m = new Float32Array(4 * n), any = false;
    for (let c = 0; c < n; c++) { const p = 4 * c, g = p + 4 * n, q = p + 8 * n; w.h[c] = a[p]; w.hu[c] = a[p + 1]; w.hv[c] = a[p + 2]; if (S) { w.hc[c] = a[p + 3]; w.mud[c] = this.mud0[c] + (a[g + 1] - Math.fround(this.low[c])); w.gravel[c] = this.gravel0[c] + a[g + 2]; w.z[c] = w.rock[c] + w.mud[c] + w.gravel[c]; }
      m[p] = a[q]; B.left += a[q + 1]; B.sea += a[q + 2]; B.sedLeft += a[q + 3]; owed += a[p + 12 * n + 2]; } b.out.unmap(); dev.queue.writeBuffer(b.misc, 0, m);
    B.rained += (w.sourceSum || 0) * this.since * w.A - (owed - (this.owed || 0)) * w.A; this.owed = owed; this.since = 0; this.fresh = true; return w; }
  async edit(f) { await this.read(); const r = f(this.w); this.w.wake(); this.owed = 0; this.write(); return r; }
  stop() { for (const k in this.b) this.b[k].destroy(); this.dev.destroy(); }
}

// The plain engine behind the same four calls
class Plain { constructor(w, why) { this.w = w; this.kind = 'plain'; this.why = why; }
  async advance(s, budget) { const { w } = this, t = performance.now(); let left = s; while (left > 1e-9 * s) { left -= w.step(left); if (budget && performance.now() - t > budget) break; } return s - left; }
  async read() { return this.w; } async edit(f) { return f(this.w); } stop() {} }

// kind: 'auto' (default), 'webgpu' (fails if there is none) or 'plain'
async function start(w, kind = 'auto') { if (kind === 'plain') return new Plain(w, 'asked for');
  try { const gpu = typeof navigator !== 'undefined' && navigator.gpu; if (!gpu) throw new Error('This browser has no WebGPU'); const a = await gpu.requestAdapter({ powerPreference: 'high-performance' }); if (!a) throw new Error('No graphics card for WebGPU');
    const L = a.limits, need = 48 * (w.nx + 1) * (w.ny + 1); if (need > L.maxStorageBufferBindingSize) throw new Error('The map is too large for this graphics card');
    const dev = await a.requestDevice({ requiredLimits: { maxStorageBufferBindingSize: L.maxStorageBufferBindingSize, maxBufferSize: L.maxBufferSize } }); const c = await new Card(w, dev).build(); c.name = a.info ? [a.info.vendor, a.info.architecture || a.info.description].filter(Boolean).join(' ') : ''; return c; }
  catch (e) { if (kind === 'webgpu') throw e; return new Plain(w, e.message); } }
const WaterGPU = { start, code };
if (typeof module !== 'undefined' && module.exports) module.exports = WaterGPU; else root.WaterGPU = WaterGPU;
})(typeof self !== 'undefined' ? self : this);
