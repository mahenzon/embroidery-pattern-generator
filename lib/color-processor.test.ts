import assert from "node:assert/strict";
import test from "node:test";
import { preparePattern, processImage } from "./color-processor";
import { matchThreads } from "./dmc-matching";
import { DMC_COLORS, DMC_REPLACEMENTS } from "./dmc-colors";

// Node has no canvas. The processor only needs RGBA bytes and dimensions.
Object.defineProperty(globalThis, "ImageData", {
  configurable: true,
  value: class {
    constructor(
      readonly data: Uint8ClampedArray,
      readonly width: number,
      readonly height: number
    ) {}
  },
});

type Rgb = readonly [number, number, number];

const CANVAS: Rgb = [252, 251, 248];

function stripedImage(stripes: { rows: number; color: Rgb }[]): ImageData {
  const width = 100;
  const height = stripes.reduce((sum, stripe) => sum + stripe.rows, 0);
  assert.equal(height, 100);

  const image = new ImageData(
    new Uint8ClampedArray(width * height * 4),
    width,
    height
  );
  let y = 0;
  for (const { rows, color } of stripes) {
    fillRect(image, 0, y, width, rows, color);
    y += rows;
  }
  return image;
}

function colorAt(image: ImageData, x: number, y: number): Rgb {
  const index = (y * image.width + x) * 4;
  return [image.data[index], image.data[index + 1], image.data[index + 2]];
}

function fillRect(
  image: ImageData,
  x: number,
  y: number,
  width: number,
  height: number,
  color: Rgb
): void {
  const pixel = [...color, 255];
  for (let row = y; row < y + height; row++) {
    for (let column = x; column < x + width; column++) {
      image.data.set(pixel, (row * image.width + column) * 4);
    }
  }
}

test("keeps distinct hue families in flat artwork", () => {
  const source = stripedImage([
    { rows: 50, color: CANVAS },
    { rows: 25, color: [251, 113, 133] },
    { rows: 8, color: [56, 189, 248] },
    { rows: 7, color: [34, 197, 94] },
    { rows: 5, color: [251, 191, 36] },
    { rows: 5, color: [15, 23, 42] },
  ]);

  const result = processImage(source, 12, { minIslandSize: 1 });
  const pink = colorAt(result.imageData, 50, 60);
  const blue = colorAt(result.imageData, 50, 78);
  const green = colorAt(result.imageData, 50, 86);
  const yellow = colorAt(result.imageData, 50, 92);
  const dark = colorAt(result.imageData, 50, 97);

  assert.ok(pink[0] > pink[1] + 50 && pink[0] > pink[2] + 40, `pink=${pink}`);
  assert.ok(blue[2] > blue[0] + 50 && blue[2] > blue[1] + 20, `blue=${blue}`);
  assert.ok(
    green[1] > green[0] + 20 && green[1] > green[2] + 20,
    `green=${green}`
  );
  assert.ok(
    yellow[0] > 180 && yellow[1] > 140 && yellow[2] < 150,
    `yellow=${yellow}`
  );
  assert.ok(Math.max(...dark) < 100, `dark=${dark}`);
});

test("fabric mask collisions preserve black, transparency and composited edges", () => {
  // Black and #f00054 hash to the same slot. A partially transparent black
  // pixel on that fabric is near the fabric after compositing.
  const canvasColor = { number: "canvas", name: "Red", r: 240, g: 0, b: 84 };
  const black = [0, 0, 0, 255];
  const red = [240, 0, 84, 255];
  const edge = [0, 0, 0, 10];
  // The first black after edge hits the cache, the second uses the last mask.
  const data = new Uint8ClampedArray([
    ...black,
    ...red,
    ...black,
    0,
    0,
    0,
    0,
    ...edge,
    ...black,
    ...black,
    ...red,
    ...edge,
  ]);
  const result = processImage(new ImageData(data, 9, 1), 2, {
    canvasColor,
    minIslandSize: 1,
  });
  assert.deepEqual([...result.pixelIndices], [1, 0, 1, 0, 0, 1, 1, 0, 0]);
});

