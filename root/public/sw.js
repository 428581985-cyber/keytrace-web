const CACHE_PREFIX = "keytrace-web-";
const CACHE_NAME = CACHE_PREFIX + "fallback-v1";
const ENTRY_ASSETS = [];
const SHELL = [
  "/",
  "/en/",
  "/manifest.webmanifest",
  "/favicon.ico",
  ...ENTRY_ASSETS,
];

async function installShell() {
  const cache = await caches.open(CACHE_NAME);
  await cache.addAll(
    SHELL.map((path) => new Request(path, { cache: "reload" })),
  );
  for (const path of ["/", "/en/"]) {
    const response = await cache.match(path);
    await cache.put(path + "index.html", response);
  }
  await globalThis.skipWaiting();
}

globalThis.addEventListener("install", (event) =>
  event.waitUntil(installShell()),
);

async function activate() {
  const names = await caches.keys();
  await Promise.all(
    names
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map((name) => caches.delete(name)),
  );
  await globalThis.clients.claim();
}
globalThis.addEventListener("activate", (event) => event.waitUntil(activate()));

async function navigate(request, path) {
  try {
    return await fetch(request);
  } catch {
    const cache = await caches.open(CACHE_NAME);
    return (
      (await cache.match(
        path.startsWith("/en/") ? "/en/index.html" : "/index.html",
      )) ?? Response.error()
    );
  }
}

async function asset(request) {
  const cache = await caches.open(CACHE_NAME);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok && response.status !== 206 && !response.redirected) {
    try {
      await cache.put(request, response.clone());
    } catch {
      /* Storage quota may be exhausted. */
    }
  }
  return response;
}

globalThis.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (
    url.origin !== globalThis.location.origin ||
    ["127.0.0.1", "localhost", "api.github.com"].includes(url.hostname)
  )
    return;
  if (request.mode === "navigate")
    event.respondWith(navigate(request, url.pathname));
  else if (url.pathname.startsWith("/assets/") || SHELL.includes(url.pathname))
    event.respondWith(asset(request));
});
