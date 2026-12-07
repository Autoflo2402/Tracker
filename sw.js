// Kraft Tracker – Offline-Cache. Bei Änderungen an Dateien VERSION erhöhen.
const VERSION = 'kraft-v2';
const CFG = 'kraft-cfg'; // Erinnerungs-Einstellungen, von der App geschrieben
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== CFG).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Cache-first für alles (auch Google Fonts nach dem ersten Online-Start); Netz nur bei Cache-Miss.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: false }).then(hit => {
    if (hit) return hit;
    return fetch(e.request).then(res => {
      if (res && (res.ok || res.type === 'opaque')) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
      return res;
    }).catch(() => e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error());
  }));
});

// Hintergrund-Erinnerung (nur Android/Chrome, installierte App, nicht garantiert)
self.addEventListener('periodicsync', e => { if (e.tag === 'kraft-remind') e.waitUntil(remindFromCfg()); });
async function remindFromCfg() {
  try {
    const c = await caches.open(CFG); const r = await c.match('cfg.json'); if (!r) return;
    const cfg = await r.json();
    if (!cfg.remind || self.Notification.permission !== 'granted') return;
    const now = new Date(), pad = n => String(n).padStart(2, '0');
    const iso = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
    const hm = pad(now.getHours()) + ':' + pad(now.getMinutes());
    if (cfg.lastRemind === iso || (cfg.trained || []).includes(iso) || hm < cfg.time || !(cfg.days || []).includes(now.getDay())) return;
    await self.registration.showNotification('Kraft Tracker: Zeit fürs Studio', { body: 'Heute ist Trainingstag. Wochenziel: ' + cfg.goal + ' Trainings.', icon: 'icon-192.png', badge: 'icon-192.png', tag: 'kraft-daily' });
    cfg.lastRemind = iso;
    await c.put('cfg.json', new Response(JSON.stringify(cfg), { headers: { 'Content-Type': 'application/json' } }));
  } catch (err) {}
}
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) { if ('focus' in c) return c.focus(); }
    return self.clients.openWindow('./index.html');
  }));
});
