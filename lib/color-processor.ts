import { deltaE2000Sq, rgbToLab } from "./color-distance";
import { matchThreads } from "./dmc-matching";
import type { DmcColor } from "./dmc-colors";

const CANVAS_COLOR: DmcColor = {
  number: "canvas",
  name: "Канва",
  r: 252,
  g: 251,
  b: 248,
};

export interface PaletteColor {
  dmc: DmcColor;
  count: number;
}

export interface ProcessOptions {
  minIslandSize?: number;
  standardOnly?: boolean;
  colorFrequencies?: Record<string, number>;
  canvasColor?: DmcColor;
  ignoreCanvas?: boolean;
}

export interface PatternGrid {
  width: number;
  height: number;
  colors: PaletteColor[];
  pixelIndices: Uint8Array;
}

export interface ProcessResult extends PatternGrid {
  availableThreads: PaletteColor[];
  imageData: ImageData;
}

// Zero always means bare fabric, even when the fabric and a thread have
// identical RGB values. Reuse the same queue for all flood fills.
function neighbors(
  i: number,
  width: number,
  length: number,
  visit: (n: number) => void
) {
  if (i >= width) visit(i - width);
  if (i + width < length) visit(i + width);
  if (i % width) visit(i - 1);
  if ((i + 1) % width) visit(i + 1);
}

function markForeground(
  data: Uint8ClampedArray,
  width: number,
  fabric: DmcColor,
  ignore: boolean,
  queue: Uint32Array
) {
  const cells = new Uint8Array(data.length / 4);
  const lab = rgbToLab(fabric.r, fabric.g, fabric.b);
  // Repeated colors in dithered artwork are rarely adjacent. Keep a 4 KiB
  // per-image cache keyed by the composited RGB. The low two bits encode
  // a nonzero mask, so an empty slot cannot match black.
  const masks = ignore ? new Uint32Array(1024) : null;
  let hasTransparency = false;
  let lastRgb = -1;
  let lastMask = 1;
  for (let i = 0; i < cells.length; i++) {
    const p = i * 4;
    const alpha = data[p + 3] / 255;
    if (alpha === 0) {
      hasTransparency = true;
      if (ignore) cells[i] = 2;
      continue;
    }
    if (alpha < 1) {
      data[p] = data[p] * alpha + fabric.r * (1 - alpha);
      data[p + 1] = data[p + 1] * alpha + fabric.g * (1 - alpha);
      data[p + 2] = data[p + 2] * alpha + fabric.b * (1 - alpha);
    }
    if (!masks) {
      cells[i] = 1;
      continue;
    }
    // Flat fills repeat the same composited RGB across a row.
    const rgb = (data[p] << 16) | (data[p + 1] << 8) | data[p + 2];
    if (rgb === lastRgb) {
      cells[i] = lastMask;
      continue;
    }
    lastRgb = rgb;
    const slot = Math.imul(rgb, 0x9e3779b1) >>> 22;
    const cached = masks[slot];
    if (cached && cached >>> 2 === rgb) {
      lastMask = cached & 3;
      cells[i] = lastMask;
      continue;
    }
    const color = rgbToLab(data[p], data[p + 1], data[p + 2]);
    // This is the background mask, independent of thread matching. Keep
    // the existing Lab radius calibrated for near-fabric edge pixels.
    const nearFabric =
      (color.l - lab.l) ** 2 + (color.a - lab.a) ** 2 + (color.b - lab.b) ** 2 <
        225 ||
      (color.l > 90 && color.a ** 2 + color.b ** 2 < 400);
    lastMask = nearFabric ? 2 : 1;
    masks[slot] = (rgb << 2) | lastMask;
    cells[i] = lastMask;
  }
  if (!ignore) return cells;
  // Flood through transparent and near-fabric cells only from the perimeter.
  // A transparent hole inside a motif must not erase the white around it.
  let tail = 0;
  const enqueue = (n: number) => {
    if (cells[n] === 2) {
      cells[n] = 0;
      queue[tail++] = n;
    }
  };
  for (let x = 0; x < width; x++) {
    enqueue(x);
    enqueue(cells.length - width + x);
  }
  for (let i = width; i < cells.length - width; i += width) {
    enqueue(i);
    enqueue(i + width - 1);
  }
  for (let head = 0; head < tail; head++)
    neighbors(queue[head], width, cells.length, enqueue);
  if (hasTransparency) {
    for (let i = 0; i < cells.length; i++)
      if (data[i * 4 + 3] === 0) cells[i] = 0;
  }
  return cells;
}

