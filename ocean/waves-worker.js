/* Runs SeaWaves away from the page's own thread and hands back half-float pictures of the surface. */
importScripts('sea-waves.js', 'wave-pixels.js');
let sea = null, pix = null;
onmessage = e => { const m = e.data; if (m.make) { sea = new SeaWaves(m.make); pix = new WavePixels(sea); } if (m.set) sea.set(m.set); if (m.depth) sea.depth = m.depth; if (m.dt >= 0) { if (m.back) pix.give(m.back); sea.step(m.dt); const f = pix.take(); postMessage({ frame: f, near: pix.patch(m.at), height: sea.waveHeight, short: sea.shortSlopes }, f.map(a => a.buffer)); } };
