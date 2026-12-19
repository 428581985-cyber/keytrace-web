self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// Pass-through network fetch so deployments are always fresh while keeping PWA installable.
self.addEventListener("fetch", () => {});
