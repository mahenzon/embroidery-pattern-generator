import { deltaE2000Sq, rgbToLab, type LabColor } from "./color-distance";
import { DMC_COLORS, STANDARD_DMC_COLORS, type DmcColor } from "./dmc-colors";

function swatch(dmc: DmcColor) {
  const { r, g, b } = dmc;
  return { dmc, lab: rgbToLab(r, g, b), rgb: (r << 16) | (g << 8) | b };
}

const all = DMC_COLORS.map(swatch);
const standard = STANDARD_DMC_COLORS.map(swatch);
type Swatch = ReturnType<typeof swatch>;

function nearest(lab: LabColor, palette: Swatch[]) {
  // Use cheap Lab distance only to choose a promising first comparison.
  let seed = 0,
    estimate = Infinity;
  for (let j = 0; j < palette.length; j++) {
    const color = palette[j].lab;
    const squared =
      (lab.l - color.l) ** 2 + (lab.a - color.a) ** 2 + (lab.b - color.b) ** 2;
    if (squared < estimate) {
      seed = j;
      estimate = squared;
    }
  }
  let index = seed,
    best = deltaE2000Sq(lab, palette[seed].lab);
  for (let j = 0; j < palette.length; j++) {
    if (j === seed) continue;
    const color = palette[j].lab;
    // The lightness term alone bounds ΔE² from below. Since
    // t² / sqrt(20 + t²) <= |t|, this upper bound on SL is safe.
    const maxScale = 1 + 0.015 * Math.abs((lab.l + color.l) / 2 - 50);
    if ((lab.l - color.l) ** 2 > best * maxScale ** 2) continue;
    const d = deltaE2000Sq(lab, color, best);
    if (d < best || (d === best && j < index)) {
      best = d;
      index = j;
    }
  }
  return index;
}

interface ColorSample {
  lab: LabColor;
  weight: number;
}

function buildColorSamples(
  data: Uint8ClampedArray,
  cells: Uint8Array,
  limit: number
) {
  // Keep individual shades for artwork. Bound the selection matrix for
  // photographs to 4096 rows, averaging actual pixels in each occupied bin.
  const exact = new Set<number>();
  // With one thread, only histogram precision affects the result. Stop
  // counting once we know the palette selection needs the photo histogram.
  const distinctLimit = limit === 1 ? 512 : 65536;
  let last = -1;
  for (let i = 0; i < cells.length && exact.size <= distinctLimit; i++) {
    if (!cells[i]) continue;
    const rgb = rgbAt(data, i);
    if (last !== rgb) {
      exact.add(rgb);
      last = rgb;
    }
  }
  // When every fill fits, the palette needs no weights or second grid scan.
  if (exact.size <= limit) {
    const samples = Array.from(exact, (rgb) => ({
      lab: rgbToLab(rgb >> 16, (rgb >> 8) & 255, rgb & 255),
      weight: 1,
    }));
    return { samples, dense: false };
  }
  const mask = exact.size > 512 ? 0xf0f0f0 : 0xffffff;
  const histogram = new Map<
    number,
    { r: number; g: number; b: number; count: number }
  >();
  for (let i = 0; i < cells.length; i++) {
    if (!cells[i]) continue;
    const key = rgbAt(data, i) & mask;
    let entry = histogram.get(key);
    if (!entry) {
      entry = { r: 0, g: 0, b: 0, count: 0 };
      histogram.set(key, entry);
    }
    entry.r += data[4 * i];
    entry.g += data[4 * i + 1];
    entry.b += data[4 * i + 2];
    entry.count++;
  }
  const samples = Array.from(histogram.values(), ({ r, g, b, count }) => ({
    lab: rgbToLab(
      Math.round(r / count),
      Math.round(g / count),
      Math.round(b / count)
    ),
    // Preserve small high-contrast accents against a large background.
    weight: count ** 0.85,
  }));
  return { samples, dense: exact.size > 65536 };
}

function rgbAt(data: Uint8ClampedArray, i: number) {
  return (data[i * 4] << 16) | (data[i * 4 + 1] << 8) | data[i * 4 + 2];
}

