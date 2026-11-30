const VERSION = '0a22d2d65401';
const PRECACHE = [
  ['./', '5f45788c'],
  ['v/0a22d2d65401/app.css', '916768e5'],
  ['assets/animals/inu.glb', '6a5aa953'],
  ['assets/animals/inu.lod.bin', '83122740'],
  ['assets/animals/inu_mask.jpg', '37c93926'],
  ['assets/animals/inu_tint.jpg', '76250452'],
  ['assets/animals/kuma.glb', 'a2119f20'],
  ['assets/animals/kuma.lod.bin', 'a441d8a6'],
  ['assets/animals/kuma_mask.jpg', '33d02628'],
  ['assets/animals/kuma_tint.jpg', 'aee23bea'],
  ['assets/animals/lion.glb', 'e337a6e9'],
  ['assets/animals/lion.lod.bin', 'a8cb56b0'],
  ['assets/animals/lion_mask.jpg', '848f07ae'],
  ['assets/animals/lion_tint.jpg', 'dba0f0bb'],
  ['assets/animals/uma.glb', 'a3759ff5'],
  ['assets/animals/uma.lod.bin', 'f196b7fc'],
  ['assets/animals/uma_mask.jpg', 'e0b4e5b1'],
  ['assets/animals/uma_tint.jpg', '3f917364'],
  ['assets/animals/usagi.glb', '75ba62ae'],
  ['assets/animals/usagi.lod.bin', '45f63533'],
  ['assets/animals/usagi_mask.jpg', '2e6d6a76'],
  ['assets/animals/usagi_tint.jpg', 'd8213112'],
  ['assets/animals/zou.glb', '1f35daa4'],
  ['assets/animals/zou.lod.bin', 'e62e923a'],
  ['assets/animals/zou_mask.jpg', '7499ea40'],
  ['assets/animals/zou_tint.jpg', '97aaf087'],
  ['assets/icons/apple-touch-icon.png', 'ca1f1886'],
  ['assets/icons/favicon-32.png', '1195393e'],
  ['assets/icons/icon-192.png', '44e5ef8c'],
  ['assets/icons/icon-512.png', '21dbb1b9'],
  ['assets/icons/icon-maskable-512.png', '3a93da76'],
  ['fonts/zen-maru-gothic-500.ea89d239.woff', 'ea89d239'],
  ['fonts/zen-maru-gothic-700.a2163430.woff', 'a2163430'],
  ['fonts/zen-maru-gothic-900.a6a877aa.woff', 'a6a877aa'],
  ['index.html', '5f45788c'],
  ['v/0a22d2d65401/js/battle.js', 'c73c4e52'],
  ['v/0a22d2d65401/js/clip.js', 'b619fdf9'],
  ['v/0a22d2d65401/js/config.js', '7e0ee390'],
  ['v/0a22d2d65401/js/dmath.js', '964c0d79'],
  ['v/0a22d2d65401/js/input.js', '3fbc22e6'],
  ['v/0a22d2d65401/js/leaders.js', 'ca53c861'],
  ['v/0a22d2d65401/js/main.js', '88889f5f'],
  ['v/0a22d2d65401/js/meta.js', 'c4ef8633'],
  ['v/0a22d2d65401/js/net.js', '35bb7f5d'],
  ['v/0a22d2d65401/js/render/animals.js', '385de10e'],
  ['v/0a22d2d65401/js/render/baseview.js', '40e7759f'],
  ['v/0a22d2d65401/js/render/battleview.js', '58d83528'],
  ['v/0a22d2d65401/js/render/desk.js', '79dd875e'],
  ['v/0a22d2d65401/js/render/fx.js', '529c977f'],
  ['v/0a22d2d65401/js/render/gfx.js', '5e7d7052'],
  ['v/0a22d2d65401/js/render/models.js', '3cd5d7be'],
  ['v/0a22d2d65401/js/render/portraits.gen.js', 'a9630b66'],
  ['v/0a22d2d65401/js/render/tex.js', 'fe217ab3'],
  ['v/0a22d2d65401/js/rng.js', '761566d1'],
  ['v/0a22d2d65401/js/sfx.js', '55ae2f4d'],
  ['v/0a22d2d65401/js/share.js', 'bb9679bb'],
  ['v/0a22d2d65401/js/stages.js', 'ce664cb3'],
  ['v/0a22d2d65401/js/store.js', '03ad359f'],
  ['v/0a22d2d65401/js/ui/icons.js', '9f4708f1'],
  ['v/0a22d2d65401/js/vsplay.js', '54dd4072'],
  ['v/0a22d2d65401/js/web.js', 'b31f08e6'],
  ['manifest.webmanifest', 'cb14af3c'],
  ['privacy.html', '43fccd7a'],
  ['streaming.html', 'ad3ec912'],
  ['v/0a22d2d65401/vendor/three/three.module.js', 'ce1fa418'],
];
const PREFIX = 'dsen-';
const CACHE = `${PREFIX}${VERSION}`;
const MARKS = '__ds-marks.json';
const abs = (u) => new URL(u, self.registration.scope).href;
const stable = (u) => /(^|\/)v\/[0-9a-f]{6,}\//.test(u) || /\.[0-9a-f]{8}\.woff2?$/.test(u);
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const have = await oldMarks();
    const marks = {};
    await Promise.all(PRECACHE.map(async ([u, mark]) => {
      const url = abs(u);
      marks[url] = mark;
      const from = have.get(mark);
      if (from) {
        try {
          const hit = await (await caches.open(from.cache)).match(from.url);
          if (hit) {
            const type = hit.headers.get('content-type');
            await cache.put(url, new Response(await hit.blob(), { status: 200, headers: type ? { 'content-type': type } : {} }));
            return;
          }
        } catch (err) {   }
      }
      const res = await fetch(new Request(url, { cache: stable(u) ? 'default' : 'reload' }));
      if (!res.ok) throw new Error(`${url} ${res.status}`);
      await cache.put(url, res);
    }));
    await cache.put(abs(MARKS), new Response(JSON.stringify(marks), { headers: { 'content-type': 'application/json' } }));
    await self.skipWaiting();
  })());
});
async function oldMarks() {
  const out = new Map();
  try {
    for (const name of await caches.keys()) {
      if (!name.startsWith(PREFIX) || name === CACHE) continue;
      const c = await caches.open(name);
      const hit = await c.match(abs(MARKS));
      if (!hit) continue;
      const marks = await hit.json();
      for (const url of Object.keys(marks)) if (!out.has(marks[url])) out.set(marks[url], { cache: name, url });
    }
  } catch (e) {   }
  return out;
}
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    const old = keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE);
    await Promise.all(old.map((k) => caches.delete(k)));
    await self.clients.claim();
    if (old.length) await tellPages();
  })());
});
function isGameUrl(href) {
  try {
    const scope = new URL(self.registration.scope).pathname;
    const p = new URL(href).pathname;
    return p === scope || p === `${scope}index.html`;
  } catch (e) { return false; }
}
async function tellPages() {
  try {
    const list = (await self.clients.matchAll({ type: 'window' })).filter((c) => isGameUrl(c.url));
    for (const c of list) { try { c.postMessage({ type: 'ds-update' }); } catch (e) {   } }
  } catch (e) {   }
}
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  const game = req.mode === 'navigate' && isGameUrl(url.href);
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(game ? abs('index.html') : req, { ignoreSearch: game });
    if (hit) return hit;
    const res = await fetch(req);
    if (res.status === 200 && res.type === 'basic') e.waitUntil(cache.put(req, res.clone()));
    return res;
  })());
});
