import jsPDF from "jspdf";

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

function buildGridCanvas(
  width: number,
  height: number,
  pixelIndices: number[],
  colors: SerializedPaletteColor[],
  cellSizePx: number
): HTMLCanvasElement {
  const gridCanvasW = width * cellSizePx;
  const gridCanvasH = height * cellSizePx;

  const gridCanvas = document.createElement("canvas");
  gridCanvas.width = gridCanvasW;
  gridCanvas.height = gridCanvasH;
  const gctx = gridCanvas.getContext("2d")!;
  gctx.imageSmoothingEnabled = false;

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
  gctx.drawImage(offscreen, 0, 0, gridCanvasW, gridCanvasH);

  const fontSize = Math.max(3, Math.round(cellSizePx * 0.55));
  gctx.font = `bold ${fontSize}px "Courier New", monospace`;
  gctx.textAlign = "center";
  gctx.textBaseline = "middle";
  const halfPx = cellSizePx / 2;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const ci = pixelIndices[idx];
      const c = colors[ci];
      const symbol = SYMBOLS[ci % SYMBOLS.length];
      const lum = pixelLuminance(c.dmc.r, c.dmc.g, c.dmc.b);
      gctx.fillStyle = lum > 140 ? "#1a1a1a" : "#f5f5f5";
      gctx.fillText(
        symbol,
        x * cellSizePx + halfPx,
        y * cellSizePx + halfPx + 1
      );
    }
  }

  const minorLineWidth = 1;
  const majorLineWidth = 2;

  gctx.beginPath();
  gctx.strokeStyle = "#d4c8b8";
  gctx.lineWidth = minorLineWidth;
  for (let x = 0; x <= width; x++) {
    gctx.moveTo(x * cellSizePx, 0);
    gctx.lineTo(x * cellSizePx, gridCanvasH);
  }
  for (let y = 0; y <= height; y++) {
    gctx.moveTo(0, y * cellSizePx);
    gctx.lineTo(gridCanvasW, y * cellSizePx);
  }
  gctx.stroke();

  gctx.beginPath();
  gctx.strokeStyle = "#6b5a48";
  gctx.lineWidth = majorLineWidth;
  for (let x = 0; x <= width; x += 10) {
    gctx.moveTo(x * cellSizePx, 0);
    gctx.lineTo(x * cellSizePx, gridCanvasH);
  }
  for (let y = 0; y <= height; y += 10) {
    gctx.moveTo(0, y * cellSizePx);
    gctx.lineTo(gridCanvasW, y * cellSizePx);
  }
  gctx.stroke();

  return gridCanvas;
}

export function exportPNG(previewData: PreviewData): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const { width, height, pixelIndices, colors } = previewData;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Failed to get canvas context"));
        return;
      }

      const imgData = ctx.createImageData(width, height);
      const out = imgData.data;
      for (let i = 0; i < pixelIndices.length; i++) {
        const ci = pixelIndices[i];
        const c = colors[ci];
        const pi = i * 4;
        out[pi] = c.dmc.r;
        out[pi + 1] = c.dmc.g;
        out[pi + 2] = c.dmc.b;
        out[pi + 3] = 255;
      }
      ctx.putImageData(imgData, 0, 0);

      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error("Failed to create PNG blob"));
          return;
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "patterncraft-schema.png";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        resolve();
      }, "image/png");
    } catch (e) {
      reject(e);
    }
  });
}

