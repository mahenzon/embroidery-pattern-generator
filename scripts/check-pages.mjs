import assert from "node:assert/strict";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

const output = path.resolve("out");
const basePath = process.env.BASE_PATH ?? "/embroidery-pattern-generator";

async function filesIn(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const filename = path.join(directory, entry.name);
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
  assert(
    !relative.split(path.sep).includes("api"),
    `Server API leaked into Pages: ${relative}`
  );
  assert(
    !/(^|[/\\])\.env(?:\.|$)|\.(?:map|tsx?)$/.test(relative),
    `Private/build source file in Pages: ${relative}`
  );
}

for (const route of ["index.html", "upload/index.html"]) {
  const html = await readFile(path.join(output, route), "utf8");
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
  `Pages artifact verified: home, upload, RSC, chunks, demo assets, base path "${basePath}".`
);
