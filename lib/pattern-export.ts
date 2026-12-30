import type { PatternGrid } from "./color-processor";
import { renderFile, type FileRequest } from "./export-file";
import {
  canvasSymbolPainter,
  getRenderScale,
  chartTiles,
} from "./pattern-rendering";

function context(canvas: HTMLCanvasElement, width: number, height: number) {
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx || ctx.isContextLost?.()) throw new Error("Canvas unavailable");
  return ctx;
}

function drawPixels(
  ctx: CanvasRenderingContext2D,
  { width, height, pixelIndices, colors }: PatternGrid
) {
  const imgData = ctx.createImageData(width, height);
  const imgOut = imgData.data;
  for (let i = 0; i < pixelIndices.length; i++) {
    const ci = pixelIndices[i];
    const c = colors[ci];
    const pi = i * 4;
    imgOut[pi] = c.dmc.r;
    imgOut[pi + 1] = c.dmc.g;
    imgOut[pi + 2] = c.dmc.b;
    imgOut[pi + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);
}

async function encodeCanvas(grid: PatternGrid, cellSizePx: number) {
  const { width, height, pixelIndices, colors } = grid;
  const canvasW = Math.max(1, Math.floor(width * cellSizePx));
  const canvasH = Math.max(1, Math.floor(height * cellSizePx));
  const canvas = document.createElement("canvas");
  try {
    const ctx = context(canvas, canvasW, canvasH);
    if (canvasW === width && canvasH === height) {
      drawPixels(ctx, grid);
    } else {
      const scratch = document.createElement("canvas");
      try {
        drawPixels(context(scratch, width, height), grid);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(scratch, 0, 0, canvasW, canvasH);
      } finally {
        scratch.width = 0;
      }
    }

    if (cellSizePx >= 8) {
      const paint = canvasSymbolPainter(ctx, colors, cellSizePx);
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          paint(pixelIndices[y * width + x], x * cellSizePx, y * cellSizePx);
        }
      }
    }
    if (cellSizePx >= 4) drawGrid(ctx, grid, cellSizePx);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/png")
    );
    if (!blob || ctx.isContextLost?.()) throw new Error("Cannot encode chart");
    return blob;
  } finally {
    // Drop the backing store before another download.
    canvas.width = 0;
  }
}

function drawGrid(
  ctx: CanvasRenderingContext2D,
  { width, height }: PatternGrid,
  cellSizePx: number
) {
  const canvasW = width * cellSizePx;
  const canvasH = height * cellSizePx;
  function drawLines(step: number, color: string, thickness: number) {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    for (let x = 0; x <= width; x += step) {
      ctx.moveTo(x * cellSizePx, 0);
      ctx.lineTo(x * cellSizePx, canvasH);
    }
    for (let y = 0; y <= height; y += step) {
      ctx.moveTo(0, y * cellSizePx);
      ctx.lineTo(canvasW, y * cellSizePx);
    }
    ctx.stroke();
  }
  drawLines(1, "#b8a898", 1);
  drawLines(10, "#5a4a3a", 2);
}

function downloadBlob(blob: Blob, filename: string) {
  const a = document.createElement("a");
  const url = URL.createObjectURL(blob);
  try {
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    a.remove();
  }
}

const EXPORT_TIMEOUT_MS = 180_000;

export async function buildChartFile(request: FileRequest) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let worker: Worker | undefined;
  try {
    return await new Promise<Blob | null>((resolve, reject) => {
      worker = new Worker(new URL("./export.worker.ts", import.meta.url), {
        type: "module",
      });
      // Treat a stalled encoder like a conversion failure. Retrying expensive
      // work on the UI thread after a timeout could freeze the editor.
      timer = setTimeout(() => resolve(null), EXPORT_TIMEOUT_MS);
      worker.onmessage = ({ data }: MessageEvent<unknown>) => {
        if (data === null || (data instanceof Blob && data.size > 0))
          resolve(data);
        else reject(new Error("Worker transfer failed"));
      };
      worker.addEventListener("messageerror", reject, { once: true });
      worker.onerror = (event) => {
        event.preventDefault();
        reject(event.error);
      };
      // Keep the original indices attached to the preview for repeat downloads.
      worker.postMessage(request);
    });
  } catch {
    // Retry locally if the browser blocks workers or cannot transfer the result.
  } finally {
    clearTimeout(timer);
    worker?.terminate();
  }
  return renderFile(request);
}

export async function downloadChart(request: FileRequest) {
  const blob = await buildChartFile(request);
  if (!blob) throw new Error("Cannot encode chart");
  if (request.format === "PDF") {
    const { source, firstTile, endTile } = request;
    const { total } = chartTiles(source.width, source.height);
    const part =
      firstTile > 0 || endTile < total ? `-${firstTile + 1}-${endTile}` : "";
    downloadBlob(blob, `patterncraft-schema${part}.pdf`);
    return;
  }
  const extension = request.format === "SAGA" ? "saga" : "dize";
  downloadBlob(blob, `patterncraft-schema.${extension}`);
}

export async function exportPNG(grid: PatternGrid): Promise<void> {
  const { width, height } = grid;
  // Never drop a row in a tall chart. Each stitch needs at least one pixel.
  const scale = Math.max(1, Math.floor(getRenderScale(width, height, 20)));
  const blob = await encodeCanvas(grid, scale);
  downloadBlob(blob, "patterncraft-schema.png");
}
