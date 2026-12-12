import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const stage = path.join(root, ".pages-build");
const output = path.join(root, "out");
const basePath = process.env.BASE_PATH ?? "/embroidery-pattern-generator";

assert(
  basePath === "" || /^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+$/.test(basePath),
  "BASE_PATH must be empty or a slash-prefixed path without a trailing slash"
);

await rm(stage, { recursive: true, force: true });
await mkdir(stage);

try {
  for (const entry of [
    "app",
    "components",
    "lib",
    "public",
    "package.json",
    "next.config.ts",
    "postcss.config.mjs",
    "tsconfig.json",
  ]) {
    await cp(path.join(root, entry), path.join(stage, entry), {
      recursive: true,
      // Pages has no server; omit API routes only from the disposable copy.
      filter: (source) =>
        source !== path.join(root, "app", "api") &&
        path.basename(source) !== ".DS_Store",
    });
  }

  const result = spawnSync(
    process.execPath,
    [
      path.join(root, "node_modules", "next", "dist", "bin", "next"),
      "build",
      stage,
    ],
    {
      cwd: root,
      stdio: "inherit",
      env: {
        ...process.env,
        BASE_PATH: basePath,
        OUTPUT_MODE: "export",
      },
    }
  );
  if (result.error) throw result.error;
  assert.equal(
    result.status,
    0,
    `Pages build failed (${result.signal ?? result.status})`
  );

  const exported = path.join(stage, "out");
  for (const file of ["index.html", "upload/index.html", "404.html"]) {
    assert((await stat(path.join(exported, file))).isFile(), `Missing ${file}`);
  }
  await rm(output, { recursive: true, force: true });
  await cp(exported, output, {
    recursive: true,
    // Turbopack also emits a raw worker entry and an empty source map.
    // The browser loads the compiled worker chunks from _next/static/chunks.
    filter: (source) => !/\.(?:map|tsx?)$/.test(source),
  });
  await writeFile(path.join(output, ".nojekyll"), "");
  console.log(
    `GitHub Pages export ready in out/ (BASE_PATH=${JSON.stringify(basePath)})`
  );
} finally {
  await rm(stage, { recursive: true, force: true });
}
