/* A helper of worker.js: measures which way genes go (evolve.js) for some places, so that several cores share the work. */
'use strict';
importScripts('eco/world-land.js', 'herds.js', 'evolve.js');
const H = Herds(Eco); onmessage = ({ data: m }) => postMessage({ id: m.id, part: m.part, answers: m.jobs.map(j => Evolve.slopes(H, j)) }); postMessage({ ready: true });
