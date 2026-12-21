const cacheName = "research-pwa-5.3.3-web";
self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    await self.clients.claim();
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith("research-pwa-") && key !== cacheName).map(key => caches.delete(key)));
  })());
});
self.addEventListener("fetch", event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || req.headers.has("range")) return;
  if (url.pathname === "/api" || url.pathname.startsWith("/api/") || url.pathname === "/web-build.json") {
    event.respondWith(fetch(req, {cache:"no-store"}));
    return;
  }
  const page = req.mode === "navigate";
  if (!page && !["script","style","image","font","manifest"].includes(req.destination)) return;
  const shell = page && ["/","/index.html"].includes(url.pathname);
  const key = shell ? "/" : req;
  const network = fetch(req, page ? {cache:"no-store"} : {cache:"no-cache"});
  event.waitUntil(network.then(response => {
    if (!response.ok || response.redirected || (page && !shell)) return;
    if (!page && /no-store|private/i.test(response.headers.get("cache-control") || "")) return;
    const copy = response.clone();
    return caches.open(cacheName).then(cache => cache.put(key, copy));
  }).catch(() => {}));
  event.respondWith(network.catch(async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(key) || (page && await cache.match("/")) || Response.error();
  }));
});
