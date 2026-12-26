/* The two flat pictures: rays in a drop with the brightness by angle, and the refraction bench.
   Rays are added up as light (XYZ), not as screen colors, so overlapping wavelengths really do make white. */
"use strict";
function makeFlatView(canvas) {
  const E = LightEngine, ctx = canvas.getContext("2d"), INK = "#ebeef7", MUTE = "#a4afc8", FONT = '13px "Avenir Next","Segoe UI",system-ui,sans-serif';
  const LAM = Array.from({ length: 60 }, (_, i) => 390 + i * 5.3), XYZ = LAM.map(l => E.cmf(l).map(v => v * E.sunSpectrum(l)));
  const whiteY = XYZ.reduce((a, c) => a + c[1], 0); XYZ.forEach(c => { for (let k = 0; k < 3; k++) c[k] /= whiteY; });
  // sunlight looks white on the bench: its tint is taken out here, so that glass and water supply all the color you see
  const w = XYZ.reduce((a, c) => a.map((v, k) => v + c[k]), [0, 0, 0]), wRGB = E.toLinearRGB(w);
  const RGB = XYZ.map(c => E.toLinearRGB(c).map((v, k) => v / wRGB[k]));
  const luma = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
  const show = (rgb, curve) => { const Y = Math.max(luma(rgb), 1e-9), c = E.fitGamut(rgb, Y), f = curve(Y) / Y; let q = c.map(v => v * f); const m = Math.max(...q); if (m > 1) q = q.map(v => v / m); return q.map(v => Math.round(255 * E.gamma(v))); };
  let W = 0, H = 0, S = 1, buf = null, img = null, off = document.createElement("canvas");
  function start() { const r = canvas.parentElement.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2); W = Math.max(r.width, 50); H = Math.max(r.height, 50); canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); S = Math.min(dpr, 1100 / W); ctx.font = FONT; ctx.fillStyle = "#05070d"; ctx.fillRect(0, 0, W, H); }
  function light(w, h) { const a = Math.max(1, Math.round(w * S)), b = Math.max(1, Math.round(h * S)); off.width = a; off.height = b; buf = { a, b, d: new Float32Array(a * b * 3) }; }
  function line(x0, y0, x1, y1, c, e) {
    const { a, b, d } = buf; x0 *= S; y0 *= S; x1 *= S; y1 *= S; let dx = x1 - x0, dy = y1 - y0, t0 = 0, t1 = 1;
    for (const [p, q] of [[-dx, x0 - 1], [dx, a - 2 - x0], [-dy, y0 - 1], [dy, b - 2 - y0]]) { if (p === 0) { if (q < 0) return; } else { const r = q / p; if (p < 0) { if (r > t0) t0 = r; } else if (r < t1) t1 = r; } } if (t0 >= t1) return;
    x1 = x0 + dx * t1; y1 = y0 + dy * t1; x0 += dx * t0; y0 += dy * t0; dx = x1 - x0; dy = y1 - y0; const flat = Math.abs(dx) >= Math.abs(dy), n = Math.max(1, Math.round(Math.abs(flat ? dx : dy))), g = e * Math.hypot(dx, dy) / n, r = c[0] * g, gg = c[1] * g, bb = c[2] * g; dx /= n; dy /= n;
    for (let i = 0; i < n; i++) { const x = x0 + dx * (i + .5), y = y0 + dy * (i + .5); let k, l, f; if (flat) { const v = y - .5, j = Math.floor(v); f = v - j; k = (j * a + (x | 0)) * 3; l = k + a * 3; } else { const u = x - .5, j = Math.floor(u); f = u - j; k = ((y | 0) * a + j) * 3; l = k + 3; } d[k] += r * (1 - f); d[k + 1] += gg * (1 - f); d[k + 2] += bb * (1 - f); d[l] += r * f; d[l + 1] += gg * f; d[l + 2] += bb * f; }
  }
  function develop(x, y, w, h, gain) {
    const { a, b, d } = buf, c = off.getContext("2d"), im = c.createImageData(a, b), q = im.data;
    for (let i = 0, j = 0; i < a * b * 3; i += 3, j += 4) { const Y = luma([d[i], d[i + 1], d[i + 2]]); if (Y < 1e-7) continue; const v = 1 - Math.exp(-Math.pow(Y * gain, .55)), s = show([d[i], d[i + 1], d[i + 2]], () => v); q[j] = s[0]; q[j + 1] = s[1]; q[j + 2] = s[2]; q[j + 3] = 255; }
    c.putImageData(im, 0, 0); ctx.globalCompositeOperation = "lighter"; ctx.drawImage(off, x, y, w, h); ctx.globalCompositeOperation = "source-over";
  }
  const text = (s, x, y, color = MUTE, align = "left") => { ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(s, x, y); };

  /* ----- Rays in a drop, and what the eye gets at each angle ----- */
  const memo = {};
  const pattern = (nm, r) => { const k = nm + "/" + r; if (!memo[k]) { const ks = Object.keys(memo); if (ks.length > 400) ks.slice(0, 200).forEach(q => delete memo[q]); memo[k] = E.dropPattern(E.index("water", nm), nm, r, { rays: 1500 }); } return memo[k]; };
  function bow(st) {
    start(); const wide = W > 620, dw = wide ? W * .44 : W, dh = wide ? H : H * .5, R = Math.min(dw * .3, dh * .34), cx = dw * .54, cy = dh * .5;
    light(dw, dh); const col = [3, 5, 8].map(i => i), hits = [];
    const draw = (b, e, only) => LAM.forEach((l, i) => { const n = E.index("water", l); E.trace({ circle: [cx, cy, R] }, n, -20, cy - b * R, 1, 0, (x0, y0, x1, y1, en, k, out) => { if (only && out && k !== 3 && k !== 4) en *= .25; line(x0, y0, x1, y1, RGB[i], en * e); if (out && b === st.hit) hits.push([k, x0, y0, x1, y1, l, en]); }, { far: 3000, minE: 2e-3 }); });
    if (st.all) for (let k = 0; k < 24; k++) draw((k + .5) / 24, .5, true); draw(st.hit, 3, false);
    ctx.fillStyle = "#1a2a4a66"; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill(); ctx.strokeStyle = "#7f9cd0"; ctx.lineWidth = 1; ctx.stroke(); develop(0, 0, dw, dh, 1.6);
    text("Sunlight", 14, cy - st.hit * R - 10 > 66 ? cy - st.hit * R - 10 : cy - st.hit * R + 20, INK);
    const g = E.turn(E.index("water", 550), st.hit, 2) / E.RAD, h = E.turn(E.index("water", 550), st.hit, 3) / E.RAD;
    // chart: brightness against angle from the point opposite the Sun
    const x0 = wide ? dw + 44 : 44, x1 = W - 16, y0 = wide ? 74 : dh + 24, y1 = H - 44, lo = 35, hi = 60, X = a => x0 + (a - lo) / (hi - lo) * (x1 - x0), sh = Math.min(54, (y1 - y0) * .25), P = LAM.map(l => pattern(Math.round(l), st.drop)), at = (p, a) => { const u = (180 - a) / 180 * E.RAIN - .5, i = Math.floor(u), f = u - i; return p[i] * (1 - f) + p[i + 1] * f; };
    const px = Math.max(1, Math.round((x1 - x0) * S)), sum = []; let top = 0; for (let i = 0; i < px; i++) { const a = lo + (hi - lo) * (i + .5) / px, c = [0, 0, 0]; P.forEach((p, k) => { const v = at(p, a); for (let q = 0; q < 3; q++) c[q] += RGB[k][q] * v; }); sum.push(c); top = Math.max(top, luma(c)); }
    sum.forEach((c, i) => { const s = show(c, Y => .75 * Y / top); ctx.fillStyle = `rgb(${s})`; ctx.fillRect(x0 + i / px * (x1 - x0), y0, (x1 - x0) / px + .6, sh); });
    ctx.strokeStyle = "#36405c"; ctx.beginPath(); ctx.moveTo(x0, y1 + .5); ctx.lineTo(x1, y1 + .5); ctx.stroke(); for (let a = 35; a <= 60; a += 5) { ctx.beginPath(); ctx.moveTo(X(a), y1); ctx.lineTo(X(a), y1 + 5); ctx.stroke(); text(a + "°", X(a), y1 + 19, MUTE, a === 60 ? "right" : "center"); }
    text("Angle from the point opposite the Sun", (x0 + x1) / 2, y1 + 37, MUTE, "center");
    const lines = [[650, "#ff6b5e"], [530, "#6fdc7c"], [450, "#7da2ff"]], ys = y0 + sh + 26; let peak = 0; const curve = lines.map(([l]) => { const p = pattern(l, st.drop), v = []; for (let a = lo; a <= hi; a += .05) { const q = at(p, a); v.push(q); peak = Math.max(peak, q); } return v; });
    lines.forEach(([l, c], i) => { ctx.strokeStyle = c; ctx.lineWidth = 1.8; ctx.beginPath(); curve[i].forEach((v, k) => ctx.lineTo(X(lo + k * .05), y1 - v / peak * (y1 - ys))); ctx.stroke(); ctx.setLineDash([3, 4]); ctx.lineWidth = 1; for (const m of [1, 2]) { const a = X(E.bowAngle(E.index("water", l), m) / E.RAD); ctx.beginPath(); ctx.moveTo(a, ys - 6); ctx.lineTo(a, y1); ctx.stroke(); } ctx.setLineDash([]); });
    const kx = X(54.2); lines.forEach(([l, c], i) => text(l + " nm", kx, ys + 14 + i * 18, c)); if (y1 - ys > 90) text("dark band", X(46.8), y1 - 10 - (y1 - ys) * .06, MUTE, "center");
    return { turn2: 180 - g, turn3: h - 180, hits };
  }

  /* ----- The bench ----- */
  let geo = null;
  function bench(st) {
    start(); const strip = 64, h = H - strip, k = Math.min(W, h * 1.35), cx = W * .5, cy = h * .53, r = k * .2, D = Math.hypot(W, H);
    const shape = st.shape === "drop" ? { circle: [cx, cy, r] } : { poly: (st.shape === "prism" ? [[0, -1.25], [-1.25 * Math.sqrt(.75), .625], [1.25 * Math.sqrt(.75), .625]].map(([x, y]) => [cx + x * r, cy + y * r]) : [[-1.5, -.6], [-1.5, .6], [1.5, .6], [1.5, -.6]].map(([x, y]) => [cx + x * r, cy + y * r])).reverse() };
    const a = st.angle * E.RAD, dx = Math.cos(a), dy = -Math.sin(a), nx = -dy, ny = dx, L = Math.min(W * .46, h * .62), half = st.width * r / 2, rays = Math.min(48, Math.max(st.shape === "drop" ? 24 : 9, Math.ceil(2 * half * S)));
    const lams = st.white ? LAM.map((l, i) => [l, RGB[i], 1]) : [[st.nm, E.toLinearRGB(E.cmf(st.nm)), 1]]; if (!st.white) { const m = Math.max(...lams[0][1].map(Math.abs)); lams[0][1] = lams[0][1].map(v => v / m); }
    light(W, h); let out = 0, lost = 0, turned = 0; const exits = [], each = 1 / rays / lams.length;
    // light is polarized half and half; every split at a surface is followed until under 0.1% is left
    lams.forEach(([l, c]) => { const n = E.index(st.material, l); for (let i = 0; i < rays; i++) { const o = (i + .5) / rays * 2 - 1, sx = cx - dx * L - nx * (st.offset * r + o * half), sy = cy - dy * L - ny * (st.offset * r + o * half); const q = E.trace(shape, n, sx, sy, dx, dy, (x0, y0, x1, y1, e, k, gone, vx, vy) => { line(x0, y0, x1, y1, c, e * (st.white ? 1 : 12) * 9 / rays); if (gone) exits.push([k, Math.atan2(-vy, vx), e * each, c, l, i]); }, { far: D * 1.5, minE: 1e-3 }); out += q[0] * each; lost += q[1] * each; } });
    ctx.fillStyle = "#1d2c4c88"; ctx.strokeStyle = "#7f9cd0"; ctx.lineWidth = 1.2; ctx.beginPath(); if (shape.circle) ctx.arc(cx, cy, r, 0, 7); else { shape.poly.forEach(p => ctx.lineTo(...p)); ctx.closePath(); } ctx.fill(); ctx.stroke(); develop(0, 0, W, h, .9);
    const hx = cx - dx * L - nx * st.offset * r, hy = cy - dy * L - ny * st.offset * r; ctx.fillStyle = "#5fa5ff"; ctx.beginPath(); ctx.arc(hx, hy, 11, 0, 7); ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke(); geo = { cx, cy, hx, hy };
    // the strongest beam that leaves after going through, spread out by angle
    const wrap = v => Math.atan2(Math.sin(v), Math.cos(v)), byPath = {}; exits.forEach(e => { if (e[0] > 1) byPath[e[0]] = (byPath[e[0]] || 0) + e[2]; }); const main = +Object.keys(byPath).sort((p, q) => byPath[q] - byPath[p])[0], y = h + 8, sh = 26; let fan = null;
    ctx.fillStyle = "#0b0e18"; ctx.fillRect(0, h, W, strip); ctx.fillStyle = "#36405c"; ctx.fillRect(0, h, W, 1);
    if (main) {
      const m = exits.filter(e => e[0] === main), ref = m.reduce((p, q) => q[2] > p[2] ? q : p)[1], A = m.map(e => wrap(e[1] - ref) / E.RAD), lo = Math.min(...A), hi = Math.max(...A); fan = { spread: hi - lo, share: byPath[main], turn: Math.abs(wrap(ref - a)) / E.RAD };
      const pad = Math.max((hi - lo) * .12, .05), a0 = lo - pad, a1 = hi + pad, n = Math.round(W * S), acc = new Float32Array(n * 3), put = (e, c0, c1) => { let u = Math.min(c0, c1), v = Math.max(c0, c1); if (v - u < 2) { const z = (u + v) / 2; u = z - 1; v = z + 1; } for (let q = Math.max(0, Math.floor(u)); q <= Math.min(n - 1, v); q++) { const f = (Math.min(v, q + 1) - Math.max(u, q)) / (v - u) * e[2]; if (f > 0) for (let z = 0; z < 3; z++) acc[q * 3 + z] += e[3][z] * f; } };
      // each wavelength fills the gap up to the next one along the same ray; in a drop, each ray fills the gap up to its neighbor
      const X = m.map((e, i) => (a1 - A[i]) / (a1 - a0) * n), step = lams.length > 1 ? LAM[1] - LAM[0] : 1, byRay = {}; m.forEach((e, i) => { const p = byRay[e[5]]; if (shape.circle) { const q = m.findIndex(o => o[4] === e[4] && o[5] === e[5] + 1); put(e, X[i], q < 0 ? X[i] : X[q]); return; } if (p !== undefined && Math.abs(e[4] - m[p][4]) < step * 1.5) put(e, X[p], X[i]); else put(e, X[i], X[i]); byRay[e[5]] = i; });
      let top = 0; for (let i = 0; i < n; i++) top = Math.max(top, luma(acc.subarray(i * 3, i * 3 + 3))); for (let i = 0; i < n; i++) { const c = [...acc.subarray(i * 3, i * 3 + 3)], Y = luma(c); if (Y <= 0) continue; const s = show(c, () => .8 * Math.sqrt(Y / top)); ctx.fillStyle = `rgb(${s})`; ctx.fillRect(i / S, y, 1 / S + .5, sh); }
      text(hi - lo < .005 ? "All colors leave in the same direction" : `Colors leaving, magnified: really ${(hi - lo).toFixed(2)}° wide`, W / 2, y + sh + 18, MUTE, "center");
    } else text("No light gets through", W / 2, y + sh, MUTE, "center");
    return { out, lost, fan };
  }
  return { bow, bench, get geo() { return geo; } };
}
