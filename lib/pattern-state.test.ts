import assert from "node:assert/strict";
import test from "node:test";
import {
  paletteSettingsSchema,
  readSettings,
  saveSource,
  sizeSettingsSchema,
  stitchHeight,
  writeSession,
} from "./pattern-state";

function memoryStorage(initial: Record<string, string>, quota = Infinity) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      let used = value.length;
      for (const [otherKey, otherValue] of values)
        if (otherKey !== key) used += otherValue.length;
      if (used > quota) throw new Error("Quota exceeded");
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
}

test("a new source clears derived image/settings but retains the original for recropping", () => {
  const storage = memoryStorage({
    "patterncraft-crop": "rectangle",
    "patterncraft-size-settings": "old size",
    "patterncraft-palette-settings": "old colors",
    "patterncraft-preview-speed": "150",
    "patterncraft-demo-id": "butterfly",
  });
  saveSource("source", "image.png", null, storage);
  assert.equal(storage.getItem("patterncraft-original-image"), "source");
  assert.equal(storage.getItem("patterncraft-image-name"), "image.png");
  assert.equal(storage.getItem("patterncraft-preview-speed"), "150");
  for (const key of ["demo-id", "crop", "size-settings", "palette-settings"]) {
    assert.equal(storage.getItem(`patterncraft-${key}`), null);
  }
});

test("quota rollback frees partial writes before restoring a larger image and removed settings", () => {
  const storage = memoryStorage({ original: "123456789", crop: "x" }, 10);
  assert.throws(
    () =>
      writeSession(
        { original: "12", crop: null, added: "123456", last: "123" },
        storage
      ),
    /Quota/
  );
  assert.equal(storage.getItem("original"), "123456789");
  assert.equal(storage.getItem("crop"), "x");
  assert.equal(storage.getItem("added"), null);
  assert.equal(storage.getItem("last"), null);
});

test("stitch height uses the current crop and rounds half stitches up", () => {
  assert.equal(stitchHeight(137, { width: 800, height: 600 }), 103);
  assert.equal(stitchHeight(137, { width: 600, height: 600 }), 137);
  assert.equal(stitchHeight(10, { width: 100, height: 145 }), 15);
  assert.equal(stitchHeight(10, { width: 800, height: 1 }), 1);
  assert.equal(stitchHeight(1500, { width: 1, height: 4 }), 6000);
  assert.equal(stitchHeight(1500, { width: 1, height: 5 }), undefined);
});

test("settings reject corrupt, out-of-range dimensions and frequencies", () => {
  const size = {
    width: 100,
    height: 120,
    canvasCount: 18,
    canvasColor: { r: 252, g: 251, b: 248 },
    embroiderCanvas: false,
  };
  assert.equal(sizeSettingsSchema.safeParse(size).success, true);
  assert.ok(
    sizeSettingsSchema.safeParse({ ...size, width: 10, height: 2 }).success
  );
  for (const invalid of [
    { width: NaN },
    { height: 0 },
    { height: 6001 },
    { canvasCount: 19 },
    { canvasColor: { r: -1, g: 0, b: 0 } },
  ]) {
    assert.equal(
      sizeSettingsSchema.safeParse({ ...size, ...invalid }).success,
      false
    );
  }
  assert.equal(
    paletteSettingsSchema.safeParse({
      numColors: 12,
      detailThreshold: 4,
      colorFrequencies: { "310": 0, blanc: 100 },
    }).success,
    true
  );
  assert.equal(
    paletteSettingsSchema.safeParse({
      numColors: 12,
      detailThreshold: 4,
      colorFrequencies: { "310": 101 },
    }).success,
    false
  );
});

test("saved palette settings restore exclusions, and malformed JSON falls back safely", () => {
  const storage = memoryStorage({
    palette: JSON.stringify({
      numColors: 23,
      detailThreshold: 9,
      colorFrequencies: { "310": 0 },
    }),
    corrupt: "{",
  });
  const previous = Object.getOwnPropertyDescriptor(
    globalThis,
    "sessionStorage"
  );
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: storage,
  });
  try {
    assert.deepEqual(readSettings("palette", paletteSettingsSchema), {
      numColors: 23,
      detailThreshold: 9,
      colorFrequencies: { "310": 0 },
    });
    assert.equal(readSettings("corrupt", paletteSettingsSchema), undefined);
    assert.equal(readSettings("missing", paletteSettingsSchema), undefined);
  } finally {
    if (previous) Object.defineProperty(globalThis, "sessionStorage", previous);
    else Reflect.deleteProperty(globalThis, "sessionStorage");
  }
});
