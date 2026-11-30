// Garde l'application disponible hors connexion. Les données, elles, sont gérées par Firestore.
const CACHE = "lss-v34";
const SHELL = ["./", "./index.html", "./app.js", "./config.js", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/icon-maskable-512.png", "./icons/logo-160.png", "./icons/logo-pdf.png", "./report.js", "./pieces.js", "./motion.js", "./scan.js", "./pieces-pdf.js", "./carte.js", "./icons/filigrane.jpg"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  const own = u.origin === location.origin;
  const lib = u.hostname === "www.gstatic.com" || u.hostname.endsWith("fonts.googleapis.com") || u.hostname === "fonts.gstatic.com" || u.hostname === "cdnjs.cloudflare.com";
  if (!own && !lib) return; // Firestore et la connexion passent directement
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try { const r = await fetch(e.request); if (r.ok || r.type === "opaque") c.put(e.request, r.clone()); return r; }
    catch (x) { return (await c.match(e.request)) || (await c.match("./index.html")); }
  })());
});
