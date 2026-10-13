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
