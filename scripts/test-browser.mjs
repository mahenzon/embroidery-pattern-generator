import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";

const origin = "http://localhost:8080";
const session = "pc-" + process.pid;
const preview = readFileSync("public/dev-sw.js", "utf8");
const release = preview.match(/^const release = "(\w+)";/m)?.[1];
if (!release) throw new Error("Run npm run build:offline before testing");

function run(...args) {
  // A local CLI also works offline. Otherwise npm resolves the same CLI
  // used in the manual smoke instructions, without installing it globally.
  const cli = process.env.PLAYWRIGHT_CLI;
  const command = cli
    ? [cli]
    : [
        process.execPath,
        process.env.npm_execpath,
        "exec",
        "--yes",
        "--",
        "@playwright/cli@0.1.27",
      ];
  const { stdout, status, error } = spawnSync(
    command[0],
    [...command.slice(1), "-s=" + session, ...args, "--json"],
    { encoding: "utf8", timeout: 180000, stdio: ["ignore", "pipe", "inherit"] }
  );
  if (error) throw error;
  if (status !== 0) throw new Error(stdout || "playwright-cli failed");
  const response = JSON.parse(stdout);
  if (response.isError || response.error)
    throw new Error(response.error ?? stdout);
  return response.result;
}

function smoke(name) {
  console.log("Running " + name);
  const result = run("run-code", "--filename=scripts/" + name);
  if (!result) throw new Error("No result from " + name);
  const value = JSON.parse(result);
  console.log(Array.isArray(value) ? value.length + " cases passed" : value);
}

run("open", origin + "/offline-preview/open.html?snapshot=1");
try {
  // Exercise an uncached editor visit first. A working development server
  // may still be serving old application code when a VM misses a file change.
  run(
    "run-code",
    `async page => {
    await page.waitForURL("${origin}/?snapshot=1", { timeout: 90000 });
    const versions = await page.evaluate(() => caches.keys());
    if (!versions.includes("patterncraft:${origin}/:${release}"))
      throw new Error("The browser loaded a different build. Rebuild the offline preview.");
    return true;
  }`
  );
  console.log("Verified snapshot " + release);
  smoke("smoke-offline.js");
  for (const file of readdirSync("scripts").sort()) {
    if (/^smoke-[a-z-]+\.js$/.test(file) && file !== "smoke-offline.js")
      smoke(file);
  }
} finally {
  run("close");
}
