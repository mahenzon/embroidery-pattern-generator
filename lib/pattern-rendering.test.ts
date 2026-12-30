import assert from "node:assert/strict";
import test from "node:test";
import { jsPDF } from "jspdf";
import {
  chartTiles,
  chartSections,
  drawPatternPixels,
  formatTime,
  visibleCells,
  getRenderScale,
  getFitScale,
} from "./pattern-rendering";
import { exportPNG } from "./pattern-export";
import { createPdfSymbols } from "./pdf-symbols";
import { getPatternSymbols, SYMBOL_SIZE } from "./stitch-symbols";
import { DMC_COLORS } from "./dmc-colors";

test("thread highlighting distinguishes identical fabric and thread RGB across render bands", () => {
  const width = 3,
    height = 129;
  const ink = { r: 12, g: 34, b: 56, name: "Test" };
  const colors = ["canvas", "310", "311"].map((number) => ({
    dmc: { ...ink, number },
    count: height,
  }));
  const pixelIndices = Uint8Array.from(
    { length: width * height },
    (_, i) => i % 3
  );
  const original = pixelIndices.slice();
  const painted: number[] = [];
  const ctx = {
    createImageData: (w: number, h: number) => ({
      data: new Uint8ClampedArray(4 * w * h),
    }),
    putImageData: (band: ImageData, x: number, y: number) => {
      assert.equal(x, 0);
      assert.equal(y * width * 4, painted.length);
      painted.push(...band.data.slice(0, (height - y) * width * 4));
    },
  } as CanvasRenderingContext2D;
  drawPatternPixels(ctx, { width, height, colors, pixelIndices }, 1);
  for (let i = 0; i < painted.length; i += 12)
    assert.deepEqual(
      painted.slice(i, i + 12),
      [255, 255, 255, 255, 12, 34, 56, 255, 231, 231, 231, 255]
    );
  assert.equal(painted.length, width * height * 4);
  assert.deepEqual(pixelIndices, original);
});

test("bare canvas keeps its palette index without consuming a thread symbol", () => {
  const canvas = { dmc: { number: "canvas" } };
  assert.deepEqual(getPatternSymbols([canvas]), [null]);
  const colors = Array.from({ length: 50 }, (_, i) => ({
    dmc: { number: String(i) },
  }));
  const expected = getPatternSymbols(colors);
  assert.throws(() => getPatternSymbols([...colors, colors[0]]), RangeError);
  colors.splice(1, 0, canvas);
  const symbols = getPatternSymbols(colors);
  assert.equal(symbols[1], null);
  assert.deepEqual(
    symbols.filter((symbol) => symbol !== null),
    expected
  );
  assert.equal(colors[1], canvas);
});

test("PDF reuses all 50 distinct vector marks across tiles and the legend", () => {
  const colors = DMC_COLORS.slice(0, 50).map((dmc) => ({ dmc, count: 1 }));
  colors.splice(1, 0, {
    dmc: { ...colors[0].dmc, number: "canvas" },
    count: 1,
  });
  const pixelIndices = Uint8Array.from(
    { length: 61 },
    (_, i) => i % colors.length
  );
  const doc = new jsPDF({ compress: false });
  const { symbols, drawTile, drawLegendSymbol } = createPdfSymbols(doc, {
    width: 61,
    height: 1,
    colors,
    pixelIndices,
  });

  drawTile(0, 0, 60, 1, 18, 24, 3);
  doc.addPage();
  drawTile(50, 0, 11, 1, 18, 24, 3);
  doc.addPage();
  symbols.forEach((mark, i) => {
    if (mark)
      drawLegendSymbol(
        mark.label,
        10 + (i % 10) * 8,
        10 + Math.floor(i / 10) * 8,
        7
      );
  });

  // Inspect the actual drawing commands, since different labels can still
  // produce identical shapes or refer to the wrong symbol on a later page.
  const pdf = doc.output();
  const forms = [
    ...pdf.matchAll(/\/Subtype \/Form[^]*?stream\n([^]*?)\nendstream/g),
  ].map((match) => match[1]);
  assert.equal(forms.length, 50);
  assert.equal(new Set(forms).size, 50);
  for (const shape of forms) {
    assert.match(shape, / m\n[^]* [lc]\nf\*$/);
    assert.doesNotMatch(shape, /NaN|Infinity|undefined/);
  }
  const uses = [...pdf.matchAll(/\/(Xo\d+) Do/g)].map((match) => match[1]);
  const legend = uses.slice(-50);
  assert.equal(new Set(legend).size, 50);
  const expected = (indices: Uint8Array) =>
    Array.from(indices).flatMap((i) =>
      i === 1 ? [] : [legend[i > 1 ? i - 1 : i]]
    );
  assert.deepEqual(uses.slice(0, -50), [
    ...expected(pixelIndices.slice(0, 60)),
    ...expected(pixelIndices.slice(50)),
  ]);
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

test("PNG paints the same paths, leaving canvas and subpixel cells blank", async () => {
  class Path {
    constructor(readonly data: string) {}
  }
  const drawn: { path: string; x: number; y: number }[] = [];
  let x = 0,
    y = 0;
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
    save() {},
    restore() {},
    translate(left: number, top: number) {
      x = left;
      y = top;
    },
    scale(sx: number, sy: number) {
      assert.equal(sx, 20 / SYMBOL_SIZE);
      assert.equal(sy, sx);
    },
    fill(path: Path, rule: string) {
      assert.equal(rule, "evenodd");
      drawn.push({ path: path.data, x, y });
    },
  };
  const previous = Object.getOwnPropertyDescriptor(globalThis, "Path2D");
  Object.defineProperty(globalThis, "Path2D", {
    value: Path,
    configurable: true,
  });
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      createElement: (tag: string) =>
        tag === "canvas"
          ? {
              getContext: () => context,
              toBlob: (callback: BlobCallback) => callback(new Blob(["test"])),
            }
          : { click() {}, remove() {} },
      body: { appendChild() {} },
    },
  });
  try {
    await exportPNG({
      width: 3,
      height: 1,
      pixelIndices: Uint8Array.of(0, 1, 2),
      colors: ["310", "canvas", "321"].map((number) => ({
        dmc: { number, name: number, r: 255, g: 255, b: 255 },
        count: 1,
      })),
    });
    const marks = getPatternSymbols(
      DMC_COLORS.slice(0, 2).map((dmc) => ({ dmc }))
    );
    assert.deepEqual(drawn, [
      { path: marks[0]?.path, x: 0, y: 0 },
      { path: marks[1]?.path, x: 40, y: 0 },
    ]);
    drawn.length = 0;
    assert.ok(getRenderScale(1, 6000, 20) < 1);
    await exportPNG({
      width: 1,
      height: 6000,
      pixelIndices: new Uint8Array(6000),
      colors: [
        {
          dmc: { number: "310", name: "Black", r: 0, g: 0, b: 0 },
          count: 6000,
        },
      ],
    });
    assert.deepEqual(drawn, []);
  } finally {
    if (previous) Object.defineProperty(globalThis, "Path2D", previous);
    else Reflect.deleteProperty(globalThis, "Path2D");
    if (descriptor) Object.defineProperty(globalThis, "document", descriptor);
    else Reflect.deleteProperty(globalThis, "document");
  }
});

