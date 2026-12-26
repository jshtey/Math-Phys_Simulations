/* Makes reference.json with the slow Monte Carlo sky. About a minute on 4 cores: node tests/make-reference.js */
"use strict";
const { fork } = require("child_process"), fs = require("fs"), path = require("path"), E = require("../light-engine.js"), mc = require("./monte-carlo.js"), D = E.RAD;
const SETS = [{ haze: 0 }, { haze: .1 }, { haze: .5 }, { haze: 1 }, { planet: "mars" }];
if (process.send) process.on("message", ({ air, sun }) => {
  const A = E.makeAtmosphere(air), rows = [], s = [Math.cos(sun * D), Math.sin(sun * D), 0];
  for (const [up, az] of [[90, 0], [30, 90], [5, 180], [5, 30], [Math.max(sun, 1), 4]]) for (const node of [3, 7, 12]) { const dir = [Math.cos(up * D) * Math.cos(az * D), Math.sin(up * D), Math.cos(up * D) * Math.sin(az * D)], m = mc(E, A, { dir, sun: s, node, paths: 9000, bounces: 80, seed: 7 + node }); rows.push({ air, sun, up, az, node, all: m.all, once: m.once, error: m.error }); }
  process.send(rows, () => process.exit());
}); else {
  const jobs = SETS.flatMap(air => [60, 20, 3, -4].map(sun => ({ air, sun }))), rows = [], next = () => { const j = jobs.shift(); if (!j) return; const c = fork(__filename); c.send(j); c.on("message", r => rows.push(...r)); c.on("exit", () => { next(); if (rows.length === SETS.length * 4 * 15) fs.writeFileSync(path.join(__dirname, "reference.json"), "[\n" + rows.sort((a, b) => JSON.stringify(a.air) < JSON.stringify(b.air) ? -1 : 1).map(r => JSON.stringify(r)).join(",\n") + "\n]\n"); }); };
  for (let i = 0; i < Math.min(4, require("os").cpus().length); i++) next();
}