test("background removal preserves enclosed white and pale cream details", () => {
  const source = stripedImage([{ rows: 100, color: CANVAS }]);
  fillRect(source, 10, 10, 80, 80, [0, 0, 0]);
  fillRect(source, 20, 20, 60, 60, [230, 215, 190]);
  fillRect(source, 40, 40, 20, 20, [255, 255, 255]);
  const { colors, imageData } = processImage(source, 3);
  assert.equal(colors.find((c) => c.dmc.number === "canvas")?.count, 3600);
  assert.equal(colors.find((c) => c.dmc.number === "B5200")?.count, 400);
  assert.notDeepEqual(colorAt(imageData, 30, 30), CANVAS);
});

test("only edge-connected transparency can remove adjacent white stitches", () => {
  const source = new ImageData(new Uint8ClampedArray(9 * 9 * 4), 9, 9);
  fillRect(source, 0, 0, 9, 9, [0, 0, 0]);
  fillRect(source, 2, 2, 5, 5, [255, 255, 255]);
  source.data[4 * (4 * 9 + 4) + 3] = 0;
  const enclosed = processImage(source, 2);
  assert.equal(
    enclosed.colors.find((c) => c.dmc.number === "B5200")?.count,
    24
  );
  assert.equal(
    enclosed.colors.find((c) => c.dmc.number === "canvas")?.count,
    1
  );

  // Open a transparent path from the edge to the same white region.
  for (let y = 0; y < 2; y++) source.data[4 * (y * 9 + 4) + 3] = 0;
  const open = processImage(source, 2);
  assert.equal(open.colors.find((c) => c.dmc.number === "canvas")?.count, 27);
});

test("repeated black pixels are masked by their composited color and alpha", () => {
  const alpha = [255, 255, 1, 1, 0, 1, 255];
  const data = Uint8ClampedArray.from(alpha.flatMap((a) => [0, 0, 0, a]));
  const source = new ImageData(data, alpha.length, 1);
  for (const ignoreCanvas of [true, false]) {
    const result = processImage(source, 2, { ignoreCanvas, minIslandSize: 1 });
    const bare = Array.from(result.pixelIndices).flatMap((index, i) =>
      result.colors[index].dmc.number === "canvas" ? [i] : []
    );
    assert.deepEqual(bare, ignoreCanvas ? [2, 3, 4, 5] : [4]);
  }
});

test("excluding the only thread leaves bare fabric across the entire chart", () => {
  const source = stripedImage([{ rows: 100, color: [227, 29, 66] }]);
  const result = processImage(source, 1, { colorFrequencies: { "666": 0 } });
  assert.deepEqual(
    result.colors.map((color) => [color.dmc.number, color.count]),
    [["canvas", source.width * source.height]]
  );
  assert.deepEqual(colorAt(result.imageData, 50, 50), CANVAS);
});

test("simultaneous exclusions use only surviving threads, keeping rounded reductions", () => {
  const numbers = ["310", "939", "Blanc", "B5200"];
  const data = Uint8ClampedArray.from(
    numbers.flatMap((number) => {
      const { r, g, b } = DMC_COLORS.find((c) => c.number === number)!;
      return [r, g, b, 255];
    })
  );
  const { colors, pixelIndices } = processImage(new ImageData(data, 4, 1), 4, {
    ignoreCanvas: false,
    minIslandSize: 1,
    colorFrequencies: { "939": 0, Blanc: 0, "310": 99 },
  });
  assert.deepEqual(
    Array.from(pixelIndices, (i) => colors[i].dmc.number),
    ["310", "310", "B5200", "B5200"]
  );
});

test("transparent cells and white floss stay distinct even on matching fabric", () => {
  const source = stripedImage([{ rows: 100, color: CANVAS }]);
  source.data.fill(0, 0, 400);
  const initial = processImage(source, 1, { ignoreCanvas: false });
  assert.deepEqual(
    initial.colors.map((c) => c.count),
    [100, 9900]
  );
  const result = processImage(source, 1, {
    ignoreCanvas: false,
    colorFrequencies: { [initial.colors[1].dmc.number]: 0 },
  });
  assert.deepEqual(
    result.colors.map((c) => [c.dmc.number, c.count]),
    [["canvas", 10000]]
  );
});

