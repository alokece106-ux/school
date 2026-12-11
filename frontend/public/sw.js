// ============================================
// JPID PUBLIC SCHOOL — Push Notification Service Worker
// ============================================
// Handles persistent Web Push notifications on Desktop Chrome,
// Android Chrome, and iOS Home Screen (16.4+) web apps, even
// when the website is closed or backgrounded.
// ============================================

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'JPID Public School',
    body: 'You have a new school notification.',
    url: '/',
    icon: '/favicon.png',
    badge: '/favicon.png',
    tag: 'jpid-school-notification',
    category: 'announcements',
    notificationId: null,
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = { ...payload, ...parsed };
      }
    } catch {
      try {
        const text = event.data.text();
        if (text) payload.body = text;
      } catch {
        // Ignore unparseable payload
      }
    }
  }

  const safeUrl =
    typeof payload.url === 'string' && payload.url.startsWith('/') ? payload.url : '/';

  const notificationOptions = {
    body: payload.body,
    icon: payload.icon || '/favicon.png',
    badge: payload.badge || '/favicon.png',
    tag: payload.tag || 'jpid-school-notification',
    renotify: true,
    vibrate: [150, 75, 150],
    data: {
      url: safeUrl,
      notificationId: payload.notificationId || null,
      category: payload.category || 'announcements',
    },
  };

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(payload.title || 'JPID Public School', notificationOptions),
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((clientList) => {
          for (const client of clientList) {
            try {
              client.postMessage({
                type: 'JPID_PUSH_RECEIVED',
                payload: {
                  notificationId: payload.notificationId,
                  category: payload.category,
                  url: safeUrl,
                },
              });
            } catch {
              // Ignore client postMessage errors
            }
          }
        }),
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const data = event.notification.data || {};
  const relativePath =
    typeof data.url === 'string' && data.url.startsWith('/') ? data.url : '/';
  const targetUrl = new URL(relativePath, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(async (clientList) => {
        for (const client of clientList) {
          if (client.url.startsWith(self.location.origin) && 'focus' in client) {
            try {
              if ('navigate' in client) {
                await client.navigate(targetUrl);
              }
              return await client.focus();
            } catch {
              // Fall back to opening a new window if navigate fails
            }
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
