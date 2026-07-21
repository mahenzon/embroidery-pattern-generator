import { DMC_COLORS, findNearestDmc, type DmcColor } from "./dmc-colors";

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

function findNearestDmcLab(
  r: number,
  g: number,
  b: number,
  excludeSet?: Set<string>
): DmcColor {
  const plab = rgbToLab(r, g, b);
  let best = DMC_COLORS[0];
  let bestDist = Infinity;
  for (let i = 0; i < DMC_COLORS.length; i++) {
    if (excludeSet?.has(DMC_COLORS[i].number)) continue;
    const dist = deltaE76Sq(plab, PRECOMPUTED_DMC_LAB[i]);
    if (dist < bestDist) {
      bestDist = dist;
      best = DMC_COLORS[i];
    }
  }
  return best;
}

function buildColorSamples(
  pixels: { r: number; g: number; b: number }[]
): ColorSample[] {
  const histogram = new Map<
    number,
    { rTotal: number; gTotal: number; bTotal: number; count: number }
  >();

  for (const pixel of pixels) {
    // Four bits per channel keep palette selection bounded to 4096 samples,
    // even for very large patterns, while preserving hue distinctions.
    const key = ((pixel.r >> 4) << 8) | ((pixel.g >> 4) << 4) | (pixel.b >> 4);
    const existing = histogram.get(key);
    if (existing) {
      existing.rTotal += pixel.r;
      existing.gTotal += pixel.g;
      existing.bTotal += pixel.b;
      existing.count++;
    } else {
      histogram.set(key, {
        rTotal: pixel.r,
        gTotal: pixel.g,
        bTotal: pixel.b,
        count: 1,
      });
    }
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
  pixels: { r: number; g: number; b: number }[],
  maxColors: number
): DmcColor[] {
  const samples = buildColorSamples(pixels);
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

function removeIslands(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  minSize: number,
  canvasColor: DmcColor
): Uint8ClampedArray {
  const result = new Uint8ClampedArray(pixels);
  const visited = new Uint8Array(width * height);
  const canvasKey = `${canvasColor.r},${canvasColor.g},${canvasColor.b}`;

  const pi = (x: number, y: number) => y * width + x;
  const px = (x: number, y: number) => (y * width + x) * 4;

  const colorKey = (x: number, y: number) => {
    const i = px(x, y);
    return `${pixels[i]},${pixels[i + 1]},${pixels[i + 2]}`;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (visited[pi(x, y)]) continue;

      const targetKey = colorKey(x, y);

      if (targetKey === canvasKey) continue;

      const stack: [number, number][] = [[x, y]];
      const cluster: [number, number][] = [];
      visited[pi(x, y)] = 1;

      while (stack.length > 0) {
        const [cx, cy] = stack.pop()!;
        cluster.push([cx, cy]);

        for (const [nx, ny] of [
          [cx - 1, cy],
          [cx + 1, cy],
          [cx, cy - 1],
          [cx, cy + 1],
        ] as const) {
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          if (visited[pi(nx, ny)]) continue;
          if (colorKey(nx, ny) !== targetKey) continue;
          visited[pi(nx, ny)] = 1;
          stack.push([nx, ny]);
        }
      }

      if (cluster.length >= minSize) continue;

      const neighborCounts = new Map<string, number>();
      for (const [cx, cy] of cluster) {
        for (const [nx, ny] of [
          [cx - 1, cy],
          [cx + 1, cy],
          [cx, cy - 1],
          [cx, cy + 1],
        ] as const) {
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          const nk = colorKey(nx, ny);
          if (nk === targetKey) continue;
          neighborCounts.set(nk, (neighborCounts.get(nk) ?? 0) + 1);
        }
      }

      let bestKey = targetKey;
      let bestCount = 0;
      for (const [nk, count] of neighborCounts) {
        if (count > bestCount) {
          bestCount = count;
          bestKey = nk;
        }
      }

      const [r, g, b] = bestKey.split(",").map(Number);
      for (const [cx, cy] of cluster) {
        const i = px(cx, cy);
        result[i] = r;
        result[i + 1] = g;
        result[i + 2] = b;
      }
    }
  }

  return result;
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
  imageData: ImageData;
  width: number;
  height: number;
}

function buildRgbToDmc(): Map<string, DmcColor> {
  const map = new Map<string, DmcColor>();
  for (const dmc of DMC_COLORS) {
    const key = `${dmc.r},${dmc.g},${dmc.b}`;
    if (!map.has(key)) {
      map.set(key, dmc);
    }
  }
  return map;
}

function applyColorFrequencies(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  colorFrequencies: Record<string, number>,
  rgbToDmc: Map<string, DmcColor>,
  canvasColor: DmcColor
): void {
  const totalPixels = width * height;
  const canvasKey = `${canvasColor.r},${canvasColor.g},${canvasColor.b}`;

  const dmcAt = new Array<string>(totalPixels);
  const dmcColorAt = new Array<DmcColor | null>(totalPixels);
  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    const key = `${data[idx]},${data[idx + 1]},${data[idx + 2]}`;
    const dmc =
      key === canvasKey
        ? canvasColor
        : (rgbToDmc.get(key) ??
          findNearestDmc(data[idx], data[idx + 1], data[idx + 2]));
    dmcAt[i] = dmc.number;
    dmcColorAt[i] = dmc;
  }

  const activeCounts = new Map<string, number>();
  for (let i = 0; i < totalPixels; i++) {
    const num = dmcAt[i];
    if (num === "canvas") continue;
    const freq = colorFrequencies[num];
    if (freq === undefined || freq > 0) {
      activeCounts.set(num, (activeCounts.get(num) ?? 0) + 1);
    }
  }

  if (activeCounts.size === 0) return;

  let mostCommonActive = "";
  let mostCommonCount = 0;
  for (const [num, count] of activeCounts) {
    if (count > mostCommonCount) {
      mostCommonCount = count;
      mostCommonActive = num;
    }
  }

  const dmcByNumber = new Map<string, DmcColor>();
  for (const dc of dmcColorAt) {
    if (dc && !dmcByNumber.has(dc.number)) {
      dmcByNumber.set(dc.number, dc);
    }
  }

  const toReplace: number[] = [];
  for (let i = 0; i < totalPixels; i++) {
    const dmcNum = dmcAt[i];
    if (dmcNum === "canvas") continue;
    const freq = colorFrequencies[dmcNum];

    if (freq === undefined) continue;
    if (freq >= 100) continue;
    if (freq <= 0) {
      toReplace.push(i);
      continue;
    }

    const x = i % width;
    const y = Math.floor(i / width);
    const hash = Math.abs(x * 73856093 + y * 19349663) % 100;
    if (hash >= freq) {
      toReplace.push(i);
    }
  }

  if (toReplace.length === 0) return;

  for (const pi of toReplace) {
    const x = pi % width;
    const y = Math.floor(pi / width);

    let replacementNum: string | null = null;
    for (const [nx, ny] of [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1],
    ] as const) {
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const npi = ny * width + nx;
      const nNum = dmcAt[npi];
      if (nNum === "canvas") continue;
      if (
        (colorFrequencies[nNum] === undefined || colorFrequencies[nNum] > 0) &&
        nNum !== dmcAt[pi]
      ) {
        replacementNum = nNum;
        break;
      }
    }

    const useNum = replacementNum ?? mostCommonActive;
    const useDmc = dmcByNumber.get(useNum);
    if (useDmc) {
      const idx = pi * 4;
      data[idx] = useDmc.r;
      data[idx + 1] = useDmc.g;
      data[idx + 2] = useDmc.b;
    }
  }
}

