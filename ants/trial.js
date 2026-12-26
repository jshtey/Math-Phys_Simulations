// A young queen's colony lives for a while on its own, so that nature can choose. Same food and weather for every sister.
importScripts('soil.js', 'trails.js', 'ants.js');
onmessage = e => { const { genes, seed, days, stage } = e.data, w = new AntWorld({ seed, cap: 500 }), c = w.colony({ genes, workers: 20, brood: 16, stage }); w.drop(c.hx + 14, 20, 700); let next = 0; while (w.day < days) { w.step(); if (w.day > next) { next += 4; postMessage({ part: w.day / days }); } } const t = w.tally(c); postMessage({ done: true, ants: t.ants, brood: t.brood, food: t.food, queens: t.queens }); };
