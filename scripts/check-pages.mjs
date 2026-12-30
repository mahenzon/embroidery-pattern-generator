import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

const output = path.resolve("out");
const basePath = process.env.BASE_PATH ?? "/embroidery-pattern-generator";

async function filesIn(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const filename = path.join(directory, entry.name);
      // The upload action dereferences links when creating the Pages archive.
      assert(!entry.isSymbolicLink(), `Unexpected symlink: ${filename}`);
      return entry.isDirectory() ? filesIn(filename) : [filename];
    })
  );
  return nested.flat();
}

async function assertFile(filename) {
  const info = await stat(filename);
  assert(info.isFile(), `Missing static file: ${filename}`);
  return info;
}

await assertFile(path.join(output, ".nojekyll"));
const files = await filesIn(output);
assert(
  files.some(
    (filename) =>
      filename.includes(`${path.sep}_next${path.sep}static${path.sep}`) &&
      filename.endsWith(".js")
  ),
  "Missing client JavaScript chunks"
);
assert(
  files.some((filename) =>
    /^turbopack-worker-.+\.js$/.test(path.basename(filename))
  ),
  "Missing compiled chart worker"
);
assert(
  files.some(
    (filename) =>
      filename.includes(`${path.sep}upload${path.sep}`) &&
      filename.endsWith(".txt")
  ),
  "Missing upload route RSC payload"
);

for (const filename of files) {
  const relative = path.relative(output, filename);
  const parts = relative.split(path.sep);
  assert(
    relative === ".nojekyll" || !parts.some((part) => part.startsWith(".")),
    `Unexpected hidden file in Pages: ${relative}`
  );
  assert(!parts.includes("api"), `Server API leaked into Pages: ${relative}`);
  assert(
    !/^(?:offline-preview[/\\]|dev-sw\.js$)|\.(?:map|tsx?)$/.test(relative),
    `Private/build source file in Pages: ${relative}`
  );
}

for (const route of ["index.html", "upload/index.html", "404.html"]) {
  const html = await readFile(path.join(output, route), "utf8");
  assert(html.includes(`href="${basePath}/"`), `Missing home link: ${route}`);
  if (route === "index.html") {
    for (const suffix of ["upload/", "upload/?tab=demo"]) {
      assert(
        html.includes(`href="${basePath}/${suffix}"`),
        `Missing editor link: ${suffix}`
      );
    }
  }
  assert(
    html.includes(`rel="manifest" href="${basePath}/manifest.webmanifest"`)
  );
  assert(
    html.includes(`rel="icon" href="${basePath}/icon.svg"`),
    `Missing scoped favicon in ${route}, browser would request /favicon.ico`
  );
  assert(
    html.includes(
      `rel="apple-touch-icon" href="${basePath}/icons/stitch-180.png"`
    )
  );
  let checked = 0;
  for (const match of html.matchAll(
    /\b(?:src|href)="([^"#?]+)(?:[?#][^"]*)?"/g
  )) {
    const url = match[1].replaceAll("&amp;", "&");
    if (!url.startsWith("/")) continue;
    assert(
      !url.startsWith("//"),
      `Unexpected protocol-relative reference: ${url}`
    );
    assert(
      !basePath || url.startsWith(`${basePath}/`),
      `Reference bypasses Pages base path: ${url}`
    );
    const relative = decodeURIComponent(url.slice(basePath.length)).replace(
      /^\//,
      ""
    );
    const resolved = path.resolve(output, relative);
    assert(
      resolved.startsWith(`${output}${path.sep}`) || resolved === output,
      `Reference escapes output: ${url}`
    );
    const info = await stat(resolved);
    if (info.isDirectory()) await assertFile(path.join(resolved, "index.html"));
    else assert(info.isFile(), `Missing exported reference: ${url}`);
    checked += 1;
  }
  assert(checked > 0, `No local references verified in ${route}`);
}

// Verify the published worker, independently of the generator's file list.
const script = await readFile(path.join(output, "sw.js"), "utf8");
const precache = new Set(JSON.parse(script.match(/^const files = (.+);$/m)[1]));
const integrity = JSON.parse(script.match(/^const integrity = (.+);$/m)[1]);
assert(script.includes("const preview = false;"));
const manifest = JSON.parse(
  await readFile(path.join(output, "manifest.webmanifest"), "utf8")
);
assert.equal(manifest.lang, "en");
const russian = JSON.parse(
  await readFile(path.join(output, "manifest.ru.webmanifest"), "utf8")
);
assert.equal(russian.lang, "ru");
for (const key of ["scope", "id", "icons", "display"])
  assert.deepEqual(russian[key], manifest[key]);
assert.equal(manifest.display, "standalone");
for (const key of ["scope", "id"]) assert.equal(manifest[key], "./");
for (const { lang, start_url, shortcuts } of [manifest, russian]) {
  assert.equal(start_url, `./?lang=${lang}`);
  assert.deepEqual(
    shortcuts.map((shortcut) => shortcut.url).sort(),
    [`./upload/?lang=${lang}`, `./upload/?tab=demo&lang=${lang}`],
    "App shortcuts must open the editor in the installation language"
  );
}
for (const key of [
  "./",
  "upload/",
  "manifest.webmanifest",
  "manifest.ru.webmanifest",
  "icon.svg",
  "icons/stitch-180.png",
  "assets/landing/ginger-cat.webp",
  "assets/landing/sunset.svg",
])
  assert(precache.has(key), `Missing offline file: ${key}`);
for (const filename of files) {
  const name = path.relative(output, filename).split(path.sep).join("/");
  if (
    /^(_next\/static\/.*\.(js|css|woff2?|wasm)|assets\/(?:demo|landing)\/.*\.(?:svg|webp))$/.test(
      name
    )
  )
    assert(precache.has(name), `Not available offline: ${name}`);
}
for (const name of precache) {
  assert(
    /^(\.\/|upload\/|icons\/|assets\/(?:demo|landing)\/|_next\/static\/|manifest(\.ru)?\.webmanifest$|icon\.svg$|favicon\.ico$)/.test(
      name
    )
  );
  const file = path.join(output, name, name.endsWith("/") ? "index.html" : "");
  await assertFile(file);
  assert.equal(
    integrity[name],
    "sha256-" +
      createHash("sha256")
        .update(await readFile(file))
        .digest("base64"),
    `Stale offline resource: ${name}`
  );
}
for (const size of [192, 512]) {
  const icon = manifest.icons.find(
    (entry) => entry.sizes === `${size}x${size}` && !entry.purpose
  );
  assert(icon && precache.has(icon.src.slice(2)));
  const png = await readFile(path.join(output, icon.src));
  assert.equal(png.readUInt32BE(16), size);
  assert.equal(png.readUInt32BE(20), size);
}
assert(manifest.icons.some((entry) => entry.purpose === "maskable"));

for (const filename of await filesIn(path.resolve("public/assets/demo"))) {
  if (path.basename(filename) === ".DS_Store") continue;
  const relative = path.relative(path.resolve("public"), filename);
  const exported = await readFile(path.join(output, relative));
  assert.deepEqual(
    exported,
    await readFile(filename),
    `Demo asset changed or missing: ${relative}`
  );
}

console.log(
  `Pages artifact verified: home, upload, 404, RSC, chunks, demos, offline files, base path "${basePath}".`
);
