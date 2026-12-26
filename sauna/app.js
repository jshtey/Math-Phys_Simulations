/* app.js: the page. It wires the buttons, flies the drone and asks the worker for the sauna. No physics in here. */
{
const $ = i => document.getElementById(i), T3 = THREE, { min, max, abs, hypot, PI, floor, round } = Math;
const fix = (v, n = 1) => (v === undefined || v === null || !isFinite(v) ? '--' : v.toFixed(n));
const amount = x => !(x > 0) ? 'none yet' : x > 1e-6 ? (x * 1e6).toPrecision(3) + ' parts per million' : x > 1e-9 ? (x * 1e9).toPrecision(3) + ' parts per billion' : (x * 1e12).toPrecision(3) + ' parts per trillion';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PLACES = { wooden: 'Wooden cabin', barrel: 'Barrel', outdoor: 'Outdoor, in the woods', basement: 'Basement', lake: 'On a frozen lake', ima: 'The IMA, UW', pool: 'Seattle public pool' };
const ACTS = { sit: 'Sit still', talk: 'Talk with a friend', mobility: 'Mobility: shoulders, hips', dynamic: 'Dynamic: leg swings, lunges', static: 'Static: hamstrings, pigeon', balance: 'Balance, eyes shut', plank: 'Front plank', sideplank: 'Side plank', wallsit: 'Wall sit' };
const DIETS = { usual: 'Usual food', beans: 'Beans and lentils', brassica: 'Cabbage, eggs, garlic', meat: 'Meat heavy', fibrefree: 'Liquid, no fiber' };
const store = { get: k => { try { return localStorage.getItem('sauna-' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('sauna-' + k, v); } catch {} } };

const view = new View.Scene($('c'));
let state = null, built = false, home = null, mode = 'seat', zoom = 1, tool = null, ring = .5, lastFart = null, place = store.get('place') || 'wooden', paused = false;
const say = t => { const s = $('say'); s.textContent = t || ''; clearTimeout(say.t); if (t) say.t = setTimeout(() => s.textContent = '', 6000); };

/* ---- the drone: the same one every sim here uses ---- */
const drone = new DroneEngine({ at: [1.2, 1.15, 1.0], size: 1.7, world: { ground: () => 0, gravity: 0, air: 0 } });
drone.dial = .12;
let locked = false;
const hint = () => { $('hint').innerHTML = mode === 'seat'
  ? (locked ? 'You are on the bench. Move the mouse to look around; <b>T</b> or <b>Esc</b> gives the mouse back. Scroll zooms. <b>Fly around</b> lifts you off the bench.'
            : 'You are sitting in the sauna. <b>Click the room</b>, then look around with the mouse (or drag). Scroll zooms. <b>Fly around</b> lifts you off the bench.')
  : (locked ? 'Flying. Mouse looks around, <b>left click</b> down, <b>right click</b> up, <b>T</b> or <b>Esc</b> frees the mouse. Scroll faster or slower, wheel or <b>F</b> stops.'
            : 'Flying. <b>Click the room</b> to look with the mouse. Scroll forward to speed up, back to slow and reverse, wheel or <b>F</b> stops, <b>Space</b> up, <b>Q</b> down, Shift+scroll zooms.'); };
const hand = drone.controls($('c'), { fov: () => view.cam.fov, then: say, mouse: m => { locked = m === 'locked'; hint(); } });
hint();

/* ---- the worker ---- */
let worker = null;
function start(which) {
  place = which; store.set('place', which); built = false; $('wait').style.display = 'grid';
  $('waitP').textContent = 'Building ' + (PLACES[which] || which) + ': the room, its air and the people in it\u2026';
  if (worker) worker.terminate();
  worker = new Worker('worker.js');
  worker.onmessage = e => got(e.data);
  worker.onerror = e => { $('waitP').textContent = 'The engine could not start: ' + (e.message || 'the worker failed'); };
  worker.postMessage({ cmd: 'init', place: which, start: 'ready' });
  worker.postMessage({ cmd: 'speed', v: +$('speedS').value });
}
function got(m) {
  if (m.kind === 'said') { if (m.bad) { $('waitP').textContent = m.text; console.error(m.text); } return say(m.text); }
  if (m.kind === 'fart') { lastFart = m; openSmell(); return; }
  if (m.kind === 'state') {
    const first = !!m.place; state = m;
    if (first) { view.build(m); built = true; $('wait').style.display = 'none'; fitPlace(m); }
    if (built) { readout(m); if ($('tabD').open) tables(m); if ($('smellD').open) smellBody(m); }
  }
}
function fitPlace(m) {
  const S = m.place.size, seat = m.seats[0] || { x: S[0] / 2, y: S[1] / 2, z: .45 };
  const mid = [S[0] / 2, S[2] * .62, S[1] / 2], back = max(S[0], S[1]) * 1.25 + 2.2;
  drone.where = new DroneEngine.Place(mid[0] - back * .62, mid[1] + back * .34, mid[2] - back * .78);
  drone.face([back * .62, -back * .34, back * .78]); drone.velocity = [0, 0, 0]; drone.dial = 0; drone.trip = null;
  home = drone.save();                                                   // where Step out takes you: outside, looking in
  sit(S, m.heater);                                                      // but you begin on the bench, in your own eyes
  const want = round(m.target || m.place.target || 85);
  $('tgtS').innerHTML = [60, 65, 70, 75, 80, 85, 90, 95].concat(want).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b)
    .map(v => `<option value="${v}"${v === want ? ' selected' : ''}>${v}\u00b0 aim</option>`).join('');
  $('pourB').disabled = !m.place.pour; $('iceB').disabled = !m.ice;
  if (!m.place.pour) $('pourB').title = 'This sauna does not allow water on the heater';
  say(m.place.about);
}

/* ---- where you are: on the bench in your own eyes, or flying ---- */
function sit(S, heater) {
  mode = 'seat'; zoom = 1; drone.dial = 0; drone.velocity = [0, 0, 0]; drone.trip = null; drone.pitch = -.06;
  const you = state && state.people.find(p => p.you), h = heater || (state && state.heater);
  const from = you ? you.pos : [S ? S[0] / 2 : 1, S ? S[1] / 2 : 1];
  if (h) drone.yaw = Math.atan2((h.x + h.w / 2) - from[0], -((h.y + h.d / 2) - from[1]));
  eye(); cutaway(false);                                                 // sitting inside, the room has all its walls
  $('modeB').textContent = 'Fly around'; $('modeB').classList.remove('on'); hint();
}
function fly(from) {
  mode = 'drone'; zoom = 1;
  if (from === 'out' && home) drone.load(home);
  else { const w = drone.where.xyz; drone.where = new DroneEngine.Place(w[0], w[1], w[2]); }
  drone.dial = 0; drone.velocity = [0, 0, 0]; drone.trip = null; cutaway(true);
  $('modeB').textContent = 'Sit back down'; $('modeB').classList.add('on'); hint();
}
/* your head, from the person the engine is solving: it rises when you stand up to stretch */
function eye() {
  const you = state && state.people.find(p => p.you); if (!you) return;
  const h = you.h || 1.75, z = you.stand ? h * .93 : (you.seat ? you.seat.z : .45) + h * .52;
  drone.where = new DroneEngine.Place(you.pos[0], z, you.pos[1]);
}

/* ---- the readings along the top ---- */
function readout(s) {
  const you = s.people.find(p => p.you) || s.people[0], d = s.sum;
  const cell = (name, val, note) => `<div><span>${esc(name)}</span><b>${val}</b>${note ? `<span>${esc(note)}</span>` : ''}</div>`;
  $('read').innerHTML = [
    cell('Head height', fix(d.head.T, 0) + '\u00b0', fix(d.head.rh * 100, 0) + '% humid'),
    cell('At your feet', fix(d.foot.T, 0) + '\u00b0', fix(d.gradient, 0) + ' \u00b0C per m'),
    cell('Stones', fix(d.rock, 0) + '\u00b0', s.sum.power ? 'heater on' : 'heater off'),
    cell('Your core', fix(you.core, 2) + '\u00b0', 'skin ' + fix(you.skin[1], 1) + '\u00b0'),
    cell('Sweating', fix(you.rate, 2) + ' kg/h', you.began == null ? 'not yet' : 'began ' + fix(you.began / 60, 0) + ' min in'),
    cell('Lost', fix(you.sweat * 1000, 0) + ' g', fix(you.evap * 1000, 0) + ' g dried off'),
    cell('Smell', fix(s.smell.percent, 0) + '%', 'would notice'),
    cell('Time', fix(s.t / 60, 0) + ' min', fix(s.real, 0) + '\u00d7 real')
  ].join('');
}

/* ---- buttons ---- */
const sel = (el, obj, cur) => { el.innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${esc(k)}"${k === cur ? ' selected' : ''}>${esc(v)}</option>`).join(''); };
sel($('place'), PLACES, place); sel($('actS'), ACTS, 'sit'); sel($('dietS'), DIETS, 'usual');
$('place').onchange = e => start(e.target.value);
$('speedS').onchange = e => worker.postMessage({ cmd: 'speed', v: +e.target.value });
$('playB').onclick = e => { paused = !paused; worker.postMessage({ cmd: 'run', v: !paused }); e.target.textContent = paused ? 'Run' : 'Pause'; e.target.classList.toggle('on', !paused); };
$('actS').onchange = e => { worker.postMessage({ cmd: 'act', v: e.target.value }); $('sitB').classList.toggle('on', e.target.value === 'sit'); say('You are ' + (ACTS[e.target.value] || '').toLowerCase() + '.'); };
$('sitB').onclick = () => { $('actS').value = 'sit'; $('actS').onchange({ target: $('actS') }); };
$('hatB').onclick = e => { const on = !e.target.classList.contains('on'); e.target.classList.toggle('on', on); worker.postMessage({ cmd: 'hat', v: on }); say(on ? 'Felt hat on. It keeps heat off your scalp, and stops it sweating.' : 'Hat off.'); };
$('doorB').onclick = e => { const open = !e.target.classList.contains('on'); e.target.classList.toggle('on', open); e.target.textContent = open ? 'Shut the door' : 'Open door'; worker.postMessage({ cmd: 'door', v: open ? 1 : 0 }); if (open) say('The door is open. Watch the cold pour in along the floor.'); };
$('pourB').onclick = () => worker.postMessage({ cmd: 'pour', v: .2 });
$('heatB').onclick = e => { const on = !e.target.classList.contains('on'); e.target.classList.toggle('on', on); e.target.textContent = on ? 'Heater on' : 'Heater off'; worker.postMessage({ cmd: 'heater', v: on }); };
$('tgtS').onchange = e => { worker.postMessage({ cmd: 'target', v: +e.target.value }); say('The heater now aims at ' + e.target.value + ' \u00b0C, measured at 1.6 m in the middle of the room.'); };
$('addB').onclick = () => { worker.postMessage({ cmd: 'add' }); say('Someone else comes in.'); };
$('dietS').onchange = e => worker.postMessage({ cmd: 'gut', v: { diet: e.target.value } });
$('fartB').onclick = () => worker.postMessage({ cmd: 'fart' });
$('iceB').onclick = () => { const you = state && state.people.find(p => p.you); if (you && you.where === 'ice') { worker.postMessage({ cmd: 'back' }); say('Back into the heat.'); $('iceB').classList.remove('on'); }
  else { worker.postMessage({ cmd: 'ice' }); say('Into the cold water. Skin first, then slowly the core.'); $('iceB').classList.add('on'); } };
function cutaway(on) { view.cut = on; $('viewB').classList.toggle('on', on); $('viewB').textContent = on ? 'Cutaway' : 'Walls on'; }
cutaway(true);
$('viewB').onclick = () => cutaway(!view.cut);
$('airB').onclick = e => { view.showAir = !view.showAir; e.target.classList.toggle('on', view.showAir);
  say(view.showAir ? (view.inside ? 'The heat map is on. From inside the room it would be right against your face, so fly out through a wall to see it; the steam and the fart show either way.' : 'A slice of the air through where you are, and one across the room at 1.1 m. Red is hot, blue is cold, white is steam, green is the fart.') : 'Heat map off.'); };
$('modeB').onclick = () => { if (mode === 'seat') { fly(); say('Off the bench. Scroll forward to fly, back to slow down and reverse; the wheel or F stops you. Space goes up, Q down.'); }
  else { sit(state && state.size, state && state.heater); say('Back on the bench, in your own eyes.'); } };
$('outB').onclick = () => { fly('out'); say('Outside, looking in. The walls nearest you are cut away.'); };
$('seatB').onclick = e => { tool = tool === 'seat' ? null : 'seat'; e.target.classList.toggle('on', tool === 'seat');
  if (tool) { hand.free && hand.free(); say('The circle shows where you would sit: look at a bench, scroll to set how wide the circle is, then click to take the nearest seat in it.'); } else say(''); };
$('tabB').onclick = () => { tables(state); $('tabD').showModal(); };
$('smellB').onclick = () => openSmell();
$('aboutB').onclick = () => { about(); $('aboutD').showModal(); };
document.querySelectorAll('[data-shut]').forEach(b => b.onclick = () => b.closest('dialog').close());

/* scroll sets the circle's radius while a tool is on; otherwise it flies the drone */
addEventListener('wheel', e => { if (document.querySelector('dialog[open]')) return;
  if (tool && !e.shiftKey) { e.preventDefault(); ring = min(2.5, max(.18, ring * (e.deltaY > 0 ? 1.12 : .89))); return; }
  if (mode === 'seat') { e.preventDefault(); zoom = min(3.2, max(.75, zoom * (e.deltaY > 0 ? .9 : 1.11))); } }, { passive: false, capture: true });
$('c').addEventListener('click', () => { if (tool !== 'seat' || !state) return; const p = aim(); if (!p) return;
  let best = null, d = 1e9; state.seats.forEach(s => { const q = hypot(s.x - p.x, s.y - p.z); if (q < d && q < ring) { d = q; best = s; } });
  if (best) { worker.postMessage({ cmd: 'seat', v: best }); tool = null; $('seatB').classList.remove('on'); say('You move along the bench.'); }
  else say('No bench inside the circle: make it wider or aim at a bench.'); });
function aim() { if (!state) return null; const e = drone.view(), o = drone.where.xyz, f = e.fwd; if (abs(f[1]) < 1e-3) return null;
  const t = (.45 - o[1]) / f[1]; if (t < 0 || t > 12) { const t2 = (0 - o[1]) / f[1]; if (t2 < 0) return null; return { x: o[0] + f[0] * t2, z: o[2] + f[2] * t2, y: 0 }; }
  return { x: o[0] + f[0] * t, z: o[2] + f[2] * t, y: .45 }; }

/* ---- tables ---- */
function tables(s) {
  if (!s) return; const you = s.people.find(p => p.you) || s.people[0];
  const row = (a, b, c, d) => `<tr><td class="name">${a}</td><td>${b}</td><td>${c}</td>${d !== undefined ? `<td>${d}</td>` : ''}</tr>`;
  let html = `<h3>The room now</h3><table><tbody>
    ${row('Air at head height (1.5 m)', fix(s.sum.head.T, 1) + ' &deg;C', fix(s.sum.head.rh * 100, 0) + '% humidity')}
    ${row('Air at your feet (0.15 m)', fix(s.sum.foot.T, 1) + ' &deg;C', fix(s.sum.foot.rh * 100, 0) + '%')}
    ${row('Just under the ceiling', fix(s.sum.top.T, 1) + ' &deg;C', fix(s.sum.top.rh * 100, 0) + '%')}
    ${row('Head to foot', fix(s.sum.gradient, 1) + ' &deg;C/m', 'CFD of electric saunas: 28 to 29')}
    ${row('Mean of the whole room', fix(s.sum.mean, 1) + ' &deg;C', fix(s.sum.rh * 100, 0) + '%')}
    ${row('Stones', fix(s.rock, 0) + ' &deg;C', s.sum.power ? fix(s.sum.power / 1000, 1) + ' kW on' : 'heater off')}
    ${row('Water still on the stones', fix(s.water * 1000, 0) + ' ml', '')}
    ${row('Electricity used', fix(s.sum.kWh, 2) + ' kWh', fix(s.t / 60, 0) + ' minutes in')}
    ${row('Fog in the air', fix(s.sum.fog * 1000, 1) + ' g', 'the white you can see')}
    ${row('Door', s.door > .02 ? fix(s.door * 100, 0) + '% open' : 'shut', '')}</tbody></table>`;
  html += `<h3>Everyone in the room</h3><div class="scroll"><table><thead><tr><th class="name">Who</th><th>Doing</th><th>In for</th><th>Core</th><th>Skin</th><th>Sweat</th><th>Lost</th><th>Wet</th></tr></thead><tbody>` +
    s.people.map(p => `<tr><td class="name">${p.you ? '<b>You</b>' : (p.sex === 'f' ? 'She' : 'He') + (p.hat ? ', in a hat' : '')}</td><td>${esc((ACTS[p.act] || p.act).toLowerCase())}${p.where === 'ice' ? ', in the ice bath' : ''}</td>` +
      `<td>${fix(p.in / 60, 0)} min</td><td>${fix(p.core, 2)}</td><td>${fix(p.skin[1], 1)}</td><td>${fix(p.rate, 2)} kg/h</td><td>${fix(p.sweat * 1000, 0)} g</td>` +
      `<td><div class="bar"><i style="width:${(min(1, p.wet) * 100).toFixed(0)}%"></i></div></td></tr>`).join('') + '</tbody></table></div>';
  const f = you.flow || {};
  html += `<h3>Heat on your skin, watts for each square meter</h3><table><tbody>
    ${row('From the air touching you', fix(f.conv, 0) + ' W/m&sup2;', 'convection')}
    ${row('From the walls and stones', fix(f.rad, 0) + ' W/m&sup2;', 'radiation')}
    ${row('From steam landing on you', fix(f.dew, 0) + ' W/m&sup2;', 'only when the air is wetter than your skin')}
    ${row('Carried off by sweat drying', '&minus;' + fix(f.evap, 0) + ' W/m&sup2;', 'the only way out, once the air is hotter than you')}
    ${row('Made inside you', fix(f.made, 0) + ' W/m&sup2;', (ACTS[you.act] || '').toLowerCase())}
    ${row('Lost by breathing', '&minus;' + fix(f.breath, 0) + ' W/m&sup2;', '')}
    ${row('Blood to the skin', fix(f.blood, 0) + ' L/h/m&sup2;', 'at rest about 6, wide open 90')}</tbody></table>
    <p class="note">Measured in saunas at 80 to 100 &deg;C: 300 to 600 W/m&sup2; onto the skin, sweat 0.6 to 1 kg/h, skin 40 to 41 &deg;C, and a core rise near 0.9 &deg;C in half an hour.</p>`;
  $('tabBody').innerHTML = html;
}

/* ---- the smell ---- */
function openSmell() { smellBody(state); $('smellD').showModal(); }
function smellBody(s) {
  if (!s) return;
  const f = lastFart, sm = s.smell;
  let html = '';
  if (!f) html += `<p>Nothing let go yet. Press <b>Let one go</b> and this fills in: what was in it, where it went, and how many people out of a hundred would notice it where you are sitting.</p>`;
  else { const g = f.umol;
    html += `<h3>The one you let go</h3><table><tbody>
      <tr><td class="name">Volume</td><td>${fix(f.vol, 0)} ml</td><td class="name">at body heat</td></tr>
      <tr><td class="name">Hydrogen</td><td>${fix(f.gases.h2 * 100, 1)}%</td><td class="name">of the gas</td></tr>
      <tr><td class="name">Methane</td><td>${fix(f.gases.ch4 * 100, 1)}%</td><td class="name">${f.gases.ch4 > 0 ? 'you are one of the people who make it' : 'you do not make it'}</td></tr>
      <tr><td class="name">Carbon dioxide</td><td>${fix(f.gases.co2 * 100, 1)}%</td><td class="name">the rest is nitrogen</td></tr>
      <tr><td class="name">Hydrogen sulfide</td><td>${fix(g.h2s, 2)} &micro;mol/l</td><td class="name">rotten egg; the group mean was 1.06</td></tr>
      <tr><td class="name">Methanethiol</td><td>${fix(g.ch4s, 3)} &micro;mol/l</td><td class="name">rotten cabbage; 0.21</td></tr>
      <tr><td class="name">Dimethyl sulfide</td><td>${fix(g.dms, 3)} &micro;mol/l</td><td class="name">sweet, canned corn; 0.08</td></tr></tbody></table>`; }
  html += `<h3>Where it is now</h3><p class="note">These climb over the next few seconds as the gas drifts to where you are sitting; leave this open and watch.</p><table><tbody>
    <tr><td class="name">At your nose, as a share of the air</td><td>${amount(sm.share)}</td></tr>
    <tr><td class="name">Against the usual person's threshold</td><td>${sm.strength >= .01 ? sm.strength.toPrecision(2) + '&times; over' : sm.strength > 0 ? 'under a hundredth of it' : '--'}</td></tr>
    <tr><td class="name">Would notice it there</td><td><b>${fix(sm.percent, 0)} of every 100 people</b></td></tr></tbody></table>
    <p class="note"><b>What the percent means.</b> Of a hundred people with an ordinary nose, how many would notice the air as smelling of anything at all. It is worked out from each sulfur gas's measured threshold and how widely people's own thresholds are spread (log-normal: hydrogen sulfide 0.42 ppb, methanethiol 0.021, dimethyl sulfide 1.8, spreads 0.44, 0.51, 0.28 in log10, Wu et al. 2018; Nagata's triangle bag method gives 0.41 and 3.0 ppb for the first and last). Gases add up. It does not say how bad it smells, only that it is there.</p>
    <p class="note">The gas is carried by the same wind as the heat, so it climbs with the hot air, spreads along the ceiling and leaves through the vents. Fly up to the ceiling with the drone and look at the green specks.</p>`;
  $('smBody').innerHTML = html;
}

/* ---- what is real ---- */
function about() {
  $('aboutBody').innerHTML = `<h2>What is real here</h2>
  <p>The air, the people and the farts are worked out from the laws below. Everything on this page is a model, not advice. Saunas are hard on the body: this is a toy, and it is not a reason to stay in one longer.</p>
  <h3>Getting about</h3><ul>
  <li>You begin <b>sitting on the bench, in your own eyes</b>. Click the room, then move the mouse to look around
  (dragging works too, and <b>T</b> or <b>Esc</b> gives the mouse back). Scroll zooms. Your head follows the body the
  engine is solving, so it rises when you stand up to stretch.</li>
  <li><b>Fly around</b> lifts you off the bench as a drone: scroll forward to speed up, back to slow down and then reverse,
  the wheel or <b>F</b> stops you, left click goes down and right click up, <b>Space</b> or <b>E</b> up, <b>Q</b> or
  <b>Alt</b> down, Shift+scroll zooms. <b>Step out</b> puts you outside looking in, <b>Sit back down</b> puts you back on
  the bench.</li>
  <li><b>Move seat</b> draws a circle where you are looking; scroll sets how wide it is, and a click takes the nearest seat
  inside it.</li></ul>
  <h3>Solved from laws</h3><ul>
  <li>The air in the room: mass of gas, of water vapor, of fart gas and of fog, each carried through the sides of cells so none is lost; Newton's second law for the wind, with buoyancy against the outside air; the gas law at one pressure, so warm air swells and light air rises.</li>
  <li>Water turns to fog, and back, by the Clausius-Clapeyron law, with the heat it gives up.</li>
  <li>Heat on the skin: convection, radiation (Stefan-Boltzmann), and evaporation driven by the difference in vapor pressure between wet skin and the air. The same law with its sign turned makes steam condense on you when the air is wetter than your skin, which is counted apart from sweat.</li>
  <li>The stones and the walls: their own heat stores, what they give the air, what they radiate at each other, and what leaks through the wall layers to outside.</li>
  <li>The ice bath: still water pulls heat from the skin at the rate measured for immersed people, and the ice melts as it does so.</li></ul>
  <h3>Measured, or fitted to measurements</h3><ul>
  <li><b>Sweat:</b> the command comes from Fiala, Lomas &amp; Stohrer (1999), <i>J. Appl. Physiol.</i> 87, 1957: a tanh of how far your skin and core are above their set points, in grams a minute. Blood to the skin and shivering follow Gagge's two-node model (1986), as ASHRAE 55 uses it. Sauna measurements to compare against: 80 to 100 &deg;C air, 300 to 600 W/m&sup2; onto the skin, skin 40 to 41 &deg;C, sweat 0.6 to 1 kg/h, core up about 0.9 &deg;C in 30 minutes (<a href="https://pubmed.ncbi.nlm.nih.gov/3218894/">Pubmed 3218894</a>). Models of sweat are compared in Korver et al. (2025), <i>Temperature</i> 12, 209.</li>
  <li><b>Doors and vents:</b> a discharge coefficient of 0.6; houses measure 0.4 at no temperature difference rising to 0.6 at a large one. This engine's doorway comes out at 0.50 to 0.54 with nothing tuned.</li>
  <li><b>Skin in cold water:</b> 110 W/m&sup2; per degree (106 to 112 measured, <i>J. Appl. Physiol.</i> 2002).</li>
  <li><b>Farts:</b> hydrogen sulfide 1.06, methanethiol 0.21, dimethyl sulfide 0.08 &micro;mol/l, measured in 16 people after beans and lactulose, with odor tracking the hydrogen sulfide (<a href="https://experts.umn.edu/en/publications/identification-of-gases-responsible-for-the-odour-of-human-flatus/">Suarez, Springfield &amp; Levitt 1998</a>). Volumes: 476 to 1491 ml a day, median 705, hydrogen 361 ml a day, methane in 3 of 10 people, and a liquid fiber-free diet cutting the day to 214 ml (<a href="https://pubmed.ncbi.nlm.nih.gov/1648028/">Tomlin, Lowis &amp; Read 1991</a>). About ten passages a day. Smell thresholds: Wu et al. (2018) and Nagata's triangle odor bag method.</li>
  <li><b>Stratification:</b> CFD of electric saunas finds about 28 to 29 &deg;C per meter on average, with the floor near 30 to 40 &deg;C and the ceiling near 100. This room settles around 20 to 30 &deg;C/m.</li></ul>
  <h3>Chosen here, not measured</h3><ul>
  <li>Every room's size and layout, and how many people come. <b>The IMA's size, its 75 &deg;C and its layout were given to me by the person who asked for this sim</b>, not measured; the IMA publishes none of them. Its rule is real: it is a dry sauna, so no water goes on the heater, a towel to sit on, swimwear or clean workout clothes. The pool sauna stands for the Seattle Parks pools that have one (Evans, Medgar Evers, Rainier Beach, Southwest); their sizes are not published either.</li>
  <li>How much people differ: when each person starts sweating and how hard, and each person's own corner of the fart space. The twin study behind the genetics (Hansen et al. 2011) supports only that identical twins share methane-making microbes more often than fraternal ones. There is no gene-to-fart rule, and diet and gut microbes matter at least as much, so the "genes" number here is a choice, not biology.</li>
  <li>Vent sizes, set so the room changes its air 4 to 6 times an hour, which is what sauna builders aim for. How fast water poured on the stones boils off (about 10 seconds for 200 ml). The felt hat: 5 mm of wool.</li>
  <li>What the people do: the stretching, the plank holds and the wall sits are a made-up routine, with the heat each one makes taken from the Compendium of Physical Activities.</li></ul>
  <h3>Simplified, and where it is wrong</h3><ul>
  <li>The body is two nodes with three skin patches. In a sauna at 80 &deg;C its core climbs about 1.5 &deg;C in half an hour where measurements give 0.9, and its skin cools more slowly than real skin in cold water. Treat the trends, not the exact numbers.</li>
  <li>A felt hat changes head skin by under a degree here, and it can go either way: it keeps heat off, but it also stops the scalp sweating. No measurement of a sauna hat was found to check this against.</li>
  <li>Cells are 13 to 15 cm, so the thin layer of air along each wall is modelled by a fit, not resolved. Swirls smaller than a cell are a Smagorinsky fit.</li>
  <li>No sound, no smells besides the three sulfur gases, no wet floor, no sun on the walls, no wind outside, no clothing, and nobody leaves because they are uncomfortable.</li>
  <li>The drone is a camera with no forces, and it passes through walls. Seated, you cannot lean or walk: your head is wherever the engine has put your body.</li></ul>
  <h3>Checked against known answers</h3>
  <p>53 checks run with <code>node tests/test.js</code>: cold air through an open doorway (discharge coefficient 0.50, measured 0.4 to 0.65), still air staying still and keeping its mass, warm air over cold staying put, a hot blob rising no faster than free fall, heating a shut room against the first law, fart gas never lost, fog appearing exactly at saturation with its latent heat, Fiala's sweat equation, a bather against the measured sauna range, cold-water heat flux, the fart volumes and the fiber-free diet against the ward measurements, and the share who notice against the measured thresholds.</p>`;
}

/* ---- the picture ---- */
let lastT = performance.now();
function frame() {
  requestAnimationFrame(frame);
  const now = performance.now(), dt = min(.1, (now - lastT) / 1000); lastT = now;
  drone.step(dt);
  if (mode === 'seat') { drone.dial = 0; drone.velocity = [0, 0, 0]; drone.trip = null; eye(); }
  const e = drone.view(), w = drone.where.xyz;
  view.cam.position.set(w[0], w[1], w[2]);
  view.cam.up.set(e.up[0], e.up[1], e.up[2]);
  view.cam.lookAt(w[0] + e.fwd[0], w[1] + e.fwd[1], w[2] + e.fwd[2]);
  view.cam.fov = min(100, max(16, hand.lens(62) / zoom)); view.cam.updateProjectionMatrix();
  if (state && built) { view.showYou = mode !== 'seat' && !inYou(); view.update(state, { x: w[0], y: w[1], z: w[2] }); }
  if (tool === 'seat' && view.ring) { const p = aim(); view.ring.visible = !!p; if (p) { view.ring.position.set(p.x, (p.y || 0) + .02, p.z); view.ring.scale.setScalar(ring / .3); } }
  else if (view.ring) view.ring.visible = false;
  const r = drone.readout().reality;
  if (r.text !== lastReal) { lastReal = r.text; $('real').textContent = r.text; $('real').style.display = r.text ? 'block' : 'none'; }
  view.render();
}
let lastReal = null;
function inYou() { if (!state) return false; const you = state.people.find(p => p.you); if (!you) return false;
  const w = drone.where.xyz; return hypot(w[0] - you.pos[0], w[2] - you.pos[1]) < .45; }
start(place);
requestAnimationFrame(frame);
}
