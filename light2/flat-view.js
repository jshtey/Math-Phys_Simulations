/* The two flat pictures: single light paths through a slice of the cloud, and the color scale. Needs light-engine.js and cloud-light.js. */
"use strict";
function makeFlatView(canvas) {
  const E = LightEngine, C = CloudLight, g = canvas.getContext("2d"), UP = "#7fb4ff", DOWN = "#ffb35c", INK = "#ebeef7", MUTE = "#a4afc8", font = s => `${s}px "Avenir Next","Segoe UI",system-ui,sans-serif`; let w = 0, h = 0, slice = null, lines = null;
  const size = () => { const r = canvas.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2), W = Math.round(r.width * d), H = Math.round(r.height * d), fresh = canvas.width !== W || canvas.height !== H; if (fresh) { canvas.width = W; canvas.height = H; } w = r.width; h = r.height; g.setTransform(d, 0, 0, d, 0, 0); return fresh; };
  const v = {
    geo: null, get big() { return [w, h]; },
    /* ----- light paths ----- */
    clear() { lines = null; slice = null; },
    frame(f) { const flat = f.flat, W = flat ? 2600 : f.nx * f.d * 1.5, H = f.ny * f.d * (flat ? 3 : 1.7), cy = f.y0 + f.ny * f.d * (flat ? .5 : .46), top = 56, k = Math.min(w / W, (h - top) / H); return { k, X: x => w / 2 + x * k, Y: y => top + (h - top) / 2 - (y - cy) * k }; },
    paths(f, drops, thick, sun, running) {
      if (size()) v.clear(); if (!w) return; const m = v.frame(f);
      if (!slice) {
        slice = document.createElement("canvas"); const nx = f.flat ? 1 : f.nx, ny = f.ny; slice.width = nx; slice.height = ny; const c = slice.getContext("2d"), im = c.createImageData(nx, ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = f.flat ? f.max : f.unit * f.water[((f.nz >> 1) * f.ny + j) * f.nx + i], q = ((ny - 1 - j) * nx + i) * 4; im.data[q] = 150; im.data[q + 1] = 166; im.data[q + 2] = 200; im.data[q + 3] = 150 * (1 - Math.exp(-a * 900)); } c.putImageData(im, 0, 0);
        lines = document.createElement("canvas"); lines.width = canvas.width; lines.height = canvas.height;
      }
      g.fillStyle = "#0b1120"; g.fillRect(0, 0, w, h); const x0 = f.flat ? 0 : m.X(f.x0), x1 = f.flat ? w : m.X(f.x0 + f.nx * f.d), y1 = m.Y(f.y0 + f.ny * f.d), y0 = m.Y(f.y0); g.imageSmoothingEnabled = true; g.drawImage(slice, x0, y1, x1 - x0, y0 - y1);
      if (m.Y(0) < h) { g.fillStyle = "#23301f"; g.fillRect(0, m.Y(0), w, h); }
      g.drawImage(lines, 0, 0, w, h);
      const L = Math.hypot(sun[0], sun[1]) || 1, dx = sun[0] / L, dy = sun[1] / L; g.strokeStyle = "#ffe9a8"; g.fillStyle = "#ffe9a8"; g.lineWidth = 2; const ax = w - 70, ay = dy > 0 ? 84 : h - 40; g.beginPath(); g.moveTo(ax, ay); g.lineTo(ax - dx * 42, ay + dy * 42); g.stroke(); const ex = ax - dx * 42, ey = ay + dy * 42; g.beginPath(); g.moveTo(ex - dx * 8, ey + dy * 8); g.lineTo(ex - dy * 5, ey - dx * 5); g.lineTo(ex + dy * 5, ey + dx * 5); g.fill(); g.font = font(13); g.textAlign = "right"; g.fillText("Sunlight", ax - 8 + 58, dy > 0 ? 74 : h - 14);
      const len = [100, 200, 500, 1000, 2000, 5000].find(q => q * m.k > 60) || 5000; g.strokeStyle = MUTE; g.fillStyle = MUTE; g.lineWidth = 1.5; g.beginPath(); g.moveTo(16, h - 16); g.lineTo(16 + len * m.k, h - 16); g.stroke(); g.textAlign = "left"; g.fillText(len >= 1000 ? len / 1000 + " km" : len + " m", 16, h - 24);
      for (const r of running) { const n = Math.min(r.at | 0, r.points.length - 1); v.line(g, m, r, 0, n, r.one ? .95 : .5, r.one ? 1.6 : 1); const p = r.points[n]; g.fillStyle = "#fff"; g.beginPath(); g.arc(m.X(p[0]), m.Y(p[1]), r.one ? 4 : 2.2, 0, 7); g.fill(); }
    },
    line(c, m, r, a, b, alpha, wide) { c.strokeStyle = r.out === "top" ? UP : DOWN; c.globalAlpha = alpha; c.lineWidth = wide; c.beginPath(); c.moveTo(m.X(r.points[a][0]), m.Y(r.points[a][1])); for (let i = a + 1; i <= b; i++) c.lineTo(m.X(r.points[i][0]), m.Y(r.points[i][1])); c.stroke(); c.globalAlpha = 1; },
    keep(f, r) { if (!lines) return; const c = lines.getContext("2d"), d = lines.width / w; c.setTransform(d, 0, 0, d, 0, 0); v.line(c, v.frame(f), r, 0, r.points.length - 1, r.one ? .5 : .16, 1); },
    /* ----- color scale ----- rows[k]: { height, white, rows: [{ tau, top, base }] } or missing. tone(rgb, white of its row) to screen bytes. */
    scale(rows, heights, taus, tone, picked) {
      size(); if (!w) return; g.fillStyle = "#0b0e18"; g.fillRect(0, 0, w, h); const wide = w > 620, cols = wide ? 4 : 2, left = 42, top = 82, gx = wide ? 12 : 10, gy = 30, foot = 40, pw = (w - left - 10 - gx * (cols - 1)) / cols, ph = wide ? h - top - foot : (h - top - foot - gy) / 2, cw = pw / taus.length, ch = ph / heights.length; v.geo = { panels: [], n: taus.length, m: heights.length }; g.textBaseline = "middle";
      [["top", "Top"], ["base", "Base"], ["sunny", "Facing the Sun"], ["shaded", "Against the Sun"]].forEach(([part, name], n) => {
        const c = n % cols, x = left + c * (pw + gx), y = top + (n / cols | 0) * (ph + gy); v.geo.panels.push({ part, x, y, cw, ch }); g.font = font(13); g.fillStyle = INK; g.textAlign = "left"; g.fillText(name, x, y - 11);
        heights.forEach((e, k) => { const r = rows[k]; taus.forEach((t, i) => { g.fillStyle = r ? `rgb(${tone(r.rows[i][part], r)})` : "#161b2c"; g.fillRect(x + i * cw, y + k * ch, cw + .6, ch + .6); }); if (!c) { g.font = font(ch < 15 ? 10 : 12); g.fillStyle = MUTE; g.textAlign = "right"; g.fillText((e + "°").replace("-", "−"), x - 5, y + (k + .5) * ch); } });
        g.font = font(11); g.fillStyle = MUTE; g.textAlign = "center"; if (wide || n > 1) taus.forEach((t, i) => { if (i % 4 === 2 || i === 10) g.fillText(String(t), x + (i + .5) * cw, y + ph + 11); });
        if (picked && picked.part === part) { g.lineWidth = 3; g.strokeStyle = "#000"; g.strokeRect(x + picked.i * cw, y + picked.k * ch, cw, ch); g.lineWidth = 1.5; g.strokeStyle = "#fff"; g.strokeRect(x + picked.i * cw, y + picked.k * ch, cw, ch); }
      }); g.font = font(12); g.fillStyle = MUTE; g.fillText("Optical depth, thin to thick", left + (w - left) / 2, h - 12); g.textBaseline = "alphabetic";
    },
    cell(px, py) { if (!v.geo) return null; for (const p of v.geo.panels) { const i = Math.floor((px - p.x) / p.cw), k = Math.floor((py - p.y) / p.ch); if (i >= 0 && k >= 0 && i < v.geo.n && k < v.geo.m) return { part: p.part, i, k }; } return null; }
  };
  return v;
}
