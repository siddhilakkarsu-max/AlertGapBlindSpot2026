// Only caches public files needed to reopen the main page and never alerts or reviews or personal
// data
const scope = self.registration.scope;
const cacheName = "alertgap-home-v12:" + scope;
const home = new URL("index.html", scope).href;
const assets = new Set([
  "index.html", "style.css", "locale.css", "shell.css", "interior.css", "site-copy.js", "french-copy.js", "languages.js", "interface-copy.js", "interface-live.js", "locale.js",
  "alerts.html", "welcome.html", "home.css", "welcome-copy.js", "welcome-tools.js",
  "assets/welcome-coast.webp", "assets/welcome-coast-mobile.webp", "data/national-counts.json",
  "prefs.js", "county-search.js", "data/county-names.json",
  "live-feed.js", "live-translation.js", "resident-alerts.js", "resident-language.js", "notification-signup.js", "resident-page.js", "resident-copy.js", "resident.css", "offline-shell.js", "alert-sim.js", "data/fcc_templates.json"
].map(path => new URL(path, scope).href));

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...assets]);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => event.waitUntil((async () => {
  await Promise.all(["alertgap-home-v1:", "alertgap-home-v2:", "alertgap-home-v3:", "alertgap-home-v4:", "alertgap-home-v5:", "alertgap-home-v6:", "alertgap-home-v7:", "alertgap-home-v8:", "alertgap-home-v9:", "alertgap-home-v10:", "alertgap-home-v11:"].map(prefix => caches.delete(prefix + scope)));
  await self.clients.claim();
})()));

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

// Opens AlertGap on the right page when someone taps a simulated alert notification
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = event.notification.data?.url;
  if (!target || new URL(target).origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({type: "window", includeUncontrolled: true});
    const same = open.find(client => client.url.startsWith(scope));
    if (same) {
      await same.focus();
      return same.navigate(target);
    }
    return self.clients.openWindow(target);
  })());
});
