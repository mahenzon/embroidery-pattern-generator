import assert from "node:assert/strict";
import test from "node:test";
import {
  getPatternSymbols,
  getRenderScale,
  getFitScale,
} from "./pattern-rendering";
import { exportPNG } from "./pattern-export";

test("canvas stays blank without changing thread symbols or palette indices", () => {
  const colors = [
    { dmc: { number: "310" } },
    { dmc: { number: "canvas" } },
    { dmc: { number: "321" } },
  ];
  const symbols = getPatternSymbols(colors);
  assert.deepEqual(symbols, ["■", null, "◆"]);
  assert.equal(symbols.filter((symbol) => symbol !== null).length, 2);
  assert.equal(colors[1].dmc.number, "canvas");
  assert.deepEqual(getPatternSymbols([{ dmc: { number: "canvas" } }]), [null]);
});

test("fifty threads retain fifty unique symbols with canvas midway", () => {
  const colors = Array.from({ length: 50 }, (_, i) => ({
    dmc: { number: String(i) },
  }));
  const expected = getPatternSymbols(colors);
  colors.splice(25, 0, { dmc: { number: "canvas" } });
  const symbols = getPatternSymbols(colors);
  assert.equal(symbols[25], null);
  assert.deepEqual(
    symbols.filter((symbol) => symbol !== null),
    expected
  );
  assert.equal(new Set(symbols.filter((symbol) => symbol !== null)).size, 50);
});

test("large patterns truly fit below four pixels per stitch", () => {
  assert.equal(getFitScale(500, 400, 300, 240), 0.6);
  assert.equal(getFitScale(20, 10, 1000, 1000), 40);
});

test("raster dimensions and area stay bounded at highest zoom", () => {
  for (const [width, height] of [
    [500, 500],
    [500, 20],
    [20, 500],
  ]) {
    const scale = getRenderScale(width, height, 40);
    assert.ok(width * scale <= 4096);
    assert.ok(height * scale <= 4096);
    assert.ok(width * height * scale ** 2 <= 16_000_001);
  }
  assert.equal(getRenderScale(20, 20, 14), 14);
});

test("PNG centers matching symbols, leaves canvas blank and omits subpixel symbols", async () => {
  const drawn: { text: string; x: number; y: number }[] = [];
  const context = {
    createImageData: (width: number, height: number) => ({
      data: new Uint8ClampedArray(width * height * 4),
    }),
    putImageData() {},
    drawImage() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    fillText(text: string, x: number, y: number) {
      drawn.push({ text, x, y });
    },
  };
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      createElement: (tag: string) =>
        tag === "canvas"
          ? {
              getContext: () => context,
              toDataURL: () => "data:image/png;base64,test",
            }
          : { click() {} },
      body: { appendChild() {}, removeChild() {} },
    },
  });
  try {
    await exportPNG({
      width: 3,
      height: 1,
      pixelIndices: [0, 1, 2],
      canvasCount: 18,
      colors: ["310", "canvas", "321"].map((number) => ({
        dmc: { number, name: number, r: 255, g: 255, b: 255 },
        count: 1,
      })),
    });
    assert.deepEqual(drawn, [
      { text: "■", x: 10, y: 10 },
      { text: "◆", x: 50, y: 10 },
    ]);
    drawn.length = 0;
    assert.ok(getRenderScale(1, 6000, 20) < 1);
    await exportPNG({
      width: 1,
      height: 6000,
      pixelIndices: Array.from({ length: 6000 }, () => 0),
      canvasCount: 18,
      colors: [
        {
          dmc: { number: "310", name: "Black", r: 0, g: 0, b: 0 },
          count: 6000,
        },
      ],
    });
    assert.deepEqual(drawn, []);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "document", descriptor);
    else Reflect.deleteProperty(globalThis, "document");
  }
});
