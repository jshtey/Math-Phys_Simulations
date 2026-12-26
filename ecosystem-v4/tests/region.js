// The region: same laws, one step, and looking at it does not change it.
const { M, Region, check, end, region, e } = require('./kit.js'), seed = +process.argv[2] || 2;
for (const cause of ['stretch', 'collide']) { const a = region(seed, cause).age(30), b = region(seed, cause); for (let k = 0; k < 6; k++) { b.age(5); b.land(); } let d = 0; for (let i = 0; i < a.m.z.length; i++) d = Math.max(d, Math.abs(a.m.z[i] - b.m.z[i])); check(cause + ' ' + seed + ': stopping to look does not change the land', d === 0, 'worst ' + d + ' m after 300,000 years');
  const g = a.m.budget(); check(cause + ' ' + seed + ': rock adds up', Math.abs(g.gap) < 1e-6 && Math.abs(g.debris) < 1e-3, e(g.gap)); }
const n = 250, w = Region.N - 2; check('25 km of land on 100 m cells', w === n && Region.CELL === 100); end();