test("large split runs stay connected around holes without wrapping across rows", () => {
  const source = stripedImage([{ rows: 100, color: CANVAS }]);
  // One connected comb, including single-stitch teeth meeting both edges.
  const black: Rgb = [0, 0, 0];
  fillRect(source, 0, 0, 1, 100, black);
  for (let y = 0; y < 100; y += 4) fillRect(source, 0, y, 100, 1, black);
  for (let x = 5; x < 90; x += 5) fillRect(source, x, 0, 1, 100, black);
  // At the end of row 2 the pixel is isolated between row 0
  // and row 4, yet its linear successor belongs to the comb.
  fillRect(source, 99, 2, 1, 1, black);
  const { imageData } = processImage(source, 2, {
    ignoreCanvas: false,
    minIslandSize: 10,
  });
  assert.deepEqual(colorAt(imageData, 99, 2), colorAt(imageData, 98, 2));
  assert.notDeepEqual(colorAt(imageData, 99, 2), colorAt(imageData, 0, 3));
  assert.deepEqual(colorAt(imageData, 99, 96), colorAt(imageData, 0, 3));
  assert.deepEqual(colorAt(imageData, 85, 99), colorAt(imageData, 0, 3));
});

test("two adjacent specks merge into their surroundings instead of swapping colors", () => {
  const source = stripedImage([{ rows: 100, color: [0, 0, 0] }]);
  const swatches: Rgb[] = [
    [220, 0, 0],
    [0, 200, 0],
    [0, 0, 220],
    [255, 200, 0],
  ];
  for (let i = 0; i < 4; i++)
    fillRect(source, i % 2, Math.floor(i / 2), 1, 1, swatches[i]);
  const result = processImage(source, 5, { minIslandSize: 5 });
  assert.equal(result.colors.length, 1);
});

test("separate specks do not share boundary counts", () => {
  const source = new ImageData(new Uint8ClampedArray(9 * 3 * 4), 9, 3);
  const black: Rgb = [0, 0, 0];
  const red: Rgb = [227, 29, 66];
  fillRect(source, 0, 0, 4, 3, black);
  fillRect(source, 4, 0, 5, 3, red);
  // The first speck touches black four times. The second touches black
  // once and red three times, so stale votes would turn it black too.
  for (const x of [1, 4]) fillRect(source, x, 1, 1, 1, [255, 255, 255]);
  const { imageData } = processImage(source, 3, {
    ignoreCanvas: false,
    minIslandSize: 2,
  });
  assert.deepEqual(colorAt(imageData, 1, 1), black);
  assert.deepEqual(colorAt(imageData, 4, 1), red);
});

test("reducing the dominant thread replaces its boundary without random speckling", () => {
  const source = stripedImage([
    { rows: 80, color: [0, 0, 0] },
    { rows: 20, color: [220, 0, 0] },
  ]);
  const { colors } = processImage(source, 2, {
    colorFrequencies: { "310": 50 },
  });
  assert.equal(colors.find((c) => c.dmc.number === "310")?.count, 4000);
});

test("a partial reduction and a whole exclusion share the boundary pass", () => {
  const source = stripedImage([
    { rows: 40, color: [0, 0, 0] },
    { rows: 30, color: [227, 29, 66] },
    { rows: 30, color: [255, 255, 255] },
  ]);
  const { colors } = processImage(source, 3, {
    ignoreCanvas: false,
    minIslandSize: 1,
    colorFrequencies: { "310": 50, B5200: 0 },
  });
  assert.deepEqual(
    colors.map(({ dmc, count }) => [dmc.number, count]),
    [
      ["666", 8000],
      ["310", 2000],
    ]
  );
});

