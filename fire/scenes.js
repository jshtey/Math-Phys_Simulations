/* scenes.js: the ready-made fires, built with the same calls a player's buttons make. Global FireScenes; Node: require. */
(function (root) {
'use strict';
const ring = (n, r, f) => { for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + 0.4; f(r * Math.cos(a), r * Math.sin(a), a, i); } };
/* box: width of the space in meters, one of FireScenes.boxes. build(w): lays the fuel. light: what starts it. saved: key of its burning state in ready.js */
const scenes = {
  camp: { name: 'Campfire', box: 1.3, light: 'tinder', saved: 'camp', build(w, k = 'fir') { const [x, y] = w.mid; for (const e of [-0.15, 0.15]) w.add(k, 'log', { x, y: y + e, angle: 0 }); w.add('grass', 'armful', { angle: 0 }); w.add('needles', 'armful', { angle: 1.57 }); ring(8, 0.06, (a, b, t, i) => w.add(k, 'twigs', { x: x + a, y: y + b, angle: i * 0.8 })); for (const e of [-0.1, -0.03, 0.04, 0.11]) w.add(k, 'sticks', { x: x + e, y, angle: 1.57 }); for (const e of [-0.06, 0, 0.06]) w.add(k, 'sticks', { x, y: y + e, angle: 0 }); for (const e of [-0.17, 0.17]) w.add(k, 'log', { x: x + e, y, angle: 1.57 }); } },
  brush: { name: 'Brush pile', box: 1.8, light: 'tinder', saved: 'brush', build(w) { const [x, y] = w.mid; w.add('needles', 'armful'); ring(4, 0.12, (a, b) => w.add('brush', 'armful', { x: x + a, y: y + b })); w.add('brush', 'armful'); } },
  oil: { name: 'Cooking oil pan', box: 1.8, light: 'torch', build(w, k, hot) { w.pan('canola', { R: 0.13, mass: 1, T: hot ? 715 : 293, heater: 2000 }); } },
  gasoline: { name: 'Gasoline pan', box: 1.3, light: 'match', build(w, k, hot) { w.pan('gasoline', { R: 0.12, mass: 0.8, T: hot ? 330 : 293 }); } },
  alcohol: { name: 'Alcohol pan', box: 1.3, light: 'match', build(w, k, hot) { w.pan('ethanol', { R: 0.12, mass: 0.8, T: hot ? 335 : 293 }); } },
  bonfire: { name: 'Bonfire', box: 2.6, light: 'torch', saved: 'bonfire', build(w, k = 'fir') { const [x, y] = w.mid; for (const e of [-0.42, 0.42]) w.add(k, 'big', { x, y: y + e, angle: 0 }); w.add('grass', 'armful'); ring(4, 0.16, (a, b) => w.add('needles', 'armful', { x: x + a, y: y + b })); w.add('brush', 'armful'); ring(6, 0.25, (a, b) => w.add('brush', 'armful', { x: x + a, y: y + b })); ring(10, 0.15, (a, b, t, i) => w.add(k, 'twigs', { x: x + a, y: y + b, angle: i * 0.9 })); ring(10, 0.16, (a, b, t, i) => w.add(k, 'sticks', { x: x + a, y: y + b, angle: i * 1.1 }));
      for (let i = 0; i < 6; i++) w.add(k, 'branch', { x: x + (i - 2.5) * 0.09, y: y + (i % 2 ? 0.05 : -0.05), angle: 1.57 + 0.3 * (i % 2 ? 1 : -1) }); for (const e of [-0.42, 0.42]) w.add(k, 'big', { x: x + e, y, angle: 1.57 }); for (const e of [-0.2, 0, 0.2]) w.add(k, 'log', { x: x + e, y: y + e * 0.3, angle: 1.57 }); } }
};
const api = { scenes, boxes: [1.3, 1.8, 2.6, 4.5, 9] };
if (typeof module === 'object' && module.exports) module.exports = api; else root.FireScenes = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
