/* Kompass · Offline-Speicher. Die App startet aus dem Cache und holt Updates im Hintergrund. */
const V = 'ft-20';
const SHELL = ['./', './index.html', './coach.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('ft-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Schriften: einmal laden, dann aus dem Cache
  if (url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com') {
    e.respondWith(caches.open(V).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    }));
    return;
  }

  // Eigene Dateien: sofort aus dem Cache, im Hintergrund aktualisieren
  if (url.origin === location.origin) {
    const key = req.mode === 'navigate' ? './index.html' : req;
    e.respondWith(caches.open(V).then(async c => {
      const hit = await c.match(key, { ignoreSearch: true });
      const net = fetch(req).then(res => { if (res.ok) c.put(key, res.clone()); return res; }).catch(() => null);
      if (hit) { e.waitUntil(net); return hit; }
      return (await net) || new Response('Offline', { status: 503 });
    }));
  }
});

// Pausenende: das Script schickt eine leere Push-Nachricht, sobald die Pause vorbei ist.
// Ist Kompass gerade offen, piept die App selbst, dann braucht es keine Benachrichtigung.
self.addEventListener('push', e => {
  e.waitUntil((async () => {
    const cl = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (cl.some(c => c.visibilityState === 'visible')) return;
    let p = {};
    try { const r = await (await caches.open('kompass-pause')).match('./pause.json'); if (r) p = await r.json(); } catch (x) {}
    await self.registration.showNotification('Pause vorbei', {
      body: p.next ? 'Weiter: ' + p.next : 'Weiter geht es mit dem nächsten Satz',
      tag: 'pause', renotify: true, icon: './icon-192.png', vibrate: [250, 120, 250, 120, 250], timestamp: Date.now(),
    });
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cl => {
    const c = cl.find(x => x.url.startsWith(self.registration.scope)) || cl[0];
    return c ? c.focus() : self.clients.openWindow('./');
  }));
});
