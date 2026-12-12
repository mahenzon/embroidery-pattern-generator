import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { DMC_CATALOG } from "../lib/dmc-catalog";

const products = [
  ["mouline-special", "117MC-E", ["Mouliné Spécial", "Variegated"]],
  ["mouline-color-variations", "417F-E", ["Color Variations"]],
  ["mouline-coloris", "517-E", ["Coloris"]],
] as const;

async function verify() {
  const files = process.argv.slice(2);
  if (files.length && files.length !== products.length)
    throw new Error(
      "Provide either no files or the three DMC product pages in order."
    );
  for (const [i, [slug, article, ranges]] of products.entries()) {
    let html: string;
    if (files.length) html = await readFile(files[i], "utf8");
    else {
      const response = await fetch(
        "https://www.dmc.com/US/en/products/" + slug,
        {
          signal: AbortSignal.timeout(30000),
        }
      );
      if (!response.ok)
        throw new Error(`${slug} returned HTTP ${response.status}`);
      html = await response.text();
    }
    const skus = new Set(
      Array.from(
        html.matchAll(new RegExp(article + "_([A-Z0-9]+)\\b", "g")),
        (match) => match[1]
      )
    );
    if (!skus.size)
      throw new Error("No public product codes found for " + slug);
    const catalog = new Set(
      DMC_CATALOG.filter(
        (entry) =>
          !entry.retired && ranges.some((range) => range === entry.range)
      ).map((entry) => entry.number.toUpperCase())
    );
    const missing = [...skus].filter((code) => !catalog.has(code));
    const extra = [...catalog].filter((code) => !skus.has(code));
    const digest = createHash("sha256")
      .update([...skus].sort().join(","))
      .digest("hex");
    console.log(slug, skus.size, digest);
    if (missing.length || extra.length) {
      console.error({ missing, extra });
      process.exitCode = 1;
    }
  }
}

verify().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
