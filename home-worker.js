// Only cache public files needed to reopen the homepage and read the saved
// county result. Feed responses, reviews and personal data stay out of here.
const scope = self.registration.scope;
const cacheName = "alertgap-home-v3:" + scope;
const home = new URL("index.html", scope).href;
const assets = new Set([
  "index.html", "style.css", "locale.css", "shell.css", "interior.css", "site-copy.js", "french-copy.js", "locale.js", "home-copy.js",
  "home.css", "assets/welcome-coast.webp", "assets/welcome-coast-mobile.webp",
  "prefs.js", "county-search.js",
  "live-feed.js", "resident-alerts.js", "app.js", "offline-shell.js"
].map(path => new URL(path, scope).href));

self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([...assets])));
});

self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  const key = url.origin + url.pathname;
  const cachedKey = key === scope && event.request.mode === "navigate" ? home : key;
  if (!assets.has(cachedKey)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    let response;
    try {
      response = await fetch(event.request);
    } catch (err) {
      const offline = await cache.match(cachedKey);
      if (offline) return offline;
      throw err;
    }
    if (response.ok && !response.redirected) {
      const copy = response.clone();
      event.waitUntil(cache.put(cachedKey, copy).catch(() => {}));
    }
    return response;
  })());
});
