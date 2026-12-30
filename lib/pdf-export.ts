import { jsPDF } from "jspdf";
import { encode } from "fast-png";
import { NOTO_SANS_REGULAR_BASE64, NOTO_SANS_BOLD_BASE64 } from "./fonts";
import { chartSections, formatTime, PDF_TILE } from "./pattern-rendering";
import { createPdfSymbols } from "./pdf-symbols";
import type { PdfRequest } from "./export-file";

function loadCyrillicFont(doc: jsPDF) {
  doc.addFileToVFS("NotoSans-Regular.ttf", NOTO_SANS_REGULAR_BASE64);
  doc.addFileToVFS("NotoSans-Bold.ttf", NOTO_SANS_BOLD_BASE64);
  doc.addFont("NotoSans-Regular.ttf", "NotoSans", "normal");
  doc.addFont("NotoSans-Bold.ttf", "NotoSans", "bold");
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

export async function renderPdf({
  source: previewData,
  speed,
  totalStitches,
  firstTile,
  endTile,
}: PdfRequest): Promise<Blob> {
  const { width, height } = previewData;
  const { sections, total: totalTiles } = chartSections(
    width,
    height,
    firstTile,
    endTile
  );
  const partial = firstTile > 0 || endTile < totalTiles;
  const doc = new jsPDF({
    orientation: "p",
    unit: "mm",
    format: "a4",
    compress: true,
    floatPrecision: 5,
  });

  loadCyrillicFont(doc);
  doc.setFont("NotoSans", "normal");

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 10;
  const usableW = pageW - margin * 2;

  const marks = createPdfSymbols(doc, previewData);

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
  const caption = partial
    ? `В этом файле фрагменты ${firstTile + 1}–${endTile} из ${totalTiles}`
    : "Нажмите на участок схемы, чтобы открыть его крупно";
  doc.text(`${width} × ${height} клеток · ${caption}`, margin, margin + 10);
  pageLink(
    doc,
    "Нитки и символы",
    pageW - margin,
    margin + 4,
    sections.length + 2
  );

  // The pattern already is an indexed image. Preserve one sample per cell,
  // even on tall charts, and let the PDF reader scale it on the page.
  // jsPDF decodes the intermediate PNG and compresses the PDF stream itself.
  const overview = encode(
    {
      width,
      height,
      channels: 1,
      data: previewData.pixelIndices,
      palette: previewData.colors.map(({ dmc }) => [dmc.r, dmc.g, dmc.b]),
    },
    { zlib: { level: 0 } }
  );
  doc.addImage(
    overview,
    "PNG",
    overviewX,
    overviewY,
    overviewMmW,
    overviewMmH,
    "overview",
    "FAST"
  );
  // Fine grid lines obscure the original thread colors on a dense overview.
  if (overviewCellMm >= 2)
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

  for (const { linkX, linkY, endX, endY, pageNumber } of sections) {
    doc.link(
      overviewX + linkX * overviewCellMm,
      overviewY + linkY * overviewCellMm,
      (endX - linkX) * overviewCellMm,
      (endY - linkY) * overviewCellMm,
      { pageNumber }
    );
  }

  // Detailed pages follow established printed-chart conventions: repeated
  // edge cells, global coordinates and stronger lines every ten stitches.
  const { width: tileWidth, height: tileHeight, overlap } = PDF_TILE;
  const tileGridX = margin + 8;
  const tileGridY = 24;
  const tileMaxW = pageW - tileGridX - margin;
  const tileMaxH = pageH - tileGridY - 19;
  const tileCellMm = Math.min(tileMaxW / tileWidth, tileMaxH / tileHeight);

  for (const { tileNumber, row, col, startX, startY, endX, endY } of sections) {
    if (tileNumber % 4 === 0)
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    doc.addPage();

    const actualW = endX - startX;
    const actualH = endY - startY;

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

    marks.drawTile(
      startX,
      startY,
      actualW,
      actualH,
      tileGridX,
      tileGridY,
      tileCellMm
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
        ? `Серая зона - нахлёст ${overlap} клеток, не вышивайте её повторно`
        : "Жирные линии и координаты отмечают каждый 10-й крестик";
    doc.text(footer, margin, pageH - 8);
    doc.text(`Лист ${row + 1}.${col + 1}`, pageW - margin, pageH - 8, {
      align: "right",
    });
    pageLink(doc, "К обзору", pageW / 2 + 19, margin + 3, 1);
  }

  drawLegend(doc, previewData, marks, speed, totalStitches);
  return doc.output("blob");
}

function pageLink(
  doc: jsPDF,
  label: string,
  right: number,
  y: number,
  pageNumber: number
) {
  doc.setFont("NotoSans", "normal");
  doc.setTextColor(160, 58, 35);
  doc.setFontSize(9);
  const x = right - doc.getTextWidth(label);
  doc.text(label, x, y);
  doc.setDrawColor(160, 58, 35);
  doc.setLineWidth(0.15);
  doc.line(x, y + 0.75, right, y + 0.75);
  doc.link(x - 1, y - 4, right - x + 2, 6, { pageNumber });
}

function drawLegend(
  doc: jsPDF,
  previewData: PdfRequest["source"],
  { symbols, drawLegendSymbol }: ReturnType<typeof createPdfSymbols>,
  speed: number,
  totalStitches: number
) {
  const { width, height, colors } = previewData;
  const totalColors = symbols.filter(Boolean).length;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 10;
  doc.addPage();
  pageLink(doc, "К обзору", pageW - margin, margin + 5, 1);
  doc.setTextColor(60, 40, 30);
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
  const borders = [
    tableLeft,
    symbolRight,
    swatchRight,
    numberRight,
    countRight,
    tableRight,
  ];
  let pageTop = yPos;

  function drawLegendHeader() {
    pageTop = yPos;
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
  }

  function drawLegendBorders() {
    doc.setDrawColor(160, 140, 120);
    doc.setLineWidth(0.3);
    for (const x of borders) doc.line(x, pageTop, x, yPos);
  }

  drawLegendHeader();
  for (let i = 0; i < colors.length; i++) {
    const c = colors[i];
    const mark = symbols[i];
    if (!mark) continue;
    if (yPos + rowH > pageH - margin) {
      drawLegendBorders();
      doc.addPage();
      pageLink(doc, "К обзору", pageW - margin, margin, 1);
      yPos = margin + 5;
      drawLegendHeader();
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
    doc.setLineWidth(0.15);
    doc.rect(symbolBoxX, symbolBoxY, symbolBoxSize, symbolBoxSize, "FD");
    drawLegendSymbol(mark.label, symbolBoxX, symbolBoxY, symbolBoxSize);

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

  drawLegendBorders();

  doc.setFontSize(7);
  doc.text(
    "DMC · craft-color-codes, MakeBead (makebead.com) · CC BY 4.0 · creativecommons.org/licenses/by/4.0/",
    margin,
    pageH - 5
  );
}
