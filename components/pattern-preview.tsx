"use client";

import { useState } from "react";
import { ArrowLeft, Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChartViewport } from "./chart-viewport";
import type { ProcessResult } from "@/lib/color-processor";
import type { RGB } from "@/lib/native/chart";
import { goToStep, readSession, writeSession } from "@/lib/pattern-state";
import {
  chartTiles,
  formatTime,
  getRenderScale,
  symbolInk,
} from "@/lib/pattern-rendering";
import { getPatternSymbols, SYMBOL_SIZE } from "@/lib/stitch-symbols";

const validSpeed = (n: number) => Number.isInteger(n) && n >= 1 && n <= 500;
const formats = ["PNG", "PDF", "SAGA", "Paradise"] as const;
type Format = (typeof formats)[number];

export function PatternPreview({
  pattern,
  canvasCount,
  canvasColor,
}: {
  pattern: ProcessResult;
  canvasCount: number;
  canvasColor: RGB;
}) {
  const [speedText, setSpeed] = useState(() => {
    const saved = Number(readSession("patterncraft-preview-speed"));
    return validSpeed(saved) ? String(saved) : "100";
  });
  const speed = Number(speedText);
  const [exporting, setExporting] = useState<Format | null>(null);
  const [part, setPart] = useState(0);
  const { width, height, colors } = pattern;
  const symbols = getPatternSymbols(colors);
  const threads = colors.filter((c) => c.dmc.number !== "canvas");
  const stitches = threads.reduce((sum, c) => sum + c.count, 0);
  const { total } = chartTiles(width, height);
  const batchSize = 50;
  const parts = Math.ceil(total / batchSize);
  const summary = getRenderScale(width, height, 20) < 8;

  async function download(format: Format) {
    if (exporting) return;
    if (format === "SAGA" && !globalThis.crypto?.subtle) {
      toast.error("Для экспорта SAGA откройте сайт по HTTPS или на localhost.");
      return;
    }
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
      const { exportPNG, exportPDF, downloadChart } =
        await import("@/lib/pattern-export");
      if (format === "PNG") await exportPNG(data);
      else if (format === "PDF")
        await exportPDF(
          data,
          speed,
          stitches,
          part * batchSize,
          Math.min(total, (part + 1) * batchSize)
        );
      else
        await downloadChart({
          format,
          source: {
            ...data,
            canvasColor,
            title: readSession("patterncraft-image-name") ?? "",
          },
        });
      toast.success(`Файл ${format} готов`, { id });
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
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Предпросмотр схемы
        </h1>
        <Button variant="outline" size="sm" onClick={() => goToStep("colors")}>
          <ArrowLeft data-icon="inline-start" />
          Назад
        </Button>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-4">
          <ChartViewport pattern={pattern} />
          <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
            <h2 className="text-sm font-semibold">Скачать схему</h2>
            <div className="grid grid-cols-2 gap-2">
              {formats.map((format) => (
                <Button
                  key={format}
                  variant={format === "PDF" ? "default" : "outline"}
                  disabled={
                    !!exporting || (format === "PDF" && !validSpeed(speed))
                  }
                  aria-busy={exporting === format}
                  aria-label={`Скачать ${format}`}
                  className="px-2"
                  onClick={() => download(format)}
                >
                  {exporting === format ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Download data-icon="inline-start" />
                  )}
                  {exporting === format ? "Готовим…" : format}
                </Button>
              ))}
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Для Cross Stitch Saga выберите .saga, для Cross Stitch Paradise —
              .dize. В обоих файлах схема целиком. Для открытия .dize может
              понадобиться Paradise PRO.
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              PNG{" "}
              {summary
                ? "содержит общий вид без символов"
                : "содержит сетку с символами"}
              . В PDF есть обзор, фрагменты для печати и список ниток DMC. Всего
              фрагментов — {total}.
            </p>
            {parts > 1 && (
              <label className="flex flex-wrap items-center gap-2 text-sm">
                Скачайте PDF по частям
                <select
                  className="rounded border bg-card p-2"
                  disabled={!!exporting}
                  value={part}
                  onChange={(e) => setPart(Number(e.target.value))}
                >
                  {Array.from({ length: parts }, (_, i) => (
                    <option key={i} value={i}>
                      Фрагменты {i * batchSize + 1}–
                      {Math.min(total, (i + 1) * batchSize)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-4">
          <section className="flex flex-col gap-3 rounded-xl border bg-card p-4 text-sm">
            <div className="flex items-center justify-between text-base">
              <strong>
                {width} × {height}
              </strong>
              <span>
                {((width * 2.54) / canvasCount).toFixed(1)} ×{" "}
                {((height * 2.54) / canvasCount).toFixed(1)} см
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Канва {canvasCount} ct</span>
              <strong>{stitches.toLocaleString("ru-RU")} кр.</strong>
            </div>
            <label className="flex items-center justify-between gap-2 border-t pt-3">
              Скорость, кр./час
              <Input
                type="number"
                min={1}
                max={500}
                step={1}
                inputMode="numeric"
                className="w-24 text-center"
                aria-invalid={!validSpeed(speed)}
                value={speedText}
                onChange={(e) => {
                  setSpeed(e.target.value);
                  if (validSpeed(Number(e.target.value))) {
                    try {
                      writeSession({
                        "patterncraft-preview-speed": e.target.value,
                      });
                    } catch {
                      toast.error("Не удалось запомнить скорость.");
                    }
                  }
                }}
              />
            </label>
            {!validSpeed(speed) ? (
              <p role="alert" className="text-xs text-destructive">
                Введите целое число от 1 до 500 для расчёта времени и экспорта
                PDF.
              </p>
            ) : (
              <div
                className="flex justify-between rounded-lg bg-secondary px-3 py-2 text-secondary-foreground"
                aria-live="polite"
              >
                Время вышивки<strong>{formatTime(stitches, speed)}</strong>
              </div>
            )}
          </section>
          <section className="rounded-xl border bg-card p-4">
            <h2 className="mb-3 text-sm font-semibold">
              Нитки DMC ({threads.length})
            </h2>
            <div className="flex max-h-80 flex-col gap-2 overflow-auto">
              {colors.map(({ dmc, count }, i) =>
                symbols[i] === null ? null : (
                  <div key={dmc.number} className="flex items-center gap-2">
                    <span
                      className="grid size-8 shrink-0 place-items-center rounded-lg border"
                      style={{
                        backgroundColor: `rgb(${dmc.r},${dmc.g},${dmc.b})`,
                        color: symbolInk(dmc),
                      }}
                    >
                      <svg
                        viewBox={`0 0 ${SYMBOL_SIZE} ${SYMBOL_SIZE}`}
                        role="img"
                        aria-label={`Символ ${symbols[i].label}`}
                        fill="currentColor"
                        fillRule="evenodd"
                      >
                        <path d={symbols[i].path} />
                      </svg>
                    </span>
                    <div className="min-w-0 text-xs">
                      <strong>{dmc.number}</strong>
                      <p
                        className="truncate text-muted-foreground"
                        title={dmc.name}
                      >
                        {dmc.name}
                      </p>
                    </div>
                    <span className="ml-auto shrink-0 pr-1 text-xs tabular-nums">
                      {count.toLocaleString("ru-RU")} кр.
                    </span>
                  </div>
                )
              )}
            </div>
          </section>
        </div>
      </div>
      <Button
        className="self-center"
        variant="link"
        onClick={() => goToStep("upload")}
      >
        Создать ещё одну схему
      </Button>
    </div>
  );
}
