/* Does the slow sums away from the page, so dragging stays smooth. */
importScripts("light-engine.js");
const E = LightEngine; const plain = a => { const o = new Float32Array(E.SPREAD * a.phase.length); for (let s = 0; s < E.SPREAD; s++) o.set(a.phase, s * a.phase.length); return o; };   // single scattering only
let airKey = "", air = null, dropKey = "";
onmessage = ({ data: q }) => {
  const key = JSON.stringify(q.air), fresh = key !== airKey; if (fresh) { air = E.makeAtmosphere(q.air); airKey = key; }
  const m = E.skyMap(air, q.sun), out = { id: q.id, map: m }, send = [m.data.buffer];
  if (fresh) { out.phase = E.toLayers(air.spread || plain(air)); send.push(out.phase.buffer); }
  if (q.drop && q.drop !== dropKey) { out.rain = E.toLayers(E.rainTable(q.drop)); dropKey = q.drop; send.push(out.rain.buffer); }
  postMessage(out, send);
};