export function processImage(
  imageData: ImageData,
  numColors: number,
  options?: ProcessOptions
): ProcessResult {
  const { data, width, height } = imageData;
  const totalPixels = width * height;

  const canvasColor = options?.canvasColor ?? CANVAS_COLOR;
  const canvasLab = rgbToLab(canvasColor.r, canvasColor.g, canvasColor.b);
  const canvasRgbKey = `${canvasColor.r},${canvasColor.g},${canvasColor.b}`;
  const exactCanvasDeltaEThreshold = 64;
  const connectedCanvasDeltaEThreshold = 225;
  const canvasLightnessThreshold = 94;
  const canvasChromaThresholdSq = 100;
  const connectedCanvasLightnessThreshold = 82;
  const connectedCanvasChromaThresholdSq = 900;

  const labCache = new Map<string, LabColor>();
  function getRgbLab(r: number, g: number, b: number): LabColor {
    const key = `${r},${g},${b}`;
    if (!labCache.has(key)) {
      labCache.set(key, rgbToLab(r, g, b));
    }
    return labCache.get(key)!;
  }

  const pixels: { r: number; g: number; b: number }[] = [];
  const isCanvas = new Uint8Array(totalPixels);
  const canvasCandidates = new Uint8Array(totalPixels);

  const shouldIgnoreCanvas = options?.ignoreCanvas !== false;

  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    const r = data[idx],
      g = data[idx + 1],
      b = data[idx + 2];
    pixels.push({ r, g, b });
    if (shouldIgnoreCanvas) {
      const plab = getRgbLab(r, g, b);
      const distanceToCanvas = deltaE76Sq(plab, canvasLab);
      const isExactCanvas =
        distanceToCanvas < exactCanvasDeltaEThreshold ||
        (plab.l > canvasLightnessThreshold &&
          plab.a * plab.a + plab.b * plab.b < canvasChromaThresholdSq);
      const isConnectedCanvasCandidate =
        distanceToCanvas < connectedCanvasDeltaEThreshold ||
        (plab.l > connectedCanvasLightnessThreshold &&
          plab.a * plab.a + plab.b * plab.b < connectedCanvasChromaThresholdSq);

      if (isExactCanvas) isCanvas[i] = 1;
      canvasCandidates[i] = isConnectedCanvasCandidate ? 1 : 0;
    }
  }

  if (shouldIgnoreCanvas) {
    const visited = new Uint8Array(totalPixels);
    const queue = new Int32Array(totalPixels);
    let head = 0;
    let tail = 0;

    const enqueue = (index: number) => {
      if (visited[index] || !canvasCandidates[index]) return;
      visited[index] = 1;
      isCanvas[index] = 1;
      queue[tail++] = index;
    };

    for (let x = 0; x < width; x++) {
      enqueue(x);
      enqueue((height - 1) * width + x);
    }
    for (let y = 1; y < height - 1; y++) {
      enqueue(y * width);
      enqueue(y * width + width - 1);
    }

    while (head < tail) {
      const index = queue[head++];
      const x = index % width;
      const y = Math.floor(index / width);

      if (x > 0) enqueue(index - 1);
      if (x + 1 < width) enqueue(index + 1);
      if (y > 0) enqueue(index - width);
      if (y + 1 < height) enqueue(index + width);
    }
  }

  const foregroundPixels = shouldIgnoreCanvas
    ? pixels.filter((_, i) => !isCanvas[i])
    : pixels;

  const mapped = new Uint8ClampedArray(data.length);

  if (foregroundPixels.length === 0) {
    for (let i = 0; i < totalPixels; i++) {
      const idx = i * 4;
      mapped[idx] = canvasColor.r;
      mapped[idx + 1] = canvasColor.g;
      mapped[idx + 2] = canvasColor.b;
      mapped[idx + 3] = 255;
    }
    return {
      colors: [{ dmc: canvasColor, count: totalPixels }],
      imageData: new ImageData(mapped, width, height),
      width,
      height,
    };
  }

  const actualNumColors = Math.min(numColors, foregroundPixels.length);

  const selectedDmc = selectDmcPalette(foregroundPixels, actualNumColors);

  if (selectedDmc.length === 0) {
    const dmc = findNearestDmc(128, 128, 128);
    selectedDmc.push(dmc);
  }

  const selectedDmcLab = selectedDmc.map((dmc) =>
    getRgbLab(dmc.r, dmc.g, dmc.b)
  );

  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    const r = data[idx],
      g = data[idx + 1],
      b = data[idx + 2];

    if (shouldIgnoreCanvas && isCanvas[i]) {
      mapped[idx] = canvasColor.r;
      mapped[idx + 1] = canvasColor.g;
      mapped[idx + 2] = canvasColor.b;
      mapped[idx + 3] = 255;
      continue;
    }

    const plab = getRgbLab(r, g, b);

    let bestDmc = selectedDmc[0];
    let bestDist = Infinity;

    for (let j = 0; j < selectedDmc.length; j++) {
      const dist = deltaE76Sq(plab, selectedDmcLab[j]);
      if (dist < bestDist) {
        bestDist = dist;
        bestDmc = selectedDmc[j];
      }
    }

    mapped[idx] = bestDmc.r;
    mapped[idx + 1] = bestDmc.g;
    mapped[idx + 2] = bestDmc.b;
    mapped[idx + 3] = 255;
  }

  const minIslandSize = options?.minIslandSize ?? 4;
  const cleaned = removeIslands(
    mapped,
    width,
    height,
    minIslandSize,
    canvasColor
  );

  let pixelData = cleaned;

  const initialDmcSet = new Map<string, { dmc: DmcColor; count: number }>();
  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    const key = `${pixelData[idx]},${pixelData[idx + 1]},${pixelData[idx + 2]}`;
    if (key === canvasRgbKey) {
      const entry = initialDmcSet.get("canvas");
      if (entry) {
        entry.count++;
      } else {
        initialDmcSet.set("canvas", { dmc: canvasColor, count: 1 });
      }
      continue;
    }
    const dmc = findNearestDmc(
      pixelData[idx],
      pixelData[idx + 1],
      pixelData[idx + 2]
    );
    const entry = initialDmcSet.get(dmc.number);
    if (entry) {
      entry.count++;
    } else {
      initialDmcSet.set(dmc.number, { dmc, count: 1 });
    }
  }

  const colorFrequencies = options?.colorFrequencies ?? {};
  const hasFrequencies =
    Object.keys(colorFrequencies).length > 0 &&
    Object.values(colorFrequencies).some((v) => v < 100);

  if (hasFrequencies) {
    const freqData = new Uint8ClampedArray(pixelData);
    applyColorFrequencies(
      freqData,
      width,
      height,
      colorFrequencies,
      buildRgbToDmc(),
      canvasColor
    );
    pixelData = freqData;
  }

  const dmcByRgb = new Map<string, DmcColor>();
  for (const dmc of DMC_COLORS) {
    const key = `${dmc.r},${dmc.g},${dmc.b}`;
    if (!dmcByRgb.has(key)) {
      dmcByRgb.set(key, dmc);
    }
  }

  const colorCounts = new Map<string, number>();
  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    const key = `${pixelData[idx]},${pixelData[idx + 1]},${pixelData[idx + 2]}`;
    colorCounts.set(key, (colorCounts.get(key) ?? 0) + 1);
  }

  const sortedDmc = Array.from(colorCounts.entries())
    .map(([key, count]) => {
      if (shouldIgnoreCanvas && key === canvasRgbKey) {
        return { dmc: canvasColor, count };
      }
      const dmc =
        dmcByRgb.get(key) ??
        findNearestDmc(
          ...(key.split(",").map(Number) as [number, number, number])
        );
      return { dmc, count };
    })
    .sort((a, b) => {
      if (shouldIgnoreCanvas && a.dmc.number === "canvas") return -1;
      if (shouldIgnoreCanvas && b.dmc.number === "canvas") return 1;
      return b.count - a.count;
    });

  return {
    colors: sortedDmc,
    imageData: new ImageData(new Uint8ClampedArray(pixelData), width, height),
    width,
    height,
  };
}
