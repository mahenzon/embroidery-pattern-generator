import assert from "node:assert/strict";
import test from "node:test";
import {
  imageDataType,
  paletteSettingsSchema,
  readSession,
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
      if (used > quota)
        throw new DOMException("Quota exceeded", "QuotaExceededError");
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

test("a denied write leaves failed and unattempted keys untouched", () => {
  const storage = memoryStorage({ image: "old", size: "setting" });
  storage.setItem = () => {
    throw new Error("Storage unavailable");
  };
  assert.throws(
    () => writeSession({ image: "new", size: "pref" }, storage),
    /Storage unavailable/
  );
  assert.equal(storage.getItem("image"), "old");
  assert.equal(storage.getItem("size"), "setting");
});

test("a denied source replacement leaves the old crop and size intact", () => {
  const old = {
    "patterncraft-original-image": "old",
    "patterncraft-crop": "crop",
    "patterncraft-size-settings": "size",
  };
  const storage = memoryStorage(old);
  storage.setItem = () => {
    throw new DOMException("Denied", "SecurityError");
  };
  assert.throws(() => saveSource("new", "test.jpg", null, storage), /Denied/);
  for (const [key, value] of Object.entries(old))
    assert.equal(storage.getItem(key), value);
});

test("a larger replacement can reuse the quota of obsolete settings", () => {
  const storage = memoryStorage(
    { "patterncraft-original-image": "old", "patterncraft-crop": "rectangle" },
    12
  );
  saveSource("new-photo", "jpg", null, storage);
  assert.equal(storage.getItem("patterncraft-original-image"), "new-photo");
  assert.equal(storage.getItem("patterncraft-image-name"), "jpg");
  assert.equal(storage.getItem("patterncraft-crop"), null);
});

test("a larger photo can use space released by a shorter filename", () => {
  const storage = memoryStorage(
    {
      "patterncraft-original-image": "old",
      "patterncraft-image-name": "photo.jpg",
    },
    12
  );
  saveSource("new-pic", "a.jpg", null, storage);
  assert.equal(storage.getItem("patterncraft-original-image"), "new-pic");
  assert.equal(storage.getItem("patterncraft-image-name"), "a.jpg");
});

test("a photo exceeding quota restores the shortened filename and crop", () => {
  const old = {
    "patterncraft-original-image": "old",
    "patterncraft-image-name": "photo.jpg",
    "patterncraft-crop": "crop",
  };
  const storage = memoryStorage(old, 16);
  assert.throws(
    () => saveSource("too-large-photo", "a.jpg", null, storage),
    /Quota/
  );
  for (const [key, value] of Object.entries(old))
    assert.equal(storage.getItem(key), value);
});

test("a denied photo write restores the filename without removing the crop", () => {
  const old = {
    "patterncraft-original-image": "old",
    "patterncraft-image-name": "photo.jpg",
    "patterncraft-crop": "crop",
  };
  const storage = memoryStorage(old);
  const set = storage.setItem;
  const writes: string[] = [];
  storage.setItem = (key, value) => {
    if (key === "patterncraft-original-image")
      throw new DOMException("Denied", "SecurityError");
    writes.push(value);
    set(key, value);
  };
  storage.removeItem = () => assert.fail("unexpected removal");
  assert.throws(() => saveSource("new-pic", "a.jpg", null, storage), {
    name: "SecurityError",
  });
  assert.deepEqual(writes, ["a.jpg", "photo.jpg"]);
  for (const [key, value] of Object.entries(old))
    assert.equal(storage.getItem(key), value);
});

test("unchanged session values do not require a writable store", () => {
  const storage = memoryStorage({ image: "old" });
  storage.setItem = storage.removeItem = () => assert.fail("unexpected write");
  writeSession({ image: "old", crop: null }, storage);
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

test("large legacy image payloads validate through the final byte", () => {
  const data = "data:IMAGE/PNG;base64," + "AQID".repeat(1_000_000);
  assert.equal(imageDataType(data, 3_000_000), "image/png");
  assert.equal(imageDataType(data, 2_999_999), undefined);
  assert.equal(imageDataType(data.slice(0, -1) + "!"), undefined);
});

test("restored images stay local to the editor", (t) => {
  const key = "patterncraft-original-image";
  const storage = memoryStorage({});
  for (const [name, value] of Object.entries({
    sessionStorage: storage,
    location: new URL("https://example.org/editor/"),
  })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, name, previous);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  for (const source of [
    "data:image/svg+xml;charset=utf-8;base64,PHN2Zz4=",
    "data:image/svg+xml;foo=%23x;base64,QQ==",
    "data:image/svg+xml;charset=utf-8;foo=1;base64,PHN2Zz4=",
    "data:image/jpeg;base64,/9j/4A==",
    "data:image/webp;base64,UklGRg==",
    "data:image/heic;base64,AAAAGGZ0eXBoZWlj",
    "data:image/png;base64,iVBORw==",
    "blob:https://example.org/local-photo",
  ]) {
    storage.setItem(key, source);
    assert.equal(readSession(key), source);
  }
  for (const invalid of [
    "",
    "https://other.example/photo.png",
    "//other.example/photo.png",
    "/missing",
    "data:text/plain;base64,YQ==",
    "data:image/png;base64,",
    "data:image/png;base64,iVBORw=",
    "data:image/png;base64,iVBO====",
    "data:image/png;base64,iVB=Rw==",
    "data:image/png;base64,iVB!Rw==",
    "data:image/png;base64,iVBO\nA==",
    "data:image/svg+xml;foo=1,2;base64,PHN2Zz4=",
    "data:image/svg+xml;foo=#x;base64,QQ==",
    "data:image/svg+xml;fo#o=x;base64,QQ==",
    "data:image/svg+xml;foo=1\n;base64,PHN2Zz4=",
    "blob:https://other.example/photo",
  ]) {
    storage.setItem(key, invalid);
    assert.equal(readSession(key), null);
  }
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
