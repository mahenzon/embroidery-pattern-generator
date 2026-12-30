import assert from "node:assert/strict";
import test from "node:test";
import { cropSchema, detectImageType, readCrop } from "./source-image";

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

test("concurrent samples share a decode and a later sample can retry", async (t) => {
  let attempts = 0;
  const session = new Map([
    ["patterncraft-original-image", "data:image/png;base64,iVBORw=="],
    [
      "patterncraft-crop",
      JSON.stringify({ x: 0, y: 0, width: 1, height: 1, preset: "original" }),
    ],
  ]);
  class RetriableImage {
    naturalWidth = 1;
    naturalHeight = 1;
    async decode() {
      if (++attempts === 1) throw new Error("decode 1");
    }
  }
  let renders = 0;
  const canvases: { width: number }[] = [];
  const context = {
    drawImage() {},
    getImageData(_x: number, _y: number, width: number, height: number) {
      renders++;
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
  };
  for (const [name, value] of Object.entries({
    sessionStorage: { getItem: (key: string) => session.get(key) ?? null },
    Image: RetriableImage,
    document: {
      createElement() {
        const canvas = { width: 0, getContext: () => context };
        canvases.push(canvas);
        return canvas;
      },
    },
  })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, name, previous);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  const source = readCrop();
  assert.ok(source);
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
