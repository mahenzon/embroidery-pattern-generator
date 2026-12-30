// Run on Node 24 with node --import tsx scripts/benchmark-pattern.ts.
// Compare medians on the same machine. Digests cover every output byte,
// thread code + count, and progress event, outside the timed interval.
import { createHash } from "node:crypto";
import { prepareArtwork } from "../lib/artwork-sampling";
import {
  processImage,
  preparePattern,
  type ProcessResult,
} from "../lib/color-processor";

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

function image(
  width: number,
  height: number,
  rgb: (x: number, y: number) => number
) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const color = rgb(i % width, Math.floor(i / width));
    data[4 * i] = color >> 16;
    data[4 * i + 1] = (color >> 8) & 255;
    data[4 * i + 2] = color & 255;
    data[4 * i + 3] = 255;
  }
  return new ImageData(data, width, height);
}

function outputDigest(
  result: ProcessResult | Uint8ClampedArray,
  events: number[] = []
) {
  const hash = createHash("sha256");
  if (result instanceof Uint8ClampedArray) hash.update(result);
  else {
    hash.update(result.imageData.data);
    hash.update(result.pixelIndices);
    hash.update(
      JSON.stringify([result.colors, result.availableThreads, events])
    );
  }
  return hash.digest("hex");
}

function benchmark(
  name: string,
  run: () => ProcessResult | Uint8ClampedArray,
  beforeEach?: () => void
) {
  const times = [];
  let digest = "";
  for (let i = 0; i < 6; i++) {
    beforeEach?.();
    progress.length = 0;
    const start = performance.now();
    const result = run();
    const elapsed = performance.now() - start;
    if (i > 0) times.push(elapsed);
    const current = outputDigest(result, progress);
    if (digest && current !== digest)
      throw new Error(name + " changed between runs");
    digest = current;
  }
  const median = times.sort((a, b) => a - b)[2];
  console.log(name, median.toFixed(2), "ms", digest.slice(0, 16));
  return digest;
}

const progress: number[] = [];
const report = (percent: number) => progress.push(percent);
const colors = [0x020304, 0x008080, 0xfcfbf8, 0xe31d42, 0xffc840, 0x003080];
const stripes = (x: number, y: number) =>
  colors[(Math.floor(x / 32) + Math.floor(y / 32)) % colors.length];
const flat = image(1200, 900, stripes);
const sample = prepareArtwork(image(120, 90, stripes))!;
benchmark("Pixel art 120×90 → 1200×900", () => sample(1200, 900));
benchmark("Flat design 1200×900", () => processImage(flat, 12, {}, report));
const specks = image(800, 600, (x, y) => colors[(x + y) % colors.length]);
benchmark("Speck cleanup 800×600", () => processImage(specks, 12, {}, report));

const small = image(72, 54, (x) => ((x >> 2) * 0x13579b) & 0xffffff);
benchmark("Reduce 18 shades to 6 at 72×54", () =>
  processImage(small, 6, {}, report)
);
const gradient = image(256, 256, (x, y) => (x << 8) | y);
benchmark("Reduce 65536 shades to one thread", () =>
  processImage(gradient, 1, {}, report)
);
const matchedFlat = preparePattern(flat, 12);
const hideRed = { colorFrequencies: { "666": 0 } };
const excluded = benchmark(
  "Exclude a thread at 1200×900",
  () => matchedFlat.finish(hideRed),
  () => matchedFlat.finish()
);
if (excluded !== outputDigest(processImage(flat, 12, hideRed)))
  throw new Error("Cached exclusion changed the generated pattern");
benchmark("Fractional pixel art 120×90 → 1187×890", () => sample(1187, 890));

let seed = 1349245;
const photo = image(480, 360, (x, y) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return (Math.floor(x / 2) << 16) | (Math.floor(y / 1.5) << 8) | (seed >>> 24);
});
benchmark("Photo-like gradient 480×360", () =>
  processImage(photo, 24, {}, report)
);
const matched = preparePattern(photo, 24);
const cleanup = { minIslandSize: 8 };
// A cached edit skips the matching progress events. Compare outputs only.
const cold = benchmark("Detail edit without reuse", () =>
  processImage(photo, 24, cleanup)
);
// Reset to the default threshold outside the timer. This is a real change
// of detail level, even when frequency edits reuse a cleaned stitch grid.
const warm = benchmark(
  "Detail edit with reuse",
  () => matched.finish(cleanup),
  () => matched.finish()
);
if (cold !== warm) throw new Error("Cached edit changed the generated pattern");

// Broad fills and one-stitch-wide vertical stripes exercise opposite cases
// for a scanline flood fill. Measure just the cleanup and rendering step.
for (const [name, period] of [
  ["Solid", 1],
  ["Vertical stripes", 2],
] as const) {
  const design = image(1200, 900, (x) => colors[x % period]);
  const prepared = preparePattern(design, period);
  const digest = benchmark(
    name + " detail edit 1200×900",
    () => prepared.finish(cleanup),
    () => prepared.finish({ minIslandSize: 1 })
  );
  if (digest !== outputDigest(processImage(design, period, cleanup)))
    throw new Error(name + " cleanup changed the generated pattern");
}
