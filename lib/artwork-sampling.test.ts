import assert from "node:assert/strict";
import test from "node:test";
import { prepareArtwork } from "./artwork-sampling";

const navy = 0x0e365c;
const yellow = 0xffc840;
const red = 0xe04848;
const teal = 0x3d95a5;

function ink(color: number) {
  return { r: color >> 16, g: (color >> 8) & 255, b: color & 255 };
}

function raster(
  width: number,
  height: number,
  at: (x: number, y: number) => number
) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const { r, g, b } = ink(at(i % width, Math.floor(i / width)));
    data.set([r, g, b, 255], i * 4);
  }
  return { data, width, height };
}

test("a blended eye edge cannot borrow red or teal from elsewhere in the drawing", () => {
  // A 50/50 yellow/navy mix is closer in RGB to teal than to either ink.
  const source = raster(40, 8, (x) => {
    if (x < 10) return red;
    if (x < 18) return navy;
    if (x === 18) return 0x877f4e;
    if (x < 30) return yellow;
    return teal;
  });
  const demo = prepareArtwork(source, [red, teal, yellow, navy].map(ink));
  const upload = prepareArtwork(source);
  assert.ok(demo && upload);
  for (const width of [4, 8, 40, 80]) {
    const bytes = demo(width, 1);
    assert.ok(bytes);
    assert.deepEqual(upload(width, 1), bytes);
    for (let x = width / 4; x < (width * 3) / 4; x++) {
      const expected = x < Math.round((width * 18) / 40) ? navy : yellow;
      assert.deepEqual(
        bytes.slice(4 * x, 4 * x + 4),
        raster(1, 1, () => expected).data
      );
    }
  }
});

test("stitches use area including fractional overlaps, with ties independent of palette order", () => {
  const palette = [yellow, navy].map(ink);
  const split = raster(5, 1, (x) => (x < 2 || x === 4 ? yellow : navy));
  // First cell gets two yellow pixels and half a navy. Second gets 1.5 navy vs one yellow.
  const pair = raster(2, 1, (x) => (x ? navy : yellow));
  assert.deepEqual(prepareArtwork(split, palette)?.(2, 1), pair.data);
  const tie = raster(2, 1, (x) => (x ? navy : yellow));
  for (const colors of [palette, [...palette].reverse()])
    assert.deepEqual(
      prepareArtwork(tie, colors)?.(1, 1),
      raster(1, 1, () => navy).data
    );
});

test("half coverage is stitched, less leaves bare fabric", () => {
  const source = raster(4, 1, () => yellow);
  source.data[3] = 127;
  source.data[7] = 128;
  source.data[11] = 0;
  source.data[15] = 254;
  const sample = prepareArtwork(source, [ink(yellow)]);
  assert.deepEqual(
    sample?.(2, 1),
    new Uint8ClampedArray([255, 200, 64, 255, 0, 0, 0, 0])
  );
});

test("integer scaling repeats resolved edges and respects the alpha cutoff", () => {
  const source = raster(3, 2, (x, y) =>
    y ? [yellow, navy, red][x] : [red, yellow, 0x10385d][x]
  );
  source.data[3] = 127;
  source.data[7] = 128;
  const sample = prepareArtwork(source, [navy, yellow, red].map(ink));
  const expected = raster(6, 6, (x, y) =>
    y < 3 ? (x < 4 ? yellow : navy) : [yellow, navy, red][Math.floor(x / 2)]
  );
  for (let y = 0; y < 3; y++) expected.data.fill(0, y * 24, y * 24 + 8);
  assert.deepEqual(sample?.(6, 6), expected.data);
});

test("fractional scaling repeats whole rows but samples a split row separately", () => {
  const source = raster(4, 2, (x, y) =>
    y ? [yellow, navy, red, red][x] : [red, yellow, 0x10385d, navy][x]
  );
  source.data[3] = 127;
  source.data[7] = 128;
  const sample = prepareArtwork(source, [navy, yellow, red].map(ink));
  // At the halfway row, full opacity outweighs 127 and 128. Solid red
  // beats the blended edge, but loses to solid navy in the last column.
  const expected = raster(8, 7, (x, y) => {
    const row =
      y < 3
        ? [red, yellow, navy, navy]
        : [yellow, navy, red, y === 3 ? navy : red];
    return row[Math.floor(x / 2)];
  });
  for (let y = 0; y < 3; y++) expected.data.fill(0, y * 32, y * 32 + 8);
  assert.deepEqual(sample?.(8, 7), expected.data);
});

test("repeated columns preserve alpha, split votes and edges under vertical reduction", () => {
  const source = raster(2, 4, (x, y) =>
    y < 2 ? (x ? yellow : red) : x ? 0x10385d : navy
  );
  for (let i = 0; i < 4; i++) source.data[4 * i + 3] = i % 2 ? 128 : 127;
  const expected = raster(7, 2, (_, y) => (y ? navy : yellow));
  // The crossing column has exactly half coverage. Yellow wins by one alpha level.
  expected.data.fill(0, 0, 3 * 4);
  assert.deepEqual(
    prepareArtwork(source, [navy, yellow, red].map(ink))?.(7, 2),
    expected.data
  );
});

