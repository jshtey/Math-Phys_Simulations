/* Pause, the list of controls with their keys, and the big name of the trick you just did. Drawing and words only. */
{
const S = window.SIM, F = S.F, $ = i => document.getElementById(i), small = matchMedia('(max-width:720px),(pointer:coarse)').matches;
S.frozen = false;
/** Everything stops where it is: you, the others, lifts, weather, water, falling things. Looking around still works. */
S.freeze = v => { S.frozen = v; $('pause').setAttribute('aria-pressed', v); $('pause').textContent = v ? 'Go on' : 'Pause'; if (F.still) F.still(); if (F.quiet) F.quiet(); };
$('pause').addEventListener('click', e => { S.freeze(!S.frozen); e.currentTarget.blur(); });
let left = 0; F.undid = () => { $('did').hidden = true; left = 0; }; F.did = (name, more) => { const d = $('did'); d.children[0].textContent = name; d.children[1].textContent = more; d.hidden = false; left = 3.5; };
const LIST = small ? {
  ski: [['Go', 'push off, then tuck'], ['Stop', 'skis across'], ['Left', 'longer: more turn'], ['Right', 'longer: more turn'], ['Carve', 'hold it with a turn'], ['Switch', 'ride backwards'], ['Jump', 'hold, then let go'], ['Climb', 'when you stand'], ['Side-slip', 'sideways, slowly down'], , ['Flip', 'front flip'], ['Backflip', 'the Stop button'], ['Left', 'spin left'], ['Right', 'spin right'], ['Replay', 'your last trick, slowly']],
  fly: [['Drag', 'look around'], ['Pinch', 'zoom'], ['Speed', 'the slider'], ['Up', 'climb'], ['Down', 'sink'], ['Hover', 'stop in the air']], ride: [['Bar down', 'or you fall off'], ['Drag', 'look around']]
} : {
  ski: [['W', 'Go, tuck', 't'], ['S', 'Stop', 'b'], ['A D', 'Turn', 'l r'], ['X', 'Straight', 's'], ['Space', 'Jump: hold, let go', 'j'], ['E', 'Carve: hold and turn', 'c'], ['F', 'Turn around: switch'], ['Q', 'Snowplow', 'p'], ['C', 'Climb', 'u'], ['Z', 'Side-slip down', 'z'], , ['W', 'Front flip', 't', 1], ['S', 'Backflip', 'b', 1], ['A D', 'Spin', 'l r', 1], ['E', 'Grab', 'c', 1], ['1 to 5', 'Pick a trick early', '', 1], 0, ['V', '1st or 3rd person'], ['P', 'Pause'], ['T', 'Mouse free or steering'], ['R', 'Ride a near lift'], ['B', 'Replay in slow motion'], ['G', 'Park again']],
  fly: [['Scroll', 'Speed, back and forward'], ['W S', 'Faster, slower'], ['A D', 'Turn'], ['Space', 'Up, or right click'], ['Q', 'Down, or left click'], ['F', 'Stop'], ['Shift', 'and scroll: zoom'], ['T', 'Free the mouse'], ['B', 'Build'], ['V', 'Show the drone'], ['N', 'Look north'], ['P', 'Pause']],
  ride: [['E', 'Safety bar down, up'], ['Space', 'Skip to the last bit'], ['Mouse', 'Look around'], ['P', 'Pause']]
};
const LEAP = small ? [['Push', 'in the green stripes'], , ['Lean in', 'less lift, faster'], ['Skis up', 'more lift, more drag']] : [['Space', 'Push off, in the green stripes', 'j'], , ['W', 'Lean in: less lift, faster', 't', 1], ['S', 'Skis up: more lift, more drag', 'b', 1], 0, ['S', 'Stop, after you land', 'b'], ['G', 'Jump again'], ['B', 'Replay in slow motion'], ['V', '1st or 3rd person'], ['P', 'Pause']];
let on = !small, was = ''; try { const v = localStorage.getItem('skilift-keys'); if (v) on = v === '1'; } catch (e) {}
const show = () => { $('keysOn').setAttribute('aria-pressed', on); was = ''; };
$('keysOn').addEventListener('click', e => { on = !on; try { localStorage.setItem('skilift-keys', on ? '1' : '0'); } catch (x) {} show(); e.currentTarget.blur(); });
const row = r => `<p data-k="${r[2] || ''}"${r[3] ? ' data-air' : ''}><span>${(small ? [r[0]] : /^[A-Z] [A-Z]$/.test(r[0]) ? r[0].split(' ') : [r[0]]).map(k => `<b>${k}</b>`).join('')}</span><span>${r[1]}</span></p>`;
F.help = dt => { if (!S.frozen && left > 0 && (left -= dt) <= 0) $('did').hidden = true; const me = S.mode === 'ski' ? S.skier : null, leap = me && me.jumper, L = leap ? LEAP : LIST[S.mode], see = on && !!L, k = see ? leap ? 'leap' : S.mode : 'off'; if (k !== was) { was = k; $('keys').hidden = !see; if (see) { let h = 0; $('keys').innerHTML = Array.from(L, r => r ? (r === L[L.indexOf(0) + 1] && L.includes(0) ? '<div class="also"><h3>Also</h3>' : '') + row(r) : r === 0 ? '' : '<h3>In the air</h3>').join(''); } } if (!see || !me || small) return; const H = F.held(), air = me.air > 0.05; for (const p of $('keys').querySelectorAll('p')) if (p.dataset.k) p.classList.toggle('on', p.dataset.k.split(' ').some(q => H[q]) && (p.dataset.air !== undefined) === air); };
{ const b = F.park; F.park = (...a) => { $('did').hidden = true; return b(...a); }; const m = F.mode; F.mode = (...a) => { $('did').hidden = true; if (m) m(...a); }; }
show();
}
