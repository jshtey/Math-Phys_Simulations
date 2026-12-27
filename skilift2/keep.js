/* Your run is never lost. When this page is updated, or loads again for any other reason, you go on where you were: same world, place, speed and points, paused until you say go.
   Two ways: the page host hands the old page's notes to the new one (claude.hot); if it doesn't, the last notes in this browser are used when they are fresh. Nothing leaves this browser. Loaded last. */
{
const S = window.SIM, F = S.F, NAME = 'skilift2-run', FRESH = 60, born = Date.now(), hot = window.claude && window.claude.hot; let last = null, going = false, tried = false;
const notes = () => { if (going) return last; try { const run = F.keep && F.keep(), c = S.view && S.view.cam; if (run) last = { t: Date.now(), kind: F.blank.kind, run }; else if (S.mode === 'fly' && c) { const p = c.position, d = c.getWorldDirection(new THREE.Vector3()); last = { t: Date.now(), kind: F.blank.kind, fly: [p.toArray(), [p.x + 60 * d.x, p.y + 60 * d.y, p.z + 60 * d.z]] }; } else if (S.mode !== 'ski') last = null; if (last) last.t = Date.now(); } catch (e) {} return last; };
const write = () => { const n = notes(); try { n && n.run ? localStorage.setItem(NAME, JSON.stringify(n)) : localStorage.removeItem(NAME); } catch (e) {} };
document.body.insertAdjacentHTML('beforeend', '<div id="goon" hidden role="dialog" aria-labelledby="goonT"><b id="goonT">Your run is saved</b><span></span><button id="goonB" class="big1">Keep skiing</button></div>'); const box = document.getElementById('goon'), go = () => { if (box.hidden) return; box.hidden = true; S.freeze(false); };
document.getElementById('goonB').addEventListener('click', go);
addEventListener('keydown', e => { if (!box.hidden && /^(Space|Enter|KeyP|KeyW)$/.test(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); go(); } }, true);
function back(q) { const w = q.kind || ''; if (!(q.run || q.fly) || !['', 'own', 'practice', 'pipes', 'jumps', 'hill'].includes(w) || w === 'hill' && q.run) return; try { if (w && F.blank.kind !== w) F.blank.enter(w); if (q.fly) return S.flyTo(...q.fly); F.take(q.run); S.show(''); S.freeze(true); box.children[1].textContent = q.run.run ? q.run.run + ' points so far' : 'You are where you were'; box.hidden = false; document.getElementById('goonB').focus({ preventScroll: true }); } catch (e) { S.freeze(false); F.reset ? S.reset() : 0; } }
/** Once the mountain stands: the host's notes, or this browser's if the page was closed only seconds ago */
function start(d) { if (tried) return; tried = true; going = false; let q = d && d.run2 || null; if (!q) try { q = JSON.parse(localStorage.getItem(NAME)); if (q && (born - q.t) / 1000 > FRESH) q = null; } catch (e) { q = null; } if (q) back(q); setInterval(() => { if (!S.frozen) box.hidden = true; write(); }, 500); }
if (hot && hot.snapshot) try { hot.snapshot(() => ({ run2: notes() })); } catch (e) {}
addEventListener('pagehide', () => { if (tried) write(); });
let given; if (hot && hot.ready) try { hot.ready(d => { given = d || {}; }); } catch (e) { given = {}; } else given = hot && hot.data || {};
const wait = setInterval(() => { if (!document.getElementById('load').hidden || !S.view) return; if (given === undefined && Date.now() - born < 15000) return; clearInterval(wait); start(given); }, 100);
}
