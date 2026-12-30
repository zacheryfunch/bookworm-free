/* Lets Bookworm open without internet. Fresh copy when online, saved copy when not. The big .bin files are kept by keep.js. */
const BOX = 'bookworm-app-1';
const S = ['snap', 'look', 'help', 'taph', 'title', 'none', 'blur', 'bad'].flatMap(k => ['voice/say/fr-' + k + '.mp3', 'voice/say/en-' + k + '.mp3']);
const ALL = ['./', 'keep.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'fonts/andika-latin-400-normal.woff2', 'fonts/andika-latin-700-normal.woff2', 'fonts/baloo-2-latin-800-normal.woff2', 'reader/worker.js', 'reader/ocr.js', 'reader/layout.js', 'reader/letters.txt', 'voice/worker.js', 'voice/ort.js', 'voice/ort-loader.js', 'voice/speller.js', ...S];
addEventListener('install', e => e.waitUntil(caches.open(BOX).then(c => c.addAll(ALL)).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(clients.claim()));
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('.bin')) return;
  e.respondWith(fetch(e.request).then(r => { if (r.status === 200) { const k = r.clone(); caches.open(BOX).then(c => c.put(e.request, k)).catch(() => {}); } return r; }).catch(async () => (await caches.match(e.request, {ignoreSearch: true})) || (e.request.mode === 'navigate' ? caches.match('./') : Response.error())));
});