function removeIslands(
  cells: Uint8Array,
  width: number,
  minSize: number,
  queue: Uint32Array
) {
  if (minSize <= 1) return;
  const visited = new Uint8Array(cells.length);
  const boundary = new Uint16Array(256);
  const stamps = new Uint32Array(256);
  let generation = 0;
  let color = 0;
  let tail = 0;
  let replacement = 0;
  let most = 0;
  let stable = false;

  // Once a component is large enough its boundary votes cannot change the
  // outcome. Walk horizontal runs and enqueue just one seed per adjacent run.
  // A run can meet several rows, so distinguish queued (2) from filled (1).
  function fill(start: number, end: number) {
    let inRun = false;
    for (let n = start; n < end; n++) {
      if (cells[n] !== color || visited[n] === 1) {
        inRun = false;
      } else {
        if (!inRun && !visited[n]) {
          visited[n] = 2;
          queue[tail++] = n;
        }
        inRun = true;
      }
    }
  }
  function finishLargeIsland(head: number) {
    for (let j = head; j < tail; j++) visited[queue[j]] = 2;
    for (; head < tail; head++) {
      const seed = queue[head];
      if (visited[seed] === 1) continue;
      const row = seed - (seed % width);
      let left = seed,
        right = seed + 1;
      while (left > row && cells[left - 1] === color && visited[left - 1] !== 1)
        left--;
      while (
        right < row + width &&
        cells[right] === color &&
        visited[right] !== 1
      )
        right++;
      if (right === left + 1) visited[left] = 1;
      else visited.fill(1, left, right);
      if (row > 0) fill(left - width, right - width);
      if (row + width < cells.length) fill(left + width, right + width);
    }
  }

  const visit = (n: number) => {
    const other = cells[n];
    if (other === color) {
      if (!visited[n]) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    } else if (tail < minSize) {
      // Reset only the colors this island touches, including on merge retries.
      if (stamps[other] !== generation) {
        stamps[other] = generation;
        boundary[other] = 0;
      }
      const touchesStable = other === 0 || !!visited[n];
      const count = ++boundary[other];
      if (stable && !touchesStable) return;
      if (touchesStable === stable && count <= most) return;
      stable = touchesStable;
      most = boundary[other];
      replacement = other;
    }
  };

  for (let i = 0; i < cells.length; i++) {
    if (!cells[i] || visited[i]) continue;
    generation++;
    color = cells[i];
    tail = 1;
    queue[0] = i;
    visited[i] = 1;
    replacement = color;
    most = 0;
    stable = false;
    for (let head = 0; head < tail; head++) {
      if (tail >= minSize && tail >= 16) {
        finishLargeIsland(head);
        break;
      }
      neighbors(queue[head], width, cells.length, visit);
    }
    if (tail >= minSize || replacement === color) continue;
    // Merge in place so two small neighboring regions cannot swap colors.
    for (let j = 0; j < tail; j++) {
      cells[queue[j]] = replacement;
      if (!stable) visited[queue[j]] = 0;
    }
    // A merge with an unvisited cluster may still be too small.
    if (!stable) i--;
  }
}

