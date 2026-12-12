import type jsPDF from "jspdf";
import type { PatternGrid } from "./color-processor";
import { PDF_TILE } from "./pattern-rendering";
import { getPatternSymbols, SYMBOL_SIZE } from "./stitch-symbols";

type RGB = [number, number, number];

// Light tints keep black ink legible even in a grayscale printout of an
// overlap. The overview and the DMC swatches retain their original colors.
function backgrounds({ colors }: PatternGrid) {
  const tint = (v: number) => Math.round(255 + (v - 255) * 0.36);
  const shade = (v: number) => Math.round(v * 0.85);
  return colors.map(({ dmc }) => {
    const normal: RGB =
      dmc.number === "canvas"
        ? [255, 255, 255]
        : [tint(dmc.r), tint(dmc.g), tint(dmc.b)];
    const [r, g, b] = normal;
    const shaded: RGB = [shade(r), shade(g), shade(b)];
    return { normal, shaded };
  });
}

export function createPdfSymbols(doc: jsPDF, grid: PatternGrid) {
  const { width, pixelIndices, colors } = grid;
  const symbols = getPatternSymbols(colors);
  const fills = backgrounds(grid);

  // Store each vector mark once. In advanced mode the same top-left
  // coordinates work for SVG, the form's bounding box and the printed grid.
  doc.advancedAPI(() => {
    for (const mark of symbols) {
      if (!mark) continue;
      const commands = mark.path.split(/(?=[MLC])/).map((part) => ({
        op: part[0].toLowerCase(),
        c: part.slice(1).split(" ").map(Number),
      }));
      doc.beginFormObject(0, 0, SYMBOL_SIZE, SYMBOL_SIZE, doc.unitMatrix);
      doc.setFillColor(0, 0, 0);
      doc.path(commands).fillEvenOdd();
      doc.endFormObject(mark.label);
    }
  });

  function stamp(label: string, x: number, y: number, size: number) {
    const scale = size / SYMBOL_SIZE;
    doc.doFormObject(label, doc.Matrix(scale, 0, 0, scale, x, y));
  }

  function drawTile(
    startX: number,
    startY: number,
    columns: number,
    rows: number,
    left: number,
    top: number,
    size: number
  ) {
    const overlapX = startX ? PDF_TILE.overlap : 0;
    const overlapY = startY ? PDF_TILE.overlap : 0;
    doc.advancedAPI(() => {
      for (let row = 0; row < rows; row++) {
        const offset = (startY + row) * width + startX;
        const y = top + row * size;
        for (let col = 0; col < columns; ) {
          const index = pixelIndices[offset + col];
          const mark = symbols[index];
          const repeat = row < overlapY || col < overlapX;
          // Paint same-color runs together, splitting at the overlap boundary.
          const limit = col < overlapX ? Math.min(overlapX, columns) : columns;
          let end = col + 1;
          while (end < limit && pixelIndices[offset + end] === index) end++;
          if (mark || repeat) {
            doc.setFillColor(
              ...(repeat ? fills[index].shaded : fills[index].normal)
            );
            doc.rect(left + col * size, y, (end - col) * size, size, "F");
          }
          if (mark) {
            for (let i = col; i < end; i++)
              stamp(mark.label, left + i * size, y, size);
          }
          col = end;
        }
      }
    });
  }

  function drawLegendSymbol(label: string, x: number, y: number, size: number) {
    doc.advancedAPI(() => stamp(label, x, y, size));
  }

  return { symbols, drawTile, drawLegendSymbol };
}
