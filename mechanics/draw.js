/* Draws a machine as a textbook figure: ink on paper. draw(ctx, spec, y, view, o) with y = [x0, y0, x1, y1, ...] in meters. */
(function (root) {
'use strict';
const { PI, hypot, atan2, cos, sin, min, max, sqrt, abs } = Math, SUB = '₀₁₂₃₄₅₆₇₈₉', sub = n => String(n).split('').map(c => SUB[+c]).join('');
const FONT = '"STIX Two Text",Georgia,serif';

function draw(c, spec, y, v, o) {
  const X = i => v.x + v.s * y[2 * i], Y = i => v.y - v.s * y[2 * i + 1], k = v.k, ink = o.ink, paper = o.paper, soft = o.soft, N = spec.nodes, lw = (o.lw || 1.7) * k;
  const used = N.map(() => ({ bars: [], slide: null, on: null, rail: false, motor: null, twist: null, rope: 0 }));
  spec.parts.forEach(p => { if (p.t === 'bar' || p.t === 'disc') { used[p.a].bars.push(p); used[p.b].bars.push(p); } if (p.t === 'slide') used[p.p].slide = p; if (p.t === 'on' || p.t === 'peg') used[p.p].on = p; if (p.t === 'rail') used[p.a].rail = used[p.b].rail = p; });
  const joint = p => p.b && !p.a.includes(p.b[0]) && p.a.includes(p.b[1]) ? p.b[1] : p.b && p.a.includes(p.b[0]) ? p.b[0] : p.p ?? (N[p.a[1]].fixed && !N[p.a[0]].fixed ? p.a[1] : p.a[0]);
  spec.parts.forEach(p => { if (p.t === 'motor' || p.t === 'twist') { let j = joint(p); const pivot = !p.b && !N[j].fixed && spec.parts.find(q => (q.t === 'on' || q.t === 'peg') && N[q.p].fixed && p.a.includes(q.a) && p.a.includes(q.b)); if (pivot) j = pivot.p; used[j][p.t === 'motor' ? 'motor' : 'twist'] = p; } });
  c.lineCap = c.lineJoin = 'round'; c.strokeStyle = c.fillStyle = ink; c.lineWidth = lw;
  const line = (...q) => { c.beginPath(); c.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) c.lineTo(q[i], q[i + 1]); c.stroke(); }, disc = (x, z, r, fill) => { c.beginPath(); c.arc(x, z, r, 0, 2 * PI); if (fill) { c.fillStyle = fill; c.fill(); c.fillStyle = ink; } c.stroke(); };
  const text = (s, x, z, size = 17) => { if (!o.labels) return; c.font = `italic ${size * max(.85, min(1.15, k))}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 4; c.strokeStyle = paper; c.strokeText(s, x, z); c.fillStyle = ink; c.fillText(s, x, z); c.strokeStyle = ink; c.lineWidth = lw; };
  const hatch = (x, z, w, a) => { c.save(); c.translate(x, z); c.rotate(a); c.lineWidth = lw; line(-w, 0, w, 0); c.lineWidth = lw * .6; const d = 5.5 * k; for (let q = -w; q < w - 1; q += d) line(q, d, min(q + d, w), max(0, q + d - w)); c.restore(); };
  const frame = (a, b, f) => { const x = X(a), z = Y(a), dx = X(b) - x, dz = Y(b) - z, l = hypot(dx, dz); c.save(); c.translate(x, z); c.rotate(atan2(dz, dx)); f(l); c.restore(); };
  const pill = (l, w, fill) => { c.beginPath(); c.arc(0, 0, w, PI / 2, 1.5 * PI); c.arc(l, 0, w, 1.5 * PI, PI / 2); c.closePath(); c.fillStyle = fill; c.fill(); c.stroke(); c.fillStyle = ink; }, picked = p => o.pick === p;
  const mark = p => { if (picked(p)) { c.strokeStyle = o.accent; c.lineWidth = lw * 1.5; } else { c.strokeStyle = ink; c.lineWidth = lw; } };
  let ms = 0, ks = 0, cs = 0; const later = [];

  // walls and rails
  for (const p of spec.parts) if (p.t === 'rail') { mark(p); frame(p.a, p.b, l => { const w = 7 * k; c.lineWidth = lw * .9; line(-w, -w * .55, l + w, -w * .55); line(-w, w * .55, l + w, w * .55); }); const a = atan2(Y(p.b) - Y(p.a), X(p.b) - X(p.a)); for (const [i, s] of [[p.a, -1], [p.b, 1]]) hatch(X(i) + s * 7 * k * cos(a), Y(i) + s * 7 * k * sin(a), 15 * k, a - s * PI / 2); }
  // discs, then bars
  for (const p of spec.parts) if (p.t === 'disc') { mark(p); frame(p.a, p.b, l => { disc(0, 0, l + 6 * k, soft); c.lineWidth = lw * .6; disc(0, 0, max(1, l - 6 * k)); for (let q = 0; q < 5; q++) { const a = PI / 5 + q * 2 * PI / 5; line(7 * k * cos(a), 7 * k * sin(a), max(7 * k, l - 6 * k) * cos(a), max(7 * k, l - 6 * k) * sin(a)); } }); }
  for (const p of spec.parts) if (p.t === 'bar') { mark(p); frame(p.a, p.b, l => { if (p.slot) { pill(l, 9 * k, paper); c.lineWidth = lw * .8; pill(l, 4.5 * k, paper); } else if (p.m > 0) pill(l, min(6, 3.5 + 1.2 * p.m) * k, soft); else { c.lineWidth *= 1.25; line(0, 0, l, 0); } }); }
  for (const p of spec.parts) if (p.t === 'weld') { const j = p.b && (p.b.includes(p.a[0]) ? p.a[0] : p.a[1]); if (j != null) disc(X(j), Y(j), 9 * k, ink); }
  // springs, dampers
  const twins = new Map(); for (const p of spec.parts) if (p.t === 'spring' || p.t === 'damper') { const key = min(p.a, p.b) + '-' + max(p.a, p.b); twins.set(key, [...(twins.get(key) || []), p]); }
  for (const set of twins.values()) set.forEach((p, q) => { mark(p); frame(p.a, p.b, l => { const off = set.length > 1 ? (q - (set.length - 1) / 2) * 20 * k : 0; if (off) { line(0, 0, 0, off); line(l, 0, l, off); c.translate(0, off); }
    if (p.t === 'spring') { const lead = min(12 * k, l * .15), n = p.k > 60 ? 9 : p.k > 25 ? 7 : 6, w = 6.5 * k, q = [0, 0, lead, 0]; for (let i = 0; i < 2 * n; i++) q.push(lead + (l - 2 * lead) * (i + .5) / (2 * n), i % 2 ? w : -w); line(...q, l - lead, 0, l, 0); }
    else { const m = l / 2, h = 8 * k, b = min(18 * k, l * .3); line(0, 0, m - b, 0); line(m + b * .8, -h, m - b, -h, m - b, h, m + b * .8, h); line(l, 0, m, 0); line(m, -h + 2, m, h - 2); } });
    if (p.t === 'spring' || p.c) { const a = X(p.a), b = Y(p.a), dx = X(p.b) - a, dz = Y(p.b) - b, l = max(1, hypot(dx, dz)), n = p.t === 'spring' ? 'k' + sub(++ks) : 'c' + sub(++cs), s = dx < 0 ? -1 : 1; later.push([n, a + dx / 2 + s * dz / l * 19 * k, b + dz / 2 - s * dx / l * 19 * k]); } });
  // ropes
  (o.ropes || []).forEach(R => { const p = spec.parts[R.part]; mark(p); c.lineWidth *= .85; const spare = max(0, (R.row.L ?? R.len) - R.len), seg = R.seg.map(s => s.slice()); if (!seg.length) return; let big = 0; seg.forEach((s, i) => { if (s[4] > seg[big][4]) big = i; });
    c.beginPath(); seg.forEach((s, q) => { const [i, j, ux, uy, l] = s, a = R.via[i], ra = R.side[i] * R.r[i], rb = R.side[j] * R.r[j], x1 = v.x + v.s * (y[2 * a] - uy * ra), z1 = v.y - v.s * (y[2 * a + 1] + ux * ra), b = R.via[j], x2 = v.x + v.s * (y[2 * b] - uy * rb), z2 = v.y - v.s * (y[2 * b + 1] + ux * rb);
      if (!q) c.moveTo(x1, z1); if (q === big && spare > .004) { const sag = v.s * sqrt(.375 * spare * (l + spare)) * 2; c.quadraticCurveTo((x1 + x2) / 2, (z1 + z2) / 2 + sag, x2, z2); } else c.lineTo(x2, z2);
      const nx = seg[q + 1]; if (nx && R.r[j]) { const a1 = atan2(-ux * R.side[j], -uy * R.side[j]), a2 = atan2(-nx[2] * R.side[j], -nx[3] * R.side[j]); c.arc(X(b), Y(b), R.r[j] * v.s, a1, a2, R.side[j] < 0); } }); c.stroke(); });
  // pulleys
  N.forEach((n, i) => { if (!n.r) return; const x = X(i), z = Y(i), r = n.r * v.s; c.strokeStyle = o.node === i ? o.accent : ink; c.lineWidth = lw; if (n.fixed) { const h = r + 15 * k; c.lineWidth = lw; line(x, z, x, z - h); hatch(x, z - h, 14 * k, PI); } disc(x, z, r - lw, paper); c.lineWidth = lw * .6; if (r > 14 * k) disc(x, z, r - 5 * k); let turn = 0; for (const R of o.ropes || []) { const j = R.via.indexOf(i); if (j > 0) { let l = 0; for (const s of R.seg) if (s[1] <= j) l += s[4]; turn = R.side[j] * l / n.r; } } for (let q = 0; q < 3; q++) { const a = turn + q * 2 * PI / 3; if (r > 12 * k) line(x + 4 * k * cos(a), z + 4 * k * sin(a), x + (r - 6 * k) * cos(a), z + (r - 6 * k) * sin(a)); } c.lineWidth = lw; });
  // joints, anchors, masses
  N.forEach((n, i) => {
    const u = used[i], x = X(i), z = Y(i); c.strokeStyle = o.node === i ? o.accent : ink; c.lineWidth = lw;
    if (u.twist && u.twist.k) { c.beginPath(); for (let a = 0; a < 5 * PI; a += .25) { const r = (5 + a * 1.05) * k; c[a ? 'lineTo' : 'moveTo'](x + r * cos(a), z + r * sin(a)); } c.lineWidth = lw * .8; c.stroke(); c.lineWidth = lw; }
    if (u.motor) { const s = u.motor.w < 0 ? 1 : -1, r = 23 * k, a0 = -.35 * PI, a1 = a0 + s * 1.45 * PI, h = 7 * k; c.beginPath(); c.arc(x, z, r, a0, a1, s < 0); c.stroke(); const px = x + r * cos(a1), pz = z + r * sin(a1), d = a1 + s * PI / 2; c.beginPath(); c.moveTo(px + h * cos(d), pz + h * sin(d)); c.lineTo(px + h * .7 * cos(d + 2), pz + h * .7 * sin(d + 2)); c.lineTo(px + h * .7 * cos(d - 2), pz + h * .7 * sin(d - 2)); c.closePath(); c.fillStyle = c.strokeStyle; c.fill(); c.fillStyle = ink; const wh = u.bars.find(p => p.t === 'disc' && p.a === i), far = max(36 * k, wh ? hypot(X(wh.b) - x, Y(wh.b) - z) + 18 * k : 0); later.push(['ω', x + far * cos(-2.4), z + far * sin(-2.4)]); }
    if (n.fixed && !u.rail) {
      if (n.shake) { const d = n.shake.dir ?? PI / 2, r = 24 * k; for (const s of [1, -1]) { const a = -d + (s < 0 ? PI : 0), px = x + r * cos(a), pz = z + r * sin(a); line(x + 9 * k * cos(a), z + 9 * k * sin(a), px, pz); line(px + 6 * k * cos(a + 2.6), pz + 6 * k * sin(a + 2.6), px, pz, px + 6 * k * cos(a - 2.6), pz + 6 * k * sin(a - 2.6)); } c.fillStyle = paper; c.fillRect(x - 9 * k, z - 6 * k, 18 * k, 12 * k); c.strokeRect(x - 9 * k, z - 6 * k, 18 * k, 12 * k); c.fillStyle = ink; }
      else if (!n.r) { const h = 15 * k, w = 9 * k; if (u.bars.length || u.on || u.slide) { c.beginPath(); c.moveTo(x, z); c.lineTo(x - w, z + h); c.lineTo(x + w, z + h); c.closePath(); c.fillStyle = paper; c.fill(); c.stroke(); c.fillStyle = ink; hatch(x, z + h, 15 * k, 0); }
        else { let a = 0, dx = 0, dz = 0; for (const p of spec.parts) { const q = p.t === 'rope' ? [p.via[0], p.via[p.via.length - 1], p.via[1], p.via[p.via.length - 2]] : p.t === 'spring' || p.t === 'damper' ? [p.a, p.b, p.b, p.a] : []; if (q[0] === i) { dx += N[q[2]].x - n.x; dz += N[q[2]].y - n.y; } else if (q[1] === i) { dx += N[q[3]].x - n.x; dz += N[q[3]].y - n.y; } } a = dx || dz ? (abs(dx) > abs(dz) * 1.2 ? (dx > 0 ? PI / 2 : -PI / 2) : dz < 0 ? PI : 0) : 0; hatch(x, z, 14 * k, a); } }
    }
    if (u.slide && !n.fixed) { const p = u.slide, a = atan2(Y(p.b) - Y(p.a), X(p.b) - X(p.a)), w = (9 + 4 * Math.cbrt(n.m || .2)) * k, h = w * .72; c.save(); c.translate(x, z); c.rotate(a); c.fillStyle = soft; c.beginPath(); c.rect(-w, -h, 2 * w, 2 * h); c.fill(); c.stroke(); c.restore(); c.fillStyle = ink; if (n.m) later.push(['m' + sub(++ms), x + (h + 13 * k) * sin(a), z - (h + 13 * k) * cos(a)]); }
    else if (n.m > 0 && !n.fixed) { const r = n.r ? 4 * k : size(n.m) * k; disc(x, z, r, n.r ? paper : soft); later.push(['m' + sub(++ms), x + (r + 11 * k) * .8, z + (r + 11 * k) * .75]); }
    if (!n.m || n.fixed || u.slide || n.r) { if (!n.fixed || u.bars.length || u.on || u.slide || n.r) disc(x, z, 3.6 * k, paper); else disc(x, z, 2 * k, ink); }
  });
  // the angle of a hanging arm
  if (o.labels && o.angles) { let q = 0; N.forEach((n, i) => { const u = used[i]; if (!n.fixed || u.motor || u.bars.length !== 1 || q > 1) return; const p = u.bars[0], j = p.a === i ? p.b : p.a; if (p.t !== 'bar') return; const x = X(i), z = Y(i), r = 44 * k, a = atan2(Y(j) - z, X(j) - x); let d = a - PI / 2; while (d > PI) d -= 2 * PI; while (d < -PI) d += 2 * PI; if (abs(d) < .12) return; q++; c.lineWidth = lw * .6; c.setLineDash([4, 4]); line(x, z + 22 * k, x, z + 62 * k); c.setLineDash([]); c.beginPath(); c.arc(x, z, r, PI / 2, PI / 2 + d, d < 0); c.stroke(); c.lineWidth = lw; later.push(['θ' + (q > 1 ? sub(q) : ''), x + (r + 12 * k) * cos(PI / 2 + d / 2), z + (r + 12 * k) * sin(PI / 2 + d / 2)]); }); }
  c.strokeStyle = ink; for (const l of later) text(...l);
}
const size = m => min(19, 5.5 + 6 * Math.cbrt(m));

root.Draw = { draw, size };
})(self);