function countCells(cells: Uint8Array, palette: DmcColor[]) {
  const counts = new Uint32Array(palette.length);
  for (let i = 0; i < cells.length; i++) counts[cells[i]]++;
  return palette
    .map((dmc, i) => ({ dmc, count: counts[i] }))
    .filter((c) => c.count > 0);
}

function reduceThreads(
  cells: Uint8Array,
  width: number,
  palette: DmcColor[],
  threads: PaletteColor[],
  frequencies: Record<string, number>,
  minSize: number,
  queue: Uint32Array
) {
  const remaining = new Int32Array(palette.length);
  const substitutes = new Uint8Array(palette.length);
  const active = threads.filter((t) => frequencies[t.dmc.number] !== 0);
  let partial = false;
  for (const { dmc, count } of threads) {
    const freq = frequencies[dmc.number] ?? 100;
    if (freq === 100) continue;
    const index = palette.indexOf(dmc);
    remaining[index] = Math.round((count * (100 - freq)) / 100);
    if (!remaining[index]) continue;
    if (freq > 0) partial = true;
    const lab = rgbToLab(dmc.r, dmc.g, dmc.b);
    let best = Infinity;
    for (const { dmc: other } of active) {
      if (other === dmc) continue;
      const distance = deltaE2000Sq(lab, rgbToLab(other.r, other.g, other.b));
      if (distance < best) {
        best = distance;
        substitutes[index] = palette.indexOf(other);
      }
    }
  }
  if (!remaining.some(Boolean)) return false;
  // Whole exclusions replace every stitch, so their order is irrelevant.
  // Keep the identity mapping for fabric and reductions rounded to zero.
  if (!partial) {
    for (let i = 0; i < substitutes.length; i++) {
      if (!remaining[i]) substitutes[i] = i;
    }
    for (let i = 0; i < cells.length; i++) cells[i] = substitutes[cells[i]];
    return true;
  }
  // Erode from existing boundaries instead of sprinkling isolated dots.
  let tail = 0;
  const queued = new Uint8Array(cells.length);
  const enqueue = (i: number) => {
    if (!queued[i] && remaining[cells[i]] > 0) {
      queue[tail++] = i;
      queued[i] = 1;
    }
  };
  for (let i = 0; i < cells.length; i++) {
    if (!remaining[cells[i]]) continue;
    if (
      i < width ||
      i >= cells.length - width ||
      i % width === 0 ||
      (i + 1) % width === 0
    )
      enqueue(i);
    else if (
      cells[i - 1] !== cells[i] ||
      cells[i + 1] !== cells[i] ||
      cells[i - width] !== cells[i] ||
      cells[i + width] !== cells[i]
    )
      enqueue(i);
  }
  for (let head = 0; head < tail; head++) {
    const i = queue[head],
      color = cells[i];
    if (remaining[color] === 0) continue;
    remaining[color]--;
    neighbors(i, width, cells.length, enqueue);
    cells[i] = substitutes[color];
  }
  // Partial reductions can split a region or leave a few stray stitches.
  removeIslands(cells, width, minSize, queue);
  return true;
}

function matchPattern(
  imageData: ImageData,
  numColors: number,
  options: ProcessOptions = {},
  onProgress?: (percent: number) => void
) {
  const { width, height } = imageData;
  const fabric = options.canvasColor ?? CANVAS_COLOR;
  const data = new Uint8ClampedArray(imageData.data);
  const queue = new Uint32Array(width * height);
  const cells = markForeground(
    data,
    width,
    fabric,
    options.ignoreCanvas !== false,
    queue
  );
  // Reserve the first and last 10% for preparing and finishing the grid.
  onProgress?.(10);
  const selected = matchThreads(
    data,
    cells,
    numColors,
    options.standardOnly,
    onProgress && ((fraction) => onProgress(10 + Math.floor(80 * fraction)))
  );
  onProgress?.(90);
  return { width, height, data, queue, cells, palette: [fabric, ...selected] };
}

type FinishOptions = Pick<ProcessOptions, "minIslandSize" | "colorFrequencies">;

