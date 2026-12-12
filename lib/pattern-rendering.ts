// Avoid emoji presentation and nearly identical square/star variants at print size.
const SYMBOLS = Array.from(
  "■◆●★▲▼◇○♠♥♦♣☆△▽◎□+×=ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
);

export function getPatternSymbols(
  colors: readonly { dmc: { number: string } }[]
): (string | null)[] {
  let threadIndex = 0;
  return colors.map((color) =>
    color.dmc.number === "canvas"
      ? null
      : SYMBOLS[threadIndex++ % SYMBOLS.length]
  );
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

export function formatTime(stitches: number, speed: number): string {
  if (!Number.isFinite(speed) || speed <= 0) return "—";
  const minutes = Math.round((60 * stitches) / speed);
  if (stitches > 0 && minutes === 0) return "< 1 мин";
  if (minutes < 60) return `${minutes} мин`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 ? `${hours} ч ${minutes % 60} мин` : `${hours} ч`;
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