test("horizontal reduction keeps area votes when repeating rows vertically", () => {
  const source = raster(6, 2, (x, y) =>
    y
      ? [yellow, yellow, red, red, yellow, navy][x]
      : [red, navy, yellow, yellow, red, red][x]
  );
  const expected = raster(3, 7, (x, y) => {
    if (y < 3) return [navy, yellow, red][x];
    if (y === 3) return [yellow, red, red][x];
    return [yellow, red, navy][x];
  });
  assert.deepEqual(prepareArtwork(source)?.(3, 7), expected.data);
});

test("preserves solid accents but removes isolated mixed cells touching the same background", () => {
  const palette = [red, navy].map(ink);
  const mixed = raster(20, 4, (x, y) =>
    x >= 8 && x < 12 && y < 3 ? red : navy
  );
  assert.deepEqual(
    prepareArtwork(mixed, palette)?.(5, 1),
    raster(5, 1, () => navy).data
  );
  const dot = raster(20, 4, (x) => (x >= 8 && x < 12 ? red : navy));
  assert.deepEqual(
    prepareArtwork(dot, palette)?.(5, 1),
    raster(5, 1, (x) => (x === 2 ? red : navy)).data
  );
});

test("a one-pixel accent in an upload survives native sampling", () => {
  const source = raster(12, 12, (x, y) => (x === 6 && y === 6 ? red : navy));
  assert.deepEqual(prepareArtwork(source)?.(12, 12), source.data);
  const known = prepareArtwork(source, [ink(navy)]);
  assert.deepEqual(known?.(24, 24), raster(24, 24, () => navy).data);
});

test("thin solid lines in pixel art vote by area alongside larger fills", () => {
  // Column 8 covers 75% of stitch 6, but never forms a 2 × 2 block.
  const source = raster(20, 20, (x) =>
    x === 8 ? red : x < 16 ? navy : yellow
  );
  const expected = raster(15, 15, (x) =>
    x === 6 ? red : x < 12 ? navy : yellow
  );
  assert.deepEqual(prepareArtwork(source)?.(15, 15), expected.data);
  assert.deepEqual(
    prepareArtwork(source)?.(10, 10),
    raster(10, 10, (x) => (x < 8 ? navy : yellow)).data
  );
});

test("one-row and one-column pixel art still use area sampling", () => {
  for (const [width, height] of [
    [3, 1],
    [1, 3],
  ]) {
    const source = raster(width, height, (x, y) => (x + y === 1 ? navy : red));
    assert.deepEqual(
      prepareArtwork(source)?.(1, 1),
      raster(1, 1, () => red).data
    );
  }
});

test("indexed pixel art needs no large uniform regions or intermediate shades", () => {
  const checks = raster(16, 16, (x, y) => ((x + y) % 2 ? red : navy));
  const sample = prepareArtwork(checks);
  assert.deepEqual(sample?.(16, 16), checks.data);
  assert.deepEqual(sample?.(8, 8), raster(8, 8, () => navy).data);
});

test("a white margin cannot make a textured subject disappear at small sizes", () => {
  const source = raster(100, 100, (x, y) =>
    x >= 41 && x < 59 && y >= 41 && y < 59
      ? ((100 * y + x) * 7919) & 0xffffff
      : 0xffffff
  );
  assert.equal(prepareArtwork(source), undefined);
});

test("a faint stray pixel outside the motif cannot disable illustration sampling", () => {
  const source = raster(16, 16, (x) => (x === 15 ? teal : yellow));
  for (let i = 0; i < 16 * 16; i++) {
    if (i % 16 >= 12) source.data[i * 4 + 3] = 0;
  }
  source.data[15 * 4 + 3] = 54;
  const grid = prepareArtwork(source)?.(16, 16);
  assert.ok(grid);
  assert.equal(grid[15 * 4 + 3], 0);
  assert.equal(grid[3], 255);
});

test("gradients, translucent drawings and photos with transparent margins keep smooth sampling", () => {
  const gradient = raster(64, 16, (x) => x * 0x030303);
  assert.equal(prepareArtwork(gradient), undefined);
  const translucent = raster(16, 16, () => red);
  for (let i = 3; i < translucent.data.length; i += 4)
    translucent.data[i] = 180;
  assert.equal(prepareArtwork(translucent), undefined);
  const texture = raster(100, 100, (x, y) => ((100 * y + x) * 7919) & 0xffffff);
  texture.data.fill(0, 0, 90 * 100 * 4);
  assert.equal(prepareArtwork(texture), undefined);
});
