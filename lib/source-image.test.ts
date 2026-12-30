import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import {
  cropSchema,
  detectImageType,
  prepareSource,
  readCrop,
  readSource,
  selectSource,
} from "./source-image";

test("identifies uploads from content even with an empty or misleading MIME type", () => {
  for (const [header, expected] of [
    ["ffd8ffe0", "image/jpeg"],
    ["89504e470d0a1a0a", "image/png"],
    ["524946460000000057454250", "image/webp"],
    ["000000186674797068656963", "image/heic"],
    ["524946460000000057415645", null],
    ["", null],
    ["89504e47", null],
  ] as const)
    assert.equal(detectImageType(Buffer.from(header, "hex")), expected);
});
test("rejects empty or malformed crop rectangles", () => {
  const area = { x: 0, y: 5, width: 100, height: 10, preset: "free" };
  assert.ok(cropSchema.safeParse(area).success);
  for (const bad of [
    { x: -1 },
    { width: 0 },
    { height: 1.5 },
    { preset: "unknown" },
  ])
    assert.equal(cropSchema.safeParse({ ...area, ...bad }).success, false);
});

function mockGlobals(t: TestContext, globals: Record<string, unknown>) {
  for (const [name, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, name, previous);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
}

test("only the current document's selected blob can be restored or replaced", (t) => {
  const key = "patterncraft-original-image";
  const crop = JSON.stringify({
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    preset: "original",
  });
  const session = new Map([
    [key, "blob:https://example.org/stale"],
    ["patterncraft-crop", crop],
  ]);
  let denied = false;
  mockGlobals(t, {
    location: new URL("https://example.org/editor/"),
    sessionStorage: {
      getItem: (name: string) => session.get(name) ?? null,
      setItem(name: string, value: string) {
        if (denied) throw new Error("Denied");
        session.set(name, value);
      },
      removeItem: (name: string) => session.delete(name),
    },
  });
  const revoked: string[] = [];
  t.mock.method(URL, "revokeObjectURL", (src: string) => revoked.push(src));
  assert.equal(readSource(), null);
  assert.equal(readCrop(), null);
  const photo = "blob:https://example.org/photo";
  const other = "blob:https://example.org/other";
  const file = new Blob();
  selectSource(photo, "image.png", null, file);
  selectSource(photo, "image.png", null, file);
  assert.equal(readSource(), photo);
  session.set("patterncraft-crop", crop);
  assert.ok(readCrop());
  denied = true;
  assert.throws(() => selectSource(other, "image.png", null, file), /Denied/);
  assert.equal(readSource(), photo);
  assert.ok(readCrop());
  assert.deepEqual(revoked, []);
  denied = false;
  selectSource(other, "image.png", null, file);
  assert.equal(readSource(), other);
  assert.deepEqual(revoked, [photo]);
  selectSource("data:image/png;base64,iVBORw==", "small.png", null, file);
  assert.deepEqual(revoked, [photo, other]);
  session.set("patterncraft-crop", crop);
  assert.ok(readCrop());
  session.set(key, other);
  assert.equal(readCrop(), null);
});

test("only data URL quota failures retry using an in-memory original", (t) => {
  const file = new Blob(["png"], { type: "text/plain" });
  const data = "data:image/png;base64,cG5n";
  const session = new Map<string, string>();
  const revoked: string[] = [];
  let created = 0;
  t.mock.method(URL, "revokeObjectURL", (src: string) => revoked.push(src));
  t.mock.method(URL, "createObjectURL", (blob: Blob) => {
    assert.equal(blob.type, "image/png");
    assert.equal(blob.size, file.size);
    return "blob:https://example.org/" + ++created;
  });
  let failure = "SecurityError";
  let rejectBlob = false;
  mockGlobals(t, {
    location: new URL("https://example.org/editor/"),
    sessionStorage: {
      getItem: (key: string) => session.get(key) ?? null,
      setItem(key: string, value: string) {
        if (value === "longer-photo.png") {
          assert.equal(
            session.get("patterncraft-original-image"),
            "blob:https://example.org/3"
          );
          throw new DOMException("Filename too long", failure);
        }
        if (
          failure &&
          (value === data || (rejectBlob && value.startsWith("blob:")))
        )
          throw new DOMException("Storage error", failure);
        session.set(key, value);
      },
      removeItem: (key: string) => session.delete(key),
    },
  });
  const select = (src = data) => selectSource(src, "photo.png", null, file);
  assert.throws(() => select(), { name: "SecurityError" });
  assert.equal(created, 0);
  failure = "QuotaExceededError";
  select();
  assert.equal(readSource(), "blob:https://example.org/1");
  session.set("patterncraft-crop", "old crop");
  rejectBlob = true;
  assert.throws(() => select(), { name: failure });
  assert.throws(() => select("blob:https://example.org/already"), {
    name: failure,
  });
  assert.equal(created, 2);
  assert.deepEqual(revoked, ["blob:https://example.org/2"]);
  assert.equal(readSource(), "blob:https://example.org/1");
  assert.equal(session.get("patterncraft-crop"), "old crop");
  rejectBlob = false;
  assert.throws(
    () => selectSource(data, "longer-photo.png", null, file),
    /Filename too long/
  );
  assert.equal(readSource(), "blob:https://example.org/1");
  assert.equal(session.get("patterncraft-image-name"), "photo.png");
  assert.equal(session.get("patterncraft-crop"), "old crop");
  assert.deepEqual(revoked, [
    "blob:https://example.org/2",
    "blob:https://example.org/3",
  ]);
  failure = "";
  select();
  assert.equal(readSource(), data);
  assert.deepEqual(revoked, [
    "blob:https://example.org/2",
    "blob:https://example.org/3",
    "blob:https://example.org/1",
  ]);
});

function mockCrop(t: TestContext, image: unknown, context: object) {
  const session = new Map([
    ["patterncraft-original-image", "data:image/png;base64,iVBORw=="],
    [
      "patterncraft-crop",
      JSON.stringify({ x: 0, y: 0, width: 1, height: 1, preset: "original" }),
    ],
  ]);
  const canvases: { width: number }[] = [];
  mockGlobals(t, {
    sessionStorage: { getItem: (key: string) => session.get(key) ?? null },
    Image: image,
    document: {
      createElement() {
        const canvas = { width: 0, getContext: () => context };
        canvases.push(canvas);
        return canvas;
      },
    },
  });
  const source = readCrop();
  assert.ok(source);
  return { source, canvases };
}

class MockImage {
  naturalWidth = 1;
  naturalHeight = 1;
  async decode() {}
}

test("unreadable image headers fail before allocating an object URL", async (t) => {
  const file = new Blob(["missing"]);
  t.mock.method(file, "slice", () => ({
    arrayBuffer: async () => {
      throw new DOMException("File moved", "NotReadableError");
    },
  }));
  const create = t.mock.method(URL, "createObjectURL");
  await assert.rejects(prepareSource(file), { code: "decode" });
  assert.equal(create.mock.callCount(), 0);
});

test("a partial or mislabeled copy never replaces the decoded image", async (t) => {
  let result = "";
  class Reader {
    result = result;
    onload!: () => void;
    readAsDataURL() {
      this.onload();
    }
  }
  mockGlobals(t, { Image: MockImage, FileReader: Reader });
  t.mock.method(URL, "createObjectURL", () => "blob:local/photo");
  const revoke = t.mock.method(URL, "revokeObjectURL", () => {});
  const file = new Blob([new Uint8Array([255, 216, 255, 0])]);
  for (result of [
    "data:image/jpeg;base64,/9j/",
    "data:image/jpeg;base64,/9j/AAA=",
    "data:image/jpeg;base64,/9j/!A==",
    "data:image/jpeg;base64,/9j/=A==",
    "data:image/png;base64,/9j/AA==",
  ]) {
    assert.equal(await prepareSource(file), "blob:local/photo");
  }
  assert.equal(revoke.mock.callCount(), 0);
  result = "data:image/jpeg;base64,/9j/AA==";
  assert.equal(await prepareSource(file), result);
  result = "data:image/svg+xml;charset=utf-8;base64,QQ==";
  const demo = new Blob(["A"], { type: "image/svg+xml;charset=utf-8" });
  assert.equal(await prepareSource(demo, true), result);
  assert.equal(revoke.mock.callCount(), 2);
});

test("reader failures keep a decoded URL while success and decode errors release it", async (t) => {
  const file = new Blob([new Uint8Array([255, 216, 255])]);
  const data = "data:image/jpeg;base64,/9j/";
  let readerResult = "data:text/plain;base64,QQ==";
  let outcome: "onabort" | "onerror" | "onload" | "throw" = "onabort";
  class Reader {
    result = readerResult;
    onabort!: () => void;
    onerror!: () => void;
    onload!: () => void;
    readAsDataURL() {
      if (outcome === "throw") throw new Error("Cannot read");
      this[outcome]();
    }
  }
  mockGlobals(t, { Image: MockImage, FileReader: Reader });
  let created = 0;
  const revoked: string[] = [];
  t.mock.method(URL, "createObjectURL", () => "blob:local/" + ++created);
  t.mock.method(URL, "revokeObjectURL", (src: string) => revoked.push(src));
  assert.equal(await prepareSource(file), "blob:local/1");
  outcome = "onerror";
  assert.equal(await prepareSource(file), "blob:local/2");
  outcome = "throw";
  assert.equal(await prepareSource(file), "blob:local/3");
  assert.deepEqual(revoked, []);
  outcome = "onload";
  assert.equal(await prepareSource(file), "blob:local/4");
  assert.deepEqual(revoked, []);
  readerResult = data;
  assert.equal(await prepareSource(file), data);
  t.mock.method(MockImage.prototype, "decode", async () => {
    throw new Error("Decode failed");
  });
  await assert.rejects(prepareSource(file));
  assert.deepEqual(revoked, ["blob:local/5", "blob:local/6"]);
});

test("lost analysis and sample canvases are released and never cached", async (t) => {
  let lost = true;
  let reads = 0;
  const { source, canvases } = mockCrop(t, MockImage, {
    isContextLost: () => lost,
    drawImage() {
      assert.equal(lost, false);
    },
    getImageData(_x: number, _y: number, width: number, height: number) {
      // Lose both the first sample and the first resize during readback.
      reads++;
      lost = reads === 2 || reads === 4;
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
  });
  await assert.rejects(source.sample(10, 10), /Canvas unavailable/);
  assert.equal(reads, 0);
  lost = false;
  await assert.rejects(source.sample(10, 10), /Canvas unavailable/);
  lost = false;
  const sample = await source.sample(10, 10);
  assert.equal(sample, await source.sample(10, 10));
  assert.equal(reads, 3);
  await assert.rejects(source.sample(20, 20), /Canvas unavailable/);
  assert.equal(sample, await source.sample(10, 10));
  lost = false;
  assert.equal((await source.sample(20, 20)).width, 20);
  assert.equal(reads, 5);
  assert.ok(canvases.every((canvas) => canvas.width === 0));
});

test("concurrent samples share a decode and a later sample can retry", async (t) => {
  let attempts = 0;
  class RetriableImage extends MockImage {
    async decode() {
      if (++attempts === 1) throw new Error("decode 1");
    }
  }
  let renders = 0;
  const { source, canvases } = mockCrop(t, RetriableImage, {
    drawImage() {},
    getImageData(_x: number, _y: number, width: number, height: number) {
      renders++;
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
  });
  await Promise.all([
    assert.rejects(source.sample(10, 10), /decode 1/),
    assert.rejects(source.sample(20, 20), /decode 1/),
  ]);
  const [size, palette] = await Promise.all([
    source.sample(100, 75),
    source.sample(100, 75),
  ]);
  assert.equal(size, palette);
  assert.equal(renders, 2); // One analysis raster and one shared grid.
  assert.equal((await source.sample(100, 76)).height, 76);
  assert.equal((await source.sample(101, 76)).width, 101);
  assert.notEqual(await source.sample(100, 75), size);
  assert.equal(renders, 5);
  assert.equal(attempts, 2);
  assert.notEqual(await readCrop()?.sample(100, 75), size);
  assert.equal(attempts, 3);
  assert.ok(canvases.every((canvas) => canvas.width === 0));
});
