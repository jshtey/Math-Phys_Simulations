/* Two ways to listen. `flow` (the first choice): the picture is played. Every harmonic has its real pitch and is as loud as it moves in the picture now.
   `ring`: the one ring that the real thing would make after each pull, in real time.
   The sound in the browser: starts it, keeps it in step with the equation, the surface and the sliders, and says what you hear.
   voice.js works out the notes, engine.js plays them. The page calls: strike (a pull was let go), ring (one standing wave), calm, sync, frame. */
(function () {
  'use strict';
  const W2 = window.W2, MOST_STRETCHY = 200, COUNT = 40, LEVEL = 0.1, TAU = 2 * Math.PI, NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  W2.Sound = function (page) {
    const { $ } = page, S = { on: false, volume: 0.7, R: 0.15, metal: 'steel', muffle: 0, raise: false, flow: true };
    let audio = null, node = null, send = () => {}, V = null, vkey = null, vjob = null, tuned = '', hjob = null, heard = null, waiting = null, trouble = '', settle = 0, seen = 0, rested = 0, fresh = true, extra = 0, octaves = 0, voiceId = 0, gather = null, sentAt = 0, loud = 1, still = true, slow = 0, gap = 30, reading = null, reference = null;
    const flowing = () => S.flow || page.solid();   // a 3D shape is only heard as a moving wave
    const voices = new WeakMap();   // from a set of modes to its voice

    async function start() {
      const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) { trouble = 'This browser can’t play the sound.'; show(); return; }
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* only on iPhones: sound even in silent mode */ }
      audio = new Ctx({ latencyHint: 'interactive' }); audio.resume().catch(() => {});
      const code = `const make = ${W2.makeRingEngine}; registerProcessor('ring', class extends AudioWorkletProcessor { constructor() { super(); this.e = make(sampleRate); this.port.onmessage = m => this.e.msg(m.data); } process(i, o) { this.e.render(o[0][0], o[0][1]); return true; } });`;
      try {
        const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })); await audio.audioWorklet.addModule(url); URL.revokeObjectURL(url);
        node = new AudioWorkletNode(audio, 'ring', { numberOfInputs: 0, outputChannelCount: [2] }); send = m => node.port.postMessage(m);
      } catch {   // where a worklet isn't allowed, the same engine runs on the page itself
        const engine = W2.makeRingEngine(audio.sampleRate); node = audio.createScriptProcessor(1024, 0, 2); node.onaudioprocess = e => engine.render(e.outputBuffer.getChannelData(0), e.outputBuffer.getChannelData(1)); send = m => engine.msg(m);
      }
      node.connect(audio.destination); level(); fresh = true; tuned = ''; sync();
    }
    const level = () => { send({ set: { vol: S.volume ** 2, on: S.on && page.shown() && !document.hidden ? 1 : 0 } }); };
    function turn(on) { S.on = on; trouble = ''; if (on && !audio) start(); else if (on) audio.resume().catch(() => {}); level(); sync(); if (on) page.pluck(flowing()); }
    function choose(flow) { if (flow === S.flow) return; S.flow = flow; sync(); if (flow) { still = false; send({ calm: true }); } else if (heard && voiceId) send({ flow: { id: voiceId, move: new Float64Array(heard.flow.w.length), bend: 1, over: 0.05 } }); }
    document.addEventListener('visibilitychange', level);

    /* ---- which notes ---- */
    const silent = () => page.eq() === 'heat' || page.limp();
    function* voiceOf(src) {
      if (src.solid) return yield* src.solid();   // src: { P } or { skin: id } or { sim }
      if (src.sim) { if (!src.sim.many) src.sim.many = yield* W2.quickModes(src.name, src.sim.mesh); if (!src.sim.many) { const all = yield* W2.calculate(src.sim, COUNT + 1); src.sim.many = all.slice(0, COUNT); src.sim.modes = src.sim.modes || all.slice(0, 24); } return W2.curvedModes(src.sim, src.sim.many); }
      const P = src.P || (yield* page.skin(src.id)); if (!voices.has(P)) voices.set(P, yield* W2.flatModes(P)); return voices.get(P);
    }
    function sync() {
      if (S.on && !silent()) {
        const src = page.source(); if (!src) { V = null; vkey = waiting = null; vjob = hjob = null; fresh = true; }   // the page is still working its own modes out
        else {
          const key = src.key || src.P || src.sim || src.id; if (key !== vkey) { vkey = key; V = null; hjob = waiting = null; tuned = ''; fresh = true; send({ calm: true }); vjob = voiceOf(src); }
          const now = JSON.stringify([S.R, S.metal, S.muffle, S.raise, page.law()]); if (now !== tuned) { tuned = now; hjob = null; settle = performance.now() + (heard ? 90 : 0); }
        }
      } else if (vkey) { vkey = null; V = waiting = null; vjob = hjob = null; tuned = ''; fresh = true; send({ calm: true }); }
      show();
    }
    const object = () => page.solid() ? page.solid().object(S.R) : W2.realObject(page.eq(), S.R, { stiff: page.law().stiff, metal: S.metal });
    function* tune() {
      const o = object(), w = V.k.map((k, j) => page.rate(k, V.flat ? V.P.modes[V.list[j]].w2 : 0)), h = V.solid ? { w: w.map(v => v * o.speed), g: w.map(() => 1), ears: V.ears } : yield* W2.hear(V, o, Float64Array.from(w), S.muffle);
      const stretchy = page.eq() === 'stretchy', low = Math.min(...h.w) / TAU, top = Math.min(W2.HEARING[1], 0.45 * audio.sampleRate); octaves = S.raise ? Math.max(0, Math.ceil(Math.log2(60 / low))) : 0; const up = 2 ** octaves;
      let keep = V.k.map((k, j) => j).filter(j => h.w[j] * up < TAU * top && (stretchy || h.w[j] * up > TAU * W2.HEARING[0])); if (stretchy) keep = keep.sort((a, b) => h.w[a] - h.w[b]).slice(0, MOST_STRETCHY);
      const pick = (a, m = 1) => Float64Array.from(keep, j => a[j] * m);
      // For flow the list never changes while the surface stays: a note that can't be heard has loudness 0.
      const all = V.k.map((k, j) => j).slice(0, stretchy ? MOST_STRETCHY : undefined), can = j => h.w[j] * up < TAU * top && h.w[j] * up > TAU * W2.HEARING[0], flow = { w: Float64Array.from(all, j => Math.min(h.w[j] * up, 3 * audio.sampleRate)), ears: [...h.ears[0], ...h.ears[1]].map(a => Float64Array.from(all, j => can(j) ? a[j] : 0)) };
      return { flow, o, keep, low, count: V.k.length, under: V.k.filter((k, j) => h.w[j] * up < TAU * W2.HEARING[0]).length, over: V.k.filter((k, j) => h.w[j] * up >= TAU * top).length, fade: 6.91 / h.g[h.w.indexOf(Math.min(...h.w))], tune: { w: pick(h.w, up), g: pick(h.g, up), ears: [...h.ears[0], ...h.ears[1]].map(a => pick(a)), ...(stretchy ? { B: W2.stretch(page.law().E, V.area, S.R) * o.lift ** 2, T: o.unit * page.law().tension, k2: pick(V.k.map(k => k * k)) } : {}) } };
    }
    function frame() {   // a few milliseconds of work in every frame
      if (!S.on || !node || silent()) return; const now = performance.now(), until = now + Math.max(10, Math.min(60, 0.5 * (now - seen))); seen = now;
      try {
        while (performance.now() < until) {
          if (vjob) { const r = vjob.next(); if (r.done) { V = r.value; vjob = null; gather = reading = null; voiceId++; reference = usual(); show(); } }
          else if (V && tuned && performance.now() >= settle && settle) { hjob = tune(); settle = 0; }
          else if (hjob) { const r = hjob.next(); if (r.done) { hjob = null; heard = r.value; match(); send({ tune: { ...heard.tune, fresh }, flow: { id: voiceId, w: heard.flow.w, ears: heard.flow.ears } }); fresh = false; show(); if (waiting) { const w = waiting; waiting = null; if (performance.now() - w.at < 20000) w.go(); } } }
          else break;
        }
      } catch (e) { vjob = hjob = null; settle = 0; trouble = 'The notes of this surface could not be worked out.'; show(); }
    }
    const ready = () => V && heard && !fresh && !vjob;
    const later = go => { if (!S.on || silent()) return; if (ready()) go(); else waiting = { go, at: performance.now() }; };
    // Loudness is matched once for each object, so that a usual pull (1.6 high, brush 7, always at the same place) has a typical level of LEVEL.
    // After that a bigger pull is louder, as it should be.
    function usual() {
      if (V.solid) return V.usual();
      const r = 0.0875, g = (x, y, z, a, b, c) => Math.exp(-((x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2) / (2 * r * r)); if (V.flat) return W2.amounts(V, (x, y) => g(x, y, 0, 0.23, 0.17, 0)).map(v => 1.6 * v);
      const { mesh } = V.sim, p = mesh.pos, i = 3 * Math.floor(mesh.n * 0.4); return W2.amounts(V, Float64Array.from({ length: mesh.n }, (_, j) => mesh.fixed[j] ? 0 : g(p[3 * j], p[3 * j + 1], p[3 * j + 2], p[i], p[i + 1], p[i + 2]))).map(v => 1.6 * v);
    }
    const level2 = m => { const [a, b, c, d] = heard.flow.ears; let s = 0; for (let j = 0; j < a.length; j++) s += m[j] ** 2 * (a[j] ** 2 + b[j] ** 2 + c[j] ** 2 + d[j] ** 2) / 4; return Math.sqrt(s); };
    function match() { const s = level2(reference); loud = s > 0 ? Math.min(1e6, LEVEL / s) : 1; send({ gain: loud }); }
    /* ---- playing the picture ---- */
    function flow(dt) {   // dt: how long since the last picture. Called after every one.
      if (!S.on || !flowing() || !ready()) { reading = null; return; } const now = performance.now(), n = heard.flow.w.length, p = page.motion(); let m = new Float64Array(n), bend = 1;
      if (!p) { if (still) return; reading = null; }
      else if (p.plate) { const { P, v } = p.plate; if (P !== V.P) return; for (let j = 0; j < n; j++) { const i = V.list[j]; m[j] = v[i] / Math.sqrt(P.modes[i].w2); } if (p.plate.beta) bend = Math.sqrt(1 + p.plate.beta * p.plate.grad() / page.law().tension); }   // the tension it has now sets the pitch now
      else {   // read the wave off the triangles, a little in every frame
        gather = gather || V.gather || W2.gatherer(V, p.sim); const copy = a => V.solid ? a : a.slice();   // in 3D both are read at once
        if (!reading) { if (still && !page.moving()) return; reading = { run: gather(copy(p.sim.prev), copy(p.sim.u)), turn: V.k.map(k => page.rate(k) / p.speed * p.sim.dt), part: p.part, id: voiceId }; }
        const until = now + Math.max(2, Math.min(6, 150 * dt)); let r; do r = reading.run.next(); while (!r.done && performance.now() < until); slow = Math.max(0.95 * slow, performance.now() - now); if (!r.done) return;
        const { turn, part, id } = reading, [a, b] = r.value; reading = null; if (id !== voiceId) return; for (let j = 0; j < n; j++) m[j] = W2.movement(a[j], b[j], turn[j], part);
      }
      // When waves pile up, everything is turned down together, smoothly, so nothing is cut off or distorted.
      const l = level2(m) * loud * bend * bend * S.volume ** 2, k = W2.turnDown(l); for (let j = 0; j < n; j++) m[j] *= k;
      if (l < 1e-9) { if (still) return; still = true; } else still = false;
      gap = 0.6 * gap + 0.4 * Math.min(150, now - sentAt); send({ flow: { id: voiceId, move: m, bend, over: Math.max(0.02, 1.15 * gap / 1000) } }); sentAt = now;
    }
    function kick(q) {
      const k = Float64Array.from(heard.keep, j => q[j]), { B, T, k2 } = heard.tune; extra = 0; if (B) for (let j = 0; j < k.length; j++) extra += B * k2[j] * k[j] ** 2 / T;
      if (!flowing()) send({ kick: k }); rested = performance.now(); show();
    }
    // f: a formula f(x, y) on a flat shape, or heights at the mesh's corners.
    const strike = (f, size) => later(() => kick(W2.amounts(V, f).map(v => v * size)));
    const ring = find => later(() => { send({ calm: true }); const hit = find(V), q = new Float64Array(V.k.length); if (hit) { q[hit[0]] = hit[1]; kick(q); } });
    const calm = () => { waiting = null; send({ calm: true }); };

    /* ---- what it says ---- */
    const hz = f => f < 100 ? f.toFixed(1) : f < 10000 ? Math.round(f).toString() : (f / 1000).toFixed(1) + ' k', note = f => { const n = Math.round(69 + 12 * Math.log2(f / 440)); return f >= 27 && f < 4300 ? `, near ${NAMES[(n % 12 + 12) % 12]}${Math.floor(n / 12) - 1}` : ''; };
    function show() {
      const eq = page.eq(), metal = eq === 'plate', o = object(), b = $('sound'), heat = eq === 'heat'; b.setAttribute('aria-pressed', String(S.on)); b.setAttribute('aria-label', S.on ? 'Mute' : 'Turn the sound on'); $('soundico').setAttribute('d', S.on ? 'M4 9v6h4l5 4V5L8 9zM16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12' : 'M4 9v6h4l5 4V5L8 9zM16.5 9.5l5 5M21.5 9.5l-5 5');
      $('sound2').textContent = S.on ? 'Mute' : 'Turn the sound on'; $('sound2').setAttribute('aria-pressed', String(S.on)); $('skinmetals').hidden = !metal; document.querySelectorAll('#skinmetals button').forEach(e => e.setAttribute('aria-pressed', String(e.dataset.k === S.metal)));
      $('volume').value = Math.round(100 * S.volume); $('volumeout').textContent = Math.round(100 * S.volume) + '%'; $('reach').value = 100 * S.R; $('reachout').textContent = Math.round(100 * S.R) + ' cm'; $('muffle').value = S.muffle; $('muffleout').textContent = S.muffle ? S.muffle + ' /s' : 'none';
      let t = trouble; const law = page.law(), T = o.unit * (eq === 'membrane' || eq === 'kg' ? law.speed ** 2 : law.tension);
      if (!t) { if (heat) t = 'Heat doesn’t swing, so it makes no sound.'; else if (page.limp()) t = 'Nothing swings, so there is no sound.'; else if (!S.on) t = 'Off.'; else if (!ready() || hjob && !heard) t = 'Working out its notes…'; else {
        const h = heard, up = 2 ** octaves; t = `Lowest note: ${hz(h.low * up)} Hz${note(h.low * up)}.` + (flowing() ? '' : ` On its own it fades to a thousandth in ${h.fade / up < 0.1 ? (h.fade / up).toFixed(2) : (h.fade / up).toFixed(1)} s.`);
        if (octaves) t += ` All notes are raised by ${octaves} octave${octaves > 1 ? 's' : ''}: this is not its real pitch.`; if (h.under) t += ` ${h.under} of its ${h.count} notes ${h.under > 1 ? 'are' : 'is'} below 20 Hz, too low to hear.`; if (!h.keep.length) t += ' You can’t hear any of them.'; if (extra > 0.005) t += ` The last pull tightened the skin by ${Math.round(100 * extra)}%, so it starts higher and falls.`; } }
      document.querySelectorAll('#listen button').forEach(e => e.setAttribute('aria-pressed', String((e.dataset.v === 'flow') === S.flow))); $('mufflerow').hidden = flowing(); $('listenrow').hidden = !!page.solid();
      $('way').textContent = flowing() ? `The pitches are the real ones. The rest is the slowed picture being played: each harmonic is as loud as it is moving on the screen now, so it swells, fades and stops with the wave.${page.solid() ? ' You hear the pressure at two points inside, one for each ear. The green dots mark them.' : ''}` : `This is what the real thing would sound like, in real time: one ring for each pull. It is over long before the picture, which runs ${Math.round(o.speed)} times slower.`;
      $('note').textContent = t; $('raise').hidden = heat || !S.on || !heard || !ready() || !(heard.low < 20 || S.raise); $('raise').setAttribute('aria-pressed', String(S.raise));
      $('object').textContent = heat ? '' : page.solid() ? `Heard as air inside the shape. Sound goes ${Math.round(o.metres)} m/s there${Math.abs(law.speed - 0.8) < 1e-9 ? ', as in air at 20 °C' : '; c = 0.80 is air at 20 °C, 343 m/s'}.` + (page.solid().state().soft ? ' A box of air has hard walls. Walls that hold the pressure at zero are only an idea here.' : '') + (eq === 'kg' ? ' Air has no such pull back, so with this equation the notes belong to no real thing.' : '') : (metal ? `Heard as a ${W2.MATERIALS[S.metal].name.toLowerCase()} plate ${(1000 * o.h).toFixed(1)} mm thick.` : `Heard as a drum skin of 245 g per square meter, pulled to ${Math.round(T)} N/m.`) + ``
        + (eq === 'drumhead' && !page.limp() ? ` Its stiffness here is ${(law.stiff / 1000 * o.unit * S.R ** 2 / (W2.SKIN.E * 1e9 * W2.SKIN.h ** 3 / (12 * (1 - W2.SKIN.nu ** 2)))).toFixed(0)} times a plastic drumhead’s.` : '') + (eq === 'kg' ? ' The pull back is like soft springs under the skin: it raises the low notes most.' : '') + (page.curved() ? ' Nobody makes a drum like this. Its size and tension are chosen, and the pitch follows from them.' : '');
    }
    const flip = () => turn(!S.on); $('sound').onclick = flip; $('sound2').onclick = flip;
    $('volume').oninput = e => { S.volume = e.target.value / 100; level(); show(); }; $('reach').oninput = e => { S.R = e.target.value / 100; page.resized(); sync(); }; $('muffle').oninput = e => { S.muffle = +e.target.value; sync(); };
    $('listen').onclick = e => { const v = e.target.dataset.v; if (v) choose(v === 'flow'); };
    $('raise').onclick = () => { S.raise = !S.raise; sync(); };
    for (const k in W2.MATERIALS) { const b = document.createElement('button'); b.className = 'chip'; b.dataset.k = k; b.textContent = W2.MATERIALS[k].name; b.onclick = () => { S.metal = k; sync(); }; $('skinmetals').append(b); }
    const reset = () => { Object.assign(S, { volume: 0.7, R: 0.15, metal: 'steel', muffle: 0, raise: false, flow: true }); level(); page.resized(); sync(); };
    return { reset, strike, ring, calm, sync, frame, flow, level, get reach() { return S.R; }, get lift() { return object().lift; }, get unit() { return object().unit; }, state: () => ({ ...S, ready: !!ready(), heard, waiting: !!waiting, rested, extra, octaves, slow, audio: audio && audio.state, worklet: !!(node && node.port) }) };
  };
})();
