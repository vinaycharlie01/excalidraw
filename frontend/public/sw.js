// The app has no service worker any more. This one replaces those that are
// still installed: it deletes what they cached, and removes itself.
self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.map((name) => caches.delete(name)));
      await self.registration.unregister();
      for (const client of await self.clients.matchAll()) {
        client.navigate(client.url);
      }
    })(),
  );
});
