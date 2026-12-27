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

const KNOWN_SHELL_ROUTES = new Set([
  "/",
  "/index.html",
  "/help",
  "/help/",
  "/profile",
  "/profile/",
  "/keytrace",
  "/keytrace/",
  "/en",
  "/en/",
  "/en/index.html",
  "/en/help",
  "/en/help/",
  "/en/profile",
  "/en/profile/",
  "/en/keytrace",
  "/en/keytrace/",
]);

function normalizeShellCacheKey(pathname) {
  const clean = pathname.replace(/\/+$/, "") || "/";
  if (clean === "/index.html") return "/";
  if (clean === "/en" || clean === "/en/index.html") return "/en/";
  return clean;
}

async function installShell() {
  const cache = await caches.open(CACHE_NAME);
  await cache.addAll(
    SHELL.map((path) => new Request(path, { cache: "reload" })),
  );
  for (const path of ["/", "/en/"]) {
    const response = await cache.match(path);
    if (response) {
      await cache.put(path + "index.html", response);
    }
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

async function navigate(event, request, path) {
  if (!KNOWN_SHELL_ROUTES.has(path)) {
    return fetch(request);
  }
  const cache = await caches.open(CACHE_NAME);
  const cacheKey = normalizeShellCacheKey(path);
  const fallbackKey = path.startsWith("/en") ? "/en/" : "/";
  const cached =
    (await cache.match(cacheKey)) ?? (await cache.match(fallbackKey));

  const networkUpdate = fetch(request)
    .then(async (response) => {
      if (response.ok && response.status === 200 && !response.redirected) {
        try {
          await cache.put(cacheKey, response.clone());
        } catch {
          /* Storage quota may be exhausted. */
        }
      }
      return response;
    })
    .catch(() => null);

  if (cached) {
    event.waitUntil(networkUpdate);
    return cached;
  }

  const fresh = await networkUpdate;
  return fresh ?? Response.error();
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
    event.respondWith(navigate(event, request, url.pathname));
  else if (url.pathname.startsWith("/assets/") || SHELL.includes(url.pathname))
    event.respondWith(asset(request));
});
