import jsPDF from "jspdf";
import { NOTO_SANS_REGULAR_BASE64, NOTO_SANS_BOLD_BASE64 } from "./fonts";

interface SerializedDmcColor {
  number: string;
  name: string;
  r: number;
  g: number;
  b: number;
}

interface SerializedPaletteColor {
  dmc: SerializedDmcColor;
  count: number;
}

interface PreviewData {
  width: number;
  height: number;
  pixelIndices: number[];
  colors: SerializedPaletteColor[];
  canvasCount: number;
}

const SYMBOLS = [
  "\u25A0",
  "\u25C6",
  "\u25CF",
  "\u2605",
  "\u25B2",
  "\u25BC",
  "\u25C7",
  "\u25CB",
  "\u2660",
  "\u2665",
  "\u2666",
  "\u2663",
  "\u2606",
  "\u25B3",
  "\u25BD",
  "\u25C8",
  "\u2726",
  "\u2736",
  "\u2729",
  "\u2733",
  "\u2734",
  "\u25CE",
  "\u25A1",
  "\u25AA",
  "\u25AB",
  "\u25AD",
  "\u2661",
  "\u2662",
  "\u2664",
  "\u2667",
  "\u2B1C",
  "\u2B1B",
  "\u25A3",
  "\u25A4",
  "\u25A5",
  "\u25A6",
  "\u25A7",
  "\u25A8",
  "\u25A9",
  "\u25D0",
  "\u25D1",
  "\u25C9",
  "\u25CD",
  "\u25CA",
  "\u2756",
  "\u2B24",
  "\u25FE",
  "\u25D7",
  "\u25D6",
  "\u25D4",
];

