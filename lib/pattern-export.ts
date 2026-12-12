import type jsPDF from "jspdf";
import type { PaletteColor } from "./color-processor";
import type { ExportRequest } from "./native/export";

import {
  getPatternSymbols,
  getRenderScale,
  formatTime,
  symbolInk,
  chartTiles,
} from "./pattern-rendering";

interface PreviewData {
  width: number;
  height: number;
  pixelIndices: number[] | Uint8Array;
  colors: PaletteColor[];
  canvasCount: number;
}

async function loadCyrillicFont(doc: jsPDF) {
  const { NOTO_SANS_REGULAR_BASE64, NOTO_SANS_BOLD_BASE64 } =
    await import("./fonts");
  doc.addFileToVFS("NotoSans-Regular.ttf", NOTO_SANS_REGULAR_BASE64);
  doc.addFileToVFS("NotoSans-Bold.ttf", NOTO_SANS_BOLD_BASE64);
  doc.addFont("NotoSans-Regular.ttf", "NotoSans", "normal");
  doc.addFont("NotoSans-Bold.ttf", "NotoSans", "bold");
}

function buildPixelCanvas(
  width: number,
  height: number,
  pixelIndices: number[] | Uint8Array,
  colors: PaletteColor[],
  cellSizePx: number
): HTMLCanvasElement {
  const canvasW = Math.floor(width * cellSizePx);
  const canvasH = Math.floor(height * cellSizePx);

  const canvas = document.createElement("canvas");
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;

  const offscreen = document.createElement("canvas");
  offscreen.width = width;
  offscreen.height = height;
  const offCtx = offscreen.getContext("2d")!;
  const imgData = offCtx.createImageData(width, height);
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
  offCtx.putImageData(imgData, 0, 0);
  ctx.drawImage(offscreen, 0, 0, canvasW, canvasH);

  if (cellSizePx < 8) return canvas;

  const symbols = getPatternSymbols(colors);
  const inks = colors.map((c) => symbolInk(c.dmc));
  const fontSize = cellSizePx * 0.65;
  ctx.font = `bold ${fontSize}px "Courier New", monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const halfPx = cellSizePx / 2;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const ci = pixelIndices[idx];
      const symbol = symbols[ci];
      if (symbol === null) continue;
      ctx.fillStyle = inks[ci];
      ctx.fillText(symbol, x * cellSizePx + halfPx, y * cellSizePx + halfPx);
    }
  }

  return canvas;
}

function buildGridCanvas(
  width: number,
  height: number,
  pixelIndices: number[] | Uint8Array,
  colors: PaletteColor[],
  cellSizePx: number
): HTMLCanvasElement {
  const canvas = buildPixelCanvas(
    width,
    height,
    pixelIndices,
    colors,
    cellSizePx
  );
  if (cellSizePx < 4) return canvas;
  const ctx = canvas.getContext("2d")!;
  const canvasW = canvas.width;
  const canvasH = canvas.height;

  ctx.beginPath();
  ctx.strokeStyle = "#b8a898";
  ctx.lineWidth = 1;
  for (let x = 0; x <= width; x++) {
    ctx.moveTo(x * cellSizePx, 0);
    ctx.lineTo(x * cellSizePx, canvasH);
  }
  for (let y = 0; y <= height; y++) {
    ctx.moveTo(0, y * cellSizePx);
    ctx.lineTo(canvasW, y * cellSizePx);
  }
  ctx.stroke();

  ctx.beginPath();
  ctx.strokeStyle = "#5a4a3a";
  ctx.lineWidth = 2;
  for (let x = 0; x <= width; x += 10) {
    ctx.moveTo(x * cellSizePx, 0);
    ctx.lineTo(x * cellSizePx, canvasH);
  }
  for (let y = 0; y <= height; y += 10) {
    ctx.moveTo(0, y * cellSizePx);
    ctx.lineTo(canvasW, y * cellSizePx);
  }
  ctx.stroke();

  return canvas;
}

function drawVectorGrid(
  doc: jsPDF,
  width: number,
  height: number,
  gridX: number,
  gridY: number,
  gridMmW: number,
  gridMmH: number,
  startColumn: number,
  startRow: number
): void {
  const cellW = gridMmW / width;
  const cellH = gridMmH / height;

  doc.setDrawColor(160, 140, 120);
  doc.setLineWidth(0.08);
  for (let x = 0; x <= width; x++) {
    const xPos = gridX + x * cellW;
    doc.line(xPos, gridY, xPos, gridY + gridMmH);
  }
  for (let y = 0; y <= height; y++) {
    const yPos = gridY + y * cellH;
    doc.line(gridX, yPos, gridX + gridMmW, yPos);
  }

  doc.setDrawColor(60, 40, 30);
  doc.setLineWidth(0.25);
  const endGlobalX = startColumn + width;
  for (let gx = startColumn; gx <= endGlobalX; gx++) {
    if (gx % 10 !== 0) continue;
    const xPos = gridX + (gx - startColumn) * cellW;
    doc.line(xPos, gridY, xPos, gridY + gridMmH);
  }
  const globalY = startRow;
  const endGlobalY = startRow + height;
  for (let gy = globalY; gy <= endGlobalY; gy++) {
    if (gy % 10 !== 0) continue;
    const yPos = gridY + (gy - startRow) * cellH;
    doc.line(gridX, yPos, gridX + gridMmW, yPos);
  }

  doc.setFontSize(5);
  doc.setFont("NotoSans", "normal");
  doc.setTextColor(100, 80, 60);
  for (let gx = startColumn; gx <= endGlobalX; gx++) {
    if (gx === 0 || gx % 10 !== 0) continue;
    const xPos = gridX + (gx - startColumn) * cellW;
    doc.text(String(gx), xPos, gridY - 1.5, { align: "center" });
  }
  for (let gy = globalY; gy <= endGlobalY; gy++) {
    if (gy === 0 || gy % 10 !== 0) continue;
    const yPos = gridY + (gy - startRow) * cellH;
    doc.text(String(gy), gridX - 1.5, yPos + 1.5, { align: "right" });
  }
  doc.setTextColor(0, 0, 0);
}

function buildSymbolIconDataUrl(symbol: string): string {
  const canvas = document.createElement("canvas");
  const size = 80;
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = "#141414";
  ctx.font = 'bold 52px "Courier New", "Segoe UI Symbol", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(symbol, size / 2, size / 2 + 2);

  return canvas.toDataURL("image/png");
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  try {
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
  } finally {
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

async function buildChartFile(request: ExportRequest) {
  let worker: Worker | undefined;
  try {
    return await new Promise<Blob | null>((resolve, reject) => {
      worker = new Worker(
        new URL("./native/export.worker.ts", import.meta.url),
        {
          type: "module",
        }
      );
      worker.onmessage = ({ data }: MessageEvent<Blob | null>) => resolve(data);
      worker.onerror = (event) => {
        event.preventDefault();
        reject(event.error);
      };
      // Keep the original indices attached to the preview for repeat downloads.
      worker.postMessage(request);
    });
  } catch {
    // Some embedded browsers block worker creation or script loading.
    const { exportChart } = await import("./native/export");
    return exportChart(request);
  } finally {
    worker?.terminate();
  }
}

export async function downloadChart(request: ExportRequest) {
  const blob = await buildChartFile(request);
  if (!blob) throw new Error("Cannot encode chart");
  const extension = request.format === "SAGA" ? "saga" : "dize";
  downloadBlob(blob, `patterncraft-schema.${extension}`);
}

export async function exportPNG(previewData: PreviewData): Promise<void> {
  const { width, height, pixelIndices, colors } = previewData;
  // Never drop a row in a tall chart. Each stitch needs at least one pixel.
  const scale = Math.max(1, Math.floor(getRenderScale(width, height, 20)));
  const canvas = buildGridCanvas(width, height, pixelIndices, colors, scale);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png")
  );
  if (!blob) throw new Error("Cannot encode chart");
  downloadBlob(blob, "patterncraft-schema.png");
}

export async function exportPDF(
  previewData: PreviewData,
  speed: number,
  totalStitches: number,
  firstTile = 0,
  endTile = chartTiles(previewData.width, previewData.height).total
): Promise<void> {
  const { width, height, pixelIndices, colors } = previewData;
  const symbols = getPatternSymbols(colors);
  const totalColors = symbols.filter((symbol) => symbol !== null).length;

  const { default: PDF } = await import("jspdf");
  const doc = new PDF({
    orientation: "p",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  await loadCyrillicFont(doc);
  doc.setFont("NotoSans", "normal");

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 10;
  const usableW = pageW - margin * 2;

  const cellSizePx = 20;
  const fullCanvas = buildPixelCanvas(
    width,
    height,
    pixelIndices,
    colors,
    getRenderScale(width, height, 7)
  );

  // Overview page: keep the whole pattern visible before the detailed pages.
  const overviewTop = 25;
  const overviewLabelGutter = 8;
  const overviewMaxW = usableW - overviewLabelGutter;
  const overviewMaxH = pageH - overviewTop - margin - 8;
  const overviewCellMm = Math.min(overviewMaxW / width, overviewMaxH / height);
  const overviewMmW = width * overviewCellMm;
  const overviewMmH = height * overviewCellMm;
  const overviewX =
    margin + overviewLabelGutter + (overviewMaxW - overviewMmW) / 2;
  const overviewY = overviewTop + (overviewMaxH - overviewMmH) / 2;

  doc.setFont("NotoSans", "bold");
  doc.setFontSize(15);
  doc.setTextColor(60, 40, 30);
  doc.text("Обзор схемы", margin, margin + 4);
  doc.setFont("NotoSans", "normal");
  doc.setFontSize(8);
  doc.setTextColor(100, 80, 60);
  doc.text(
    `${width}\u00D7${height} крестиков \u00B7 подробные фрагменты на следующих страницах`,
    margin,
    margin + 10
  );

  doc.addImage(
    fullCanvas.toDataURL("image/png"),
    "PNG",
    overviewX,
    overviewY,
    overviewMmW,
    overviewMmH
  );
  if (overviewCellMm >= 1)
    drawVectorGrid(
      doc,
      width,
      height,
      overviewX,
      overviewY,
      overviewMmW,
      overviewMmH,
      0,
      0
    );

  // Detailed pages follow established printed-chart conventions: repeated
  // edge cells, global coordinates and stronger lines every ten stitches.
  const tileWidth = 60;
  const tileHeight = 80;
  const overlap = 10;
  const {
    columns: columnStarts,
    rows: rowStarts,
    total: totalTiles,
  } = chartTiles(width, height);
  const tileGridX = margin + 8;
  const tileGridY = 24;
  const tileMaxW = pageW - tileGridX - margin;
  const tileMaxH = pageH - tileGridY - 19;
  const tileCellMm = Math.min(tileMaxW / tileWidth, tileMaxH / tileHeight);

  let tileNumber = 0;
  for (let row = 0; row < rowStarts.length; row++) {
    for (let col = 0; col < columnStarts.length; col++) {
      tileNumber += 1;
      if (tileNumber <= firstTile || tileNumber > endTile) continue;
      if (tileNumber % 4 === 0)
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      doc.addPage();

      const startX = columnStarts[col];
      const startY = rowStarts[row];
      const endX = Math.min(startX + tileWidth, width);
      const endY = Math.min(startY + tileHeight, height);
      const actualW = endX - startX;
      const actualH = endY - startY;

      const tileIndices: number[] = [];
      for (let y = startY; y < endY; y++) {
        tileIndices.push(
          ...pixelIndices.slice(y * width + startX, y * width + endX)
        );
      }
      const tileCanvas = buildPixelCanvas(
        actualW,
        actualH,
        tileIndices,
        colors,
        cellSizePx
      );
      const tileCtx = tileCanvas.getContext("2d")!;

      // The repeated edge is shaded, as in printed commercial charts. It is
      // reference context only and must not be stitched a second time.
      tileCtx.fillStyle = "rgba(96, 82, 70, 0.16)";
      if (col > 0) {
        tileCtx.fillRect(
          0,
          0,
          Math.min(overlap, actualW) * cellSizePx,
          tileCanvas.height
        );
      }
      if (row > 0) {
        tileCtx.fillRect(
          0,
          0,
          tileCanvas.width,
          Math.min(overlap, actualH) * cellSizePx
        );
      }

      const actualMmW = actualW * tileCellMm;
      const actualMmH = actualH * tileCellMm;

      doc.setFont("NotoSans", "bold");
      doc.setFontSize(11);
      doc.setTextColor(60, 40, 30);
      doc.text(`Фрагмент ${tileNumber} из ${totalTiles}`, margin, margin + 3);
      doc.setFont("NotoSans", "normal");
      doc.setFontSize(7);
      doc.setTextColor(110, 90, 75);
      doc.text(
        `Строки ${startY + 1}-${endY} \u00B7 столбцы ${startX + 1}-${endX}`,
        pageW - margin,
        margin + 3,
        { align: "right" }
      );

      doc.addImage(
        tileCanvas.toDataURL("image/png"),
        "PNG",
        tileGridX,
        tileGridY,
        actualMmW,
        actualMmH
      );
      drawVectorGrid(
        doc,
        actualW,
        actualH,
        tileGridX,
        tileGridY,
        actualMmW,
        actualMmH,
        startX,
        startY
      );

      doc.setDrawColor(105, 90, 75);
      doc.setLineWidth(0.35);
      doc.setLineDashPattern([1.2, 0.8], 0);
      if (col > 0 && actualW > overlap) {
        const overlapX = tileGridX + overlap * tileCellMm;
        doc.line(overlapX, tileGridY, overlapX, tileGridY + actualMmH);
      }
      if (row > 0 && actualH > overlap) {
        const overlapY = tileGridY + overlap * tileCellMm;
        doc.line(tileGridX, overlapY, tileGridX + actualMmW, overlapY);
      }
      doc.setLineDashPattern([], 0);

      doc.setFontSize(7);
      doc.setTextColor(100, 80, 60);
      const footer =
        row > 0 || col > 0
          ? "Серая зона - нахлёст 10 клеток, не вышивайте её повторно"
          : "Жирные линии и координаты отмечают каждый 10-й крестик";
      doc.text(footer, margin, pageH - 8);
      doc.text(`Лист ${row + 1}.${col + 1}`, pageW - margin, pageH - 8, {
        align: "right",
      });
    }
  }

  doc.addPage();
  let yPos = margin + 5;

  doc.setFontSize(16);
  doc.setFont("NotoSans", "bold");
  doc.text("Символы и цвета DMC", margin, yPos);
  yPos += 10;

  const cc = previewData.canvasCount;
  const widthCm = (width / cc) * 2.54;
  const heightCm = (height / cc) * 2.54;

  doc.setFontSize(10);
  doc.setFont("NotoSans", "normal");
  doc.setTextColor(80, 60, 40);
  doc.text(`Схема: ${width}\u00D7${height} крестиков`, margin, yPos);
  yPos += 5;
  doc.text(
    `Размер на канве ${cc} ct: ${widthCm.toFixed(1)}\u00D7${heightCm.toFixed(
      1
    )} см`,
    margin,
    yPos
  );
  yPos += 5;
  doc.text(`Количество цветов DMC: ${totalColors}`, margin, yPos);
  yPos += 5;
  doc.text(
    `Всего крестиков: ${totalStitches.toLocaleString("ru-RU")}`,
    margin,
    yPos
  );
  yPos += 5;

  const timeStr = formatTime(totalStitches, speed);
  doc.text(`Скорость вышивки: ${speed} кр./час`, margin, yPos);
  yPos += 5;
  doc.setFont("NotoSans", "bold");
  doc.text(`Оценка времени: ${timeStr}`, margin, yPos);
  yPos += 10;
  doc.setFont("NotoSans", "normal");
  doc.setTextColor(0, 0, 0);

  const rowH = 10;
  const tableLeft = margin + 0.5;
  const tableRight = pageW - margin;
  const symbolRight = 30;
  const swatchRight = 48;
  const numberRight = 72;
  const countRight = 108;
  const symbolCenterX = (tableLeft + symbolRight) / 2;
  const swatchSize = 7;
  const swatchX = symbolRight + (swatchRight - symbolRight - swatchSize) / 2;
  const numberX = swatchRight + 4;
  const countX = numberRight + 4;
  const nameX = countRight + 4;
  const nameWidth = tableRight - nameX - 2;
  const colSeps = [symbolRight, swatchRight, numberRight, countRight];

  const headerTop = yPos;
  let pageTop = headerTop;
  const symbolIconDataUrls = symbols.map((symbol) =>
    symbol === null ? null : buildSymbolIconDataUrl(symbol)
  );

  doc.setFontSize(6);
  doc.setFont("NotoSans", "bold");
  doc.setTextColor(120, 100, 80);
  doc.text("Символ", symbolCenterX, yPos + 2, { align: "center" });
  doc.text("Цвет", (symbolRight + swatchRight) / 2, yPos + 2, {
    align: "center",
  });
  doc.text("DMC", numberX, yPos + 2);
  doc.text("Кол-во", countX, yPos + 2);
  doc.text("Название", nameX, yPos + 2);
  yPos += 6;
  doc.setTextColor(0, 0, 0);

  doc.setDrawColor(160, 140, 120);
  doc.setLineWidth(0.5);
  doc.line(tableLeft, yPos, tableRight, yPos);

  for (let i = 0; i < colors.length; i++) {
    const c = colors[i];
    const symbolIcon = symbolIconDataUrls[i];
    if (symbolIcon === null) continue;
    if (yPos + rowH > pageH - margin) {
      doc.setDrawColor(160, 140, 120);
      doc.setLineWidth(0.3);
      doc.line(tableLeft, pageTop, tableLeft, yPos);
      for (const x of colSeps) doc.line(x, pageTop, x, yPos);
      doc.line(tableRight, pageTop, tableRight, yPos);

      doc.addPage();
      yPos = margin + 5;
      pageTop = yPos;

      doc.setFontSize(6);
      doc.setFont("NotoSans", "bold");
      doc.setTextColor(120, 100, 80);
      doc.text("Символ", symbolCenterX, yPos + 2, {
        align: "center",
      });
      doc.text("Цвет", (symbolRight + swatchRight) / 2, yPos + 2, {
        align: "center",
      });
      doc.text("DMC", numberX, yPos + 2);
      doc.text("Кол-во", countX, yPos + 2);
      doc.text("Название", nameX, yPos + 2);
      yPos += 6;
      doc.setTextColor(0, 0, 0);

      doc.setDrawColor(160, 140, 120);
      doc.setLineWidth(0.5);
      doc.line(tableLeft, yPos, tableRight, yPos);
    }

    const sx = swatchX;
    const sy = yPos + (rowH - swatchSize) / 2;

    // Keep symbol and color in separate cells so the legend is also useful
    // when printed in black and white.
    const symbolBoxSize = 7;
    const symbolBoxX = symbolCenterX - symbolBoxSize / 2;
    const symbolBoxY = yPos + (rowH - symbolBoxSize) / 2;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(175, 160, 145);
    doc.rect(symbolBoxX, symbolBoxY, symbolBoxSize, symbolBoxSize, "FD");
    doc.addImage(
      symbolIcon,
      "PNG",
      symbolBoxX + 0.8,
      symbolBoxY + 0.8,
      symbolBoxSize - 1.6,
      symbolBoxSize - 1.6
    );

    doc.setFillColor(c.dmc.r, c.dmc.g, c.dmc.b);
    doc.rect(sx, sy, swatchSize, swatchSize, "F");
    doc.setDrawColor(160, 140, 120);
    doc.rect(sx, sy, swatchSize, swatchSize, "S");

    doc.setTextColor(0, 0, 0);
    doc.setFontSize(9);
    doc.setFont("NotoSans", "bold");
    doc.text(c.dmc.number, numberX, yPos + 6.5);

    doc.setFontSize(8);
    doc.setFont("NotoSans", "normal");
    doc.text(`${c.count.toLocaleString("ru-RU")} кр.`, countX, yPos + 6.5);

    doc.setFontSize(7);
    doc.setTextColor(100, 80, 60);
    let nameText = c.dmc.name;
    try {
      const textW = doc.getTextWidth(nameText);
      if (textW > nameWidth) {
        while (
          nameText.length > 0 &&
          doc.getTextWidth(nameText + "…") > nameWidth
        ) {
          nameText = nameText.slice(0, -1);
        }
        nameText += "…";
      }
    } catch {
      const maxNameChars = 18;
      if (nameText.length > maxNameChars) {
        nameText = nameText.slice(0, maxNameChars - 1) + "…";
      }
    }
    doc.text(nameText, nameX, yPos + 6.5);
    doc.setTextColor(0, 0, 0);

    const rowBottom = yPos + rowH;
    doc.setDrawColor(210, 195, 180);
    doc.setLineWidth(0.15);
    doc.line(tableLeft, rowBottom, tableRight, rowBottom);

    yPos = rowBottom;
  }

  doc.setDrawColor(160, 140, 120);
  doc.setLineWidth(0.3);
  doc.line(tableLeft, pageTop, tableLeft, yPos);
  for (const x of colSeps) doc.line(x, pageTop, x, yPos);
  doc.line(tableRight, pageTop, tableRight, yPos);

  doc.setFontSize(7);
  doc.text(
    "DMC · craft-color-codes, MakeBead (makebead.com) · CC BY 4.0 · creativecommons.org/licenses/by/4.0/",
    margin,
    pageH - 5
  );
  const filename =
    firstTile === 0 && endTile === totalTiles
      ? "patterncraft-schema.pdf"
      : `patterncraft-schema-${firstTile + 1}-${endTile}.pdf`;
  downloadBlob(doc.output("blob"), filename);
}
