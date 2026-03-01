// TrackTFL Service Worker v1
const CACHE = 'tracktfl-v1';
const STATIC = ['/', '/index.html', '/manifest.json'];

// ── Install ──────────────────────────────────
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(STATIC))
  );
  self.skipWaiting();
});

// ── Activate ─────────────────────────────────
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// ── Fetch (network-first, fallback cache) ────
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then(res => {
        const clone = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, clone));
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});

// ── Push Notifications ───────────────────────
self.addEventListener('push', e => {
  const data = e.data?.json() ?? {};
  const { title = 'TrackTFL Alert', body = '', type = 'general', reportId } = data;

  const options = {
    body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    vibrate: type === 'inspector' ? [200, 100, 200, 100, 200] : [200],
    tag: reportId ?? 'tracktfl',
    renotify: true,
    requireInteraction: type === 'inspector',
    data: { reportId, type, url: '/' },
    actions: type === 'inspector'
      ? [
          { action: 'still_there', title: '🎫 Still there' },
          { action: 'gone',        title: '✅ They\'ve gone' }
        ]
      : [
          { action: 'confirm', title: '✓ Confirm' },
          { action: 'dismiss', title: 'Dismiss' }
        ]
  };

  e.waitUntil(self.registration.showNotification(title, options));
});

// ── Notification Click ───────────────────────
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const { action } = e;
  const { reportId, type } = e.notification.data ?? {};

  if (action === 'still_there' || action === 'confirm') {
    // Post confirmation back to app
    e.waitUntil(
      self.clients.matchAll({ type: 'window' }).then(clients => {
        if (clients.length) {
          clients[0].postMessage({ type: 'CONFIRM_REPORT', reportId });
          clients[0].focus();
        } else {
          self.clients.openWindow(`/?confirm=${reportId}`);
        }
      })
    );
  } else if (action === 'gone') {
    e.waitUntil(
      self.clients.matchAll({ type: 'window' }).then(clients => {
        if (clients.length) {
          clients[0].postMessage({ type: 'DENY_REPORT', reportId });
        }
      })
    );
  } else {
    // Just open the app
    e.waitUntil(
      self.clients.matchAll({ type: 'window' }).then(clients => {
        if (clients.length) { clients[0].focus(); }
        else { self.clients.openWindow('/'); }
      })
    );
  }
});
