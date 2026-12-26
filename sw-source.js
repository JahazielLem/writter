const prefix = "writter:" + self.registration.scope + ":";
const cacheName = prefix + VERSION;
const address = (path) => new URL(path, self.registration.scope).href;
const allowed = new Set(ASSETS.map(address));
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      await cache.addAll(
        ASSETS.filter((path) => !path.startsWith("dictionaries/")).map(
          (path) => new Request(address(path), { cache: "reload" }),
        ),
      );
      // Keep languages previously used on this device available after an update.
      for (const name of await caches.keys()) {
        if (name === cacheName || !name.startsWith(prefix)) continue;
        const previous = await caches.open(name);
        for (const req of await previous.keys()) {
          if (
            allowed.has(req.url) &&
            req.url.startsWith(address("dictionaries/"))
          )
            await cache.add(new Request(req, { cache: "reload" }));
        }
      }
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== cacheName)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  url.search = "";
  url.hash = "";
  const key =
    url.href === self.registration.scope ? address("index.html") : url.href;
  if (!allowed.has(key)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      const hit = await cache.match(key);
      if (hit) return hit;
      const response = await fetch(key);
      if (response.ok) await cache.put(key, response.clone());
      return response;
    })(),
  );
});