test("a reduction rounded to zero keeps exact RGBA and independent thread counts", () => {
  const source = new ImageData(
    new Uint8ClampedArray([0, 0, 0, 0, 227, 29, 66, 255, 0, 0, 0, 255]),
    3,
    1
  );
  const { colors, availableThreads, imageData } = processImage(source, 2, {
    canvasColor: { number: "canvas", name: "Fabric", r: 1, g: 2, b: 3 },
    ignoreCanvas: false,
    minIslandSize: 1,
    colorFrequencies: { "666": 99 },
  });
  assert.deepEqual(
    imageData.data,
    new Uint8ClampedArray([1, 2, 3, 255, 227, 29, 66, 255, 0, 0, 0, 255])
  );
  assert.deepEqual(
    colors.map(({ dmc, count }) => [dmc.number, count]),
    [
      ["canvas", 1],
      ["666", 1],
      ["310", 1],
    ]
  );
  assert.deepEqual(availableThreads, colors.slice(1));
  availableThreads.forEach((thread, i) =>
    assert.notEqual(thread, colors[i + 1])
  );
});

test("partial frequency adjustments respect the detail threshold and keep controls available", () => {
  const source = new ImageData(new Uint8ClampedArray(10 * 10 * 4), 10, 10);
  fillRect(source, 0, 0, 10, 5, [0, 0, 0]);
  fillRect(source, 0, 5, 10, 5, [227, 29, 66]);
  const colorFrequencies = { "310": 2 };
  const cleaned = processImage(source, 2, { colorFrequencies });
  assert.deepEqual(
    cleaned.colors.map((c) => c.dmc.number),
    ["666"]
  );
  assert.equal(cleaned.availableThreads.length, 2);

  const detailed = processImage(source, 2, {
    colorFrequencies,
    minIslandSize: 1,
  });
  assert.equal(detailed.colors.find((c) => c.dmc.number === "310")?.count, 1);
});

test("indices, thread counts and rendered cells agree after filtering", () => {
  const source = stripedImage([
    { rows: 50, color: CANVAS },
    { rows: 30, color: [0, 0, 0] },
    { rows: 20, color: [227, 29, 66] },
  ]);
  const result = processImage(source, 3, { colorFrequencies: { "310": 0 } });
  const counts = result.colors.map(() => 0);
  for (const [i, index] of result.pixelIndices.entries()) {
    counts[index]++;
    const { r, g, b } = result.colors[index].dmc;
    assert.deepEqual(colorAt(result.imageData, i % 100, Math.floor(i / 100)), [
      r,
      g,
      b,
    ]);
  }
  assert.deepEqual(
    counts,
    result.colors.map((c) => c.count)
  );
  assert.deepEqual(counts, [5000, 5000]);
  assert.equal(result.availableThreads.length, 2);
  assert.deepEqual(
    result.colors.map((c) => c.dmc.number),
    ["canvas", "666"]
  );
});

test("every solid DMC swatch round-trips through the actual chart grid in batches of 50", () => {
  for (let i = 0; i < DMC_COLORS.length; i += 50) {
    const swatches = DMC_COLORS.slice(i, i + 50);
    const data = Uint8ClampedArray.from(
      swatches.flatMap(({ r, g, b }) => [r, g, b, 255])
    );
    const result = processImage(new ImageData(data, swatches.length, 1), 50, {
      ignoreCanvas: false,
      minIslandSize: 1,
    });
    assert.equal(result.colors.length, swatches.length);
    assert.deepEqual(result.imageData.data, data);
    assert.deepEqual(
      Array.from(
        result.pixelIndices,
        (index) => result.colors[index].dmc.number
      ),
      swatches.map((c) => c.number)
    );
  }
});

test("perceptual matching distinguishes saturated blue, teal, purple and three whites", () => {
  const cases = [
    [0x0057ff, "798"],
    [0x008080, "3847"],
    [0x800080, "34"],
    [0xffffff, "B5200"],
    [0xfcfbf8, "Blanc"],
    [0xf0eada, "Ecru"],
    [0x000000, "310"],
    [0xe31d42, "666"],
  ] as const;
  const data = Uint8ClampedArray.from(
    cases.flatMap(([hex]) => [hex >> 16, (hex >> 8) & 255, hex & 255, 255])
  );
  const result = processImage(new ImageData(data, cases.length, 1), 12, {
    ignoreCanvas: false,
    minIslandSize: 1,
  });
  assert.deepEqual(
    Array.from(result.pixelIndices, (index) => result.colors[index].dmc.number),
    cases.map(([, number]) => number)
  );
});