function pixelLuminance(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function formatTime(totalHours: number): string {
  if (totalHours < 1) {
    const mins = Math.round(totalHours * 60);
    return `${mins} мин`;
  }
  const hours = Math.floor(totalHours);
  const mins = Math.round((totalHours - hours) * 60);
  if (mins === 0) return `${hours} ч`;
  return `${hours} ч ${mins} мин`;
}

function loadCyrillicFont(doc: jsPDF): void {
  doc.addFileToVFS("NotoSans-Regular.ttf", NOTO_SANS_REGULAR_BASE64);
  doc.addFileToVFS("NotoSans-Bold.ttf", NOTO_SANS_BOLD_BASE64);
  doc.addFont("NotoSans-Regular.ttf", "NotoSans", "normal");
  doc.addFont("NotoSans-Bold.ttf", "NotoSans", "bold");
}

function buildPixelCanvas(
  width: number,
  height: number,
  pixelIndices: number[],
  colors: SerializedPaletteColor[],
  cellSizePx: number
): HTMLCanvasElement {
  const canvasW = width * cellSizePx;
  const canvasH = height * cellSizePx;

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

  const fontSize = Math.max(4, Math.round(cellSizePx * 0.5));
  ctx.font = `bold ${fontSize}px "Courier New", monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const halfPx = cellSizePx / 2;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const ci = pixelIndices[idx];
      const c = colors[ci];
      const symbol = SYMBOLS[ci % SYMBOLS.length];
      const lum = pixelLuminance(c.dmc.r, c.dmc.g, c.dmc.b);
      ctx.fillStyle = lum > 140 ? "#1a1a1a" : "#f5f5f5";
      ctx.fillText(
        symbol,
        x * cellSizePx + halfPx,
        y * cellSizePx + halfPx + 1
      );
    }
  }

  return canvas;
}

function buildGridCanvas(
  width: number,
  height: number,
  pixelIndices: number[],
  colors: SerializedPaletteColor[],
  cellSizePx: number
): HTMLCanvasElement {
  const canvas = buildPixelCanvas(
    width,
    height,
    pixelIndices,
    colors,
    cellSizePx
  );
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
  margin: number,
  gridMmW: number,
  gridMmH: number,
  startRow: number
): void {
  const cellW = gridMmW / width;
  const cellH = gridMmH / height;

  doc.setDrawColor(160, 140, 120);
  doc.setLineWidth(0.08);
  for (let x = 0; x <= width; x++) {
    const xPos = margin + x * cellW;
    doc.line(xPos, margin, xPos, margin + gridMmH);
  }
  for (let y = 0; y <= height; y++) {
    const yPos = margin + y * cellH;
    doc.line(margin, yPos, margin + gridMmW, yPos);
  }

  doc.setDrawColor(60, 40, 30);
  doc.setLineWidth(0.25);
  for (let x = 0; x <= width; x += 10) {
    const xPos = margin + x * cellW;
    doc.line(xPos, margin, xPos, margin + gridMmH);
  }
  const globalY = startRow;
  const endGlobalY = startRow + height;
  for (let gy = globalY; gy <= endGlobalY; gy++) {
    if (gy % 10 !== 0) continue;
    const yPos = margin + (gy - startRow) * cellH;
    doc.line(margin, yPos, margin + gridMmW, yPos);
  }

  doc.setFontSize(5);
  doc.setTextColor(100, 80, 60);
  for (let x = 10; x <= width; x += 10) {
    const xPos = margin + x * cellW;
    doc.text(String(x), xPos, margin - 1.5, { align: "center" });
  }
  for (let gy = globalY; gy <= endGlobalY; gy += 10) {
    if (gy === 0) continue;
    const yPos = margin + (gy - startRow) * cellH;
    doc.text(String(gy), margin - 1.5, yPos + 1.5, { align: "right" });
  }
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

export function exportPNG(previewData: PreviewData): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const { width, height, pixelIndices, colors } = previewData;
      const cellSizePx = 20;
      const gridCanvas = buildGridCanvas(
        width,
        height,
        pixelIndices,
        colors,
        cellSizePx
      );

      const dataUrl = gridCanvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = "patterncraft-schema.png";
      document.body.appendChild(a);
      a.click();

      setTimeout(() => {
        document.body.removeChild(a);
        resolve();
      }, 300);
    } catch (e) {
      reject(e);
    }
  });
}

export async function exportPDF(
  previewData: PreviewData,
  speed: number,
  totalStitches: number
): Promise<void> {
  const { width, height, pixelIndices, colors } = previewData;
  const totalColors = colors.length;

  const doc = new jsPDF({
    orientation: width > height ? "l" : "p",
    unit: "mm",
  });

  loadCyrillicFont(doc);
  doc.setFont("NotoSans", "normal");

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 10;
  const usableW = pageW - margin * 2;
  const usableH = pageH - margin * 2;

  const cellSizePx = 14;
  const fullCanvas = buildPixelCanvas(
    width,
    height,
    pixelIndices,
    colors,
    cellSizePx
  );

  const mmPerCell = usableW / width;
  const gridMmW = usableW;
  const gridMmH = height * mmPerCell;

  const cellsPerPageH = Math.floor(usableH / mmPerCell);

  if (gridMmH <= usableH) {
    doc.addImage(
      fullCanvas.toDataURL("image/png"),
      "PNG",
      margin,
      margin,
      gridMmW,
      gridMmH
    );
    drawVectorGrid(doc, width, height, margin, gridMmW, gridMmH, 0);
  } else {
    const numPages = Math.ceil(height / cellsPerPageH);
    for (let p = 0; p < numPages; p++) {
      if (p > 0) doc.addPage();

      const startRow = p * cellsPerPageH;
      const endRow = Math.min(startRow + cellsPerPageH, height);
      const tileH = endRow - startRow;

      const tileCanvas = document.createElement("canvas");
      tileCanvas.width = fullCanvas.width;
      tileCanvas.height = tileH * cellSizePx;
      const tileCtx = tileCanvas.getContext("2d")!;
      tileCtx.drawImage(
        fullCanvas,
        0,
        startRow * cellSizePx,
        fullCanvas.width,
        tileH * cellSizePx,
        0,
        0,
        fullCanvas.width,
        tileH * cellSizePx
      );

      const tileMmH = tileH * mmPerCell;
      doc.addImage(
        tileCanvas.toDataURL("image/png"),
        "PNG",
        margin,
        margin,
        gridMmW,
        tileMmH
      );

      drawVectorGrid(doc, width, tileH, margin, gridMmW, tileMmH, startRow);

      doc.setFontSize(7);
      doc.setTextColor(120, 100, 80);
      doc.text(`${startRow + 1}\u2013${endRow}`, pageW - margin, pageH - 5, {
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
  doc.text(`Всего крестиков: ${totalStitches.toLocaleString()}`, margin, yPos);
  yPos += 5;

  const totalHours = speed > 0 ? totalStitches / speed : 0;
  const timeStr = speed > 0 ? formatTime(totalHours) : "\u2014";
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
  const symbolIconDataUrls = SYMBOLS.map(buildSymbolIconDataUrl);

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
      symbolIconDataUrls[i % symbolIconDataUrls.length],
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
    doc.text(`${c.count.toLocaleString()} кр.`, countX, yPos + 6.5);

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

  const pdfDataUrl = doc.output("datauristring");
  const pdfA = document.createElement("a");
  pdfA.href = pdfDataUrl;
  pdfA.download = "patterncraft-schema.pdf";
  document.body.appendChild(pdfA);
  pdfA.click();

  await new Promise<void>((resolve) =>
    setTimeout(() => {
      document.body.removeChild(pdfA);
      resolve();
    }, 300)
  );
}