test("time rounds once, carrying 60 minutes and preserving very short jobs", () => {
  assert.equal(formatTime(399, 200, "ru"), "2 ч");
  assert.equal(formatTime(1, 500, "ru"), "< 1 мин");
  assert.equal(formatTime(200, 0), "—");
  assert.equal(formatTime(125, 100, "ru"), "1 ч 15 мин");
  assert.equal(formatTime(125, 100), "1 h 15 min");
  assert.equal(formatTime(1, 500), "< 1 min");
  assert.equal(formatTime(399, 200), "2 h");
});

test("visible ranges include partial edge cells and clip at chart boundaries", () => {
  assert.deepEqual(visibleCells(13, 50, 12, 100), [1, 6]);
  assert.deepEqual(visibleCells(-50, 200, 12, 8), [0, 8]);
  assert.deepEqual(visibleCells(71970, 30, 12, 6000), [5997, 6000]);
});

test("PDF tiles cover the grid with ten repeated edge cells", () => {
  assert.equal(chartTiles(60, 80).total, 1);
  assert.deepEqual(chartTiles(61, 81), {
    columns: [0, 50],
    rows: [0, 70],
    total: 4,
  });
  assert.equal(chartTiles(110, 150).total, 4);
});

test("PDF overview links cover every stitch once, even at narrow overlap edges", () => {
  const { sections, total } = chartSections(111, 81);
  assert.equal(total, 6);
  const hits = new Uint8Array(111 * 81);
  for (const { pageNumber, tileNumber, linkX, linkY, endX, endY } of sections) {
    assert.equal(pageNumber, tileNumber + 1);
    for (let y = linkY; y < endY; y++)
      for (let x = linkX; x < endX; x++) hits[y * 111 + x]++;
  }
  assert.ok(hits.every((count) => count === 1));
  assert.equal(sections.at(-1)?.linkX, 110);
  assert.equal(sections.at(-1)?.linkY, 80);
});

test("numbered PDF parts retain global coordinates but link to local pages", () => {
  const whole = chartSections(500, 500);
  const part = chartSections(500, 500, 50, 53);
  assert.equal(part.total, whole.total);
  assert.deepEqual(
    part.sections,
    whole.sections.slice(50, 53).map((section, index) => ({
      ...section,
      pageNumber: index + 2,
    }))
  );
  assert.throws(() => chartSections(60, 80, 1, 2), RangeError);
});

test("full-color rasterization writes a tall chart in a bounded scratch buffer", () => {
  const width = 1500,
    height = 6000;
  const colors = DMC_COLORS.slice(0, 3).map((dmc) => ({
    dmc,
    count: (width * height) / 3,
  }));
  const pixelIndices = new Uint8Array(width * height);
  for (let y = 0; y < height; y++)
    pixelIndices.fill(y % 3, y * width, (y + 1) * width);
  let rows = 0,
    allocations = 0;
  const ctx = {
    createImageData(w: number, h: number) {
      allocations++;
      assert.equal(w, width);
      assert.ok(h <= 128);
      return { data: new Uint8ClampedArray(4 * w * h) };
    },
    putImageData(band: ImageData, x: number, y: number) {
      assert.equal(x, 0);
      assert.equal(y, rows);
      const n = Math.min(height - y, band.data.length / 4 / width);
      for (let row = 0; row < n; row++) {
        const { r, g, b } = colors[rows++ % 3].dmc;
        const offset = (row * width + width - 1) * 4;
        assert.deepEqual(
          [...band.data.subarray(offset, offset + 4)],
          [r, g, b, 255]
        );
      }
    },
  } as CanvasRenderingContext2D;
  drawPatternPixels(ctx, { width, height, colors, pixelIndices });
  assert.equal(allocations, 1);
  assert.equal(rows, height);
});