export function exportPDF(
  previewData: PreviewData,
  speed: number,
  totalStitches: number
): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const { width, height, pixelIndices, colors } = previewData;
      const totalColors = colors.length;

      const doc = new jsPDF({
        orientation: width > height ? "l" : "p",
        unit: "mm",
      });
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const margin = 10;
      const usableW = pageW - margin * 2;
      const usableH = pageH - margin * 2;

      const cellSizePx = 8;
      const gridCanvas = buildGridCanvas(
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
          gridCanvas.toDataURL("image/png"),
          "PNG",
          margin,
          margin,
          gridMmW,
          gridMmH
        );
      } else {
        const numPages = Math.ceil(height / cellsPerPageH);
        for (let p = 0; p < numPages; p++) {
          if (p > 0) doc.addPage();

          const startRow = p * cellsPerPageH;
          const endRow = Math.min(startRow + cellsPerPageH, height);
          const tileH = endRow - startRow;

          const tileCanvas = document.createElement("canvas");
          tileCanvas.width = gridCanvas.width;
          tileCanvas.height = tileH * cellSizePx;
          const tileCtx = tileCanvas.getContext("2d")!;
          tileCtx.drawImage(
            gridCanvas,
            0,
            startRow * cellSizePx,
            gridCanvas.width,
            tileH * cellSizePx,
            0,
            0,
            gridCanvas.width,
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

          doc.setFontSize(7);
          doc.setTextColor(120, 100, 80);
          doc.text(
            `${startRow + 1}\u2013${endRow}`,
            pageW - margin,
            pageH - 5,
            { align: "right" }
          );
        }
      }

      doc.addPage();
      let yPos = margin + 5;

      doc.setFontSize(16);
      doc.setFont("helvetica", "bold");
      doc.text("Цвета и символы", margin, yPos);
      yPos += 10;

      const cc = previewData.canvasCount;
      const widthCm = (width / cc) * 2.54;
      const heightCm = (height / cc) * 2.54;

      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");
      doc.text(`Размер схемы: ${width}\u00D7${height} крестиков`, margin, yPos);
      yPos += 5;
      doc.text(
        `Размер на канве ${cc} ct: ${widthCm.toFixed(1)}\u00D7${heightCm.toFixed(1)} см`,
        margin,
        yPos
      );
      yPos += 5;
      doc.text(`Количество цветов: ${totalColors}`, margin, yPos);
      yPos += 5;
      doc.text(
        `Всего крестиков: ${totalStitches.toLocaleString()}`,
        margin,
        yPos
      );
      yPos += 5;

      const totalHours = speed > 0 ? totalStitches / speed : 0;
      const timeStr = speed > 0 ? formatTime(totalHours) : "\u2014";
      doc.text(`Скорость: ${speed} кр./час`, margin, yPos);
      yPos += 5;
      doc.setFont("helvetica", "bold");
      doc.text(`Оценка времени: ${timeStr}`, margin, yPos);
      yPos += 10;
      doc.setFont("helvetica", "normal");

      const cellH = 7;
      const swatchSize = 5;
      const symOffsetX = 1.5;
      const textX = margin + swatchSize + 4;
      const countX = textX + 42;
      const nameX = countX + 22;

      for (let i = 0; i < colors.length; i++) {
        const c = colors[i];
        if (yPos + cellH > pageH - margin) {
          doc.addPage();
          yPos = margin + 5;
        }

        const symbol = SYMBOLS[i % SYMBOLS.length];

        doc.setFillColor(c.dmc.r, c.dmc.g, c.dmc.b);
        doc.rect(margin, yPos, swatchSize, swatchSize, "F");
        doc.setDrawColor(160, 140, 120);
        doc.rect(margin, yPos, swatchSize, swatchSize, "S");

        doc.setFontSize(9);
        doc.setFont("helvetica", "bold");
        doc.text(c.dmc.number, textX, yPos + 4);

        doc.setFontSize(8);
        doc.setFont("helvetica", "normal");
        doc.text(`${c.count} кр.`, countX, yPos + 4);

        doc.setFontSize(7);
        doc.setTextColor(100, 80, 60);
        doc.text(c.dmc.name, nameX, yPos + 4);
        doc.setTextColor(0, 0, 0);

        doc.setFontSize(9);
        doc.setFont("courier", "bold");
        const symCol =
          pixelLuminance(c.dmc.r, c.dmc.g, c.dmc.b) > 140
            ? "#333333"
            : "#ffffff";
        doc.setTextColor(
          parseInt(symCol.slice(1, 3), 16),
          parseInt(symCol.slice(3, 5), 16),
          parseInt(symCol.slice(5, 7), 16)
        );
        doc.text(symbol, margin + symOffsetX, yPos + 3.5);
        doc.setTextColor(0, 0, 0);

        yPos += cellH + 2;
      }

      const pdfBlob = doc.output("blob");
      const pdfUrl = URL.createObjectURL(pdfBlob);
      const pdfA = document.createElement("a");
      pdfA.href = pdfUrl;
      pdfA.download = "patterncraft-schema.pdf";
      document.body.appendChild(pdfA);
      pdfA.click();
      document.body.removeChild(pdfA);
      resolve();
    } catch (e) {
      reject(e);
    }
  });
}
