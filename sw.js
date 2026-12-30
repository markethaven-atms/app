// Keeps a copy so the app still opens without a connection; always tries the network first.
const NAME = "atms-30";
const SHELL = ["./", "style.css", "app.js", "chart.js", "panels.js", "data.js", "link.js", "auth-client.js", "views.js", "view.html", "view.js", "grid.html", "grid.js", "seal.js", "config.js", "socket.io.min.js", "manifest.webmanifest", "icon-192.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(NAME).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== NAME).map(k => caches.delete(k)))).then(() => clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(NAME);
    try { const r = await fetch(e.request); if (r.ok) e.waitUntil(c.put(e.request, r.clone())); return r; }
    catch (err) { return await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === "navigate" && await c.match("./")) || Response.error(); }
  })());
});
