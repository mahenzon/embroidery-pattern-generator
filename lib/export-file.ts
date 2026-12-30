import type { Locale } from "./i18n/locale";
import type { PatternGrid } from "./color-processor";
import type { ExportRequest } from "./native/export";

export interface PdfRequest {
  format: "PDF";
  locale?: Locale;
  source: PatternGrid & { canvasCount: number };
  speed: number;
  totalStitches: number;
  firstTile: number;
  endTile: number;
}

export type FileRequest = ExportRequest | PdfRequest;

// The worker and the fallback use exactly the same writers. Keep jsPDF and
// the print fonts out of the chunks used for stitching apps and PNG.
export async function renderFile(request: FileRequest) {
  if (request.format === "PDF") {
    const { renderPdf } = await import("./pdf-export");
    return renderPdf(request);
  }
  const { exportChart } = await import("./native/export");
  return exportChart(request);
}
