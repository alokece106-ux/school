// ============================================
// JPID PUBLIC SCHOOL — Push Notification Service Worker
// ============================================
// Handles persistent Web Push notifications on Desktop Chrome,
// Android Chrome, and iOS Home Screen (16.4+) web apps, even
// when the website is closed or backgrounded.
// ============================================

const CATEGORY_DEFAULT_ROUTES = {
  fees: '/fee-portal',
  attendance: '/student/attendance',
  examinations: '/student/dashboard',
  academics: '/student/dashboard',
  announcements: '/student/dashboard',
  events: '/student/dashboard',
  complaints: '/complaints',
  security: '/student/dashboard',
  administrative: '/student/dashboard',
};

function resolveSameOriginPath(rawUrl, category) {
  let candidate = typeof rawUrl === 'string' ? rawUrl.trim() : '';

  if (!candidate || candidate === '/') {
    if (category && CATEGORY_DEFAULT_ROUTES[category]) {
      candidate = CATEGORY_DEFAULT_ROUTES[category];
    } else {
      candidate = '/student/dashboard';
    }
  }

  try {
    const parsed = new URL(candidate, self.location.origin);
    if (parsed.origin !== self.location.origin) {
      return '/student/dashboard';
    }
    return parsed.pathname + parsed.search + parsed.hash;
  } catch {
    return '/student/dashboard';
  }
}

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'JPID Public School',
    body: 'You have a new school notification.',
    url: '/student/dashboard',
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

  const safePath = resolveSameOriginPath(payload.url, payload.category);

  const notificationOptions = {
    body: payload.body,
    icon: payload.icon || '/favicon.png',
    badge: payload.badge || '/favicon.png',
    tag: payload.tag || 'jpid-school-notification',
    renotify: true,
    vibrate: [150, 75, 150],
    data: {
      url: safePath,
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
                  url: safePath,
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
  const relativePath = resolveSameOriginPath(data.url, data.category);
  const targetUrl = new URL(relativePath, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(async (clientList) => {
        for (const client of clientList) {
          if (client.url.startsWith(self.location.origin) && 'focus' in client) {
            try {
              const focusedClient = await client.focus();
              try {
                focusedClient.postMessage({
                  type: 'JPID_NAVIGATE',
                  url: relativePath,
                });
              } catch {
                // Ignore postMessage failure
              }
              if ('navigate' in focusedClient && focusedClient.url !== targetUrl) {
                await focusedClient.navigate(targetUrl).catch(() => undefined);
              }
              return focusedClient;
            } catch {
              // Fall through to openWindow if focusing/navigating existing client fails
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
