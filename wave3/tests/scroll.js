// Scroll up: larger circle, plane up, closer. On every kind of wheel or trackpad, in every view, whether or not Shift turns the wheel sideways.
const { chromium } = require('playwright'), assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 1280, height: 640 } }); let bad = 0; page.on('pageerror', e => { bad++; console.log(e.stack); });
  for (const view of ['solid', 'waves', 'chladni']) {
    await page.goto('file://' + __dirname + '/../index.html'); await page.click(`#view [data-v=${view}]`); await page.waitForTimeout(600); if (view === 'chladni') { await page.waitForTimeout(1500); }
    for (const [name, y, raw] of [['a wheel with clicks', 100, 120], ['a fine wheel', 24, 29], ['a scaled screen', 80, 96], ['a trackpad', 8, 24], ['a mouse on a Mac', 4.000244140625, 12]]) for (const up of [true, false]) for (const how of ['plain', 'shift', 'sideways']) {
      const S = () => page.evaluate(() => { const v = document.querySelector('#view [aria-pressed=true]').dataset.v; return { size: +document.getElementById('brush').value, zoom: +document.getElementById('zoom').value, d: W2.page.vol.state().plane.d, v }; });
      await page.waitForTimeout(300); const s = await S(); await page.evaluate(([d, raw, how]) => { for (let i = 0; i < Math.ceil(110 / Math.abs(d)); i++) { const e = new WheelEvent('wheel', { deltaY: how === 'sideways' ? 0 : d, deltaX: how === 'sideways' ? d : 0, shiftKey: how !== 'plain', bubbles: true, cancelable: true }); Object.defineProperty(e, 'wheelDeltaY', { value: how === 'sideways' ? 0 : raw }); Object.defineProperty(e, 'wheelDeltaX', { value: how === 'sideways' ? raw : 0 }); document.getElementById('cv').dispatchEvent(e); } }, [up ? -y : y, up ? raw : -raw, how]);
      await page.waitForTimeout(120); const t = await S(), key = how === 'plain' ? 'size' : view === 'solid' ? 'd' : 'zoom', move = t[key] - s[key]; assert.ok(up ? move > 0 : move < 0, `${view}, ${name}, ${how}, ${up ? 'up' : 'down'}: ${key} went ${move}`);
    }
    console.log('ok  scroll in ' + view);
  }
  assert.equal(bad, 0); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
