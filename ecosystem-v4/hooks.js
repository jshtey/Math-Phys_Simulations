/* hooks.js: the few places where the ecosystem has to ask the land something.
   eco/world.js is an exact copy and is never edited. build() puts these lines in and writes eco/world-land.js.
   Every hook does nothing unless visit.js sets it, so a world without a land runs exactly as before (tests/world.js checks that).
   If a new world.js has changed one of these lines, build() stops and says which one. */
const HOOKS = [
  ['numbers the land needs too', `root.Eco = { World,`, `root.Eco = { LAWS: { MELT, BUCKET_DRY, ALB_LAND, ALB_SNOW, LAPSE, WINDING }, World,`],
  ['the map has edges for seeds, spores and nutrients, or every square stands alone (lifemap.js)', `up[i] = ((y + H - 1) % H) * W + x;`, `up[i] = ((y + H - 1) % H) * W + x; if (o.edged) { if (x === W - 1) right[i] = i; if (x === 0) left[i] = i; if (y === H - 1) down[i] = i; if (y === 0) up[i] = i; } if (o.alone) right[i] = left[i] = i;`],
  ['rain differs from place to place', `amount = g === DESERT ? rain1 * RAIN_SHADOW : rain1;`, `amount = (g === DESERT ? rain1 * RAIN_SHADOW : rain1) * (w.rainShare ? w.rainShare[i] : 1);`],
  ['nobody meets, hunts or flees across deep water', `if (j === i || aDead[j]) continue;`, `if (j === i || aDead[j] || (w.cutOff && w.cutOff(i, j))) continue;`],
  ['nor calls a partner across it', `if (j === i || A.dead[j] || A.lean[j] < MATURE * A.adult[j]) continue;`, `if (j === i || A.dead[j] || A.lean[j] < MATURE * A.adult[j] || (w.cutOff && w.cutOff(i, j))) continue;`],
  ['nor a pack: who counts', `if (j !== i && Math.abs(A.x[j] - A.x[i]) < PACK && Math.abs(A.y[j] - A.y[i]) < PACK && A.lean[j] >= 0.5 * A.adult[j] && !A.nap[j]) n++;`, `if (j !== i && Math.abs(A.x[j] - A.x[i]) < PACK && Math.abs(A.y[j] - A.y[i]) < PACK && A.lean[j] >= 0.5 * A.adult[j] && !A.nap[j] && !(w.cutOff && w.cutOff(i, j))) n++;`],
  ['nor a pack: who is called to a kill', `if (j !== i && !A.dead[j] && !A.nap[j] && A.em[j] > 0.2`, `if (j !== i && !A.dead[j] && !A.nap[j] && !(w.cutOff && w.cutOff(i, j)) && A.em[j] > 0.2`],
  ['nor a pack: who is howled to', `if (j === i || A.dead[j] || A.pack[j] < 1) continue;`, `if (j === i || A.dead[j] || A.pack[j] < 1 || (w.cutOff && w.cutOff(i, j))) continue;`],
  ['nor a mother her young', `return j === undefined || A.dead[j] ? -1 : j; }; w.momOf = momOf;`, `return j === undefined || A.dead[j] || (w.cutOff && w.cutOff(i, j)) ? -1 : j; }; w.momOf = momOf;`],
  ['walking stops at deep water', `A.x[i] = foldX(nx); A.y[i] = foldY(ny);`, `A.x[i] = foldX(nx); A.y[i] = foldY(ny); if (w.walk && w.walk(i, x0, y0)) near = false;`],
  ['slopes cost energy', `+ walkCost(m, moved * WINDING);\n      A.got[i] += got;`, `+ walkCost(m, moved * WINDING) + (w.climb ? w.climb(i, m, moved * WINDING, x0, y0) : 0);\n      A.got[i] += got;`],
  ['newcomers stand on land', `foldY(y + r * Math.sin(t)), s.id, 1, 0);`, `foldY(y + r * Math.sin(t)), s.id, 1, 0); if (w.ashore) w.ashore(i, foldX(x), foldY(y), GENES[0].to(genes[0]));`],
  ['a body from its genes, for animals that come in from the map (zoom.js)', `w.inherit = inherit;`, `w.inherit = inherit; w.express = express;`],
  ['those called to a kill stand on land', `A.y[j] = foldY(A.y[i] + 1.5 * (rnd() - 0.5));`, `A.y[j] = foldY(A.y[i] + 1.5 * (rnd() - 0.5)); if (w.ashore) w.ashore(j, A.x[i], A.y[i], A.adult[j]);`]
];
function apply(text) {
  for (const [why, from, to] of HOOKS) { const n = text.split(from).length - 1; if (n !== 1) throw new Error('world.js has changed. The line for "' + why + '" was found ' + n + ' times, not once:\n  ' + from + '\nFix it in hooks.js.'); text = text.replace(from, () => to); }
  return '/* BUILT by hooks.js from eco/world.js. Do not edit: run node update.js or node hooks.js. */\n' + text;
}
function build() { const fs = require('fs'), p = require('path').join(__dirname, 'eco/'); fs.writeFileSync(p + 'world-land.js', apply(fs.readFileSync(p + 'world.js', 'utf8'))); }
module.exports = { HOOKS, apply, build };
if (require.main === module) { build(); console.log('eco/world-land.js built, ' + HOOKS.length + ' hooks'); }
