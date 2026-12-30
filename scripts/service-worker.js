/* global release, files, integrity, preview */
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
    return [
      new URL(name, scope).pathname,
      { url: new URL(source, scope).href, integrity: integrity[name] },
    ];
  })
);

// A browser can evict cached entries without unregistering the worker.
// Verify the active release's own file list, never a waiting update's.
async function saveFiles(repair) {
  const cache = await caches.open(cacheName);
  const present = repair
    ? new Set((await cache.keys()).map((request) => request.url))
    : null;
  const requests = [];
  for (const { url, integrity } of resources.values()) {
    if (present?.has(url)) continue;
    requests.push(
      new Request(url, {
        cache: "reload",
        credentials: "same-origin",
        integrity,
      })
    );
  }
  // addAll commits atomically. Integrity prevents a 200 error page or a
  // file from another deployment from silently replacing a missing asset.
  if (requests.length) await cache.addAll(requests);
}

self.addEventListener("install", (event) => {
  event.waitUntil(saveFiles(false));
});

let repair;
self.addEventListener("message", (event) => {
  const [reply] = event.ports;
  if (
    event.data !== "verify-offline" ||
    !reply ||
    !event.source?.url?.startsWith(scope)
  )
    return;
  repair ??= saveFiles(true).finally(() => {
    repair = undefined;
  });
  event.waitUntil(
    repair.then(
      () => reply.postMessage(true),
      () => reply.postMessage(false)
    )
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
  const resource = resources.get(path);
  if (resource) event.respondWith(respond(request, resource.url, url));
});
