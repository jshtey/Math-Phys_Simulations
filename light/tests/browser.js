/* Opens the page and compares what the graphics card draws with the engine's own sums, pixel by pixel. Needs Playwright.
   node tests/browser.js [folder for pictures] */
"use strict";
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path"), root = path.join(__dirname, ".."), out = process.argv[2];
(async () => {
  const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" }, srv = http.createServer((q, r) => { const f = path.join(root, q.url.split(/[?#]/)[0].replace(/\/$/, "/index.html")); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": T[path.extname(f)] || "text/plain" }); r.end(fs.readFileSync(f)); }).listen(0);
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] }); let bad = 0;
  await Promise.all([[1360, 860, "laptop"], [390, 844, "phone"]].map(async ([width, height, n]) => {
    const p = await b.newPage({ viewport: { width, height }, hasTouch: n === "phone" }); p.on("pageerror", e => { bad++; console.log(n, "ERROR", e.message); }); p.on("console", m => { if (m.type() === "error" && !/favicon|404/.test(m.text())) { bad++; console.log(n, m.text()); } });
    await p.goto("http://localhost:" + srv.address().port + "/"); const idle = async () => { await p.waitForTimeout(80); await p.waitForFunction(() => lightSim.view.map && lightSim.idle, null, { timeout: 30000 }); await p.waitForTimeout(150); }; await idle();
    const names = await p.$$eval("#scenes button", b => b.map(x => x.textContent));
    for (const s of names) {
      await p.click(`#scenes button:text-is("${s}")`); await idle(); if (out) await p.screenshot({ path: path.join(out, n + "-" + s.replace(" ", "") + ".png") });
      if (n !== "laptop") continue;
      const r = await p.evaluate(() => {
        const E = LightEngine, st = lightSim.state, v = lightSim.view, gl = v.gl, e = st.sun * E.RAD, sun = [Math.cos(e) * Math.cos(st.sunAz), Math.sin(e), Math.cos(e) * Math.sin(st.sunAz)], A = E.makeAtmosphere({ planet: st.planet, haze: st.haze, air: st.air }), W = gl.canvas.width, H = gl.canvas.height, b = v.basis(st), px = new Uint8Array(4); let worst = 0, n = 0, sum = 0;
        const Lm = E.toXYZ(v.map.sky)[1] * E.LUMENS * v.map.sunlight / Math.PI, k = .4 / Lm; v.draw(st, sun, 0, k);
        for (let i = 0; i < 9; i++) for (let j = 0; j < 8; j++) { const x = Math.floor(W * (i + .37) / 9), y = Math.floor(H * (j + .41) / 8), u = (2 * (x + .5) / W - 1) * b.span[0], t = (2 * (y + .5) / H - 1) * b.span[1], d = [0, 1, 2].map(q => b.ahead[q] + u * b.right[q] + t * b.up[q]), l = Math.hypot(...d); d.forEach((q, z) => d[z] = q / l); if (d[1] < .01 || Math.hypot(...d.map((q, z) => q - sun[z])) < .02) continue;
          gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const c = E.toXYZ(E.radiance(A, { dir: d, sun })).map(q => q * k * E.LUMENS * v.map.sunlight), Y = c[1], g = E.fitGamut(E.toLinearRGB(c).map(q => q + (Y - q) * .2 * Y / (Y + 3)), Y).map(q => 255 * E.gamma(1 - Math.exp(-q)));
          for (let q = 0; q < 3; q++) { const f = Math.abs(g[q] - px[q]); worst = Math.max(worst, f); sum += f; n++; } }
        return { worst, mean: sum / n };
      });
      if (r.worst > 8) bad++; console.log("  " + s.padEnd(12), "drawn against engine, of 255: mean", r.mean.toFixed(2), "worst", r.worst.toFixed(1));
    }
    if (n === "laptop") {   // drag the Sun by its ring
      await p.click('#scenes button:text-is("Golden hour")'); await idle(); const q = await p.$eval("#ring", e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }), was = await p.evaluate(() => lightSim.state.sun);
      await p.mouse.move(...q); await p.mouse.down(); await p.mouse.move(q[0] + 60, q[1] - 90, { steps: 8 }); await p.mouse.up(); await idle(); const now = await p.evaluate(() => lightSim.state.sun); console.log("  dragging the Sun:", was, "to", now); if (!(now > was + 5)) bad++;
      const t = await p.evaluate(async () => { const w = []; for (let i = 0; i < 12; i++) { const a = performance.now(); lightSim.set({ sun: 10 + i }); await new Promise(r => { const f = () => lightSim.idle ? r() : setTimeout(f, 1); f(); }); w.push(performance.now() - a); } return w.sort((a, b) => a - b)[6]; }); console.log("  new sky after moving the Sun:", Math.round(t), "ms");
    }
    for (const s of ["rainbow", "bench"]) { await p.click(`[data-view-to=${s}]`); await p.waitForTimeout(500); if (out) await p.screenshot({ path: path.join(out, n + "-" + s + ".png") }); }
    for (const s of ["drop", "slab"]) { await p.click(`#shapes [data-v=${s}]`); await p.waitForTimeout(400); if (out) await p.screenshot({ path: path.join(out, n + "-" + s + ".png") }); }
    const ms = await p.evaluate(async () => { const a = performance.now(); for (let i = 0; i < 5; i++) { lightSim.state.angle = i * 9; const e = new Event("input"); document.getElementById("angle").value = i * 9; document.getElementById("angle").dispatchEvent(e); await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); } return (performance.now() - a) / 5; });
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); console.log("  " + n, "too wide by", wide, "px; bench redraw", Math.round(ms), "ms"); if (wide > 0) bad++;
  }));
  await b.close(); srv.close(); console.log(bad ? "FAILED " + bad : "ok"); process.exit(bad ? 1 : 0);
})();
