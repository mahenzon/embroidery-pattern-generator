import { DMC_COLORS, findNearestDmc, type DmcColor } from "./dmc-colors";

interface PixelBox {
  rMin: number;
  rMax: number;
  gMin: number;
  gMax: number;
  bMin: number;
  bMax: number;
  count: number;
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

function getColorRange(box: PixelBox): number {
  return Math.max(
    box.rMax - box.rMin,
    box.gMax - box.gMin,
    box.bMax - box.bMin
  );
}

function dominantChannel(box: PixelBox): "r" | "g" | "b" {
  const dr = box.rMax - box.rMin;
  const dg = box.gMax - box.gMin;
  const db = box.bMax - box.bMin;
  if (dr >= dg && dr >= db) return "r";
  if (dg >= db) return "g";
  return "b";
}

function medianCutBoxes(
  pixels: { r: number; g: number; b: number }[],
  maxColors: number
): PixelBox[] {
  if (pixels.length === 0) return [];
  if (maxColors <= 1) {
    let rMin = 255,
      rMax = 0,
      gMin = 255,
      gMax = 0,
      bMin = 255,
      bMax = 0;
    for (const p of pixels) {
      if (p.r < rMin) rMin = p.r;
      if (p.r > rMax) rMax = p.r;
      if (p.g < gMin) gMin = p.g;
      if (p.g > gMax) gMax = p.g;
      if (p.b < bMin) bMin = p.b;
      if (p.b > bMax) bMax = p.b;
    }
    return [{ rMin, rMax, gMin, gMax, bMin, bMax, count: pixels.length }];
  }

  let rMin = 255,
    rMax = 0,
    gMin = 255,
    gMax = 0,
    bMin = 255,
    bMax = 0;
  for (const p of pixels) {
    if (p.r < rMin) rMin = p.r;
    if (p.r > rMax) rMax = p.r;
    if (p.g < gMin) gMin = p.g;
    if (p.g > gMax) gMax = p.g;
    if (p.b < bMin) bMin = p.b;
    if (p.b > bMax) bMax = p.b;
  }

  let boxes: PixelBox[] = [
    { rMin, rMax, gMin, gMax, bMin, bMax, count: pixels.length },
  ];

  while (boxes.length < maxColors) {
    boxes.sort((a, b) => getColorRange(b) - getColorRange(a));
    const box = boxes.shift()!;
    const channel = dominantChannel(box);

    const inBox = pixels.filter(
      (p) =>
        p.r >= box.rMin &&
        p.r <= box.rMax &&
        p.g >= box.gMin &&
        p.g <= box.gMax &&
        p.b >= box.bMin &&
        p.b <= box.bMax
    );

    if (inBox.length < 2) {
      boxes.push(box);
      if (boxes.length >= maxColors) break;
      continue;
    }

    inBox.sort((a, b) => {
      const va = channel === "r" ? a.r : channel === "g" ? a.g : a.b;
      const vb = channel === "r" ? b.r : channel === "g" ? b.g : b.b;
      return va - vb;
    });

    const medianIdx = Math.floor(inBox.length / 2);
    const leftPixels = inBox.slice(0, medianIdx);
    const rightPixels = inBox.slice(medianIdx);

    if (leftPixels.length === 0 || rightPixels.length === 0) {
      boxes.push(box);
      if (boxes.length >= maxColors) break;
      continue;
    }

    const makeBox = (ps: typeof inBox): PixelBox => {
      let rMin = 255,
        rMax = 0,
        gMin = 255,
        gMax = 0,
        bMin = 255,
        bMax = 0;
      for (const p of ps) {
        if (p.r < rMin) rMin = p.r;
        if (p.r > rMax) rMax = p.r;
        if (p.g < gMin) gMin = p.g;
        if (p.g > gMax) gMax = p.g;
        if (p.b < bMin) bMin = p.b;
        if (p.b > bMax) bMax = p.b;
      }
      return { rMin, rMax, gMin, gMax, bMin, bMax, count: ps.length };
    };

    boxes.push(makeBox(leftPixels), makeBox(rightPixels));
  }

  return boxes;
}

function boxDominantDmc(
  pixels: { r: number; g: number; b: number }[],
  box: PixelBox,
  excludeSet?: Set<string>
): { dmc: DmcColor; count: number } {
  const inBox = pixels.filter(
    (p) =>
      p.r >= box.rMin &&
      p.r <= box.rMax &&
      p.g >= box.gMin &&
      p.g <= box.gMax &&
      p.b >= box.bMin &&
      p.b <= box.bMax
  );
  if (inBox.length === 0) {
    const fallback = findNearestDmcLab(128, 128, 128, excludeSet);
    return { dmc: fallback, count: 0 };
  }

  const votes = new Map<string, { dmc: DmcColor; count: number }>();
  for (const p of inBox) {
    const dmc = findNearestDmcLab(p.r, p.g, p.b, excludeSet);
    const entry = votes.get(dmc.number);
    if (entry) {
      entry.count++;
    } else {
      votes.set(dmc.number, { dmc, count: 1 });
    }
  }

  let best: { dmc: DmcColor; count: number } | null = null;
  for (const entry of votes.values()) {
    if (!best || entry.count > best.count) {
      best = entry;
    }
  }

  return best ?? { dmc: DMC_COLORS[0], count: 0 };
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
  const canvasDeltaEThreshold = 225;
  const canvasLightnessThreshold = 82;
  const canvasChromaThresholdSq = 900;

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

  const shouldIgnoreCanvas = options?.ignoreCanvas !== false;

  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    const r = data[idx],
      g = data[idx + 1],
      b = data[idx + 2];
    pixels.push({ r, g, b });
    if (shouldIgnoreCanvas) {
      const plab = getRgbLab(r, g, b);
      const isCanvasByDeltaE =
        deltaE76Sq(plab, canvasLab) < canvasDeltaEThreshold;
      const isCanvasByLightness =
        plab.l > canvasLightnessThreshold &&
        plab.a * plab.a + plab.b * plab.b < canvasChromaThresholdSq;
      isCanvas[i] = isCanvasByDeltaE || isCanvasByLightness ? 1 : 0;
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

  let selectedDmc: DmcColor[] = [];
  const usedDmcNumbers = new Set<string>();

  if (actualNumColors === 1) {
    const internalColors = Math.min(8, foregroundPixels.length);
    const internalBoxes = medianCutBoxes(foregroundPixels, internalColors);
    let largestBox = internalBoxes[0];
    for (const box of internalBoxes) {
      if (box.count > largestBox.count) {
        largestBox = box;
      }
    }
    const dominant = boxDominantDmc(foregroundPixels, largestBox);
    selectedDmc.push(dominant.dmc);
    usedDmcNumbers.add(dominant.dmc.number);
  } else {
    const boxes = medianCutBoxes(foregroundPixels, actualNumColors);

    const boxResults: { box: PixelBox; dmc: DmcColor; count: number }[] = [];
    for (const box of boxes) {
      const dominant = boxDominantDmc(foregroundPixels, box);
      boxResults.push({ box, dmc: dominant.dmc, count: dominant.count });
    }

    boxResults.sort((a, b) => b.count - a.count);

    for (const br of boxResults) {
      if (usedDmcNumbers.has(br.dmc.number)) {
        const altDominant = boxDominantDmc(
          foregroundPixels,
          br.box,
          usedDmcNumbers
        );
        br.dmc = altDominant.dmc;
      }
      if (!usedDmcNumbers.has(br.dmc.number)) {
        usedDmcNumbers.add(br.dmc.number);
        selectedDmc.push(br.dmc);
      }
    }
  }

  if (selectedDmc.length === 0) {
    const dmc = findNearestDmc(128, 128, 128);
    selectedDmc.push(dmc);
    usedDmcNumbers.add(dmc.number);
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
    if (
      shouldIgnoreCanvas &&
      plab.l > canvasLightnessThreshold &&
      plab.a * plab.a + plab.b * plab.b < canvasChromaThresholdSq
    ) {
      mapped[idx] = canvasColor.r;
      mapped[idx + 1] = canvasColor.g;
      mapped[idx + 2] = canvasColor.b;
      mapped[idx + 3] = 255;
      if (i < isCanvas.length) isCanvas[i] = 1;
      continue;
    }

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
