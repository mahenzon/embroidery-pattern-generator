"use client";

import { useState, type Ref } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { PatternGrid } from "@/lib/color-processor";
import type { RGB } from "@/lib/native/chart";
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
  const [exporting, setExporting] = useState<Format | null>(null);
  const [part, setPart] = useState(0);
  const { width, height, colors } = pattern;
  const { total } = chartTiles(width, height);
  const batchSize = 50;
  const parts = Math.ceil(total / batchSize);
  const first = part * batchSize;
  const end = Math.min(total, first + batchSize);
  const captions = {
    PDF: parts > 1 ? `Часть ${part + 1} из ${parts}` : "Для печати",
    PNG: getRenderScale(width, height, 20) < 8 ? "Общий вид" : "С символами",
    SAGA: "Файл .saga",
    Paradise: "Файл .dize",
  };

  async function download(format: Format) {
    if (exporting) return;
    if (format === "SAGA" && !globalThis.crypto?.subtle) {
      toast.error("Для экспорта SAGA откройте сайт по HTTPS или на localhost.");
      return;
    }
    const title =
      format === "SAGA" || format === "Paradise"
        ? (readSession("patterncraft-image-name") ?? "")
        : "";
    const id = toast.loading(`Подготовка ${format}…`);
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
          source: data,
          speed,
          totalStitches: stitches,
          firstTile: first,
          endTile: end,
        });
      } else
        await downloadChart({
          format,
          source: {
            ...data,
            canvasColor,
            title,
          },
        });
      toast.success(
        format === "PDF" && parts > 1
          ? `PDF готов. Фрагменты ${first + 1}–${end} из ${total}`
          : `Файл ${format} готов`,
        { id }
      );
    } catch {
      toast.error(
        `Ошибка при создании ${format}. Попробуйте уменьшить размер схемы.`,
        { id }
      );
    } finally {
      setExporting(null);
    }
  }

  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4">
      <h2 className="text-sm font-semibold">Скачать схему</h2>
      {parts > 1 && (
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium sm:flex-row sm:items-center sm:justify-between">
          Часть PDF
          <select
            className="min-h-11 w-full min-w-0 rounded-lg border border-input bg-card px-2 tabular-nums sm:w-auto"
            disabled={!!exporting}
            value={part}
            onChange={(e) => setPart(Number(e.target.value))}
          >
            {Array.from({ length: parts }, (_, i) => (
              <option key={i} value={i}>
                Фрагменты {i * batchSize + 1}–
                {Math.min(total, (i + 1) * batchSize)} из {total}
              </option>
            ))}
          </select>
        </label>
      )}
      {speed === null && (
        <div className="flex flex-wrap items-center justify-between gap-x-2 rounded-lg bg-secondary px-3 text-sm text-secondary-foreground">
          Для PDF нужна скорость вышивки.
          <Button variant="link" className="px-0" onClick={onEditSpeed}>
            Указать скорость
          </Button>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {formats.map((format) => (
          <Button
            key={format}
            ref={format === "PDF" ? pdfButton : undefined}
            variant={format === "PDF" ? "default" : "outline"}
            disabled={!!exporting || (format === "PDF" && speed === null)}
            aria-busy={exporting === format}
            aria-label={`Скачать ${format}`}
            aria-describedby={`download-${format}`}
            className="min-w-0 flex-col gap-0.5 px-1 py-2 whitespace-normal [overflow-wrap:anywhere]"
            onClick={() => download(format)}
          >
            <span className="flex max-w-full flex-wrap items-center justify-center gap-1.5 font-semibold">
              {exporting === format ? (
                <Loader2 className="motion-safe:animate-spin" />
              ) : (
                <Download />
              )}
              {exporting === format ? "Готовим…" : format}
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
      <div className="space-y-1.5 text-xs leading-relaxed text-muted-foreground">
        <p>
          В PDF есть обзор со ссылками на фрагменты и список ниток DMC.{" "}
          {total > 1 &&
            `Соседние фрагменты перекрываются на ${PDF_TILE.overlap} клеток. Не вышивайте их дважды.`}
        </p>
        <p>
          PNG, SAGA и Paradise содержат всю схему. Для открытия .dize может
          понадобиться Paradise PRO.
        </p>
      </div>
    </section>
  );
}
