/* Entries 1, 9 and 10 of the Solver map, taken from their live files without changing them. */
'use strict';
const fs = require('fs'), path = require('path'), up = path.join(__dirname, '..', '..');
exports.ODE = require(path.join(up, 'ode', 'ode-solver.js'));
const n9 = fs.readFileSync(path.join(up, 'n_pendulum.html'), 'utf8'), a = n9.indexOf('class Chain {'), b = n9.indexOf('\n}\n', a) + 2;
exports.Chain = new Function(n9.slice(a, b) + '\nreturn Chain;')();
const t = fs.readFileSync(path.join(up, 'Triple-pendulum.html'), 'utf8'), c = t.indexOf('function cumulativeMasses'), d = t.indexOf('function joints(');
exports.triple = new Function('let state = null;\n' + t.slice(c, d) + '\nreturn { derivatives, integrateRK4, set: s => { state = s; }, get: () => state };')();
