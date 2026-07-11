import { findNearestDmc, type DmcColor } from "./dmc-colors";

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

export interface ProcessResult {
  colors: PaletteColor[];
  imageData: ImageData;
  width: number;
  height: number;
}

export function processImage(
  imageData: ImageData,
  numColors: number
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

  const cleaned = removeIslands(mapped, width, height, 4);

  const dmcSet = new Map<string, { dmc: DmcColor; count: number }>();
  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    const dmc = findNearestDmc(
      cleaned[idx],
      cleaned[idx + 1],
      cleaned[idx + 2]
    );
    const entry = dmcSet.get(dmc.number);
    if (entry) {
      entry.count++;
    } else {
      dmcSet.set(dmc.number, { dmc, count: 1 });
    }
  }

  const finalData = new Uint8ClampedArray(cleaned.length);
  const sortedDmc = Array.from(dmcSet.values()).sort(
    (a, b) => b.count - a.count
  );

  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    const dmc = findNearestDmc(
      cleaned[idx],
      cleaned[idx + 1],
      cleaned[idx + 2]
    );
    finalData[idx] = dmc.r;
    finalData[idx + 1] = dmc.g;
    finalData[idx + 2] = dmc.b;
    finalData[idx + 3] = 255;
  }

  return {
    colors: sortedDmc,
    imageData: new ImageData(finalData, width, height),
    width,
    height,
  };
}
