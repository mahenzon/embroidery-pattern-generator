/* global release, files, preview */
// The build prefixes this script with the release hash and a list of public
// files. Relative URLs keep separate installs on a shared Pages host isolated.
const scope = self.registration.scope;
const namespace = "patterncraft:" + scope + ":";
const cacheName = namespace + release;
const resources = new Map(
  files.map((name) => {
    const source = preview
      ? "offline-preview/" + (name.endsWith("/") ? name + "index.html" : name)
      : name;
    return [new URL(name, scope).pathname, new URL(source, scope).href];
  })
);

self.addEventListener("install", (event) => {
  // addAll is atomic. A broken or interrupted update must never replace a
  // working copy, especially on a device with unreliable connectivity.
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      const requests = Array.from(
        resources.values(),
        (url) =>
          new Request(url, { cache: "reload", credentials: "same-origin" })
      );
      await cache.addAll(requests);
    })()
  );
});

self.addEventListener("activate", (event) => {
  // Let older tabs finish their work before activating the next release.
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith(namespace) && key !== cacheName)
          await caches.delete(key);
      }
      await self.clients.claim();
    })()
  );
});

async function respond(request, key, url) {
  // A dev server still needs live navigation for hot reloading. Its production
  // snapshot is a fallback when the server stalls or the device goes offline.
  if (
    preview &&
    request.mode === "navigate" &&
    url.searchParams.get("snapshot") !== "1"
  ) {
    // An explicit preview should stay on the same build when following a
    // link between home and the editor, even with a stale VM file watcher.
    if (
      request.referrer.startsWith(scope) &&
      new URL(request.referrer).searchParams.get("snapshot") === "1"
    ) {
      url.searchParams.set("snapshot", "1");
      return Response.redirect(url, 307);
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    try {
      const response = await fetch(request, { signal: controller.signal });
      // Some VM file watchers keep serving pre-PWA HTML after a rebuild.
      if (
        response.ok &&
        (await response.clone().text()).includes('rel="manifest"')
      )
        return response;
    } catch {
      // Continue with the last complete snapshot.
    } finally {
      clearTimeout(timeout);
    }
  }
  const cached = await caches.match(key, { cacheName, ignoreVary: true });
  if (!cached) return fetch(request);
  // A cached response carries its original URL, without the per-worker
  // ?params=... bootstrap. A fresh response inherits the request URL.
  if (
    request.destination === "worker" ||
    request.destination === "sharedworker"
  ) {
    return new Response(cached.body, { headers: cached.headers });
  }
  return cached;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || request.headers.has("range")) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Query parameters select an editor step in the same static HTML. Never
  // serve HTML to Next's RSC requests, APIs or requests outside this app.
  let path = url.pathname;
  const root = new URL(scope).pathname;
  if (path === root || path === root + "index.html") {
    if (request.mode !== "navigate") return;
    path = root;
  } else if (
    [root + "upload", root + "upload/", root + "upload/index.html"].includes(
      path
    )
  ) {
    if (request.mode !== "navigate") return;
    path = resources.has(root + "upload/") ? root + "upload/" : root + "upload";
  }
  const key = resources.get(path);
  if (key) event.respondWith(respond(request, key, url));
});
