import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { zipSync } from "fflate";

export async function packageOffline(root) {
  const files = {};
  for (const entry of await readdir(root, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!entry.isFile()) continue;
    const filename = path.join(entry.parentPath, entry.name);
    const key = path.relative(root, filename).split(path.sep).join("/");
    files[key] = await readFile(filename);
  }
  await mkdir("build", { recursive: true });
  await writeFile("build/PatternCraft.zip", zipSync(files));
  console.log("Portable static site saved in build/PatternCraft.zip");
}
