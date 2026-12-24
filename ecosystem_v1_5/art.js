/* Pictures of people and their homes, as [path, colour] layers. DESIGN: all of it. The map and the key draw the same layers.
   People are about 4.4 units high with their feet at 0,2. Homes stand on 0,2 too. */
(function () {
  'use strict';
  const head = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`, SKIN = '#c98f63';
  const legs = c => ['M-.75 .6h.6V2h-.6zM.15 .6h.6V2h-.6z', c], face = [head(0, -1.55, 0.62), SKIN], body = c => ['M-.95 -.95h1.9L1.05 .9h-2.1z', c];
  const PEOPLE = [
    [legs(SKIN), ['M-1 -.6L.9 -1L1.05 .9H-1.05z', '#8a5a2b'], ['M-.75 -1.7Q0 -3 .75 -1.7L.8 -1L.45 -1.6H-.45L-.8 -1z', '#4a2f1c'], face, ['M1.35 -2.6h.25V2h-.25z', '#d9b98a'], ['M1.1 -2.4L1.475 -3.3L1.85 -2.4z', '#dfe4ee']],
    [legs('#7a5a3a'), body('#b5793c'), face, ['M-.65 -1.7Q0 -2.6 .65 -1.7z', '#5b3a20'], ['M1.1 -2.2Q2.4 -.6 1.1 1L1.35 1.1Q2.85 -.6 1.35 -2.3z', '#e8d2a6']],
    [legs('#7a5a3a'), body('#5f9e4a'), face, ['M-1.25 -1.75H1.25L.6 -2.1Q0 -2.9 -.6 -2.1z', '#f0cf62'], ['M1.3 -1.6h.22V2h-.22zM1 -1.9h1.4v.35H1z', '#cbb08a']],
    [['M-.95 -.95h1.9L1.3 1.9h-2.6z', '#c4514a'], face, ['M-.65 -1.7Q0 -2.6 .65 -1.7z', '#2f2320'], ['M-1.1 .1h2.2v.35h-2.2z', '#f0cf62']]
  ];
  const HOMES = [
    [['M-3 2Q-2.6 -1.6 -.4 -1.7Q2.4 -1.9 3 2z', '#77736c'], ['M-1.1 2Q-1 .1 0 .1Q1 .1 1.1 2z', '#17131a'], ['M-.35 2Q-.4 1.2 0 .9Q.4 1.3 .35 2z', '#ff9d2e']],
    [['M-2.4 2L-.15 -2.3H.15L2.4 2z', '#c99a63'], ['M-.6 2L0 0L.6 2z', '#4b2f1b'], ['M-.6 -3L.1 -2.1L.7 -3L.3 -1.9H-.3z', '#7b5734']],
    [['M-1.9 -.3h3.8V2h-3.8z', '#c7a574'], ['M-2.6 0L0 -2.6L2.6 0z', '#d9b24a'], ['M-.5 .5h1V2h-1z', '#57391f']],
    [['M-2.1 -.6h4.2V2h-4.2z', '#d8cdb8'], ['M-2.6 -.4L0 -2.4L2.6 -.4z', '#c4514a'], ['M-.45 .6h.9V2h-.9zM-1.6 .1h.7v.7h-.7zM.9 .1h.7v.7h-.7z', '#54402f']]
  ];
  const cache = new Map();
  function stamp(layers, key, s) {       // drawn once for each size, then copied
    const q = Math.max(3, Math.round(s * 4)), id = key + '/' + q; let c = cache.get(id); if (c) return c;
    if (cache.size > 900) cache.clear();
    s = q / 4; c = document.createElement('canvas'); c.width = Math.ceil(s * 7); c.height = Math.ceil(s * 9.6); const g = c.getContext('2d'); g.translate(c.width / 2, s * 4.9); g.scale(s, s); g.lineJoin = 'round';
    g.strokeStyle = '#0b0e18'; g.lineWidth = Math.max(0.35, 1.5 / s); for (const [p] of layers) g.stroke(new Path2D(p));
    for (const [p, f] of layers) { g.fillStyle = f; g.fill(new Path2D(p)); }
    cache.set(id, c); return c;
  }
  const svg = (layers, h = 30) => `<svg class="mark" width="${h}" height="${h}" viewBox="-3.6 -4.9 7.2 7.4" aria-hidden="true"><g stroke="#0b0e18" stroke-width=".35" stroke-linejoin="round" paint-order="stroke">${layers.map(([p, f]) => `<path d="${p}" fill="${f}"/>`).join('')}</g></svg>`;
  window.EcoArt = { PEOPLE, HOMES, stamp, svg };
})();
