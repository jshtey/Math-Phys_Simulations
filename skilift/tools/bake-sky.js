/* Makes ../sky.js with solver 75 of the Solver map (light-engine.js, "Light simulator V1"), so that the page doesn't need it.
   node bake-sky.js path/to/light-engine.js */
const E = require(require('path').resolve(process.argv[2])), fs = require('fs'), RAD = Math.PI / 180, EL = 32 * RAD, W = 24, H = 32;
const A = E.makeAtmosphere({ planet: 'earth', haze: 0.05 }), h = 1300, s = E.skyMap(A, EL, { h }), sun = [Math.cos(EL), Math.sin(EL), 0], rgb = L => E.toLinearRGB(E.toXYZ(L)), out = [];
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const el = 90 * RAD * (j / (H - 1)) ** 2 + 1e-3, az = Math.PI * (i / (W - 1)) ** 1.5, d = [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)]; out.push(...rgb(E.radiance(A, { h, dir: d, sun })).map(v => +Math.max(0, v).toFixed(5))); }
const r = v => v.map(x => +x.toFixed(4));
fs.writeFileSync(__dirname + '/../sky.js', `/* Color of a clear winter sky with the Sun ${EL / RAD} degrees up, seen from ${h} m. Made by tools/bake-sky.js with solver 75 (light-engine.js).
   Linear RGB. Rows: height above the horizon, 90 (j / (H - 1))^2 degrees. Columns: angle from the Sun, 180 (i / (W - 1))^1.5 degrees.
   direct: light on a surface facing the Sun; sky: light from the whole sky on level ground. */
var SKY = { W: ${W}, H: ${H}, sun: ${EL / RAD}, direct: ${JSON.stringify(r(rgb(s.direct)))}, sky: ${JSON.stringify(r(rgb(s.sky)))}, data: ${JSON.stringify(out)} };\n`);
