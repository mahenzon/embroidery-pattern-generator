import assert from "node:assert/strict";
import test from "node:test";
import {
  paletteSettingsSchema,
  readSettings,
  saveSource,
  sizeSettingsSchema,
  writeSession,
} from "./pattern-state";

function memoryStorage(initial: Record<string, string>, failKey?: string) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (key === failKey && value === "new") throw new Error("Quota exceeded");
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
}

test("a new source clears derived image/settings but retains the original for recropping", () => {
  const storage = memoryStorage({
    "patterncraft-image": "crop",
    "patterncraft-crop": "rectangle",
    "patterncraft-size-settings": "old size",
    "patterncraft-palette-settings": "old colors",
    "patterncraft-preview": "old preview",
    "patterncraft-demo-id": "butterfly",
  });
  saveSource("source", "image.png", null, storage);
  assert.equal(storage.getItem("patterncraft-original-image"), "source");
  assert.equal(storage.getItem("patterncraft-image-name"), "image.png");
  for (const key of [
    "demo-id",
    "image",
    "crop",
    "size-settings",
    "palette-settings",
    "preview",
  ]) {
    assert.equal(storage.getItem(`patterncraft-${key}`), null);
  }
});

test("a failed batch restores previous settings and removes partial new values", () => {
  const storage = memoryStorage(
    { image: "old", preview: "old preview" },
    "preview"
  );
  assert.throws(
    () =>
      writeSession({ image: "new", setting: "new", preview: "new" }, storage),
    /Quota/
  );
  assert.equal(storage.getItem("image"), "old");
  assert.equal(storage.getItem("preview"), "old preview");
  assert.equal(storage.getItem("setting"), null);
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

test("quota rollback frees new keys before restoring a larger original", () => {
  const values = new Map([["original", "123456789"]]);
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      const used = Array.from(values.entries()).reduce(
        (sum, [storedKey, storedValue]) =>
          sum + (storedKey === key ? 0 : storedValue.length),
        0
      );
      if (used + value.length > 10) throw new Error("Quota exceeded");
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
  assert.throws(
    () =>
      writeSession({ original: "12", added: "123456", last: "123" }, storage),
    /Quota/
  );
  assert.deepEqual(Object.fromEntries(values), { original: "123456789" });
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
