/* Pictures of people and their homes, as [path, color] layers. DESIGN: all of it. The map and the key draw the same layers.
   People are about 4.4 units high with their feet at 0,2. Homes stand on 0,2 too. */
(function () {
  'use strict';
  const head = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`, SKIN = '#c98f63';
  const legs = c => ['M-.75 .6h.6V2h-.6zM.15 .6h.6V2h-.6z', c], face = [head(0, -1.55, 0.62), SKIN], body = c => ['M-.95 -.95h1.9L1.05 .9h-2.1z', c];
  const PEOPLE = [
    [legs(SKIN), ['M-1 -.6L.9 -1L1.05 .9H-1.05z', '#8a5a2b'], ['M-.75 -1.7Q0 -3 .75 -1.7L.8 -1L.45 -1.6H-.45L-.8 -1z', '#4a2f1c'], face, ['M1.35 -2.6h.25V2h-.25z', '#d9b98a'], ['M1.1 -2.4L1.475 -3.3L1.85 -2.4z', '#dfe4ee']],
    [legs('#7a5a3a'), body('#b5793c'), face, ['M-.65 -1.7Q0 -2.6 .65 -1.7z', '#5b3a20'], ['M1.1 -2.2Q2.4 -.6 1.1 1L1.35 1.1Q2.85 -.6 1.35 -2.3z', '#e8d2a6']],
    [legs('#7a5a3a'), body('#5f9e4a'), face, ['M-1.25 -1.75H1.25L.6 -2.1Q0 -2.9 -.6 -2.1z', '#f0cf62'], ['M1.3 -1.6h.22V2h-.22zM1 -1.9h1.4v.35H1z', '#cbb08a']],
    [legs('#6d4d33'), body('#a9744c'), face, ['M-.65 -1.7Q0 -2.6 .65 -1.7z', '#3b2a20'], ['M1.3 -2.2h.22V2h-.22z', '#8a6a42'], ['M1.5 -2.3L2.5 -2.6V-1.2L1.5 -1.5z', '#e08a4a']],
    [legs('#4d5a78'), body('#5673b0'), face, ['M-.65 -1.7Q0 -2.6 .65 -1.7z', '#5b3a20'], ['M-1.1 .1h2.2v.35h-2.2z', '#d9b24a'], ['M1.3 -2.2h.22V2h-.22z', '#8a6a42'], ['M1.1 -2.1L1.41 -3.4L1.72 -2.1z', '#e3b95c']],
    [legs('#4b4038'), ['M-1.15 -.95h2.3L1.35 1.3h-2.7z', '#6f8a5a'], face, ['M-.65 -1.7Q0 -2.6 .65 -1.7z', '#8a4a22'], ['M1.3 -2.2h.22V2h-.22z', '#8a6a42'], ['M1.4 -2.3Q2.7 -2.5 2.7 -1L2.3 -1.1Q2.2 -1.9 1.4 -1.8z', '#c3cddd']],
    [['M-.95 -.95h1.9L1.3 1.9h-2.6z', '#c4514a'], face, ['M-.8 -1Q-1 -2.5 0 -2.5Q1 -2.5 .8 -1L.5 -1.1Q.6 -1.9 0 -1.9Q-.6 -1.9 -.5 -1.1z', '#4a6fae'], ['M-1.1 .1h2.2v.35h-2.2z', '#f0cf62']]
  ];
  const HOMES = [
    [['M-3 2Q-2.6 -1.6 -.4 -1.7Q2.4 -1.9 3 2z', '#77736c'], ['M-1.1 2Q-1 .1 0 .1Q1 .1 1.1 2z', '#17131a'], ['M-.35 2Q-.4 1.2 0 .9Q.4 1.3 .35 2z', '#ff9d2e']],
    [['M-2.4 2L-.15 -2.3H.15L2.4 2z', '#c99a63'], ['M-.6 2L0 0L.6 2z', '#4b2f1b'], ['M-.6 -3L.1 -2.1L.7 -3L.3 -1.9H-.3z', '#7b5734']],
    [['M-1.9 -.3h3.8V2h-3.8z', '#c7a574'], ['M-2.6 0L0 -2.6L2.6 0z', '#d9b24a'], ['M-.5 .5h1V2h-1z', '#57391f']],
    [['M-2.6 -.3h5.2V2h-5.2z', '#b58a5a'], ['M-3 0L-2 -2.2H2L3 0z', '#a98a3f'], ['M-.5 .6h1V2h-1z', '#4b2f1b']],
    [['M-2 .2h4V2h-4z', '#a88f72'], ['M-2.7 .5Q-1.2 -.6 0 -2.7Q1.2 -.6 2.7 .5z', '#d0b05a'], ['M-.45 .8h.9V2h-.9z', '#3d2a1c']],
    [['M-2.3 .1h4.6V2h-4.6z', '#c9bda6'], ['M-2.9 .4Q-1.2 -.5 0 -2.5Q1.2 -.5 2.9 .4z', '#8f7a45'], ['M-.45 .8h.9V2h-.9z', '#3d2a1c']],
    [['M-2.1 -.6h4.2V2h-4.2z', '#efe6d2'], ['M-2.6 -.4L0 -2.8L2.6 -.4z', '#b5523c'], ['M-2.1 -.6h.3V2h-.3zM1.8 -.6h.3V2h-.3zM-2.1 .5h4.2v.25h-4.2zM-.9 -.6h.25v1.2h-.25zM.65 -.6h.25v1.2h-.25z', '#5a3b22'], ['M-.45 .9h.9V2h-.9z', '#5a3b22']]
  ];
  // What is left of a home, by what hit it.
  const POSTS = ['M-2.4 2L-1.9 -.6L-1.5 -.5L-1.8 2zM1.2 2L1.9 .1L2.3 .3L1.8 2z', '#6b4a30'], HEAP = c => ['M-3 2L-2 .9L-1 1.2L-.2 .5L.9 1.1L1.8 .7L3 2z', c], PLANKS = ['M-2.6 1.5L.8 .1L1 .5L-2.4 1.9zM-.6 .4L2.6 1.5L2.4 1.9L-.8 .8z', '#a5794c'];
  const RUINS = { fire: [HEAP('#25222a'), ['M-2.4 2L-1.9 -.9L-1.5 -.8L-1.8 2zM1.2 2L1.9 -.3L2.3 -.1L1.8 2z', '#17151b'], ['M-1.2 1.9Q-1.1 .9 -.6 .5Q-.2 1.1 -.1 1.9zM.5 1.9Q.6 1.3 .9 1Q1.2 1.4 1.2 1.9z', '#ff8a2a']], flood: [['M-3.2 1.4Q0 .4 3.2 1.4Q3 2.2 0 2.3Q-3 2.2 -3.2 1.4z', '#3f7fc4'], POSTS], volcano: [HEAP('#4a4650'), ['M-1.6 1.6L-.2 .9L1.2 1.6L-.2 1.9z', '#e0562a']], rubble: [HEAP('#8d8578'), POSTS, PLANKS] };
  RUINS.meteor = RUINS.fire;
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
  // Vorrgash, facing right, about 11 high: [path, fill, outline]
  const MONSTER = [
    ['M-6 -1Q-10 -1.5 -11.5 -5Q-11 .6 -6 2.4z', '#2a0716', '#ff5c8a'],
    ['M-5.2 1.5L-6 5.4H-3.6L-3 2.2zM-1.6 2L-1.8 5.4H.6L.9 2zM3 1.6L3.2 5.4H5.4L5.2 1zM-3.2 2L-3.4 5H-1.4L-1 2z', '#1d0510', '#ff5c8a'],
    ['M-7 .6Q-6.6 -3.4 -2 -3.8Q2 -4.4 4 -4.6Q8.4 -5.4 10.4 -2.6L10 -1.4L6.4 -1.2L9.4 .1Q8 2 5 2.2Q0 4 -5 2.8Q-7 2.4 -7 .6z', '#3a0a1f', '#ff5c8a'],
    ['M-5.6 -2.6L-5.2 -5L-3.8 -3.4L-3 -6L-1.6 -3.8L-.4 -6.6L.9 -4.2L2.2 -6.4L3.3 -4.6z', '#ff2f6d', '#2a0716'],
    ['M4.4 -4.6Q4.2 -7 6.6 -7.8Q5.8 -6 6.4 -4.9z', '#f5e6c8', '#2a0716'],
    ['M6.6 -1.3L7 -.2L7.5 -1.3zM7.8 -1.3L8.2 -.1L8.7 -1.35zM9 -1.35L9.3 -.3L9.7 -1.4z', '#ffffff'],
    ['M6 -3.6L8 -3L6.4 -2.5z', '#fff04a', '#ff9d2e']
  ];
  window.EcoArt = { MONSTER, PEOPLE, HOMES, RUINS, stamp, svg };
})();
