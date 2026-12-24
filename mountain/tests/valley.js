// Rivers carve a range for 3 million years. Then it gets colder and glaciers take over. Are the same valleys V or U, before and after?
// Shape number: fit z = a |x|^b across each valley, up to 500 m above its floor. A straight V gives b = 1, a parabola (U) b = 2.
const M = require('../mountain.js'), D = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
function shape(m, i) {
  const n = m.n, q = m.router; let x = i % n, y = i / n | 0, j = i; for (let k = 0; k < 6; k++) j = q.to[j];
  let u = j % n - x, v = (j / n | 0) - y; const w = Math.hypot(u, v); if (!w) return NaN; u /= w; v /= w;
  const at = d => m.heightAt((x - v * d) * m.cell, (y + u * d) * m.cell); let f = 0; for (let d = -5; d <= 5; d += 0.5) if (at(d) < at(f)) f = d;   // lowest point close by
  const h0 = at(f); let sx = 0, sy = 0, xx = 0, xy = 0, k = 0;
  for (const s of [-1, 1]) { let last = 0; for (let d = 1; d < 25; d++) { const h = at(f + s * d) - h0; if (h > 500 || h < last - 20) break; last = Math.max(h, last); if (h < 2) continue; const a = Math.log(d), b = Math.log(h); sx += a; sy += b; xx += a * a; xy += a * b; k++; } }
  return k < 6 ? NaN : (k * xy - sx * sy) / (k * xx - sx * sx); }
const mid = a => { a = a.filter(v => v === v).sort((p, q) => p - q); return [a.length ? a[a.length >> 1] : NaN, a.length]; };
function run(kc, cold = 4, years = 200000, seed = 4, Kg = 2.7e-7, l = 2.02) {
  const m = new M({ n: 256, cell: 250, seed, shape: 'belt', temp: 25, rain: 2, hardness: 1.5, constants: { kc, Kg, l } }); for (let t = 0; t < 300; t++) m.step(10000); m.drain();
  const all = []; for (let i = 0; i < m.z.length; i++) if (m.flow[i] > 3e6 && m.pattern[i] > 0.3) all.push(i);
  const start = new Map(all.map(i => [i, shape(m, i)])); m.set({ temp: cold }); for (let t = 0; t < years; t += 10000) m.step(10000); m.drain();
  const icy = all.filter(i => m.ice[i] > 60), dry = all.filter(i => m.ice[i] < 1); const pick = (l, f) => mid(l.map(f));
  return { iced: m.frame().iced, before: pick(icy, i => start.get(i)), after: pick(icy, i => shape(m, i)), dryBefore: pick(dry, i => start.get(i)), dryAfter: pick(dry, i => shape(m, i)) }; }
module.exports = { run, shape };
if (require.main === module) { const a = process.argv.slice(2).map(Number); const r = run(...a); console.log(a.join(' '), 'icy valleys', r.before.map(v => +v.toFixed(2)).join(' n='), '->', r.after.map(v => +v.toFixed(2)).join(' n='), '| ice-free', r.dryBefore[0].toFixed(2), '->', r.dryAfter[0].toFixed(2), 'ice on', (100 * r.iced).toFixed(1) + '%'); }
