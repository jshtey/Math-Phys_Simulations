/* wave-3d.js: draws the wave function as a curve in space (global W3).
 * Axes: x along, Re psi up, Im psi toward the viewer. They are right-handed, so exp(ikx) with k > 0 winds like a right-handed screw.
 * There is no physics here: it gets psi from sim.js, the same numbers the 2D plot draws, and only turns and projects them. */
const W3 = (() => {
  const DIST = 11; // how far away the eye is, in units of the axis half height; it only sets how strong the perspective looks
  const HOME = [0.42, 0.34], clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* the box is |X| <= A, |Y| <= 1, |Z| <= 1, turned by yaw about the vertical and tipped by pitch, then fitted into the panel b */
  function camera(yaw, pitch, A, b) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const raw = (X, Y, Z) => { const u = X * cy + Z * sy, w = Z * cy - X * sy, d = Y * sp + w * cp, q = DIST / (DIST - d); return [u * q, (w * sp - Y * cp) * q, d]; };
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const X of [-A, A]) for (const Y of [-1, 1]) for (const Z of [-1, 1]) { const [u, v] = raw(X, Y, Z); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const k = Math.min((b.r - b.l) / (u1 - u0), (b.b - b.t) / (v1 - v0)), mu = (b.l + b.r) / 2 - k * (u0 + u1) / 2, mv = (b.t + b.b) / 2 - k * (v0 + v1) / 2;
    return { k, back: cy >= 0 ? -1 : 1, far: sy >= 0 ? 1 : -1, at: (X, Y, Z) => { const p = raw(X, Y, Z); p[0] = mu + k * p[0]; p[1] = mv + k * p[1]; return p; } };
  }

  /* o: box {l, r, t, b}, yaw, pitch, xv (range of x on show), ends (walls of the box), psi(x) -> [re, im], big (|psi|^2 at full height),
   *    parts, empty, T (colours), hue(re, im), tint(re, im), ReCol, ImCol, txt, FM, FU, tick (spacing in x), num (tick -> text) */
  function draw(c, o) {
    const { T, txt, FM, FU, xv } = o, A = clamp(1.25 * (o.box.r - o.box.l) / (o.box.b - o.box.t), 1.6, 3.2), cam = camera(o.yaw, o.pitch, A, o.box), P = cam.at;
    const X = (x) => A * (2 * (x - xv[0]) / (xv[1] - xv[0]) - 1), zb = cam.back, zf = -zb, xf = cam.far * A, xn = -xf, s = 1 / Math.sqrt(o.big);
    const path = (...q) => { c.beginPath(); q.forEach((p, i) => { const [u, v] = P(...p); i ? c.lineTo(u, v) : c.moveTo(u, v); }); };
    const line = (p, q, col, w = 1) => { path(p, q); c.strokeStyle = col; c.lineWidth = w; c.stroke(); };
    c.save(); c.lineJoin = "round";

    // floor, back wall and far end, with lines at the x ticks
    for (const q of [[[-A, -1, zb], [A, -1, zb], [A, -1, zf], [-A, -1, zf]], [[-A, -1, zb], [A, -1, zb], [A, 1, zb], [-A, 1, zb]], [[xf, -1, zb], [xf, -1, zf], [xf, 1, zf], [xf, 1, zb]]]) { path(...q); c.closePath(); c.fillStyle = T.panel; c.fill(); c.strokeStyle = T.rule; c.lineWidth = 1; c.stroke(); }
    const ticks = []; for (let x = Math.ceil(xv[0] / o.tick - 1e-6) * o.tick; x <= xv[1] + 1e-6; x += o.tick) ticks.push(x);
    for (const x of ticks) { line([X(x), -1, zf], [X(x), -1, zb], T.rule); line([X(x), -1, zb], [X(x), 1, zb], T.rule); }
    for (const [p, q] of [[[-A, -1, 0], [A, -1, 0]], [[-A, 0, zb], [A, 0, zb]], [[xf, -1, 0], [xf, 1, 0]], [[xf, 0, -1], [xf, 0, 1]]]) line(p, q, T.rule);

    // psi, sampled evenly over the part of the x range that lies inside the walls
    const x0 = Math.max(xv[0], o.ends[0]), x1 = Math.min(xv[1], o.ends[1]), n = clamp(Math.round(o.box.r - o.box.l), 240, 800), q = [];
    for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, [a, b] = o.psi(x); q.push({ X: X(x), a, b, p: a * a + b * b }); }
    const stroke = (f, col, w) => { c.beginPath(); q.forEach((e, i) => { const [u, v] = P(...f(e)); i ? c.lineTo(u, v) : c.moveTo(u, v); }); c.strokeStyle = col; c.lineWidth = w; c.stroke(); };

    if (o.parts) { // the shadows on the wall and the floor are Re psi and Im psi
      stroke((e) => [e.X, e.a * s, zb], o.ReCol, 1.8); stroke((e) => [e.X, -1, e.b * s], o.ImCol, 1.8);
    } else { // the PDF stands on the back wall, coloured by phase
      const top = (e) => 2 * e.p / o.big - 1;
      for (let i = 0; i < n; i++) {
        const e = q[i], f = q[i + 1]; if (Math.max(e.p, f.p) < 0.002 * o.big) continue;
        const a = P(e.X, -1, zb), b = P(f.X, -1, zb), d = P(f.X, top(f), zb), g = P(e.X, top(e), zb), over = Math.sign(b[0] - a[0]) * 0.8; // each strip reaches under the next, or pale lines show between them
        c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0] + over, b[1]); c.lineTo(d[0] + over, d[1]); c.lineTo(g[0], g[1]); c.fillStyle = o.tint((e.a + f.a) / 2, (e.b + f.b) / 2); c.fill();
      }
      stroke((e) => [e.X, top(e), zb], T.mute, 1.4);
    }

    // the zero line, then an arrow from it to the curve every few steps, then the curve itself from back to front
    line([-A, 0, 0], [A, 0, 0], T.mute, 1.2);
    const faint = 2e-4 * o.big, col = (e) => (e.p < faint ? T.mute : o.hue(e.a, e.b));
    if (!o.empty) {
      c.globalAlpha = 0.5; const gap = Math.max(4, Math.round(n / 72));
      for (let i = gap >> 1; i <= n; i += gap) if (q[i].p > 0.002 * o.big) line([q[i].X, 0, 0], [q[i].X, q[i].a * s, q[i].b * s], col(q[i]), 1.3);
      c.globalAlpha = 1;
      const at = q.map((e) => P(e.X, e.a * s, e.b * s)), M = 5, order = Array.from({ length: Math.ceil(n / M) }, (_, i) => i * M), deep = (i) => at[i][2] + at[Math.min(n, i + M)][2]; order.sort((i, j) => deep(i) - deep(j));
      const run = (i, j, w, k) => { c.beginPath(); c.moveTo(at[i][0], at[i][1]); while (i < j) { i++; c.lineTo(at[i][0], at[i][1]); } c.strokeStyle = k; c.lineWidth = w; c.stroke(); };
      for (const i of order) { // a rim in the page colour under each short piece shows which part passes in front
        const j = Math.min(n, i + M); c.lineCap = "butt"; run(i, j, 5.4, T.bg);
        c.lineCap = "round"; for (let m = Math.max(0, i - 1); m < Math.min(n, j + 1); m++) run(m, m + 1, 2.6, col(q[m]));
      }
    }

    // names on the outer edges, left out when that edge points at the viewer
    const mid = (p, r) => [p[0] + (r[0] - p[0]) * 0.66, p[1] + (r[1] - p[1]) * 0.66], // nearer the positive end
      arrow = (p, r) => { const u = r[0] - p[0], v = r[1] - p[1], w = Math.hypot(u, v), a = u / w * 8, b = v / w * 8; c.strokeStyle = c.fillStyle = T.mute; c.lineWidth = 1.2; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(r[0], r[1]); c.stroke(); c.beginPath(); c.moveTo(r[0] + a / 2, r[1] + b / 2); c.lineTo(r[0] - a / 2 - b / 2, r[1] - b / 2 + a / 2); c.lineTo(r[0] - a / 2 + b / 2, r[1] - b / 2 - a / 2); c.fill(); }, len = (p, r) => Math.hypot(p[0] - r[0], p[1] - r[1]), centre = P(0, 0, 0);
    const re0 = P(xn, -1, zb), re1 = P(xn, 1, zb), im0 = P(xn, -1, -1), im1 = P(xn, -1, 1), f0 = P(-A, -1, zf), f1 = P(A, -1, zf);
    if (len(re0, re1) > 30) { arrow(re0, re1); const e = mid(re0, re1), side = e[0] < centre[0] ? -1 : 1; txt(c, "Re ψ", e[0] + 7 * side, e[1], FM(16), o.parts ? o.ReCol : T.ink, side < 0 ? "right" : "left"); }
    if (len(im0, im1) > 30) { arrow(im0, im1); const e = mid(im0, im1), side = e[0] < centre[0] ? -1 : 1; txt(c, "Im ψ", e[0] + 7 * side, e[1] + 9, FM(16), o.parts ? o.ImCol : T.ink, side < 0 ? "right" : "left"); }
    if (len(f0, f1) / Math.max(1, ticks.length) > 20) {
      for (const x of ticks) if (Math.abs(X(x)) < 0.97 * A) { const p = P(X(x), -1, zf); txt(c, o.num(x), p[0], p[1] + 11, FU(13), T.mute, "center"); }
      const e = f1[0] > f0[0] ? f1 : f0; txt(c, "x", e[0] + 16, e[1] - 1, FM(16), T.mute);
    }
    if (!o.parts && !o.empty && len(P(-A, 1, zb), P(A, 1, zb)) > 120) { const e = P(xf * 0.98, 0.84, zb), side = e[0] < centre[0] ? "left" : "right"; txt(c, "|ψ|²", e[0], e[1], FM(16), T.ink, side); }
    c.restore();
  }
  return { draw, camera, HOME };
})();
if (typeof module !== "undefined") module.exports = W3;
