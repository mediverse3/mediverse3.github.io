/* Mediverse service worker.
   Keeps the app shell on the device so the site opens with no internet,
   keeps the Firebase SDK modules the app imports, and serves the files the
   student saved with "Save offline" (cache name: mediverse-files).
   Everything else goes to the network as usual. */

var SHELL = 'mv-shell-v9';
var FILES = 'mediverse-files';
var SHELL_FILES = [
  './', 'index.html', 'app.js', 'fb.js', 'firebase-config.js',
  'pdf.min.js', 'pdf.worker.min.js', 'pdf-lib.min.js',
  'logo.png', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest'
];

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(SHELL).then(function (c) {
    return Promise.all(SHELL_FILES.map(function (u) {
      return c.add(new Request(u, { cache: 'reload' })).catch(function () {});
    }));
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.map(function (k) {
      if (k !== SHELL && k !== FILES && k.indexOf('mv-shell') === 0) return caches.delete(k);
      return null;
    }));
  }).then(function () { return self.clients.claim(); }));
});

function putInShell(req, res) {
  if (!res || !res.ok) return;
  var copy = res.clone();
  caches.open(SHELL).then(function (c) { c.put(req, copy); }).catch(function () {});
}

/* page loads: network first, so a new upload shows up, cache when offline */
function netFirst(req, fallback) {
  return fetch(req).then(function (res) {
    putInShell(req, res);
    return res;
  }).catch(function () {
    return caches.match(req).then(function (hit) {
      if (hit) return hit;
      return caches.match(fallback || 'index.html').then(function (h2) {
        if (h2) return h2;
        return caches.open(SHELL).then(function (c) {
          return c.match('./').then(function (h3) { return h3 || Response.error(); });
        });
      });
    });
  });
}

/* versioned third-party modules: cache first */
function cacheFirst(req) {
  return caches.match(req).then(function (hit) {
    if (hit) return hit;
    return fetch(req).then(function (res) {
      putInShell(req, res);
      return res;
    });
  });
}

/* images and the manifest: answer from cache, refresh in the background */
function staleWhileRevalidate(req) {
  return caches.match(req).then(function (hit) {
    var net = fetch(req).then(function (res) {
      putInShell(req, res);
      return res;
    }).catch(function () { return hit; });
    return hit || net;
  });
}

/* files saved offline by the app, then the network */
function fileFirst(req) {
  return caches.open(FILES).then(function (c) {
    return c.match(req);
  }).then(function (hit) {
    return hit || fetch(req);
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);

  if (req.mode === 'navigate') { e.respondWith(netFirst(req, 'index.html')); return; }

  if (url.origin === self.location.origin) {
    if (/\.(js|html)$/i.test(url.pathname) || url.pathname === '/' || url.pathname === '') {
      e.respondWith(netFirst(req, null));
      return;
    }
    e.respondWith(staleWhileRevalidate(req));
    return;
  }

  if (url.hostname === 'www.gstatic.com' || url.hostname === 'gstatic.com') {
    e.respondWith(cacheFirst(req));
    return;
  }

  /* Firebase auth and Firestore talk to the network directly */
  if (/googleapis\.com$|firebaseio\.com$|cloudfunctions\.net$/.test(url.hostname)) return;

  e.respondWith(fileFirst(req));
});

self.addEventListener('push', function (e) {
  var j = {};
  try { j = e.data ? e.data.json() : {}; } catch (x) { try { j = { data: { body: e.data.text() } }; } catch (y) {} }
  var d = j.data || j.notification || {};
  var title = d.title || 'Mediverse';
  e.waitUntil(Promise.all([
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }),
    caches.open('mv-prefs').then(function (c) { return c.match('mv-silent'); }).catch(function () { return null; })
  ]).then(function (r) {
    var list = r[0], silent = !!r[1];
    var visible = list.some(function (c) { return c.visibilityState === 'visible'; });
    if (visible && d.kind === 'dm') return;
    var o = {
      body: d.body || '', icon: 'icon-192.png', badge: 'icon-192.png',
      tag: d.tag || 'mv', renotify: true,
      data: { link: d.link || '' }
    };
    if (silent) o.silent = true; else o.vibrate = [200, 100, 200];
    return self.registration.showNotification(title, o);
  }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) { if ('focus' in list[i]) return list[i].focus(); }
    if (self.clients.openWindow) return self.clients.openWindow('./' + ((e.notification.data && e.notification.data.link) || ''));
  }));
});
