/* Keeps the whole site usable with no internet after one visit to the front page.

   Online, nothing changes: every request goes to the network as it would without this file. Only
   when the network can't be reached does the saved copy answer.

   There is no list of files to keep up to date. The copy is made by starting at the front page and
   following its links to every page, script, style, font and picture they use, so a sim is saved
   once it has a card on the front page. The copy is made anew after a visit, at most every
   ten minutes, and takes the old one's place only when all of the site came through. */

const ROOT = self.registration.scope;                      // https://jshtey.github.io/Math-Phys_Simulations/
const COPIES = 'offline ' + ROOT + ' ', DONE = ROOT + '?copy-complete';
const OFTEN = 10 * 60 * 1000;

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(save()); });   // a failed first copy is tried again on the next visit

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const live = fetch(r);
  e.respondWith(live.catch(async err => await saved(r.url) || Promise.reject(err)));
  if (r.mode === 'navigate') e.waitUntil(live.then(() => save(OFTEN)).catch(() => {}));   // offline or cut off: the copy stays as it was
});

const name = url => { const u = new URL(url); u.hash = ''; u.pathname = u.pathname.replace(/\/index\.html$/, '/'); return u.href; };
const stamp = key => +key.slice(COPIES.length);

// The newest complete copy, or nothing. Other projects on the same address keep their own caches.
async function newest() {
  const keys = (await caches.keys()).filter(k => k.startsWith(COPIES)).sort((a, b) => stamp(b) - stamp(a));
  for (const key of keys) { const copy = await caches.open(key); if (await copy.match(DONE)) return { key, copy }; }
}

async function saved(url) {
  const found = await newest();
  if (!found) return;
  return await found.copy.match(name(url), { ignoreVary: true })
    || (url.startsWith(ROOT) ? found.copy.match(name(url), { ignoreVary: true, ignoreSearch: true }) : undefined);
}

let running;
function save(wait = 0) { return running ||= copySite(wait).finally(() => { running = null; }); }

async function copySite(wait) {
  const old = await newest(), last = old ? stamp(old.key) : 0;
  if (Math.abs(Date.now() - last) < wait) return;
  const key = COPIES + Math.max(Date.now(), last + 1), copy = await caches.open(key), seen = new Set();
  const visit = async url => {
    url = name(url);
    if (seen.has(url)) return;
    seen.add(url);
    const own = url.startsWith(ROOT);
    let res;
    if (own) {
      res = await fetch(url, { cache: 'no-cache' });       // asks the server whether the file changed; no internet stops the whole copy
      if (res.status === 404 || res.status === 410) { if (url === ROOT) throw new Error('no front page'); return; }   // a dead link is dead online too
      if (!res.ok) throw new Error(res.status + ' ' + url);
      if (res.redirected) return visit(res.url);
    } else {                                               // a library or font from another site: kept from the last copy, and never a reason to stop
      res = old && await old.copy.match(url, { ignoreVary: true });
      try { res ||= await fetch(url, { credentials: 'omit' }); } catch { return; }
      if (!res.ok) return;
    }
    const type = res.headers.get('content-type') || '', again = res.clone();
    if (own) await copy.put(url, res); else try { await copy.put(url, res); } catch { return; }
    if (own ? /html|css|javascript/.test(type) : /css/.test(type)) await Promise.all(uses(await again.text(), url, /html/.test(type)).map(visit));
  };
  try {
    await visit(ROOT);
    await copy.put(DONE, new Response('yes'));
  } catch (err) { await caches.delete(key); throw err; }
  for (const k of await caches.keys()) if (k.startsWith(COPIES) && stamp(k) < stamp(key)) await caches.delete(k);
}

// Every address in a file that the site needs: its own files, and scripts, styles and fonts from elsewhere.
function uses(text, base, page) {
  const out = new Set();
  const add = (to, outside) => {
    let u; try { u = new URL(to.replace(/&amp;/g, '&'), base).href; } catch { return; }
    if (u.startsWith(ROOT) || (outside && u.startsWith('https://') && new URL(u).origin !== location.origin)) out.add(u);
  };
  if (page) for (const [tag, kind] of text.matchAll(/<(a|script|link|img|source|audio|video|iframe)\b[^>]*>/gi)) {
    const to = tag.match(/\s(?:src|href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    if (to && !/preconnect|dns-prefetch/i.test(tag)) add(to[1] ?? to[2] ?? to[3], !/^(a|iframe)$/i.test(kind));
  }
  // names of files in scripts and styles: import, new Worker, fetch, url()
  for (const [, to] of text.matchAll(/["'(]([^"'()\s<>]+\.(?:html|m?js|css|json|wasm|bin|csv|txt|png|jpe?g|gif|svg|webp|ico|mp3|ogg|wav|mp4|webm|glb|woff2?|ttf|otf)(?:\?[^"'()\s<>]*)?)(?=["')])/gi))
    add(to, /\.(m?js|css|wasm|woff2?|ttf|otf)(\?|$)/i.test(to));
  return [...out];
}
