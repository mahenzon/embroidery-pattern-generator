"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Palette,
  RotateCcw,
  Settings2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "@/components/ui/accordion";
import { Skeleton } from "@/components/ui/skeleton";
import { readCrop, sampleCrop } from "@/lib/source-image";
import {
  paletteSettingsSchema,
  readSettings,
  sizeSettingsSchema,
  writeSession,
} from "@/lib/pattern-state";
import type { ProcessResult } from "@/lib/color-processor";
import type { PatternRequest } from "@/lib/pattern.worker";

const PatternPreview = dynamic(
  () => import("./pattern-preview").then((m) => m.PatternPreview),
  {
    loading: () => <Skeleton className="h-96" />,
  }
);

const defaults = {
  numColors: 12,
  detailThreshold: 4,
  colorFrequencies: {} as Record<string, number>,
};
type Settings = typeof defaults;

function usePattern(settings: Settings) {
  const router = useRouter();
  const [source] = useState(readCrop);
  const [size] = useState(() =>
    readSettings("patterncraft-size-settings", sizeSettingsSchema)
  );
  const [output, setOutput] = useState<{
    settings: Settings;
    pattern: ProcessResult;
  } | null>(null);
  const [failed, setFailed] = useState<Settings | null>(null);
  useEffect(() => {
    if (!source || !size) {
      router.replace(source ? "/upload?step=size" : "/upload");
      return;
    }
    let cancelled = false;
    let worker: Worker | undefined;
    function fail() {
      if (cancelled) return;
      setFailed(settings);
      toast.error(
        "Не удалось построить схему. Уменьшите размер или откройте фото заново."
      );
    }
    const timer = setTimeout(async () => {
      try {
        const { width, height, canvasColor, embroiderCanvas } = size;
        const canvas = await sampleCrop(source, width, height);
        if (cancelled) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas unavailable");
        const request: PatternRequest = {
          image: ctx.getImageData(0, 0, width, height),
          numColors: settings.numColors,
          options: {
            canvasColor: { ...canvasColor, number: "canvas", name: "Канва" },
            ignoreCanvas: !embroiderCanvas,
            minIslandSize: settings.detailThreshold,
            colorFrequencies: settings.colorFrequencies,
          },
        };
        // Some embedded browsers prevent worker creation. Fall back to the
        // same processor with the sampled bitmap in those environments.
        async function fallback() {
          if (cancelled) return;
          worker?.terminate();
          try {
            const { processImage } = await import("@/lib/color-processor");
            if (cancelled) return;
            const image = ctx!.getImageData(0, 0, width, height);
            const pattern = processImage(
              image,
              request.numColors,
              request.options
            );
            setOutput({ settings, pattern });
          } catch {
            fail();
          }
        }
        try {
          worker = new Worker(
            new URL("../lib/pattern.worker.ts", import.meta.url),
            { type: "module" }
          );
          worker.onmessage = ({ data }: MessageEvent<ProcessResult>) => {
            worker?.terminate();
            if (!cancelled) setOutput({ settings, pattern: data });
          };
          worker.onerror = (event) => {
            event.preventDefault();
            void fallback();
          };
          worker.postMessage(request, [request.image.data.buffer]);
        } catch {
          await fallback();
        }
      } catch {
        fail();
      }
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      worker?.terminate();
    };
  }, [source, size, settings, router]);
  return {
    size,
    pattern: output?.pattern,
    busy: output?.settings !== settings && failed !== settings,
    failed: failed === settings,
  };
}

export function PaletteConfig({ preview }: { preview: boolean }) {
  const router = useRouter();
  const [settings, setSettings] = useState(
    () =>
      readSettings("patterncraft-palette-settings", paletteSettingsSchema) ??
      defaults
  );
  const { numColors, detailThreshold, colorFrequencies } = settings;
  const { size, pattern, busy, failed } = usePattern(settings);
  const canvas = useRef<HTMLCanvasElement>(null);
  const threads =
    pattern?.colors.filter((c) => c.dmc.number !== "canvas") ?? [];
  const stitches = threads.reduce((sum, c) => sum + c.count, 0);
  const canPreview = !!pattern && !busy && !failed && stitches > 0;
  const showingPreview = preview && canPreview;

  useEffect(() => {
    if (pattern && !showingPreview)
      canvas.current?.getContext("2d")?.putImageData(pattern.imageData, 0, 0);
  }, [pattern, showingPreview]);

  useEffect(() => {
    if (preview && !busy && !canPreview) router.replace("/upload?step=colors");
  }, [preview, busy, canPreview, router]);

  function navigate(step: "size" | "preview") {
    try {
      const data = paletteSettingsSchema.parse(settings);
      writeSession({
        "patterncraft-palette-settings": JSON.stringify(data),
        "patterncraft-preview": null,
      });
    } catch {
      toast.error("Не удалось сохранить настройки палитры.");
      if (step === "preview") return;
    }
    router.push(`/upload?step=${step}`);
  }
  if (!size || (preview && busy))
    return <Skeleton className="h-96" aria-label="Строим схему" />;
  if (showingPreview)
    return (
      <PatternPreview
        pattern={pattern}
        canvasCount={size.canvasCount}
        canvasColor={size.canvasColor}
      />
    );
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
        Палитра цветов
      </h1>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="flex flex-col gap-3 lg:sticky lg:top-20">
          <div
            className="relative grid h-[clamp(200px,35dvh,350px)] place-items-center overflow-hidden rounded-xl border bg-muted p-3 lg:h-[460px]"
            aria-busy={busy}
          >
            {pattern ? (
              <canvas
                ref={canvas}
                width={pattern.width}
                height={pattern.height}
                aria-label="Схема в цветах DMC"
                className="size-full min-h-0 min-w-0 object-contain"
                style={{ imageRendering: "pixelated" }}
              />
            ) : (
              <Skeleton className="size-full" />
            )}
            {busy && (
              <span
                role="status"
                className="absolute rounded-full border bg-card px-4 py-2 text-sm shadow-sm"
              >
                Подбираем цвета…
              </span>
            )}
            {failed && (
              <p
                role="alert"
                className="absolute inset-0 grid place-items-center bg-card p-5 text-center text-sm"
              >
                Не удалось построить схему. Вернитесь к размеру или выберите
                другое фото.
              </p>
            )}
          </div>
          <div
            className="flex flex-wrap justify-between gap-2 text-sm tabular-nums"
            aria-live="polite"
          >
            <span>
              {size.width} × {size.height} клеток
            </span>
            {canPreview && (
              <strong>{stitches.toLocaleString("ru-RU")} крестиков</strong>
            )}
          </div>
          {!failed && !busy && !stitches && (
            <div
              role="status"
              className="flex flex-col items-center gap-2 rounded-xl border bg-card p-4 text-center text-sm"
            >
              <div className="grid size-10 place-items-center rounded-full bg-muted">
                <Palette className="size-5" />
              </div>
              Схема пуста. Верните исключённые цвета, уменьшите порог или
              включите «Вышивать канву».
            </div>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-4 rounded-2xl border bg-card p-4 sm:p-6">
          <label className="flex flex-col gap-2">
            <span className="flex items-center justify-between text-sm font-semibold">
              Максимум цветов DMC
              <strong className="text-lg tabular-nums text-primary">
                {numColors}
              </strong>
            </span>
            <input
              type="range"
              min={1}
              max={50}
              aria-label="Количество цветов DMC"
              value={numColors}
              onChange={(e) =>
                setSettings({ ...settings, numColors: Number(e.target.value) })
              }
              className="h-6 w-full accent-primary"
            />
            <span className="flex justify-between text-xs text-muted-foreground">
              <span>1 · Проще вышивать</span>
              <span>50 · Больше оттенков</span>
            </span>
          </label>
          <Accordion defaultValue={[]}>
            <AccordionItem value="advanced">
              <AccordionTrigger className="gap-2">
                <Settings2 className="size-4" />
                Расширенные настройки
              </AccordionTrigger>
              <AccordionContent>
                <div className="flex flex-col gap-3 pt-2">
                  <label className="flex flex-col gap-1">
                    <span className="flex justify-between">
                      Порог детализации<strong>{detailThreshold}</strong>
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={20}
                      aria-label="Порог детализации"
                      value={detailThreshold}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          detailThreshold: Number(e.target.value),
                        })
                      }
                      className="h-6 w-full accent-primary"
                    />
                    <span className="text-xs text-muted-foreground">
                      {detailThreshold === 1
                        ? "Все детали сохраняются."
                        : `Группы меньше ${detailThreshold} клеток объединяются с соседними участками.`}
                    </span>
                  </label>
                  {!!pattern?.availableThreads.length && (
                    <>
                      <p className="text-sm font-semibold">Частота цветов</p>
                      <p className="text-xs text-muted-foreground">
                        0% исключает нить. Освободившиеся клетки займёт
                        ближайший оставшийся цвет.
                      </p>
                      <div className="max-h-60 overflow-y-auto pr-2">
                        {pattern.availableThreads.map(({ dmc }) => {
                          const freq = colorFrequencies[dmc.number] ?? 100;
                          return (
                            <label
                              key={dmc.number}
                              className="flex min-h-10 items-center gap-2 text-xs"
                            >
                              <span
                                className="size-5 shrink-0 rounded border"
                                style={{
                                  backgroundColor: `rgb(${dmc.r},${dmc.g},${dmc.b})`,
                                }}
                              />
                              <strong className="w-10">{dmc.number}</strong>
                              <input
                                type="range"
                                min={0}
                                max={100}
                                aria-label={`Частота цвета DMC ${dmc.number}`}
                                value={freq}
                                onChange={(e) =>
                                  setSettings({
                                    ...settings,
                                    colorFrequencies: {
                                      ...colorFrequencies,
                                      [dmc.number]: Number(e.target.value),
                                    },
                                  })
                                }
                                className="h-6 min-w-0 flex-1 accent-primary"
                              />
                              <span className="w-10 text-right tabular-nums">
                                {freq}%
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setSettings({
                        ...settings,
                        detailThreshold: 4,
                        colorFrequencies: {},
                      })
                    }
                  >
                    <RotateCcw data-icon="inline-start" />
                    Сбросить настройки
                  </Button>
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
          <div className="flex justify-between gap-2">
            <Button variant="outline" onClick={() => navigate("size")}>
              <ArrowLeft data-icon="inline-start" />
              Назад
            </Button>
            <Button disabled={!canPreview} onClick={() => navigate("preview")}>
              Далее
              <ArrowRight data-icon="inline-end" />
            </Button>
          </div>
          <h2 className="border-t pt-4 text-sm font-semibold">
            Цвета DMC ({threads.length})
          </h2>
          <div className="grid max-h-80 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
            {threads.map(({ dmc, count }) => (
              <div key={dmc.number} className="flex min-w-0 items-center gap-3">
                <span
                  className="size-8 shrink-0 rounded-lg border"
                  style={{ backgroundColor: `rgb(${dmc.r},${dmc.g},${dmc.b})` }}
                />
                <div className="min-w-0 text-xs">
                  <strong>{dmc.number}</strong> ·{" "}
                  {count.toLocaleString("ru-RU")} кр.
                  <div
                    className="truncate text-muted-foreground"
                    title={dmc.name}
                  >
                    {dmc.name}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Оттенки на экране приблизительные. Палитра craft-color-codes от{" "}
            <a
              className="underline"
              href="https://makebead.com/"
              target="_blank"
              rel="noreferrer"
            >
              MakeBead
            </a>{" "}
            (
            <a
              className="underline"
              href="https://creativecommons.org/licenses/by/4.0/"
              target="_blank"
              rel="noreferrer"
            >
              CC BY 4.0
            </a>
            ).
          </p>
        </div>
      </div>
    </div>
  );
}
