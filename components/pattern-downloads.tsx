"use client";

import { toastMessage, useLanguage } from "./language";

import { useState, type Ref } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { PatternGrid } from "@/lib/color-processor";
import type { RGB } from "@/lib/fabric";
import { exampleTitle } from "@/lib/demo-images";
import { readSession } from "@/lib/pattern-state";
import { chartTiles, getRenderScale, PDF_TILE } from "@/lib/pattern-rendering";

const formats = ["PDF", "PNG", "SAGA", "Paradise"] as const;
type Format = (typeof formats)[number];

interface DownloadProps {
  pattern: PatternGrid;
  canvasCount: number;
  canvasColor: RGB;
  stitches: number;
  speed: number | null;
  pdfButton: Ref<HTMLButtonElement>;
  onEditSpeed: () => void;
}

export function PatternDownloads({
  pattern,
  canvasCount,
  canvasColor,
  stitches,
  speed,
  pdfButton,
  onEditSpeed,
}: DownloadProps) {
  const { t, locale } = useLanguage();
  const [exporting, setExporting] = useState<Format | null>(null);
  const [part, setPart] = useState(0);
  const { width, height, colors } = pattern;
  const { total } = chartTiles(width, height);
  const batchSize = 50;
  const parts = Math.ceil(total / batchSize);
  const first = part * batchSize;
  const end = Math.min(total, first + batchSize);
  const captions = {
    PDF: parts > 1 ? t.download.part(part + 1, parts) : t.download.print,
    PNG:
      getRenderScale(width, height, 20) < 8
        ? t.download.overview
        : t.download.symbols,
    SAGA: t.download.file(".saga"),
    Paradise: t.download.file(".dize"),
  };

  async function download(format: Format) {
    if (exporting) return;
    if (format === "SAGA" && !globalThis.crypto?.subtle) {
      toast.error(toastMessage((t) => t.download.https));
      return;
    }
    const title =
      format === "SAGA" || format === "Paradise"
        ? (exampleTitle(
            readSession("patterncraft-demo-id"),
            locale,
            t.home.designs
          ) ??
          readSession("patterncraft-image-name") ??
          "")
        : "";
    const id = toast.loading(toastMessage((t) => t.download.preparing(format)));
    setExporting(format);
    try {
      const data = {
        width,
        height,
        colors,
        pixelIndices: pattern.pixelIndices,
        canvasCount,
      };
      const { exportPNG, downloadChart } = await import("@/lib/pattern-export");
      if (format === "PNG") await exportPNG(data);
      else if (format === "PDF") {
        if (speed === null) throw new Error("Missing stitching speed");
        await downloadChart({
          format,
          locale,
          source: data,
          speed,
          totalStitches: stitches,
          firstTile: first,
          endTile: end,
        });
      } else
        await downloadChart({
          format,
          locale,
          source: {
            ...data,
            canvasColor,
            title,
          },
        });
      toast.success(
        toastMessage((t) =>
          format === "PDF" && parts > 1
            ? `${t.download.pdfReady} ${t.download.sections(first + 1, end, total)}`
            : t.download.ready(format)
        ),
        { id }
      );
    } catch {
      toast.error(
        toastMessage((t) => t.download.error(format)),
        { id }
      );
    } finally {
      setExporting(null);
    }
  }

  return (
    <section className="@container flex min-w-0 flex-col gap-3 rounded-2xl border bg-card p-4 shadow-xs">
      <h2 className="font-serif text-xl leading-tight font-bold tracking-tight">
        {t.download.title}
      </h2>
      {parts > 1 && (
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium @[28rem]:flex-row @[28rem]:items-center @[28rem]:justify-between">
          {t.download.pdfPart}
          <select
            className="min-h-11 w-full min-w-0 rounded-lg border border-input bg-card px-2 tabular-nums @[28rem]:w-auto"
            disabled={!!exporting}
            value={part}
            onChange={(e) => setPart(Number(e.target.value))}
          >
            {Array.from({ length: parts }, (_, i) => (
              <option key={i} value={i}>
                {t.download.sections(
                  i * batchSize + 1,
                  Math.min(total, (i + 1) * batchSize),
                  total
                )}
              </option>
            ))}
          </select>
        </label>
      )}
      {speed === null && (
        <div className="flex flex-wrap items-center justify-between gap-x-2 rounded-lg bg-secondary px-3 text-sm text-secondary-foreground">
          {t.download.needSpeed}
          <Button variant="link" className="px-0" onClick={onEditSpeed}>
            {t.download.setSpeed}
          </Button>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2 @[32rem]:grid-cols-4">
        {formats.map((format) => (
          <Button
            key={format}
            ref={format === "PDF" ? pdfButton : undefined}
            variant={format === "PDF" ? "default" : "outline"}
            disabled={!!exporting || (format === "PDF" && speed === null)}
            aria-busy={exporting === format}
            aria-label={`${t.download.download} ${format}`}
            aria-describedby={`download-${format}`}
            className="min-h-16 min-w-0 flex-col gap-1 px-1 py-2 whitespace-normal [overflow-wrap:anywhere] aria-busy:opacity-100"
            onClick={() => download(format)}
          >
            <span className="flex max-w-full flex-wrap items-center justify-center gap-1.5 font-semibold">
              {exporting === format ? (
                <Loader2 className="motion-safe:animate-spin" />
              ) : (
                <Download />
              )}
              {exporting === format ? t.download.busy : format}
            </span>
            <span
              id={`download-${format}`}
              className={
                format === "PDF"
                  ? "text-xs font-normal"
                  : "text-xs font-normal text-muted-foreground"
              }
            >
              {captions[format]}
            </span>
          </Button>
        ))}
      </div>
      <div className="space-y-1.5 text-xs leading-relaxed text-pretty text-muted-foreground">
        <p>
          {t.download.pdf} {total > 1 && t.download.overlap(PDF_TILE.overlap)}
        </p>
        <p>{t.download.other}</p>
      </div>
    </section>
  );
}
