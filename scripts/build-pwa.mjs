import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const template = new URL("./service-worker.js", import.meta.url);

async function assets(directory, prefix, extension) {
  const names = await readdir(directory, { recursive: true });
  return names
    .filter((name) => extension.test(name))
    .map((name) => [
      prefix + name.split(path.sep).join("/"),
      path.join(directory, name),
    ]);
}

// Both the static export and next start must cache chunks for features the
// user hasn't opened yet, including Web Workers and the embedded PDF fonts.
export async function writeWorker(
  root,
  { server = false, preview = false } = {}
) {
  const publicDir = server ? path.join(root, "public") : root;
  const pages = server ? path.join(root, ".next/server/app") : root;
  const chunks = path.join(root, server ? ".next/static" : "_next/static");
  const entries = [
    ["./", path.join(pages, "index.html")],
    [
      server ? "upload" : "upload/",
      path.join(pages, server ? "upload.html" : "upload/index.html"),
    ],
    ["manifest.webmanifest", path.join(publicDir, "manifest.webmanifest")],
    [
      "manifest.ru.webmanifest",
      path.join(publicDir, "manifest.ru.webmanifest"),
    ],
    ...["icon.svg", "favicon.ico"].map((name) => [
      name,
      path.join(pages, name + (server ? ".body" : "")),
    ]),
    ...(await assets(path.join(publicDir, "icons"), "icons/", /\.png$/)),
    ...(await assets(
      path.join(publicDir, "assets/demo"),
      "assets/demo/",
      /\.svg$/
    )),
    ...(await assets(
      chunks,
      "_next/static/",
      /\.(?:js|css|woff2?|png|webp|svg|ico|wasm)$/
    )),
  ].sort(([a], [b]) => a.localeCompare(b, "en"));
  const names = entries.map(([name]) => name);
  assert(
    names.some((name) => name.includes("turbopack-worker-")),
    "Missing worker bundle"
  );
  assert(
    names.some((name) => name.endsWith(".css")),
    "Missing styles"
  );
  const source = await readFile(template, "utf8");
  const hash = createHash("sha256")
    .update(source)
    .update(JSON.stringify({ preview, names }));
  let bytes = 0;
  const integrity = {};
  for (const [name, file] of entries) {
    const data = await readFile(file);
    hash.update(data);
    bytes += data.length;
    // next start may transform its HTML at request time. Every other
    // resource, including the static export's documents, is byte-stable.
    if (!server || !file.endsWith(".html"))
      integrity[name] =
        "sha256-" + createHash("sha256").update(data).digest("base64");
  }
  hash.update(JSON.stringify(integrity));
  const release = hash.digest("hex").slice(0, 20);
  const target = preview ? "public/dev-sw.js" : path.join(publicDir, "sw.js");
  await writeFile(
    target,
    `const release = "${release}";\nconst preview = ${preview};\nconst files = ${JSON.stringify(names)};\nconst integrity = ${JSON.stringify(integrity)};\n${source}`
  );
  console.log(
    `Offline release ${release}: ${names.length} files, ${(bytes / 1048576).toFixed(2)} MiB`
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await writeWorker(process.cwd(), { server: true });
}
