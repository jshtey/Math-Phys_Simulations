/* survey.js: measures a land. Peak, steepest slope, deepest water, and what covers it. No page code, no made-up numbers: everything is read off the layers at true heights.
     const s = survey(t, water)      t: a Terrain. water: m of standing or running water in each cell, if the water clock runs (else the lakes of t)
     s.peak  { h, x, y }             h in m above the sea, x and y in m from the north-west corner
     s.steep { deg, x, y, over }     between the two neighbors of a cell on each axis, so over 2 cells = `over` m. Finer cells find steeper spots
     s.mean                          average slope of dry land, degrees
     s.deep  { d, x, y } or null     deepest lake or sea
     s.shares [[name, share], ...]   of the land, largest first, adding up to 1. Sea is left out and given as s.sea, a share of the map
   WHAT COUNTS AS WHAT, in this order: sea (ground below 0 on a coastal map); lake (over 0.1 m of water); glacier (over 5 m of ice); the rest is split by
   how much of each cell plants cover (t.cover), and the bare part is sand (over 0.3 m of it), soil (over 0.1 m) or rock. Those four limits are choices.
   Rivers are too narrow to count. Winter snow is not counted. The outer ring of cells is left out: it holds the edge condition.
   Maps with dunes go round: what leaves one side comes in on the other, so slopes are measured across. Sand stands at 34 degrees between neighbors; over two axes at once the grid lets it read up to about 38. */
(function (root) {
'use strict';
// Which group each of Climate.BIOMES falls in
const GROUP = ['', 'Forest', 'Forest', 'Grass', 'Forest', 'Forest', 'Forest', 'Forest', 'Forest', 'Forest', 'Forest', 'Shrubs', 'Grass', 'Grass', 'Tundra plants', 'Shrubs', 'Shrubs', 'Forest'];
const NAMES = ['Forest', 'Grass', 'Shrubs', 'Tundra plants', 'Rock', 'Soil', 'Sand', 'Glacier', 'Lake'];
function survey(t, water) {
  const { n, cell, z, ice, sand, loose, cover, biome } = t, base = t.p.base, wet = water || t.lake, ring = !!t.dunes, sum = Object.fromEntries(NAMES.map(k => [k, 0])); let top = -1e9, at = 0, steep = -1, sat = 0, mean = 0, dry = 0, land = 0, sea = 0, deep = 0, dat = 0;
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) { const i = y * n + x, under = !base && z[i] < 0, d = water ? water[i] : under ? -z[i] : t.lake[i]; if (d > deep) { deep = d; dat = i; } if (under) { sea++; continue; }
    land++; const h = z[i] + ice[i]; if (h > top) { top = h; at = i; } if (wet[i] > 0.1) { sum.Lake++; continue; }
    const l = ring && x === 1 ? i + n - 3 : i - 1, r = ring && x === n - 2 ? i - n + 3 : i + 1, u = ring && y === 1 ? i + (n - 3) * n : i - n, b = ring && y === n - 2 ? i - (n - 3) * n : i + n, g = Math.hypot(z[r] + ice[r] - z[l] - ice[l], z[b] + ice[b] - z[u] - ice[u]) / (2 * cell); dry++; mean += Math.atan(g); if (g > steep) { steep = g; sat = i; }
    if (ice[i] > 5) { sum.Glacier++; continue; } const k = GROUP[biome[i]], c = k ? Math.min(1, Math.max(0, cover[i])) : 0; if (k) sum[k] += c; sum[sand[i] > 0.3 ? 'Sand' : loose[i] > 0.1 ? 'Soil' : 'Rock'] += 1 - c; }
  const spot = i => ({ x: i % n * cell, y: (i / n | 0) * cell }), deg = 180 / Math.PI;
  return { peak: land ? Object.assign({ h: top + base }, spot(at)) : null, steep: dry ? Object.assign({ deg: Math.atan(steep) * deg, over: 2 * cell }, spot(sat)) : null, mean: dry ? mean / dry * deg : 0, deep: deep > 0.1 ? Object.assign({ d: deep }, spot(dat)) : null, sea: sea / (sea + land), shares: NAMES.map(k => [k, sum[k] / Math.max(1, land)]).filter(q => q[1] > 0).sort((a, b) => b[1] - a[1]) }; }
survey.NAMES = NAMES; survey.GROUP = GROUP;
if (typeof module !== 'undefined' && module.exports) module.exports = survey; else root.survey = survey;
})(typeof self !== 'undefined' ? self : this);
