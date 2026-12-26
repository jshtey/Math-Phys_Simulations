/* Does the slow sums away from the page: droplets, the cloud's shape, the sky and the color scale. Each question carries only what changed. */
importScripts("light-engine.js", "cloud-light.js", "cloud-data.js");
const E = LightEngine, C = CloudLight, D = CloudData; let air = null, airKey = "", bytes = null;
const unpack = async () => { if (bytes) return bytes; const z = Uint8Array.from(atob(D.z), c => c.charCodeAt(0)); return bytes = new Uint8Array(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer()); };
const makeAir = q => { const k = JSON.stringify(q), fresh = k !== airKey; if (fresh) { air = E.makeAtmosphere(q); airKey = k; } return fresh; };
onmessage = async ({ data: q }) => {
  const out = { id: q.id, kind: q.kind }, send = [];
  try {
    if (q.kind === "drops") { const d = C.droplets({ re: q.re }); out.drops = { re: d.re, f: d.f, g: d.g[7], qext: d.qext, phase: d.phase, peakless: d.broad, cumFull: d.cumFull, turns: C.turnTable(d) }; send.push(out.drops.turns.buffer); }
    if (q.kind === "field") { const f = q.cloud === "grown" ? C.buildCloud(D, await unpack(), q.time, q.base) : q.cloud === "round" ? C.roundCloud(q.base) : C.sheet(q.base, 400, 3e-4); f.blocks = C.blocks(f); out.field = f; send.push(f.water.buffer, f.blocks.data.buffer); }
    if (q.kind === "light") { const fresh = makeAir(q.air), d = C.droplets({ re: q.re }), l = C.lighting(air, d, q.sun, q.where); out.light = l; out.sunEl = q.sun; l.albedo = air.P.albedo; if (fresh || q.first) l.phase = E.toLayers(air.spread); send.push(l.near.buffer, l.peak.buffer, l.sky.buffer); }
    if (q.kind === "scale") { makeAir(q.air); C.colorScale(air, C.droplets({ re: q.re }), q.heights, q.h, { onRow: (row, k) => postMessage({ id: q.id, kind: "row", row, k }) }); }
    postMessage(out, send);
  } catch (e) { postMessage({ id: q.id, kind: q.kind, error: e.message }); }
};
