// node tests/make-sky.js path/to/light-engine.js > ../sky-table.js
// Sky colors at noon-ish light from each height, worked out once by Light simulator V1's engine (sunlight scattered by air, haze and ozone).
const E = require(require('path').resolve(process.argv[2])), air = E.makeAtmosphere({ planet: 'earth', air: 1, haze: .08, ozone: 300 }), el = 40 * Math.PI / 180, sun = [Math.cos(el), Math.sin(el), 0];
const heights = [0, 1, 2, 4, 6, 8, 11, 15, 20, 25, 30, 36, 43, 51, 60, 70, 80, 90, 100, 120], ups = [0, 1.5, 4, 8, 15, 25, 40, 60, 90];
const rows = heights.map(h => { const dip = Math.acos(6360 / (6360 + h)); return ups.map(u => { const e = u * Math.PI / 180 - dip * (1 - u / 90) + .002, dir = [0, Math.sin(e), -Math.cos(e)], o = E.radiance(air, { h: Math.max(2, h * 1000), dir, sun, steps: 60 }); const L = o.L || o.R || o.light || o; return E.toXYZ(L).map(v => +v.toPrecision(3)); }); });
console.log('/* Made by tests/make-sky.js from the light engine of Light simulator V1. XYZ color of the sky, from the horizon up, at each height. */\nconst SKY = ' + JSON.stringify({ heights, ups, rows }) + ';');
