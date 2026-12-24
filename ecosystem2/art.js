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
    [legs('#6d4d33'), body('#8d8a5e'), face, ['M-.65 -1.7Q0 -2.6 .65 -1.7z', '#3b2a20'], ['M1.3 -1.8h.22V2h-.22z', '#8a6a42'], ['M.8 -2.2Q1.6 -2.6 2.2 -1.6L.9 -1.6z', '#9aa3b0']],
    [legs('#6d4d33'), body('#a9744c'), face, ['M-.65 -1.7Q0 -2.6 .65 -1.7z', '#3b2a20'], ['M1.3 -2.2h.22V2h-.22z', '#8a6a42'], ['M1.5 -2.3L2.5 -2.6V-1.2L1.5 -1.5z', '#e08a4a']],
    [legs('#4d5a78'), body('#5673b0'), face, ['M-.65 -1.7Q0 -2.6 .65 -1.7z', '#5b3a20'], ['M-1.1 .1h2.2v.35h-2.2z', '#d9b24a'], ['M1.3 -2.2h.22V2h-.22z', '#8a6a42'], ['M1.1 -2.1L1.41 -3.4L1.72 -2.1z', '#e3b95c']],
    [legs('#4b4038'), ['M-1.15 -.95h2.3L1.35 1.3h-2.7z', '#6f8a5a'], face, ['M-.65 -1.7Q0 -2.6 .65 -1.7z', '#8a4a22'], ['M1.3 -2.2h.22V2h-.22z', '#8a6a42'], ['M1.4 -2.3Q2.7 -2.5 2.7 -1L2.3 -1.1Q2.2 -1.9 1.4 -1.8z', '#c3cddd']],
    [legs(SKIN), body('#f0ebe0'), ['M-.95 -.95L.9 .3L1.05 1.1L-1.05 -.2z', '#b3263a'], face, ['M-.65 -1.7Q0 -2.6 .65 -1.7z', '#3b2a20'], ['M1.15 -1.3h1.1v2h-1.1z', '#c9a24a']],
    [legs('#5a4a3a'), body('#7b5a8c'), ['M-1.3 -.9Q-1.9 1 -1.4 1.6L-.8 1.4V-.9z', '#4b3a5e'], face, ['M-.65 -1.7Q0 -2.6 .65 -1.7z', '#d7a848'], ['M-.6 -1.2Q0 -.3 .6 -1.2z', '#d7a848'], ['M1.3 -1.9h.22V2h-.22z', '#8a6a42']],
    [['M-.95 -.95h1.9L1.3 1.9h-2.6z', '#c4514a'], face, ['M-.8 -1Q-1 -2.5 0 -2.5Q1 -2.5 .8 -1L.5 -1.1Q.6 -1.9 0 -1.9Q-.6 -1.9 -.5 -1.1z', '#4a6fae'], ['M-1.1 .1h2.2v.35h-2.2z', '#f0cf62']],
    [legs('#e6dcc8'), ['M-1.05 -.95h2.1L1.35 .8Q0 1.4 -1.35 .8z', '#7a2f4f'], ['M-.95 -1h1.9v.3h-1.9z', '#ffffff'], face, ['M-1.1 -1.8Q0 -2.9 1.2 -2.1L1 -1.7z', '#2b2230'], ['M.8 -2.3Q1.9 -3.4 2 -2.4z', '#e6d36a']],
    [legs('#e8e2d0'), ['M-1.05 -.95h2.1L1.4 1.2h-.8L.3 -.2L-.6 1.2h-.8z', '#2f5f9e'], ['M-.3 -.95h.6V.7h-.6z', '#f4efe2'], face, ['M-1.3 -1.8L0 -2.9L1.3 -1.8Q0 -2.2 -1.3 -1.8z', '#26304a']],
    [legs('#4b4038'), body('#6a5a4a'), ['M-.6 -.4h1.2V.9h-1.2z', '#a8896a'], face, ['M-.85 -1.75h1.9L.6 -2.3Q0 -2.6 -.6 -2.3z', '#3c3a40'], ['M1.2 -1h.25V1h-.25zM1 -1.3h.9v.5h-.9z', '#8a93a3']],
    [legs('#23242e'), ['M-1.05 -.95h2.1L1.3 1.2h-2.6z', '#33384a'], ['M-.25 -.95h.5V.5h-.5z', '#f1f1f1'], face, ['M-1 -1.95h2v.25h-2zM-.65 -3.3h1.3V-1.9h-1.3z', '#1b1c26'], ['M1.35 -.4h.2V2h-.2z', '#a77b4a']],
    [['M-.3 .6h.6V2h-.6z', '#2a2230'], ['M-.8 -.95h1.6L1 .1L1.6 1.9h-3.2L-1 .1z', '#4a7a8a'], face, ['M-1.5 -1.85Q0 -2.9 1.5 -1.85Q0 -2.1 -1.5 -1.85z', '#d9b24a'], ['M1.2 -1.9h1V-.6h-1z', '#fff2a0'], ['M1.3 -.6h.8v.3h-.8z', '#8a93a3']],
    [legs('#3a3f52'), body('#8a5a34'), ['M-1 -.95h2v.3h-2z', '#f0e6d0'], face, ['M-.8 -1.9Q0 -2.9 .8 -1.9z', '#5b3a20'], ['M-.75 -1.95h1.5v.5h-1.5z', '#9fd3e8']],
    [legs('#4f6fb0'), body('#e8503a'), face, ['M-.8 -1.4Q-1 -2.7 0 -2.6Q1 -2.7 .8 -1.4L.55 -1.9H-.55z', '#2a1a14'], ['M1.2 .1h1.1v.9h-1.1z', '#f0cf62']],
    [legs('#30364a'), body('#2aa79a'), face, ['M-.65 -1.7Q0 -2.6 .65 -1.7z', '#3b2a20'], ['M-.6 -1.6h.5v.3h-.5zM.1 -1.6h.5v.3h-.5z', '#10131c'], ['M1 -.4h1.6V.8H1z', '#c9d2e2'], ['M1.2 -.2h1.2V.5h-1.2z', '#2f7bff']],
    [legs('#20232f'), body('#8f6bff'), face, ['M-.65 -1.7Q0 -2.6 .65 -1.7z', '#d8743a'], ['M1 -1.3h.75V.1H1z', '#10131c'], ['M1.1 -1.15h.55V-.1h-.55z', '#7ff0ff']]
  ];
  // Which layer is the clothes, for people who wear a color of their own.
  const COAT = [1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1];
  const HOMES = [
    [['M-3 2Q-2.6 -1.6 -.4 -1.7Q2.4 -1.9 3 2z', '#77736c'], ['M-1.1 2Q-1 .1 0 .1Q1 .1 1.1 2z', '#17131a'], ['M-.35 2Q-.4 1.2 0 .9Q.4 1.3 .35 2z', '#ff9d2e']],
    [['M-2.4 2L-.15 -2.3H.15L2.4 2z', '#c99a63'], ['M-.6 2L0 0L.6 2z', '#4b2f1b'], ['M-.6 -3L.1 -2.1L.7 -3L.3 -1.9H-.3z', '#7b5734']],
    [['M-1.9 -.3h3.8V2h-3.8z', '#c7a574'], ['M-2.6 0L0 -2.6L2.6 0z', '#d9b24a'], ['M-.5 .5h1V2h-1z', '#57391f']],
    [['M-2.8 2Q-2.9 .2 -1.6 0H1.6Q2.9 .2 2.8 2z', '#9a958a'], ['M-2.4 .3Q0 -1.6 2.4 .3z', '#7f9a4a'], ['M-2.2 .9h1.2v.2h-1.2zM1 .7h1.2v.2H1zM-1.6 1.4h.9v.2h-.9zM.9 1.4h1.4v.2H.9z', '#6f6a60'], ['M-.5 .7h1V2h-1z', '#2a211b']],
    [['M-2.6 -.3h5.2V2h-5.2z', '#b58a5a'], ['M-3 0L-2 -2.2H2L3 0z', '#a98a3f'], ['M-.5 .6h1V2h-1z', '#4b2f1b']],
    [['M-2 .2h4V2h-4z', '#a88f72'], ['M-2.7 .5Q-1.2 -.6 0 -2.7Q1.2 -.6 2.7 .5z', '#d0b05a'], ['M-.45 .8h.9V2h-.9z', '#3d2a1c']],
    [['M-2.3 .1h4.6V2h-4.6z', '#c9bda6'], ['M-2.9 .4Q-1.2 -.5 0 -2.5Q1.2 -.5 2.9 .4z', '#8f7a45'], ['M-.45 .8h.9V2h-.9z', '#3d2a1c']],
    [['M-2.8 0h5.6V2h-5.6z', '#f1e8d6'], ['M-3.2 .1L-2.2 -1.5H2.2L3.2 .1z', '#c8563a'], ['M-2.2 .3h.35V2h-.35zM-1.2 .3h.35V2h-.35zM.85 .3h.35V2H.85zM1.85 .3h.35V2h-.35z', '#ffffff'], ['M-0.45 .8h.9V2h-.9z', '#3d2a1c']],
    [['M-2.8 .2h5.6V2h-5.6z', '#a8804f'], ['M-3.1 .5Q0 -3.2 3.1 .5z', '#8a7440'], ['M-.3 -2L.3 -2L0 -.6z', '#5a3b22'], ['M-0.45 .8h.9V2h-.9z', '#3d2a1c']],
    [['M-2.1 -.6h4.2V2h-4.2z', '#efe6d2'], ['M-2.6 -.4L0 -2.8L2.6 -.4z', '#b5523c'], ['M-2.1 -.6h.3V2h-.3zM1.8 -.6h.3V2h-.3zM-2.1 .5h4.2v.25h-4.2zM-.9 -.6h.25v1.2h-.25zM.65 -.6h.25v1.2h-.25z', '#5a3b22'], ['M-.45 .9h.9V2h-.9z', '#5a3b22']],
    [['M-2.1 -.9h4.2V2h-4.2z', '#b5654a'], ['M-2.6 -.7L0 -2.9L2.6 -.7z', '#6b4038'], ['M1.1 -3.6h.8v2.2h-.8z', '#9c4f3a'], ['M-1.6 -0.4h0.55v0.6h-0.55zM1.05 -0.4h0.55v0.6h-0.55z', '#e9f3ff'], ['M-0.45 .8h.9V2h-.9z', '#3d2a1c']],
    [['M-2.3 -1.6h4.6V2h-4.6z', '#d8c4a0'], ['M-2.6 -1.5L-1.8 -2.9H1.8L2.6 -1.5z', '#5c6478'], ['M-1.8 -1.1h0.55v0.6h-0.55zM-0.3 -1.1h0.55v0.6h-0.55zM1.2 -1.1h0.55v0.6h-0.55zM-1.8 0.4h0.55v0.6h-0.55zM1.2 0.4h0.55v0.6h-0.55z', '#e9f3ff'], ['M-0.45 .8h.9V2h-.9z', '#274a7a']],
    [['M-2.8 -1.2h5.6V2h-5.6z', '#a4533f'], ['M-3 -1.1L-1.5 -2.3L0 -1.1L1.5 -2.3L3 -1.1z', '#4d4a55'], ['M-2.6 -3.4h.6v2h-.6zM2 -3.4h.6v2H2z', '#7a3c30'], ['M-2.2 -0.6h0.55v0.6h-0.55zM-0.3 -0.6h0.55v0.6h-0.55zM1.6 -0.6h0.55v0.6h-0.55zM-2.2 0.7h0.55v0.6h-0.55zM1.6 0.7h0.55v0.6h-0.55z', '#ffd66b'], ['M-0.45 .8h.9V2h-.9z', '#3d2a1c']],
    [['M-2.8 -1.8h5.6V2h-5.6z', '#8f4a3c'], ['M-3 -1.7h6v-.5h-6z', '#3e3c48'], ['M-2.4 -3.7h.7v1.6h-.7zM-.35 -3.7h.7v1.6h-.7zM1.7 -3.7h.7v1.6h-.7z', '#6d372d'], ['M-2.3 -1.2h0.55v0.6h-0.55zM-0.3 -1.2h0.55v0.6h-0.55zM1.7 -1.2h0.55v0.6h-0.55zM-2.3 0.1h0.55v0.6h-0.55zM1.7 0.1h0.55v0.6h-0.55z', '#ffd66b'], ['M-0.45 .8h.9V2h-.9z', '#1d2a22']],
    [['M-2.4 -2.2h4.8V2h-4.8z', '#b86b4c'], ['M-2.7 -2L0 -3.8L2.7 -2z', '#474455'], ['M-1.9 -1.6h0.55v0.6h-0.55zM-0.3 -1.6h0.55v0.6h-0.55zM1.3 -1.6h0.55v0.6h-0.55zM-1.9 -0.3h0.55v0.6h-0.55zM-0.3 -0.3h0.55v0.6h-0.55zM1.3 -0.3h0.55v0.6h-0.55zM-1.9 1h0.55v0.6h-0.55zM1.3 1h0.55v0.6h-0.55z', '#fff2a0'], ['M-0.45 .8h.9V2h-.9z', '#28405e']],
    [['M-2.5 -.6h5V2h-5z', '#e9dcc3'], ['M-2.9 -.4L-1.2 -2.5H1.2L2.9 -.4z', '#a8442f'], ['M-1.9 0h0.9v0.8h-0.9zM0.1 0h0.9v0.8h-0.9z', '#fff2a0'], ['M1.3 .5h1V2h-1z', '#5f8f5a']],
    [['M-2 -4.3h4V2h-4z', '#c3c8d2'], ['M-2 -4.3h.35V2H-2zM1.65 -4.3H2V2h-.35z', '#8d95a6'], ['M-1.4 -3.8h0.55v0.6h-0.55zM-0.3 -3.8h0.55v0.6h-0.55zM0.8 -3.8h0.55v0.6h-0.55zM-1.4 -2.7h0.55v0.6h-0.55zM-0.3 -2.7h0.55v0.6h-0.55zM0.8 -2.7h0.55v0.6h-0.55zM-1.4 -1.6h0.55v0.6h-0.55zM-0.3 -1.6h0.55v0.6h-0.55zM0.8 -1.6h0.55v0.6h-0.55zM-1.4 -0.5h0.55v0.6h-0.55zM-0.3 -0.5h0.55v0.6h-0.55zM0.8 -0.5h0.55v0.6h-0.55z', '#ffe58a'], ['M-0.45 .8h.9V2h-.9z', '#4b5262']],
    [['M-2.4 -3h4.8V2h-4.8z', '#5f7a94'], ['M-2 -2.6h1.05v0.9h-1.05zM-0.65 -2.6h1.05v0.9h-1.05zM0.7 -2.6h1.05v0.9h-1.05zM-2 -1.3h1.05v0.9h-1.05zM-0.65 -1.3h1.05v0.9h-1.05zM0.7 -1.3h1.05v0.9h-1.05zM-2 0h1.05v0.9h-1.05zM0.7 0h1.05v0.9h-1.05z', '#bfeaff'], ['M-.2 -4.4h.4V-3h-.4zM-.9 -4.2h1.8v.25H-.9z', '#c3c8d2'], ['M-0.45 .8h.9V2h-.9z', '#26344a']],
    [['M-2.4 -2.4h4.8V2h-4.8z', '#eef1f4'], ['M-2.8 -2.2L1.6 -3.9L2.8 -2.2z', '#1f3f7a'], ['M-1.5 -2.75L-1.2 -2.3H-1.35L-1.65 -2.7zM.2 -3.35L.6 -2.3H.45L0 -3.3z', '#6fa8ff'], ['M-1.9 -1.8h1.6v1h-1.6zM0.3 -1.8h1.6v1h-1.6zM-1.9 -0.3h1.6v1h-1.6z', '#ffe58a'], ['M.4 -.2h1.6V2H.4z', '#5fae5a']]
  ];
  // The one large building in the middle of each settlement, from the Romans on.
  const LANDMARKS = {
    7: [['M-3.3 -.8h6.6V2h-6.6z', '#e9dfca'], ['M-3.5 -.7L0 -3L3.5 -.7z', '#c8563a'], ['M-2.9 -.6h.5V2h-.5zM-1.8 -.6h.5V2h-.5zM-.75 -.6h.5V2h-.5zM.3 -.6h.5V2H.3zM1.35 -.6h.5V2h-.5zM2.4 -.6h.5V2h-.5z', '#ffffff'], ['M-3.4 1.7h6.8V2.2h-6.8z', '#bfb39a']],
    9: [['M-3.2 -1.4h6.4V2h-6.4z', '#8d919c'], ['M-3.4 -3.6h.5v.5h.4v-.5h.5v.5h.4v-.5h.4V2h-2.2zM1.2 -3.6h.4v.5h.4v-.5h.5v.5h.4v-.5h.5V2H1.2z', '#a3a8b4'], ['M-1.2 -1.9h.5v.5h.45v-.5h.5v.5h.45v-.5h.5v1h-2.4z', '#a3a8b4'], ['M-.7 2V.6Q0 -.3 .7 .6V2z', '#2a211b'], ['M2.1 -4.7h.15v1.2H2.1z', '#5a3b22'], ['M2.25 -4.7L3.4 -4.35L2.25 -4z', '#d2553f']],
    10: [['M-1 -.8h4V2h-4z', '#cfc4ad'], ['M-1.2 -.7L1 -2.4L3.2 -.7z', '#6b4038'], ['M-2.8 -2.6h1.9V2h-1.9z', '#ddd3bd'], ['M-3 -2.5L-1.85 -4.8L-.7 -2.5z', '#5c6478'], ['M-2.2 -1.8h.7v1h-.7zM.2 -.1h.5v1h-.5zM1.6 -.1h.5v1h-.5z', '#7fb6e8']],
    11: [['M-3.2 .9H3.2L2.3 2.2H-2.3z', '#7a4a2a'], ['M-.1 -4.4h.25V.9H-.1zM-2 -3h.2V.9H-2zM1.8 -3H2V.9h-.2z', '#5a3b22'], ['M-1.1 -4Q.5 -3 -1 -1.4H1.2Q2 -3 1.2 -4zM-2.9 -2.6Q-1.7 -1.6 -2.8 -.2H-1.3Q-.9 -1.6 -1.3 -2.6zM1.4 -2.6Q2.3 -1.6 1.4 -.2H2.9Q3.4 -1.6 2.9 -2.6z', '#f4efe2']],
    12: [['M-3.3 -1.4h5V2h-5z', '#8f4a3c'], ['M-3.4 -1.3L-2.4 -2.4V-1.3L-1.1 -2.4V-1.3L.2 -2.4V-1.3L1.7 -2.4V-1.3z', '#4d4a55'], ['M2 -4.7h.9L3.2 2H1.7z', '#7a3c30'], ['M-2.9 -0.8h0.55v0.6h-0.55zM-1.8 -0.8h0.55v0.6h-0.55zM-0.7 -0.8h0.55v0.6h-0.55zM0.4 -0.8h0.55v0.6h-0.55zM-2.9 0.5h0.55v0.6h-0.55zM-1.8 0.5h0.55v0.6h-0.55zM-0.7 0.5h0.55v0.6h-0.55zM0.4 0.5h0.55v0.6h-0.55z', '#ffd66b']],
    13: [['M-3.4 -.6h6.8V2h-6.8z', '#a4533f'], ['M-3.5 -.5Q0 -4.4 3.5 -.5z', '#8aa0b4'], ['M-2.4 -.5Q0 -3 2.4 -.5z', '#cfe6f5'], ['M-1.6 2V.7Q-.8 -.2 0 .7V2zM.4 2V.7Q1.2 -.2 2 .7V2z', '#241d22'], ['M-.6 -4.4a.6 .6 0 1 0 1.2 0a.6 .6 0 1 0 -1.2 0z', '#ffffff']],
    14: [['M-3 -1.8h6V2h-6z', '#7c4a3c'], ['M-2.6 -4.6h.8v3h-.8zM-1.2 -4.6h.8v3h-.8z', '#5f3329'], ['M-2.5 -1.2h1.4V1h-1.4zM-.7 -1.2H.7V1H-.7zM1.1 -1.2h1.4V1H1.1z', '#fff2a0'], ['M2.4 -4.6h.2v3h-.2zM1.6 -4.2h1.8v.2H1.6z', '#8a93a3']],
    15: [['M-3.4 .2h6.8V2h-6.8z', '#b9c0cc'], ['M-3.5 .4Q0 -2.8 3.5 .4z', '#7f8798'], ['M-2.2 2V.4H2.2V2z', '#353b4c'], ['M-3.2 -2.9H2.4L3 -3.6V-2.2L2.2 -2.3H-3.2z', '#d2553f'], ['M-2.2 -3.7h3v.3h-3zM-2.2 -2.1h3v.3h-3z', '#f0cf62']],
    16: [['M-3 2Q-2.2 -1 -2.5 -3.4H-.6Q-.9 -1 -.1 2z', '#d6dae2'], ['M.3 2Q1 -.4 .7 -2.6H2.5Q2.3 -.4 3 2z', '#c3c8d2'], ['M-2.5 -3.4H-.6L-.7 -2.8H-2.4zM.7 -2.6H2.5L2.4 -2.1H.8z', '#e8503a']],
    17: [['M-2.9 .3h5.8V2h-5.8z', '#5f7a94'], ['M-.15 -4.6h.3V.3h-.3z', '#c3c8d2'], ['M-2 -3.2Q-1.6 -1.2 .4 -1.4Q-1 -1.8 -2 -3.2z', '#ffffff'], ['M.6 -4.2Q1.5 -3.4 .6 -2.6M1.4 -4.8Q3 -3.4 1.4 -2', '#7ff0ff'], ['M-2.5 .8h5v.6h-5z', '#bfeaff']],
    18: [['M-.15 -2.6h.3V2h-.3z', '#ffffff'], ['M0 -2.7L-.3 -4.8L.35 -4.7zM0 -2.6L2.2 -1.6L1.9 -1.1zM0 -2.6L-2.2 -1.6L-1.9 -1.1z', '#ffffff'], ['M-.35 -2.65a.35 .35 0 1 0 .7 0a.35 .35 0 1 0 -.7 0z', '#c3c8d2'], ['M-3 2.1L-2.4 1h2L-.9 2.1zM.8 2.1L1.4 1h2L2.8 2.1z', '#1f3f7a']]
  };
  const HOME_NAMES = ['Cave', 'Tent', 'Hut', 'Stone house', 'Long hut', 'Round house', 'Large round house', 'Tiled house', 'Hall', 'Timber house', 'Brick house', 'Town house', 'Mill houses', 'Terraced houses', 'Flats with electric light', 'House with a garage', 'Tower block', 'Glass office block', 'House with solar roof'];
  const MARK_NAMES = { 7: 'Forum', 9: 'Castle', 10: 'Church', 11: 'Sailing ship', 12: 'Factory', 13: 'Station', 14: 'Power station', 15: 'Garage and plane', 16: 'Cooling towers', 17: 'Dish and mast', 18: 'Wind turbine' };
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
    // light from the upper left, and a shadow on the ground
    g.globalCompositeOperation = 'source-atop'; const h = g.createLinearGradient(-2, -4, 2, 2.4); h.addColorStop(0, 'rgba(255,255,255,.3)'); h.addColorStop(0.5, 'rgba(255,255,255,0)'); h.addColorStop(1, 'rgba(8,6,20,.34)'); g.fillStyle = h; g.fillRect(-4, -5, 8, 10);
    g.globalCompositeOperation = 'destination-over'; g.fillStyle = 'rgba(6,8,16,.34)'; g.beginPath(); g.ellipse(0.2, 2.05, key[0] === 'p' ? 1.35 : 3, key[0] === 'p' ? 0.34 : 0.55, 0, 0, 6.2832); g.fill();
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
  // Small pictures for the buttons, 24 by 24.
  const P = (d, c) => `<path d="${d}" fill="${c}"/>`, L = (d, c, k = 2) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${k}" stroke-linecap="round" stroke-linejoin="round"/>`, O = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
  const CLOUD = c => P('M7 14.5a4 4 0 0 1 .3-8 5.6 5.6 0 0 1 10.6 1.4 3.4 3.4 0 0 1-.5 6.6z', c), SUN = (x, y, r, c) => O(x, y, r, c) + L([0, 1, 2, 3, 4, 5, 6, 7].map(k => { const a = k * Math.PI / 4, q = r + 1.8, t = r + 3.8; return `M${(x + q * Math.cos(a)).toFixed(1)} ${(y + q * Math.sin(a)).toFixed(1)}L${(x + t * Math.cos(a)).toFixed(1)} ${(y + t * Math.sin(a)).toFixed(1)}`; }).join(''), c, 1.8), FLAKE = (x, y, r, c) => L([0, 1, 2].map(k => { const a = k * Math.PI / 3 + Math.PI / 2, u = r * Math.cos(a), v = r * Math.sin(a); return `M${(x - u).toFixed(1)} ${(y - v).toFixed(1)}L${(x + u).toFixed(1)} ${(y + v).toFixed(1)}`; }).join(''), c, 1.6);
  const GLYPH = {
    rain: CLOUD('#a9bbd9') + L('M8 17l-1 3.5M12.5 17l-1 3.5M17 17l-1 3.5', '#5fb4ff'), storm: CLOUD('#7d89a6') + P('M12.8 12L8.4 18h3l-1.2 5 5.2-7h-3.2l1.9-4z', '#ffd23a'), snow: CLOUD('#c6d2e8') + O(8, 18, 1.4, '#fff') + O(12.5, 20.5, 1.4, '#fff') + O(17, 18, 1.4, '#fff'),
    blizzard: L('M3 8h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3', '#b9d4f5') + O(6, 18, 1.4, '#fff') + O(10, 20.5, 1.4, '#fff') + O(20, 8, 1.4, '#fff'), clear: SUN(12, 12, 4.6, '#ffd23a'), heat: SUN(9, 9, 3.6, '#ff9d2e') + P('M15.5 6a2 2 0 0 1 4 0v8.6a4 4 0 1 1-4 0z', '#f1f4fb') + P('M16.7 10h1.6v5.6a2.3 2.3 0 1 1-1.6 0z', '#ff4a3d'), cold: FLAKE(12, 12, 8.5, '#9fd4ff') + O(12, 12, 1.8, '#fff'),
    drought: SUN(17, 6, 2.4, '#ffb52e') + P('M2 14h20v8H2z', '#a9743c') + L('M6 14l2 3-2 5M12 14l-1 4 3 4M18 14l-2 3 2 5', '#5a3716', 1.5), Mild: SUN(8, 8, 3.2, '#ffd23a') + P('M9 20a3.6 3.6 0 0 1 .3-7.2 5 5 0 0 1 9.4 1.2 3 3 0 0 1-.4 6z', '#d5dfef'), Rainforest: P('M12 22C4 18 3 9 5 3c6 1 13 5 13 12 0 3-2 6-6 7z', '#46a850') + L('M7 6c2 5 4 10 6 15', '#1f5a2c', 1.5), Savanna: P('M2 9q5-6 10-6t10 6q-5 2-10 2T2 9z', '#6f9a3a') + L('M12 10v11M12 14l-3.5-4M12 14l3.5-4', '#7a4f2a', 1.8) + P('M2 20h20v2H2z', '#d9a84a'), Drought: '', Tundra: P('M1 21L9 7l4 6 3-4 7 12z', '#6d7c97') + P('M9 7l3.2 4.8-2 1.6-1.6-1.4-2.4 1zM16 9l2.6 4.4-2-.4-2 .4-.9-1.2z', '#f4f8ff'), 'Ice age': P('M3 13L8 4l5 4 4-3 4 8z', '#e8f4ff') + P('M8 4l1 9H3zM17 5l-1 8h5z', '#a9d1f2') + P('M2 13h20l-3 7H6z', '#3f86c9'),
    fire: P('M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 3 4 1-2 2-5 1-9z', '#ff6a1a') + P('M12 12c.6 2 3 3 3 5.4a3 3 0 0 1-6 0c0-1.600 1.400-2.400 3-5.400z', '#ffd23a'), flood: P('M5 11l7-6 7 6v5H5z', '#c98a55') + L('M2 16q2.500-2.600 5 0t5 0 5 0 5 0M2 20.500q2.500-2.600 5 0t5 0 5 0 5 0', '#5fb4ff'), tornado: L('M4 4h16M6 8h12M8 12h8.500M10 16h5M12 20h2', '#cfd8ea', 2.4), quake: P('M2 12h20v9H2z', '#8a6a48') + L('M9 3l3 6-3 4 4 3-2 5', '#ff9d2e', 2.2), volcano: P('M2 21L8.500 9h7L22 21z', '#6b5a5e') + P('M8.500 9h7l1.600 3-2 2-2-2-2 3.500-2-3-1.900.5z', '#ff5a1f') + L('M10 6L8 2.500M12 6V2M14 6l2-3.500', '#ffb52e'), meteor: L('M21 3L12 12M21 9l-6 6M15 3L9 9', '#ff9d2e', 2.2) + O(8, 16, 5, '#8d7a72') + O(6.6, 15, 1.2, '#5d4d48') + O(9.6, 17.6, 1, '#5d4d48'), winter: O(12, 11, 6, '#6d5a3a') + CLOUD('#59607a').replace('M7', 'M7') + FLAKE(17, 19, 3, '#cfe6ff'), plague: O(12, 12, 5.5, '#9ccf3f') + L('M12 6.500V3M12 21v-3.500M6.500 12H3M21 12h-3.500M8 8L5.700 5.700M16 16l2.300 2.300M16 8l2.300-2.300M8 16l-2.300 2.300', '#9ccf3f') + O(10.500, 11, 1.2, '#4d7016') + O(14, 13.500, 1, '#4d7016'), locusts: P('M3 14q5-5 14-4l3 1.500-2 2.500q-8 2-15 0z', '#a8b83a') + L('M9 14l-3-6-2 9M14 14l2 4M18 10l2.500-4', '#6d7a1c', 1.6) + O(18, 11.500, 1, '#1a1d10'),
    'b-water': P('M12 2.500C15.500 8 18.500 11 18.500 15a6.500 6.500 0 0 1-13 0c0-4 3-7 6.500-12.500z', '#5fb4ff') + L('M9 15.500a3 3 0 0 0 2.500 3', '#d8efff', 1.6), 'b-lake': P('M2 13q3-6 10-6t10 6q-2 7-10 7T2 13z', '#c9b98a') + P('M4.500 13.300q2.500-4.300 7.500-4.300t7.500 4.300q-2 4.700-7.500 4.700t-7.500-4.700z', '#3f8fd6'), 'b-grass': L('M6 21q0-8-3-12M10 21q0-10-1-16M14 21q0-9 3-14M18 21q0-6 3-9', '#7cc653', 2.2), 'b-shrub': O(7.500, 14, 5, '#2f7a3e') + O(16.500, 14, 5, '#2f7a3e') + O(12, 9.500, 6, '#3f9650') + O(10.500, 8, 2.4, '#7cc65c'), 'b-clear': P('M8 4l-6 9 6 6h5l8-9z', '#f0a7b8') + P('M8 4l-6 9 6 6 6-10z', '#f7d3dc') + L('M11 21h10', '#a4afc8')
    , maw: O(12, 12, 9, '#7a1f5c') + [0, 1, 2, 3, 4, 5, 6].map(k => { const a = k * 0.8976; return O((12 + 7.5 * Math.cos(a)).toFixed(1), (12 + 7.5 * Math.sin(a)).toFixed(1), 3.6, '#ff6fb1'); }).join('') + O(12, 12, 5.600, '#2a0a1e') + P('M7 10l2 3 1.700-3.500L12 13l1.500-3.500L15.200 13 17 10l-.5 5-1.500-1.500L13 16.500l-1-2-1.500 2-1.500-3L7.500 15z', '#fff3e0'),
    'b-tree': P('M10.500 14h3v8h-3z', '#7a5230') + O(12, 9, 6.500, '#2f7a3c') + O(9, 11, 4, '#3f9148') + O(14, 7, 3, '#64b45a'),
    'b-forest': P('M6 16h2v5H6zM16 16h2v5h-2z', '#7a5230') + P('M7 2l5 8H9.500l4 7H.500l4-7H2z', '#2c7340') + P('M17 4l5 7h-2.300l3.300 6H11l3.300-6H12z', '#46985a'),
    'b-meadow': P('M2 17q10-6 20 0v5H2z', '#5da544') + L('M6 17V9M12 15V7M18 17v-7', '#8fd06a') + O(6, 8, 2, '#ffd23a') + O(12, 6, 2, '#ff8fb0') + O(18, 9, 2, '#f4f6ff'),
    'b-shrubland': P('M1 18h22v4H1z', '#a18a4d') + O(6, 15, 4, '#3f8a48') + O(12, 14, 3.500, '#2c7340') + O(17.500, 15, 4, '#569a50'),
    'b-desert': P('M1 17q6-5 11-1t11-2v8H1z', '#e0bd72') + L('M12 18V6M12 13H8.500V9.500M12 11h3.500V7.500', '#4d9a55', 2.800),
    'b-wetland': P('M1 15h22v7H1z', '#2f7d8f') + L('M6 19V8M10 19V5M15 19V9M19 19V6', '#7fbf5a') + L('M10 5v3M19 6v3', '#8a5a30', 3.400),
    'b-rocky': P('M1 21l6-12 4 5 4-9 8 16z', '#8d8b92') + P('M7 9l4 5-3 3-4-2zM15 5l3.500 7-4 1z', '#bdbbc2'), 'b-snowy': P('M1 21L12 3l11 18z', '#7d879c') + P('M12 3l5 8.200-2.500 1.300L12 10l-2.500 2.500L7 11.200z', '#ffffff'),
    'b-beach': P('M1 13q11-5 22 0v9H1z', '#ecd596') + P('M1 13q11-5 22 0v-3Q12 5 1 10z', '#4aa3dc') + L('M2 14q10-4 20 0', '#ffffff', 1.600)
  };
  GLYPH.Drought = GLYPH.drought;
  const glyph = k => GLYPH[k] ? `<svg class="gl" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">${GLYPH[k]}</svg>` : '';
  window.EcoArt = { glyph, COAT, LANDMARKS, HOME_NAMES, MARK_NAMES, MONSTER, PEOPLE, HOMES, RUINS, stamp, svg };
})();
