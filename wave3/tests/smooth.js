// The zoom glides, and Shift leaves the picture alone. In a real browser.  node tests/smooth.js
const path = require('path'), { chromium } = require('playwright'), assert = require('assert'), url = 'file://' + path.join(__dirname, '..', 'index.html');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (const hash of ['#3d-cube', '#torus', '#chladni']) {
      const page = await b.newPage({ viewport: { width: 1280, height: 760 } }), bad = []; page.on('pageerror', e => bad.push(e.stack)); await page.goto(url + hash); await page.waitForTimeout(900);
      // The same glide at 20, 60 and 144 frames a second, softly started, never past the goal.
      const g = await page.evaluate(() => [20, 60, 144].map(f => { const g = W2.Glide(0), seen = []; g.to(1); for (let i = 1; i <= f; i++) { g.step(1 / f); seen.push(g.at); } return { fifth: seen[f / 5 - 1] ?? null, tenth: g.at, up: seen.every((v, i) => v <= 1 && (!i || v >= seen[i - 1])) }; })); assert.ok(g.every(o => o.up && o.tenth === 1) && Math.abs(g[0].fifth - g[1].fifth) < 1e-9, JSON.stringify(g));
      const r = await page.locator('#cv').boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      const watch = act => page.evaluate(() => { window.Z = []; window.stopZ = false; const f = () => { Z.push(W2.page.drone.on ? W2.page.drone.state().zoom : W2.page.cam.zoom); if (!stopZ) requestAnimationFrame(f); }; f(); }).then(act).then(() => page.waitForTimeout(1500)).then(() => page.evaluate(() => { stopZ = true; return Z; }));
      const smooth = (z, up, what, most = 1.45) => { const n = new Set(z).size, a = z[0], e = z.at(-1); assert.ok(up ? e > a * 1.05 : e < a / 1.05, `${hash} ${what}: zooms ${a} ${e}`); assert.ok(n >= 4, `${what}: in several steps, ${n}`); assert.ok(z.every((v, i) => !i || (up ? v >= z[i - 1] - 1e-12 : v <= z[i - 1] + 1e-12)), what + ': one way, never past the goal'); assert.ok(Math.max(e / a, a / e) < most, `${what}: not too far ${e / a}`); };
      await page.mouse.move(x, y); const ctrl = d => async () => { await page.keyboard.down('Control'); await page.mouse.wheel(0, d); await page.keyboard.up('Control'); };
      smooth(await watch(ctrl(-120)), true, 'Ctrl and scroll'); smooth(await watch(ctrl(120)), false, 'Ctrl and scroll back'); smooth(await watch(() => page.click('#zoomin')), true, 'button'); smooth(await watch(() => page.keyboard.press('-')), false, '- key'); smooth(await watch(() => page.keyboard.press('+')), true, '+ key');
      if (hash !== '#3d-cube') { await page.mouse.move(x, y); smooth(await watch(async () => { await page.keyboard.down('Shift'); await page.mouse.wheel(0, 120); await page.keyboard.up('Shift'); }), false, 'Shift and scroll'); }
      await page.click('#zoomin'); await page.click('#reset'); await page.waitForTimeout(500); assert.ok(Math.abs(await page.evaluate(() => W2.page.cam.zoom) - (hash === '#chladni' ? 1.05 : 1)) < 1e-9, 'Reset ends the glide');
      if (hash !== '#chladni') { await page.click('#drone'); await page.waitForTimeout(300); await page.mouse.move(x, y); smooth(await watch(async () => { await page.keyboard.down('Shift'); await page.mouse.wheel(0, -120); await page.keyboard.up('Shift'); }), true, 'drone'); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); assert.ok(!await page.evaluate(() => W2.page.drone.on)); }
      // No ring after a click, whatever key goes down; Tab brings it back.
      const ring = () => page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
      for (const target of ['picture', '#zoomin', '#play', '#view [aria-pressed=true]']) for (const k of ['Shift', 'Control', 'Alt', 'Meta', 'a', '[']) { if (target === 'picture') await page.mouse.click(x, y); else await page.click(target); await page.keyboard.down(k); await page.waitForTimeout(30); assert.equal(await ring(), 'none', `${hash}: click ${target}, then ${k}`); await page.keyboard.up(k); }
      await page.keyboard.press('Tab'); assert.equal(await ring(), 'solid', 'Tab shows where you are'); for (let i = 0; i < 40 && await page.evaluate(() => document.activeElement.id) !== 'cv'; i++) await page.keyboard.press('Tab'); assert.deepEqual([await page.evaluate(() => document.activeElement.id), await ring()], ['cv', 'solid'], 'also on the picture');
      assert.deepEqual(bad, []); console.log('ok  ' + hash); await page.close();
    }
  } finally { await b.close(); }
})().catch(e => { console.error(e.message, (e.stack || '').match(/smooth\.js:\d+:\d+/g)); process.exit(1); });