function selectPalette(
  samples: ColorSample[],
  choices: Swatch[],
  limit: number,
  onProgress?: (fraction: number) => void
) {
  if (!samples.length) return [];
  // Only swatches that win a sample can enter the final palette. For
  // artwork, find them up front so we can skip entire matrix rows. In a
  // photo most swatches can win, so do both jobs in the same pass.
  const closest = new Uint16Array(samples.length);
  const sparse = samples.length <= 512;
  if (sparse) {
    for (let i = 0; i < samples.length; i++)
      closest[i] = nearest(samples[i].lab, choices);
    if (samples.length <= limit)
      return Array.from(new Set(closest), (j) => choices[j]);
  }
  const eligible = sparse ? new Set(closest) : undefined;
  const best = new Float64Array(samples.length).fill(Infinity);
  const distances: Float64Array[] = [];
  for (let j = 0; j < choices.length; j++) {
    if (!eligible || (eligible.size > limit && eligible.has(j))) {
      const row = new Float64Array(samples.length);
      const { lab } = choices[j];
      for (let i = 0; i < samples.length; i++) {
        const sample = samples[i];
        const d = deltaE2000Sq(sample.lab, lab);
        if (!sparse && d < best[i]) {
          best[i] = d;
          closest[i] = j;
        }
        // Score palette choices by cubed ΔE. Losing an entire accent hue
        // should cost more than small shifts across a smooth gradient.
        row[i] = d * Math.sqrt(d) * sample.weight;
      }
      distances[j] = row;
    }
    onProgress?.(0.8 * ((j + 1) / choices.length));
  }
  // First-hit order breaks ties between equally good candidate shades.
  const candidates = eligible ?? new Set(closest);
  if (candidates.size <= limit)
    return Array.from(candidates, (j) => choices[j]);

  const selected: Swatch[] = [];
  best.fill(Infinity);
  while (selected.length < limit) {
    let winner = -1,
      lowestError = Infinity;
    for (const j of candidates) {
      const row = distances[j];
      let error = 0;
      for (let i = 0; i < samples.length; i++) {
        error += Math.min(best[i], row[i]);
        if (error >= lowestError) break;
      }
      if (error < lowestError) {
        winner = j;
        lowestError = error;
      }
    }
    candidates.delete(winner);
    selected.push(choices[winner]);
    const row = distances[winner];
    for (let i = 0; i < best.length; i++) best[i] = Math.min(best[i], row[i]);
    onProgress?.(0.8 + 0.2 * (selected.length / limit));
  }
  return selected;
}

// Write one-based palette indices into the foreground mask. Zero stays fabric.
export function matchThreads(
  data: Uint8ClampedArray,
  cells: Uint8Array,
  limit: number,
  standardOnly = false,
  onProgress?: (fraction: number) => void
): DmcColor[] {
  if (!Number.isInteger(limit) || limit < 1 || limit > 255) {
    throw new RangeError(
      "The stitch palette must fit in a one-based byte index"
    );
  }
  const { samples, dense } = buildColorSamples(data, cells, limit);
  const selected = selectPalette(
    samples,
    standardOnly ? standard : all,
    limit,
    onProgress && ((fraction) => onProgress(0.75 * fraction))
  );
  if (selected.length === 1) {
    // Both ordinary foreground and enclosed fabric-colored regions use the
    // same stitch. Keep the usual progress checkpoints and leave holes bare.
    for (let start = 0; start < cells.length; start += 16384) {
      onProgress?.(0.75 + 0.25 * (start / cells.length));
      const end = Math.min(start + 16384, cells.length);
      for (let i = start; i < end; i++) if (cells[i]) cells[i] = 1;
    }
    return [selected[0].dmc];
  }
  const exact = new Map(selected.map(({ rgb }, i) => [rgb, i + 1]));
  // Determine precision once for the whole grid so scan order never changes
  // a match. Six bits per channel give 256 KiB for even the largest photo.
  // Exact DMC colors always take precedence over their bin's representative.
  const bins = dense ? new Uint8Array(1 << 18) : null;
  let lastRgb = -1,
    lastIndex = 0;
  for (let i = 0; i < cells.length; i++) {
    if (onProgress && i % 16384 === 0)
      onProgress(0.75 + 0.25 * (i / cells.length));
    if (!cells[i]) continue;
    const rgb = rgbAt(data, i);
    if (rgb !== lastRgb) {
      let index = exact.get(rgb);
      if (index === undefined) {
        const key = bins ? (rgb & 0xfcfcfc) | 0x020202 : rgb;
        const slot =
          ((rgb >> 18) << 12) | (((rgb >> 10) & 63) << 6) | ((rgb >> 2) & 63);
        index = bins?.[slot];
        if (!index) {
          index =
            nearest(
              rgbToLab(key >> 16, (key >> 8) & 255, key & 255),
              selected
            ) + 1;
          if (bins) bins[slot] = index;
          else exact.set(key, index);
        }
      }
      lastRgb = rgb;
      lastIndex = index;
    }
    cells[i] = lastIndex;
  }
  return selected.map(({ dmc }) => dmc);
}
