// Imported by the generated service worker. At the switchover this worker replaced the old Glücksrad
// service worker (same URL, `sw.js`); its caches `gluecksrad-v*` are no longer needed.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('gluecksrad-v')).map((k) => caches.delete(k)))),
  );
});
