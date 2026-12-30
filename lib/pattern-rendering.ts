import type { Locale } from "./i18n/locale";
import { getPatternSymbols, SYMBOL_SIZE } from "./stitch-symbols";
import type { PaletteColor, PatternGrid } from "./color-processor";

// Keep a faint silhouette for orientation. Index comparison distinguishes
// unstitched fabric from a selected thread even when their RGB values match.
export function drawPatternPixels(
  ctx: CanvasRenderingContext2D,
  { width, height, colors, pixelIndices }: PatternGrid,
  selected: number | null = null
) {
  const light = selected !== null && symbolInk(colors[selected].dmc) === "#fff";
  const palette = new Uint32Array(colors.length);
  const rgba = new Uint8ClampedArray(palette.buffer);
  colors.forEach(({ dmc }, i) => {
    const { r, g, b, number } = dmc;
    const shade = number === "canvas" ? (light ? 255 : 22) : light ? 231 : 52;
    rgba.set(
      selected === null || i === selected
        ? [r, g, b, 255]
        : [shade, shade, shade, 255],
      i * 4
    );
  });
  // Avoid allocating a second full-size image for a large chart.
  const rows = Math.min(height, 128);
  const band = ctx.createImageData(width, rows);
  const pixels = new Uint32Array(band.data.buffer);
  for (let y = 0; y < height; y += rows) {
    const start = y * width;
    const count = Math.min(pixels.length, pixelIndices.length - start);
    for (let i = 0; i < count; i++)
      pixels[i] = palette[pixelIndices[start + i]];
    ctx.putImageData(band, 0, y);
  }
  if (ctx.isContextLost?.())
    throw new Error("Canvas lost while drawing stitches");
}

export function canvasSymbolPainter(
  ctx: CanvasRenderingContext2D,
  colors: PaletteColor[],
  size: number
) {
  const marks = getPatternSymbols(colors).map(
    (mark, i) =>
      mark && { path: new Path2D(mark.path), ink: symbolInk(colors[i].dmc) }
  );
  const scale = size / SYMBOL_SIZE;

  return (index: number, x: number, y: number) => {
    const mark = marks[index];
    if (!mark) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = mark.ink;
    ctx.fill(mark.path, "evenodd");
    ctx.restore();
  };
}

// Keep whole-chart exports within typical canvas memory limits.
export function getRenderScale(
  width: number,
  height: number,
  scale: number
): number {
  return Math.min(
    scale,
    4096 / width,
    4096 / height,
    Math.sqrt(16_000_000 / (width * height))
  );
}

export function getFitScale(
  width: number,
  height: number,
  viewportWidth: number,
  viewportHeight: number
): number {
  return Math.min(
    Math.max(1, viewportWidth) / width,
    Math.max(1, viewportHeight) / height,
    40
  );
}

export function formatTime(
  stitches: number,
  speed: number,
  locale: Locale = "en"
): string {
  if (!Number.isFinite(speed) || speed <= 0) return "—";
  const minutes = Math.round((60 * stitches) / speed);
  const hour = locale === "ru" ? "ч" : "h";
  const minute = locale === "ru" ? "мин" : "min";
  if (stitches > 0 && minutes === 0) return `< 1 ${minute}`;
  if (minutes < 60) return `${minutes} ${minute}`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60
    ? `${hours} ${hour} ${minutes % 60} ${minute}`
    : `${hours} ${hour}`;
}

// Contrast against black and white using linear sRGB relative luminance.
export function symbolInk({ r, g, b }: { r: number; g: number; b: number }) {
  const linear = (byte: number) =>
    byte <= 10 ? byte / 3294.6 : ((byte / 255 + 0.055) / 1.055) ** 2.4;
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b) > 0.179
    ? "#000"
    : "#fff";
}

export function visibleCells(
  offset: number,
  viewport: number,
  scale: number,
  cells: number
) {
  return [
    Math.max(0, Math.floor(offset / scale)),
    Math.min(cells, Math.ceil((offset + viewport) / scale)),
  ] as const;
}

export const PDF_TILE = { width: 60, height: 80, overlap: 10 } as const;

function tileStarts(total: number, size: number) {
  const starts = [0];
  while (starts[starts.length - 1] + size < total)
    starts.push(starts[starts.length - 1] + size - PDF_TILE.overlap);
  return starts;
}
export function chartTiles(width: number, height: number) {
  const columns = tileStarts(width, PDF_TILE.width);
  const rows = tileStarts(height, PDF_TILE.height);
  return { columns, rows, total: columns.length * rows.length };
}

// The print grid includes an overlap. On the overview each stitch links
// to the first section where it appears, never to the repeated grey strip.
export function chartSections(
  width: number,
  height: number,
  first = 0,
  end?: number
) {
  const { columns, rows, total } = chartTiles(width, height);
  const limit = end ?? total;
  if (
    !Number.isInteger(first) ||
    !Number.isInteger(limit) ||
    first < 0 ||
    first >= limit ||
    limit > total
  )
    throw new RangeError("Invalid PDF section range");
  const sections = Array.from({ length: limit - first }, (_, index) => {
    const number = first + index;
    const row = Math.floor(number / columns.length);
    const col = number % columns.length;
    const startX = columns[col];
    const startY = rows[row];
    const endX = Math.min(startX + PDF_TILE.width, width);
    const endY = Math.min(startY + PDF_TILE.height, height);
    return {
      tileNumber: number + 1,
      pageNumber: index + 2,
      row,
      col,
      startX,
      startY,
      endX,
      endY,
      linkX: startX + (col ? PDF_TILE.overlap : 0),
      linkY: startY + (row ? PDF_TILE.overlap : 0),
    };
  });
  return { sections, total };
}