function cleanPattern(
  cells: Uint8Array<ArrayBuffer>,
  {
    width,
    queue,
    palette,
  }: Pick<ReturnType<typeof matchPattern>, "width" | "queue" | "palette">,
  minSize: number
) {
  removeIslands(cells, width, minSize, queue);
  return { minSize, cells, initial: countCells(cells, palette) };
}

function finishPattern(
  {
    width,
    height,
    data,
    queue,
    cells,
    palette,
  }: ReturnType<typeof matchPattern>,
  initial: PaletteColor[],
  options: FinishOptions,
  onProgress?: (percent: number) => void
): ProcessResult {
  const fabric = palette[0];
  const minSize = options.minIslandSize ?? 4;
  onProgress?.(95);
  const availableThreads = initial
    .filter((c) => c.dmc !== fabric)
    .map(({ dmc, count }) => ({ dmc, count }))
    .sort((a, b) => b.count - a.count);
  const reduced =
    options.colorFrequencies &&
    reduceThreads(
      cells,
      width,
      palette,
      availableThreads,
      options.colorFrequencies,
      minSize,
      queue
    );
  const colors = reduced ? countCells(cells, palette) : initial;
  colors.sort((a, b) =>
    a.dmc === fabric ? -1 : b.dmc === fabric ? 1 : b.count - a.count
  );
  const indices = palette.map((dmc) => colors.findIndex((c) => c.dmc === dmc));
  // Pack through a byte view so each word copies RGBA in native byte order.
  const packed = new Uint32Array(palette.length);
  const rgba = new Uint8ClampedArray(packed.buffer);
  palette.forEach(({ r, g, b }, i) => rgba.set([r, g, b, 255], i * 4));
  const pixels = new Uint32Array(data.buffer, data.byteOffset, cells.length);
  for (let i = 0; i < cells.length; i++) {
    const index = cells[i];
    pixels[i] = packed[index];
    cells[i] = indices[index];
  }
  const result = {
    colors,
    availableThreads,
    pixelIndices: cells,
    imageData: new ImageData(data, width, height),
    width,
    height,
  };
  onProgress?.(100);
  return result;
}

// A one-shot caller can consume the matcher's buffers directly.
export function processImage(
  imageData: ImageData,
  numColors: number,
  options: ProcessOptions = {},
  onProgress?: (percent: number) => void
): ProcessResult {
  const matched = matchPattern(imageData, numColors, options, onProgress);
  const { initial } = cleanPattern(
    matched.cells,
    matched,
    options.minIslandSize ?? 4
  );
  return finishPattern(matched, initial, options, onProgress);
}

// The worker can reuse DMC assignments across detail and frequency edits.
// Retain just the latest cleaned grid. Frequency edits always start with a
// private copy, so transfers and in-place substitutions leave both grids intact.
export function preparePattern(
  imageData: ImageData,
  numColors: number,
  options: ProcessOptions = {},
  onProgress?: (percent: number) => void
) {
  const { data, cells, ...grid } = matchPattern(
    imageData,
    numColors,
    options,
    onProgress
  );
  let bitmap: Uint8ClampedArray<ArrayBuffer> | undefined = data;
  let cleaned: ReturnType<typeof cleanPattern> | undefined;
  return {
    finish(options: FinishOptions = {}, report?: (percent: number) => void) {
      const minSize = options.minIslandSize ?? 4;
      if (cleaned?.minSize !== minSize) {
        cleaned = cleanPattern(
          minSize <= 1 ? cells : cells.slice(),
          grid,
          minSize
        );
      }
      const pixels = bitmap ?? new Uint8ClampedArray(cells.length * 4);
      bitmap = undefined;
      return finishPattern(
        { ...grid, data: pixels, cells: cleaned.cells.slice() },
        cleaned.initial.map((color) => ({ ...color })),
        options,
        report
      );
    },
  };
}