test("the standard-only palette rematches every regional shade against the remaining solids", () => {
  const regional = DMC_COLORS.filter((c) => DMC_REPLACEMENTS.has(c.number));
  const data = Uint8ClampedArray.from(
    regional.flatMap(({ r, g, b }) => [r, g, b, 255])
  );
  const result = processImage(new ImageData(data, regional.length, 1), 12, {
    ignoreCanvas: false,
    minIslandSize: 1,
    standardOnly: true,
  });
  assert.equal(
    result.colors.reduce((sum, c) => sum + c.count, 0),
    7
  );
  assert.ok(
    result.availableThreads.every((c) => !DMC_REPLACEMENTS.has(c.dmc.number))
  );
  const index = regional.findIndex((c) => c.number === "806");
  assert.equal(result.colors[result.pixelIndices[index]].dmc.number, "3810");
});

test("removing Blanc favors winter white over brighter snow white by CIEDE2000", () => {
  const source = stripedImage([
    { rows: 35, color: [255, 255, 255] },
    { rows: 35, color: CANVAS },
    { rows: 30, color: [249, 247, 241] },
  ]);
  const result = processImage(source, 3, {
    ignoreCanvas: false,
    colorFrequencies: { Blanc: 0 },
  });
  assert.deepEqual(
    result.colors.map((c) => [c.dmc.number, c.count]),
    [
      ["3865", 6500],
      ["B5200", 3500],
    ]
  );
});

test("more source colors than slots can still fit without reduction", () => {
  const source = stripedImage([
    { rows: 35, color: [0, 0, 0] },
    { rows: 35, color: [1, 1, 1] },
    { rows: 30, color: [227, 29, 66] },
  ]);
  const progress: number[] = [];
  const { colors } = processImage(source, 2, {}, (p) => progress.push(p));
  assert.deepEqual(
    colors.map(({ dmc, count }) => [dmc.number, count]),
    [
      ["310", 7000],
      ["666", 3000],
    ]
  );
  assert.ok(colors.every(({ dmc }) => DMC_COLORS.includes(dmc)));
  assert.ok(progress.includes(58));
  assert.deepEqual(
    progress,
    progress.toSorted((a, b) => a - b)
  );
});

test("a limited palette preserves a small red accent alongside a blue field", () => {
  const source = stripedImage([
    { rows: 70, color: [0, 87, 255] },
    { rows: 28, color: [53, 102, 139] },
    { rows: 2, color: [227, 29, 66] },
  ]);
  const result = processImage(source, 2, { ignoreCanvas: false });
  assert.equal(result.colors.length, 2);
  assert.equal(result.colors.find((c) => c.dmc.number === "666")?.count, 200);
});

test("one-thread histograms switch to photo bins only after 512 shades", () => {
  for (const [count, number] of [
    [512, "154"],
    [513, "150"],
  ] as const) {
    const data = new Uint8ClampedArray(4 * count);
    for (let i = 0; i < count; i++)
      data.set([i & 255, i >>> 8, i < 256 ? 96 : 0, 255], i * 4);
    const [thread] = matchThreads(data, new Uint8Array(count).fill(1), 1);
    assert.equal(thread.number, number);
  }
});

test("one thread fills both foreground masks and preserves holes and progress", () => {
  const cells = new Uint8Array(32768).fill(2);
  cells[0] = 1;
  cells[16384] = 0;
  const events: number[] = [];
  const selected = matchThreads(
    new Uint8ClampedArray(cells.length * 4),
    cells,
    1,
    false,
    (value) => events.push(value)
  );
  assert.equal(selected.length, 1);
  assert.deepEqual(events, [0.75, 0.875]);
  assert.equal(cells[16384], 0);
  cells[16384] = 1;
  assert.ok(cells.every((index) => index === 1));
});

