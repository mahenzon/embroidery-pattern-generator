import assert from "node:assert/strict";
import test from "node:test";
import {
  cat,
  designs,
  hoops,
  optionsFor,
  previewSettings,
} from "./landing-pattern";
import { saveSource } from "./pattern-state";

test("the three hoops and the photo examples have valid, reachable presets", () => {
  assert.equal(hoops.length, 3);
  assert.equal(new Set(designs.map((d) => d.id)).size, 5);
  for (const d of designs) {
    const { width, limit, choices } = optionsFor(d);
    assert.ok(choices.includes(limit));
    if (hoops.includes(d)) assert.equal(d.demo?.threads.length, limit);
    const settings = previewSettings(
      d,
      { width: 800, height: 600 },
      width,
      limit
    );
    assert.equal(settings.size.height, (width * 3) / 4);
    assert.equal(settings.size.canvasCount, 14);
    assert.equal(settings.size.embroiderCanvas, !d.demo);
    assert.equal(settings.palette.detailThreshold, d.demo ? 2 : 1);
  }
});

test("handing off a sample keeps its whole crop, width, fabric and palette together", () => {
  const values = new Map<string, string>();
  const session = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
  for (const width of [40, 72, 120, 140]) {
    const settings = previewSettings(
      hoops[2],
      { width: 800, height: 600 },
      width,
      3
    );
    saveSource("data", "butterfly", "butterfly", session, settings);
    assert.equal(values.get("patterncraft-demo-id"), "butterfly");
    assert.deepEqual(JSON.parse(values.get("patterncraft-crop")!), {
      x: 0,
      y: 0,
      width: 800,
      height: 600,
      preset: "original",
    });
    const size = JSON.parse(values.get("patterncraft-size-settings")!);
    assert.deepEqual(
      [size.width, size.height, size.canvasCount],
      [width, (width * 3) / 4, 14]
    );
    assert.equal(
      JSON.parse(values.get("patterncraft-palette-settings")!).numColors,
      3
    );
  }
  assert.equal(
    previewSettings(cat, { width: 640, height: 960 }, 80, 12).size.height,
    120
  );
});
