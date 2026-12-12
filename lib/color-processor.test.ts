import assert from "node:assert/strict";
import test from "node:test";
import { processImage } from "./color-processor";

class TestImageData {
  readonly data: Uint8ClampedArray;
  readonly width: number;
  readonly height: number;

  constructor(data: Uint8ClampedArray, width: number, height: number) {
    this.data = data;
    this.width = width;
    this.height = height;
  }
}

Object.defineProperty(globalThis, "ImageData", {
  configurable: true,
  value: TestImageData,
});

type Rgb = readonly [number, number, number];

const CANVAS: Rgb = [252, 251, 248];

function stripedImage(stripes: { rows: number; color: Rgb }[]): ImageData {
  const width = 100;
  const height = stripes.reduce((sum, stripe) => sum + stripe.rows, 0);
  assert.equal(height, 100);

  const data = new Uint8ClampedArray(width * height * 4);
  let y = 0;
  for (const stripe of stripes) {
    for (let row = 0; row < stripe.rows; row++, y++) {
      for (let x = 0; x < width; x++) {
        const index = (y * width + x) * 4;
        data[index] = stripe.color[0];
        data[index + 1] = stripe.color[1];
        data[index + 2] = stripe.color[2];
        data[index + 3] = 255;
      }
    }
  }

  return new TestImageData(data, width, height) as unknown as ImageData;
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
  for (let row = y; row < y + height; row++) {
    for (let column = x; column < x + width; column++) {
      const index = (row * image.width + column) * 4;
      image.data[index] = color[0];
      image.data[index + 1] = color[1];
      image.data[index + 2] = color[2];
      image.data[index + 3] = 255;
    }
  }
}

function isCanvas(color: Rgb): boolean {
  return color.every((channel, index) => channel === CANVAS[index]);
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

test("does not erase a pale cream detail as canvas", () => {
  const source = stripedImage([{ rows: 100, color: CANVAS }]);
  fillRect(source, 20, 20, 60, 60, [90, 80, 70]);
  fillRect(source, 25, 25, 50, 50, [230, 215, 190]);

  const result = processImage(source, 6, { minIslandSize: 1 });
  const cream = colorAt(result.imageData, 50, 50);

  assert.ok(!isCanvas(cream), `cream detail became canvas: ${cream}`);
});

for (const ignoreCanvas of [true, false]) {
  test(`excluding every thread leaves blank canvas (ignoreCanvas=${ignoreCanvas})`, () => {
    const source = stripedImage([{ rows: 100, color: [210, 40, 50] }]);
    const initial = processImage(source, 1, { minIslandSize: 1, ignoreCanvas });
    const colorFrequencies = Object.fromEntries(
      initial.colors.map((color) => [color.dmc.number, 0])
    );
    const result = processImage(source, 1, {
      minIslandSize: 1,
      ignoreCanvas,
      colorFrequencies,
    });

    assert.deepEqual(
      result.colors.map((color) => [color.dmc.number, color.count]),
      [["canvas", source.width * source.height]]
    );
    assert.ok(isCanvas(colorAt(result.imageData, 50, 50)));
  });
}

test("excluding one thread preserves the remaining thread", () => {
  const source = stripedImage([
    { rows: 50, color: [210, 40, 50] },
    { rows: 50, color: [48, 194, 236] },
  ]);
  const initial = processImage(source, 2, { minIslandSize: 1 });
  assert.equal(initial.colors.length, 2);
  const excluded = initial.colors[0].dmc.number;
  const result = processImage(source, 2, {
    minIslandSize: 1,
    colorFrequencies: { [excluded]: 0 },
  });
  assert.equal(result.colors.length, 1);
  assert.notEqual(result.colors[0].dmc.number, excluded);
  assert.notEqual(result.colors[0].dmc.number, "canvas");
  assert.equal(result.colors[0].count, source.width * source.height);
});

test("the thread chart contains unique six-strand floss codes and known shades", async () => {
  const { DMC_COLORS } = await import("./dmc-colors");
  assert.equal(new Set(DMC_COLORS.map((c) => c.number)).size, 489);
  assert.equal(DMC_COLORS.length, 489);
  for (const [number, name] of [
    ["307", "Lemon"],
    ["310", "Black"],
    ["666", "Bright Red"],
    ["01", "White Tin"],
  ]) {
    assert.equal(DMC_COLORS.find((c) => c.number === number)?.name, name);
  }
});

test("enclosed white highlights survive background removal", () => {
  const source = stripedImage([{ rows: 100, color: CANVAS }]);
  fillRect(source, 10, 10, 80, 80, [0, 0, 0]);
  fillRect(source, 40, 40, 20, 20, [255, 255, 255]);
  const { colors } = processImage(source, 3);
  assert.equal(colors.find((c) => c.dmc.number === "canvas")?.count, 3600);
  assert.equal(colors.find((c) => c.dmc.name === "Snow White")?.count, 400);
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
  assert.equal(result.availableThreads.length, 2);
  assert.deepEqual(
    result.colors.map((c) => c.dmc.number),
    ["canvas", "666"]
  );
});
