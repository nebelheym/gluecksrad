/* Replaces the app's service worker of /gluecksrad/next/: removes its caches, unregisters itself, sends open tabs to /gluecksrad/. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Workbox precache names contain the scope; only the caches of /next/ are removed.
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.includes('/gluecksrad/next/')).map((k) => caches.delete(k)));
      await self.registration.unregister();
      const clients = await self.clients.matchAll({ type: 'window' });
      for (const c of clients) c.navigate('/gluecksrad/' + new URL(c.url).hash).catch(() => {});
    })(),
  );
});
