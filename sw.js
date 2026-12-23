/* Offline-Start: Alle Dateien der App liegen auf dem Gerät. Die Version setzt ./version.sh vor jedem Hochladen. */
const V = 'planer-2358449f77';
const FILES = ['./', 'app.css', 'supabase.js', 'core.js', 'lesen.js', 'essen.js', 'ziele.js', 'ideen.js', 'store.js', 'gym.js', 'app.js', 'manifest.json', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'fonts/sofia-sans.woff2', 'fonts/sofia-sans-ext.woff2', 'fonts/sofia-sans-extra-condensed.woff2', 'fonts/sofia-sans-extra-condensed-ext.woff2'];
const fill = () => caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))));

self.addEventListener('install', e => e.waitUntil(fill().then(() => self.skipWaiting())));
// Unter derselben Adresse liegen auch andere Apps, deshalb nur eigene alte Versionen löschen
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('planer-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  const key = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(V).then(c => c.match(key, { ignoreSearch: true })).then(r => {
    if (r) return r;
    e.waitUntil(fill().catch(() => {})); // Zwischenspeicher wurde geleert: neu anlegen
    return fetch(e.request);
  }));
});
