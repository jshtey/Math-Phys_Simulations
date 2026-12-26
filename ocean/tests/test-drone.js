module.exports = ({ ok, yes, test, need }) => { const SwimDrone = need('swim-drone.js');
  test('12 the swimming drone', () => {
    const run = (d, s) => { for (let i = 0; i < s * 60; i++) d.step(1 / 60); return d; }, deep = () => new SwimDrone({ at: [0, -500, 0], floor: () => -4000 }).setSwim(true);
    let d = deep(); d.stick.move = 1; run(d, 20); ok('flat out: thrust equals drag', d.v[0], (-4.03 + Math.sqrt(4.03 ** 2 + 4 * 18.18 * 113.137)) / (2 * 18.18), 1e-3, ' m/s'); yes('which is over the 1.8 m/s its authors run it at', d.v[0] > 1.825, d.v[0].toFixed(2) + ' m/s');
    d = deep(); run(d, 60); ok('power off: 2 N of lift against drag', d.v[2], (-5.18 + Math.sqrt(5.18 ** 2 + 4 * 36.99 * 2)) / (2 * 36.99), 1e-3, ' m/s');
    d = new SwimDrone({ at: [0, -2, 0], floor: () => -50 }).setSwim(true); run(d, 120); ok('floats with this share under water (weight / lift)', d.wet, 112.8 / 114.8, 5e-3); 
    d = deep(); d.stick.move = 1; d.v = [0, 0, 0]; d.step(1 / 600); ok('first push: force / (mass + water carried along)', d.v[0] * 600, 113.137 / (112.8 / 9.80665 + 5.5), .02, ' m/s²');
    ok('pressure 4,000 m down', SwimDrone.pressure(4000), 397.8, .01, ' atm'); d = new SwimDrone({ at: [0, 1, 0], floor: (x, z) => -20 - .5 * x }); d.pitch = -1.2; d.ask = 80; run(d, 20); yes('camera: goes through the surface and stops at the bottom', d.where.xyz[1] < -19 && d.clearance() >= .24, d.clearance().toFixed(2) + ' m above it');
    d = new SwimDrone({ at: [0, -10, 0], floor: () => -99 }); d.ask = -5; run(d, 3); yes('a dial below zero goes backward', d.where.xyz[2] > 10, 'moved ' + d.where.xyz[2].toFixed(1) + ' m back'); }); };
