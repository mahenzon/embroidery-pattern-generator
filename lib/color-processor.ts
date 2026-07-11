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

function boxAverage(
  pixels: { r: number; g: number; b: number }[],
  box: PixelBox
): { r: number; g: number; b: number } {
  const inBox = pixels.filter(
    (p) =>
      p.r >= box.rMin &&
      p.r <= box.rMax &&
      p.g >= box.gMin &&
      p.g <= box.gMax &&
      p.b >= box.bMin &&
      p.b <= box.bMax
  );
  if (inBox.length === 0) return { r: 0, g: 0, b: 0 };
  const sum = inBox.reduce(
    (acc, p) => ({ r: acc.r + p.r, g: acc.g + p.g, b: acc.b + p.b }),
    { r: 0, g: 0, b: 0 }
  );
  return {
    r: Math.round(sum.r / inBox.length),
    g: Math.round(sum.g / inBox.length),
    b: Math.round(sum.b / inBox.length),
  };
}

function dmcDistance(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114;
}

function removeIslands(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  minSize: number
): Uint8ClampedArray {
  const result = new Uint8ClampedArray(pixels);
  const visited = new Uint8Array(width * height);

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
  rgbToDmc: Map<string, DmcColor>
): void {
  const totalPixels = width * height;

  const dmcAt = new Array<string>(totalPixels);
  const dmcColorAt = new Array<DmcColor | null>(totalPixels);
  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    const key = `${data[idx]},${data[idx + 1]},${data[idx + 2]}`;
    const dmc =
      rgbToDmc.get(key) ??
      findNearestDmc(data[idx], data[idx + 1], data[idx + 2]);
    dmcAt[i] = dmc.number;
    dmcColorAt[i] = dmc;
  }

  const activeCounts = new Map<string, number>();
  for (let i = 0; i < totalPixels; i++) {
    const num = dmcAt[i];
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

  const pixels: { r: number; g: number; b: number }[] = [];
  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    pixels.push({ r: data[idx], g: data[idx + 1], b: data[idx + 2] });
  }

  const boxes = medianCutBoxes(pixels, numColors);

  const centerToDmc = new Map<string, DmcColor>();
  const seenDmcNumbers = new Set<string>();

  for (const box of boxes) {
    const avg = boxAverage(pixels, box);
    const dmc = findNearestDmc(avg.r, avg.g, avg.b);
    if (seenDmcNumbers.has(dmc.number)) continue;
    seenDmcNumbers.add(dmc.number);
    centerToDmc.set(`${avg.r},${avg.g},${avg.b}`, dmc);
  }

  const selectedDmc = Array.from(centerToDmc.values());

  if (selectedDmc.length === 0) {
    const dmc = findNearestDmc(128, 128, 128);
    selectedDmc.push(dmc);
    centerToDmc.set("128,128,128", dmc);
  }

  const mapped = new Uint8ClampedArray(data.length);
  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    const r = data[idx],
      g = data[idx + 1],
      b = data[idx + 2];

    let bestDmc = selectedDmc[0];
    let bestDist = Infinity;
    for (const dmc of selectedDmc) {
      const dist = dmcDistance(r, g, b, dmc.r, dmc.g, dmc.b);
      if (dist < bestDist) {
        bestDist = dist;
        bestDmc = dmc;
      }
    }

    mapped[idx] = bestDmc.r;
    mapped[idx + 1] = bestDmc.g;
    mapped[idx + 2] = bestDmc.b;
    mapped[idx + 3] = 255;
  }

  const minIslandSize = options?.minIslandSize ?? 4;
  const cleaned = removeIslands(mapped, width, height, minIslandSize);

  let pixelData = cleaned;

  const initialDmcSet = new Map<string, { dmc: DmcColor; count: number }>();
  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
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
      buildRgbToDmc()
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
      const dmc =
        dmcByRgb.get(key) ??
        findNearestDmc(
          ...(key.split(",").map(Number) as [number, number, number])
        );
      return { dmc, count };
    })
    .sort((a, b) => b.count - a.count);

  return {
    colors: sortedDmc,
    imageData: new ImageData(new Uint8ClampedArray(pixelData), width, height),
    width,
    height,
  };
}