test("a dense photo reports progress and keeps exact stitches across the grid", () => {
  const width = 257,
    height = 256;
  const data = new Uint8ClampedArray(width * height * 4);
  // 65,536 different greens/blues with a repeated exact red swatch in the last column.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      data.set(
        x === 256 ? [227, 29, 66, 255] : [0, x, y, 255],
        (y * width + x) * 4
      );
    }
  }
  const progress: number[] = [];
  const result = processImage(
    new ImageData(data, width, height),
    12,
    { ignoreCanvas: false, minIslandSize: 1 },
    (percent) => progress.push(percent)
  );
  assert.ok(progress.some((percent) => percent > 10 && percent < 70));
  assert.equal(progress.at(-1), 100);
  for (const [i, percent] of progress.entries()) {
    assert.ok(Number.isInteger(percent) && percent >= 0);
    if (i) assert.ok(percent >= progress[i - 1]);
    if (i < progress.length - 1) assert.ok(percent < 100);
  }
  assert.equal(result.colors.length, 12);
  for (let y = 0; y < height; y++) {
    const index = result.pixelIndices[y * width + 256];
    assert.equal(result.colors[index].dmc.number, "666");
  }
  assert.equal(
    result.colors.reduce((sum, c) => sum + c.count, 0),
    width * height
  );
});

test("dense photo bins keep exact swatches even when the bin favors another shade", () => {
  const width = 264;
  const height = 256;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < 256; x++) data.set([x, y, 0, 255], (y * width + x) * 4);
    // DMC 962 and 798 are bin centers. Alternate the first lookup.
    for (let x = 256; x < 260; x++) {
      const red = x < 258 ? 230 : 70;
      const blue = x < 258 ? 138 : 142;
      data.set(
        [red + ((x + y) % 2), x < 258 ? 138 : 106, blue, 255],
        (y * width + x) * 4
      );
    }
    // 776 and 894 share a six-bit bin, whose center favors 894. An adjacent
    // histogram bucket keeps 776 selectable even after photo quantization.
    data.set(
      [
        254, 178, 186, 255, 252, 176, 185, 255, 255, 178, 187, 255, 239, 176,
        185, 255,
      ],
      (y * width + 260) * 4
    );
  }
  const result = processImage(new ImageData(data, width, height), 255, {
    ignoreCanvas: false,
    minIslandSize: 1,
  });
  for (let y = 0; y < height; y++) {
    const row = result.pixelIndices.subarray(y * width + 256, (y + 1) * width);
    assert.deepEqual(
      Array.from(row, (index) => result.colors[index].dmc.number),
      ["962", "962", "798", "798", "894", "776", "894", "776"]
    );
  }
});

test("reusing DMC assignments survives transfers, undo and changing cleanup", () => {
  const source = stripedImage([
    { rows: 35, color: CANVAS },
    { rows: 30, color: [0, 0, 0] },
    { rows: 35, color: [227, 29, 66] },
  ]);
  fillRect(source, 50, 50, 2, 1, [227, 29, 66]);
  const progress: number[] = [];
  const report = (percent: number) => progress.push(percent);
  const match = preparePattern(source, 3, {}, report);
  const first = match.finish({}, report);
  const referenceProgress: number[] = [];
  assert.deepEqual(
    first,
    processImage(source, 3, {}, (p) => referenceProgress.push(p))
  );
  assert.deepEqual(progress, referenceProgress);
  first.colors[0].count = 0;
  first.availableThreads[0].count = 0;
  first.pixelIndices.fill(255);
  structuredClone(first, {
    transfer: [first.pixelIndices.buffer, first.imageData.data.buffer],
  });
  assert.deepEqual(match.finish(), processImage(source, 3));
  const excluded = match.finish({ colorFrequencies: { "310": 0 } });
  const partial = { colorFrequencies: { "666": 50 } };
  assert.deepEqual(match.finish(partial), processImage(source, 3, partial));
  const options = { minIslandSize: 1, colorFrequencies: { "666": 50 } };
  assert.deepEqual(match.finish(options), processImage(source, 3, options));
  assert.deepEqual(match.finish(), processImage(source, 3));
  assert.deepEqual(
    excluded,
    processImage(source, 3, { colorFrequencies: { "310": 0 } })
  );
});
