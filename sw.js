/* يخزن هيكل التطبيق فقط. بيانات الأطباء والمناوبات لا تُحفظ على الجهاز إطلاقًا. */
const V = 'rota-gtest-perf2-20261230', FILES = ['./', 'config.js', 'net.js', 'app.css', 'app.js', 'core.js', 'icons.js', 'theme.js', 'manifest.webmanifest', 'app-192.png', 'kufi-arabic.woff2', 'kufi-latin.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V && x.startsWith('rota-gtest-')).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('./') : Response.error()))));
});

