import { DMC_COLORS, type DmcColor } from "./dmc-colors";

interface ColorSample {
  r: number;
  g: number;
  b: number;
  count: number;
  lab: LabColor;
  selectionWeight: number;
}

interface LabColor {
  l: number;
  a: number;
  b: number;
}

const CANVAS_COLOR: DmcColor = {
  number: "canvas",
  name: "Канва",
  r: 252,
  g: 251,
  b: 248,
};

const PRECOMPUTED_DMC_LAB: LabColor[] = DMC_COLORS.map((dmc) =>
  rgbToLab(dmc.r, dmc.g, dmc.b)
);

function rgbToLab(r: number, g: number, b: number): LabColor {
  let rl = r / 255;
  let gl = g / 255;
  let bl = b / 255;

  rl = rl <= 0.04045 ? rl / 12.92 : Math.pow((rl + 0.055) / 1.055, 2.4);
  gl = gl <= 0.04045 ? gl / 12.92 : Math.pow((gl + 0.055) / 1.055, 2.4);
  bl = bl <= 0.04045 ? bl / 12.92 : Math.pow((bl + 0.055) / 1.055, 2.4);

  const x = rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375;
  const y = rl * 0.2126729 + gl * 0.7151522 + bl * 0.072175;
  const z = rl * 0.0193339 + gl * 0.119192 + bl * 0.9503041;

  const xn = 0.95047;
  const yn = 1;
  const zn = 1.08883;

  const fx =
    x / xn > 0.008856 ? Math.cbrt(x / xn) : 7.787 * (x / xn) + 16 / 116;
  const fy =
    y / yn > 0.008856 ? Math.cbrt(y / yn) : 7.787 * (y / yn) + 16 / 116;
  const fz =
    z / zn > 0.008856 ? Math.cbrt(z / zn) : 7.787 * (z / zn) + 16 / 116;

  return {
    l: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

function deltaE76Sq(lab1: LabColor, lab2: LabColor): number {
  const dl = lab1.l - lab2.l;
  const da = lab1.a - lab2.a;
  const db = lab1.b - lab2.b;
  return dl * dl + da * da + db * db;
}

function findNearestDmcLab(r: number, g: number, b: number): DmcColor {
  const plab = rgbToLab(r, g, b);
  let best = DMC_COLORS[0];
  let bestDist = Infinity;
  for (let i = 0; i < DMC_COLORS.length; i++) {
    const dist = deltaE76Sq(plab, PRECOMPUTED_DMC_LAB[i]);
    if (dist < bestDist) {
      bestDist = dist;
      best = DMC_COLORS[i];
    }
  }
  return best;
}

function buildColorSamples(
  data: Uint8ClampedArray,
  cells: Uint8Array
): ColorSample[] {
  // Keep exact shades in simple artwork. Bound the histogram for photographs.
  const exact = new Set<number>();
  for (let i = 0; i < cells.length && exact.size <= 512; i++) {
    if (cells[i])
      exact.add((data[i * 4] << 16) | (data[i * 4 + 1] << 8) | data[i * 4 + 2]);
  }
  const mask = exact.size > 512 ? 0xf0f0f0 : 0xffffff;
  const histogram = new Map<
    number,
    { rTotal: number; gTotal: number; bTotal: number; count: number }
  >();
  for (let i = 0; i < cells.length; i++) {
    if (!cells[i]) continue;
    const r = data[i * 4],
      g = data[i * 4 + 1],
      b = data[i * 4 + 2];
    const key = ((r << 16) | (g << 8) | b) & mask;
    const entry = histogram.get(key);
    if (entry) {
      entry.rTotal += r;
      entry.gTotal += g;
      entry.bTotal += b;
      entry.count++;
    } else histogram.set(key, { rTotal: r, gTotal: g, bTotal: b, count: 1 });
  }
  return Array.from(histogram.values()).map((entry) => {
    const r = Math.round(entry.rTotal / entry.count);
    const g = Math.round(entry.gTotal / entry.count);
    const b = Math.round(entry.bTotal / entry.count);
    return {
      r,
      g,
      b,
      count: entry.count,
      lab: rgbToLab(r, g, b),
      selectionWeight: Math.pow(entry.count, 0.85),
    };
  });
}

function selectDmcPalette(
  samples: ColorSample[],
  maxColors: number
): DmcColor[] {
  const candidatesByNumber = new Map<string, DmcColor>();
  for (const sample of samples) {
    const candidate = findNearestDmcLab(sample.r, sample.g, sample.b);
    candidatesByNumber.set(candidate.number, candidate);
  }

  const candidates = Array.from(candidatesByNumber.values());
  if (candidates.length <= maxColors) return candidates;

  const selected: DmcColor[] = [];
  const selectedNumbers = new Set<string>();
  const bestDistances = new Float64Array(samples.length);
  bestDistances.fill(Infinity);

  while (selected.length < maxColors) {
    let bestCandidate: DmcColor | null = null;
    let bestCandidateLab: LabColor | null = null;
    let bestScore = selected.length === 0 ? Infinity : -Infinity;

    for (const candidate of candidates) {
      if (selectedNumbers.has(candidate.number)) continue;
      const candidateLab = rgbToLab(candidate.r, candidate.g, candidate.b);
      let score = 0;

      for (let i = 0; i < samples.length; i++) {
        const distance = deltaE76Sq(samples[i].lab, candidateLab);
        // A softened frequency weight still favors common colors but prevents small,
        // high-contrast accents (eyes, flower centers, city lights) from being
        // completely displaced by a large background region.
        if (selected.length === 0) {
          score += distance * samples[i].selectionWeight;
        } else if (distance < bestDistances[i]) {
          score += (bestDistances[i] - distance) * samples[i].selectionWeight;
        }
      }

      const isBetter =
        selected.length === 0 ? score < bestScore : score > bestScore;
      if (isBetter) {
        bestScore = score;
        bestCandidate = candidate;
        bestCandidateLab = candidateLab;
      }
    }

    if (!bestCandidate || !bestCandidateLab) break;

    selected.push(bestCandidate);
    selectedNumbers.add(bestCandidate.number);
    for (let i = 0; i < samples.length; i++) {
      const distance = deltaE76Sq(samples[i].lab, bestCandidateLab);
      if (distance < bestDistances[i]) bestDistances[i] = distance;
    }
  }

  return selected;
}

export interface PaletteColor {
  dmc: DmcColor;
  count: number;
}

export interface ProcessOptions {
  minIslandSize?: number;
  colorFrequencies?: Record<string, number>;
  canvasColor?: DmcColor;
  ignoreCanvas?: boolean;
}

export interface ProcessResult {
  colors: PaletteColor[];
  pixelIndices: Uint8Array;
  availableThreads: PaletteColor[];
  imageData: ImageData;
  width: number;
  height: number;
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
  let tail = 0;
  for (let i = 0; i < cells.length; i++) {
    const p = i * 4;
    const alpha = data[p + 3] / 255;
    if (alpha === 0) {
      if (ignore) queue[tail++] = i;
      continue;
    }
    if (alpha < 1) {
      data[p] = data[p] * alpha + fabric.r * (1 - alpha);
      data[p + 1] = data[p + 1] * alpha + fabric.g * (1 - alpha);
      data[p + 2] = data[p + 2] * alpha + fabric.b * (1 - alpha);
    }
    cells[i] = 1;
    if (!ignore) continue;
    const color = rgbToLab(data[p], data[p + 1], data[p + 2]);
    // Only remove light areas connected to an edge or transparency.
    if (
      deltaE76Sq(color, lab) < 225 ||
      (color.l > 90 && color.a ** 2 + color.b ** 2 < 400)
    ) {
      if (
        i < width ||
        i >= cells.length - width ||
        i % width === 0 ||
        (i + 1) % width === 0
      ) {
        cells[i] = 0;
        queue[tail++] = i;
      } else cells[i] = 2;
    }
  }
  const enqueue = (n: number) => {
    if (cells[n] === 2) {
      cells[n] = 0;
      queue[tail++] = n;
    }
  };
  for (let head = 0; head < tail; head++)
    neighbors(queue[head], width, cells.length, enqueue);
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
  for (let i = 0; i < cells.length; i++) {
    if (!cells[i] || visited[i]) continue;
    const color = cells[i];
    let tail = 1;
    queue[0] = i;
    visited[i] = 1;
    let replacement = color;
    let most = 0;
    let stable = false;
    boundary.fill(0);
    const visit = (n: number) => {
      const other = cells[n];
      if (other === color) {
        if (!visited[n]) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      } else if (tail < minSize) {
        const touchesStable = other === 0 || !!visited[n];
        const count = ++boundary[other];
        if (stable && !touchesStable) return;
        if (touchesStable === stable && count <= most) return;
        stable = touchesStable;
        most = boundary[other];
        replacement = other;
      }
    };
    for (let head = 0; head < tail; head++)
      neighbors(queue[head], width, cells.length, visit);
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
  for (const index of cells) counts[index]++;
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
  queue: Uint32Array
) {
  const remaining = new Int32Array(palette.length);
  const substitutes = new Uint8Array(palette.length);
  const active = threads.filter((t) => frequencies[t.dmc.number] !== 0);
  for (const { dmc, count } of threads) {
    const freq = frequencies[dmc.number] ?? 100;
    if (freq === 100) continue;
    const index = palette.indexOf(dmc);
    remaining[index] = Math.round((count * (100 - freq)) / 100);
    const lab = rgbToLab(dmc.r, dmc.g, dmc.b);
    let best = Infinity;
    for (const { dmc: other } of active) {
      if (other === dmc) continue;
      const distance = deltaE76Sq(lab, rgbToLab(other.r, other.g, other.b));
      if (distance < best) {
        best = distance;
        substitutes[index] = palette.indexOf(other);
      }
    }
  }
  if (!remaining.some(Boolean)) return;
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
}

export function processImage(
  imageData: ImageData,
  numColors: number,
  options: ProcessOptions = {}
): ProcessResult {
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
  const selected = selectDmcPalette(buildColorSamples(data, cells), numColors);
  const palette = [fabric, ...selected];
  const labs = selected.map((c) => rgbToLab(c.r, c.g, c.b));
  let lastRgb = -1,
    lastIndex = 0;
  for (let i = 0; i < cells.length; i++) {
    if (!cells[i]) continue;
    const p = i * 4;
    const rgb = (data[p] << 16) | (data[p + 1] << 8) | data[p + 2];
    if (rgb !== lastRgb) {
      const lab = rgbToLab(data[p], data[p + 1], data[p + 2]);
      let best = Infinity;
      for (let j = 0; j < labs.length; j++) {
        const d = deltaE76Sq(lab, labs[j]);
        if (d < best) {
          best = d;
          lastIndex = j + 1;
        }
      }
      lastRgb = rgb;
    }
    cells[i] = lastIndex;
  }
  removeIslands(cells, width, options.minIslandSize ?? 4, queue);
  const availableThreads = countCells(cells, palette)
    .filter((c) => c.dmc !== fabric)
    .sort((a, b) => b.count - a.count);
  if (options.colorFrequencies)
    reduceThreads(
      cells,
      width,
      palette,
      availableThreads,
      options.colorFrequencies,
      queue
    );
  const colors = countCells(cells, palette).sort((a, b) =>
    a.dmc === fabric ? -1 : b.dmc === fabric ? 1 : b.count - a.count
  );
  const indices = palette.map((dmc) => colors.findIndex((c) => c.dmc === dmc));
  for (let i = 0; i < cells.length; i++) {
    const c = palette[cells[i]];
    cells[i] = indices[cells[i]];
    data[i * 4] = c.r;
    data[i * 4 + 1] = c.g;
    data[i * 4 + 2] = c.b;
    data[i * 4 + 3] = 255;
  }
  return {
    colors,
    availableThreads,
    pixelIndices: cells,
    imageData: new ImageData(data, width, height),
    width,
    height,
  };
}
