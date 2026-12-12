import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import test from "node:test";
import { demoImages } from "./demo-images";
import { DMC_COLORS } from "./dmc-colors";

test("the published designs use exactly their listed DMC colors", () => {
  assert.equal(new Set(demoImages.map((demo) => demo.id)).size, 10);
  for (const demo of demoImages) {
    const file = "assets/demo/" + basename(demo.url);
    const svg = readFileSync("public/" + file, "utf8");
    assert.equal(svg, readFileSync(".vibecraft/" + file, "utf8"), demo.id);
    assert.match(svg, /width="800" height="600" viewBox="0 0 80 60"/);
    const fills = new Set(svg.match(/#[0-9a-f]{6}\b/gi));
    const swatches = demo.threads.map((number) => {
      const color = DMC_COLORS.find((c) => c.number === number);
      assert.ok(color, "Unknown DMC " + number);
      return (
        "#" +
        [color.r, color.g, color.b]
          .map((n) => n.toString(16).padStart(2, "0"))
          .join("")
      );
    });
    assert.equal(fills.size, demo.threads.length, demo.id);
    assert.deepEqual(fills, new Set(swatches), demo.id);
    assert.ok(fills.size <= (demo.category === "mini" ? 4 : 7), demo.id);
  }
});
