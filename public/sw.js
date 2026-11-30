// Minimal service worker. Caches ONLY: the static offline page + icon, and immutable /_next/static/* assets.
// Everything else goes straight to the network, uncached: /api/*, cross-origin (R2 blobs), non-GET,
// Server Actions (Next-Action header), RSC payloads (RSC header / _rsc param) and any HTML page
// (may contain user data). Decrypted documents are blob: URLs created in-page and never reach the SW.
const V = "famdocs-v2"; // bump when cached assets (offline page, icon) change
const OFFLINE = "/offline.html";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll([OFFLINE, "/icon-192.png"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const r = e.request;
  const u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== self.location.origin) return;
  if (u.pathname.startsWith("/api/") || r.headers.has("Next-Action") || r.headers.has("RSC") || u.searchParams.has("_rsc")) return;

  if (u.pathname.startsWith("/_next/static/")) {
    // Hashed filenames are immutable: cache-first is safe.
    e.respondWith(
      caches.match(r).then(
        (hit) => hit || fetch(r).then((res) => {
          if (res.ok) { const copy = res.clone(); caches.open(V).then((c) => c.put(r, copy)); }
          return res;
        }),
      ),
    );
  } else if (r.mode === "navigate") {
    // Network-first; the page itself is never stored, only the static fallback is served when offline.
    e.respondWith(fetch(r).catch(() => caches.match(OFFLINE)));
  }
});
