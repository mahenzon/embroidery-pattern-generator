import type { DmcColor } from "./dmc-colors";
import type { PatternGrid } from "./color-processor";
import { canvasSymbolPainter, getRenderScale } from "./pattern-rendering";

const cell = 16;

export function threadColor({ r, g, b }: DmcColor) {
  return `rgb(${r}, ${g}, ${b})`;
}

// Paint the fabric and two overlapping strands once per shade, then stamp
// the finished tile at each matching cell in the editor's actual grid.
function stitchTile(dmc: DmcColor, hoop: boolean) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = cell;
  const ctx = tile.getContext("2d")!;
  ctx.fillStyle = "#fcf7ed";
  ctx.fillRect(0, 0, cell, cell);
  ctx.fillStyle = "#eae1d2";
  ctx.fillRect(0, 0, cell, 1);
  ctx.fillRect(0, 0, 1, cell);
  ctx.fillStyle = "#d5c6b3";
  ctx.fillRect(0, 0, 2, 2);
  if (dmc.number === "canvas") return tile;

  // The comparison has a denser weave than the little hoop thumbnails.
  if (!hoop) {
    ctx.fillStyle = threadColor(dmc);
    ctx.globalAlpha = 0.57;
    ctx.fillRect(0, 0, cell, cell);
    ctx.globalAlpha = 1;
  }
  ctx.lineCap = "round";
  for (const direction of [1, -1]) {
    const light = ctx.createLinearGradient(
      8 + direction * 3,
      5,
      8 - direction * 3,
      11
    );
    light.addColorStop(0, "rgba(255,255,255,0)");
    light.addColorStop(0.35, "rgba(255,255,255,0.30)");
    light.addColorStop(0.55, "rgba(255,255,255,0)");
    light.addColorStop(1, "rgba(45,18,8,0.38)");
    ctx.beginPath();
    ctx.moveTo(3, 8 - direction * 5);
    ctx.lineTo(13, 8 + direction * 5);
    ctx.lineWidth = 8;
    ctx.strokeStyle = threadColor(dmc);
    ctx.stroke();
    ctx.strokeStyle = light;
    ctx.stroke();
  }
  return tile;
}

export type Drawing = "stitched" | "chart" | "hoop";

// Always draw the entire grid. Changing the stitch count changes the backing
// resolution, never the portion of the pattern visible in the preview.
export function drawSample(
  canvas: HTMLCanvasElement,
  pattern: PatternGrid,
  mode: Drawing
) {
  const { width, height, colors, pixelIndices } = pattern;
  const step = getRenderScale(width, height, mode === "hoop" ? 6 : cell);
  canvas.width = Math.ceil(width * step);
  canvas.height = Math.ceil(height * step);
  const ctx = canvas.getContext("2d");
  if (!ctx || ctx.isContextLost?.()) throw new Error("Canvas unavailable");
  if (mode !== "chart") {
    const tiles = colors.map(({ dmc }) => stitchTile(dmc, mode === "hoop"));
    ctx.imageSmoothingQuality = "high";
    pixelIndices.forEach((index, i) => {
      ctx.drawImage(
        tiles[index],
        (i % width) * step,
        Math.floor(i / width) * step,
        step,
        step
      );
    });
    return;
  }
  const paint = canvasSymbolPainter(ctx, colors, step);
  const fills = colors.map(({ dmc }) => threadColor(dmc));
  pixelIndices.forEach((index, i) => {
    const x = (i % width) * step,
      y = Math.floor(i / width) * step;
    ctx.fillStyle = fills[index];
    ctx.fillRect(x, y, step, step);
    paint(index, x, y);
  });
  for (let x = 0; x < width; x++) {
    ctx.fillStyle = x % 10 ? "#46332c44" : "#46332c99";
    ctx.fillRect(x * step, 0, x % 10 ? 1 : 2, canvas.height);
  }
  for (let y = 0; y < height; y++) {
    ctx.fillStyle = y % 10 ? "#46332c44" : "#46332c99";
    ctx.fillRect(0, y * step, canvas.width, y % 10 ? 1 : 2);
  }
}
