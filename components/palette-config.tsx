"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Palette,
  ArrowLeft,
  ArrowRight,
  Paintbrush,
  Settings2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "@/components/ui/accordion";
import {
  processImage,
  type PaletteColor,
  type ProcessOptions,
} from "@/lib/color-processor";
import { type DmcColor } from "@/lib/dmc-colors";
import { toast } from "sonner";
import {
  canvasColorSchema,
  paletteSettingsSchema,
  readSession,
  readSettings,
  sizeSettingsSchema,
  writeSession,
} from "@/lib/pattern-state";

export function PaletteConfig() {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [saved] = useState(() =>
    readSettings("patterncraft-palette-settings", paletteSettingsSchema)
  );
  const [numColors, setNumColors] = useState(saved?.numColors ?? 12);
  const [result, setResult] = useState<{
    colors: PaletteColor[];
    availableThreads: PaletteColor[];
    imageData: ImageData;
    width: number;
    height: number;
  } | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [stitchDims, setStitchDims] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const counterRef = useRef(0);
  const pixelIndicesRef = useRef<Uint8Array | null>(null);

  const [detailThreshold, setDetailThreshold] = useState(
    saved?.detailThreshold ?? 4
  );
  const [colorFrequencies, setColorFrequencies] = useState<
    Record<string, number>
  >(saved?.colorFrequencies ?? {});

  const [canvasColor] = useState<DmcColor | undefined>(() => {
    const color = readSettings("patterncraft-canvas-color", canvasColorSchema);
    return color ? { number: "canvas", name: "Канва", ...color } : undefined;
  });

  const [ignoreCanvas] = useState(() => {
    const raw = readSession("patterncraft-embroider-canvas");
    return raw !== "true";
  });

  useEffect(() => {
    const img = readSession("patterncraft-image");
    const settings = readSettings(
      "patterncraft-size-settings",
      sizeSettingsSchema
    );

    if (!img || !settings) {
      router.replace("/upload?step=size");
      return;
    }

    setImageSrc(img);
    setStitchDims({
      width: settings.width,
      height: settings.height,
    });
  }, [router]);

  useEffect(() => {
    if (!imageSrc || !stitchDims) return;

    const currentRun = ++counterRef.current;
    const counter = counterRef;
    setIsProcessing(true);
    pixelIndicesRef.current = null;

    const run = async () => {
      try {
        writeSession({ "patterncraft-preview": null });
        const img = new window.Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("Failed to load"));
          img.src = imageSrc;
        });

        if (currentRun !== counterRef.current) return;

        const tempCanvas = document.createElement("canvas");
        tempCanvas.width = stitchDims.width;
        tempCanvas.height = stitchDims.height;
        const tempCtx = tempCanvas.getContext("2d")!;
        tempCtx.imageSmoothingEnabled = false;
        tempCtx.drawImage(img, 0, 0, stitchDims.width, stitchDims.height);

        const sourceData = tempCtx.getImageData(
          0,
          0,
          stitchDims.width,
          stitchDims.height
        );

        const options: ProcessOptions = {};
        if (detailThreshold !== 4) {
          options.minIslandSize = detailThreshold;
        }
        if (Object.keys(colorFrequencies).length > 0) {
          options.colorFrequencies = colorFrequencies;
        }
        if (canvasColor) {
          options.canvasColor = canvasColor;
        }
        if (!ignoreCanvas) {
          options.ignoreCanvas = false;
        }

        const proc = processImage(sourceData, numColors, options);

        if (currentRun !== counterRef.current) return;

        pixelIndicesRef.current = proc.pixelIndices;
        setResult(proc);
      } catch {
        if (currentRun === counterRef.current) {
          pixelIndicesRef.current = null;
          setResult(null);
          toast.error(
            "Не удалось обработать изображение. Измените настройки или выберите меньшее изображение."
          );
        }
      } finally {
        if (currentRun === counterRef.current) {
          setIsProcessing(false);
        }
      }
    };

    run();
    return () => {
      counter.current++;
    };
  }, [
    imageSrc,
    stitchDims,
    numColors,
    detailThreshold,
    colorFrequencies,
    canvasColor,
    ignoreCanvas,
  ]);

  useEffect(() => {
    if (result)
      canvasRef.current?.getContext("2d")?.putImageData(result.imageData, 0, 0);
  }, [result]);

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    pixelIndicesRef.current = null;
    setIsProcessing(true);
    setNumColors(Number(e.target.value));
  };

  const handleDetailThresholdChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    pixelIndicesRef.current = null;
    setIsProcessing(true);
    setDetailThreshold(Number(e.target.value));
  };

  const handleFrequencyChange = useCallback(
    (dmcNumber: string, value: number) => {
      pixelIndicesRef.current = null;
      setIsProcessing(true);
      setColorFrequencies((prev) => ({ ...prev, [dmcNumber]: value }));
    },
    []
  );

  const knownColors = result?.availableThreads ?? [];
  const allColors = knownColors
    .map(({ dmc }) => {
      const current = result?.colors.find((c) => c.dmc.number === dmc.number);
      return { color: current ?? { dmc, count: 0 }, excluded: !current };
    })
    .sort((a, b) => b.color.count - a.color.count);

  const progressLabel =
    numColors <= 10
      ? "Базовый"
      : numColors <= 20
        ? "Умеренный"
        : numColors <= 35
          ? "Детальный"
          : "Максимальный";

  if (!imageSrc || !stitchDims) return null;

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-2 text-center">
        <h1 className="text-3xl font-bold tracking-tight text-amber-950 sm:text-4xl">
          Палитра цветов
        </h1>
        <p className="mt-2 text-sm text-amber-700/60">
          Выберите количество цветов для схемы
        </p>
      </div>

      <div className="gradient-card-craft rounded-2xl p-6 shadow-sm ring-1 ring-amber-200/40 sm:p-8">
        <div className="mb-6">
          <div className="mb-1 flex items-baseline justify-between">
            <label className="text-sm font-medium text-amber-900">
              Количество цветов
            </label>
            <span className="text-xs text-amber-500">{progressLabel}</span>
          </div>

          <div className="mb-1 flex items-center gap-3">
            <input
              type="range"
              aria-label="Количество цветов DMC"
              min={1}
              max={50}
              step={1}
              value={numColors}
              onChange={handleSliderChange}
              className="h-2 flex-1 cursor-pointer appearance-none rounded-full bg-amber-200 accent-amber-600"
            />
            <span className="min-w-[3ch] text-center text-lg font-bold text-amber-900">
              {numColors}
            </span>
          </div>

          <div className="mt-1 flex justify-between px-0.5 text-xs text-amber-500">
            <span>1</span>
            <span>10</span>
            <span>25</span>
            <span>50</span>
          </div>
        </div>

        <div className="mb-6">
          <Accordion defaultValue={[]}>
            <AccordionItem value="advanced">
              <AccordionTrigger className="gap-2 text-amber-800 hover:text-amber-950 hover:no-underline">
                <Settings2 className="h-4 w-4" />
                <span>Расширенные настройки</span>
              </AccordionTrigger>
              <AccordionContent>
                <div className="space-y-5 pt-3">
                  <div>
                    <div className="mb-1 flex items-baseline justify-between">
                      <label className="text-xs font-medium text-amber-800">
                        Порог детализации
                      </label>
                      <span className="text-xs text-amber-500">
                        {detailThreshold}
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Порог детализации"
                      min={1}
                      max={20}
                      step={1}
                      value={detailThreshold}
                      onChange={handleDetailThresholdChange}
                      className="h-2 w-full cursor-pointer appearance-none rounded-full bg-amber-200 accent-amber-600"
                    />
                    <div className="mt-1 flex justify-between px-0.5 text-[10px] text-amber-500">
                      <span>Больше деталей</span>
                      <span>Меньше деталей</span>
                    </div>
                  </div>

                  {result && knownColors.length > 0 && (
                    <div>
                      <div className="mb-2 text-xs font-medium text-amber-800">
                        Частота цветов
                      </div>
                      <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                        {knownColors.map((c) => {
                          const freq = colorFrequencies[c.dmc.number] ?? 100;
                          const isExcluded = freq === 0;
                          const count =
                            allColors.find(
                              ({ color }) => color.dmc.number === c.dmc.number
                            )?.color.count ?? 0;
                          return (
                            <div
                              key={c.dmc.number}
                              className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 ${
                                isExcluded
                                  ? "border-red-200/50 bg-red-50/40"
                                  : "border-amber-200/50 bg-white/60"
                              }`}
                            >
                              <div
                                className={`h-5 w-5 flex-shrink-0 rounded-md shadow-sm ring-1 ring-black/5 ${
                                  isExcluded ? "opacity-40" : ""
                                }`}
                                style={{
                                  backgroundColor: `rgb(${c.dmc.r},${c.dmc.g},${c.dmc.b})`,
                                }}
                              />
                              <span className="min-w-0 flex-shrink-0 text-[11px] font-bold text-amber-900">
                                {c.dmc.number}
                              </span>
                              <span className="text-[10px] text-amber-500">
                                {count} крестиков
                              </span>
                              <input
                                type="range"
                                aria-label={`Частота цвета DMC ${c.dmc.number}`}
                                min={0}
                                max={100}
                                step={1}
                                value={freq}
                                onChange={(e) =>
                                  handleFrequencyChange(
                                    c.dmc.number,
                                    Number(e.target.value)
                                  )
                                }
                                className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-amber-200 accent-amber-600"
                              />
                              <span
                                className={`min-w-[3ch] text-right text-xs font-bold ${
                                  isExcluded ? "text-red-500" : "text-amber-700"
                                }`}
                              >
                                {freq}%
                              </span>
                              {isExcluded && (
                                <span className="text-[10px] font-medium text-red-400">
                                  искл.
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>

        {isProcessing && !result && (
          <div className="flex items-center justify-center py-16">
            <div className="flex flex-col items-center gap-3">
              <Paintbrush className="h-8 w-8 animate-pulse text-amber-400" />
              <span className="text-sm text-amber-600">Подбираем цвета...</span>
            </div>
          </div>
        )}

        {result && (
          <>
            <div className="relative mb-6 overflow-hidden rounded-xl bg-amber-50 ring-1 ring-amber-200/40">
              <canvas
                ref={canvasRef}
                width={result.width}
                height={result.height}
                className="mx-auto w-full"
                style={{
                  imageRendering: "pixelated",
                  maxWidth: `${Math.min(600, result.width * 4)}px`,
                  aspectRatio: `${result.width} / ${result.height}`,
                }}
              />
              {isProcessing && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-amber-50/70 backdrop-blur-[1px]">
                  <Paintbrush className="h-8 w-8 animate-pulse text-amber-400" />
                  <span className="text-sm font-medium text-amber-700">
                    Обновляем...
                  </span>
                </div>
              )}
            </div>

            <div className="mb-6">
              <div className="mb-3 flex items-center gap-2">
                <Palette className="h-4 w-4 text-amber-600" />
                <span className="text-sm font-medium text-amber-900">
                  Цвета DMC (
                  {
                    result.colors.filter(
                      (color) => color.dmc.number !== "canvas"
                    ).length
                  }
                  )
                </span>
              </div>

              <p className="mb-3 text-xs text-muted-foreground">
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
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {allColors.map(({ color: c, excluded }) => (
                  <div
                    key={c.dmc.number}
                    className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 ${
                      excluded
                        ? "border-red-200/50 bg-red-50/40"
                        : "border-amber-200/50 bg-white/60"
                    }`}
                  >
                    <div
                      className={`h-6 w-6 flex-shrink-0 rounded-md shadow-sm ring-1 ring-black/5 ${
                        excluded ? "opacity-40" : ""
                      }`}
                      style={{
                        backgroundColor: `rgb(${c.dmc.r},${c.dmc.g},${c.dmc.b})`,
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-1.5">
                        <span
                          className={`text-xs font-bold ${
                            excluded ? "text-red-400" : "text-amber-900"
                          }`}
                        >
                          {c.dmc.number}
                        </span>
                        <span
                          className={`text-[10px] ${
                            excluded ? "text-red-300" : "text-amber-500"
                          }`}
                        >
                          {c.count} крестиков
                        </span>
                        {excluded && (
                          <span className="text-[9px] font-medium text-red-400">
                            искл.
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[10px] text-amber-600/70">
                        {c.dmc.name}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-gradient-to-r from-amber-100 to-orange-50 px-5 py-4 text-center ring-1 ring-amber-200/40">
              <div className="text-xs font-medium uppercase tracking-wider text-amber-600/70">
                Размер схемы
              </div>
              <div className="mt-1 text-lg font-bold text-amber-900">
                {result.width}×{result.height} крестиков
              </div>
            </div>
          </>
        )}
      </div>

      <div className="mt-6 flex gap-3">
        <Button
          variant="outline"
          onClick={() => {
            try {
              const settings = paletteSettingsSchema.parse({
                numColors,
                detailThreshold,
                colorFrequencies,
              });
              writeSession({
                "patterncraft-palette-settings": JSON.stringify(settings),
              });
              router.push("/upload?step=size");
            } catch {
              toast.error("Не удалось сохранить настройки палитры.");
            }
          }}
          className="flex-1 gap-2 rounded-xl text-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          Назад
        </Button>
        <Button
          disabled={!result || isProcessing}
          onClick={() => {
            if (!result || !pixelIndicesRef.current) return;
            try {
              const settings = paletteSettingsSchema.parse({
                numColors,
                detailThreshold,
                colorFrequencies,
              });
              const canvasCount =
                readSettings("patterncraft-size-settings", sizeSettingsSchema)
                  ?.canvasCount ?? 18;
              const previewData = {
                width: result.width,
                height: result.height,
                pixelIndices: Array.from(pixelIndicesRef.current),
                colors: result.colors.map((c) => ({
                  dmc: {
                    number: c.dmc.number,
                    name: c.dmc.name,
                    r: c.dmc.r,
                    g: c.dmc.g,
                    b: c.dmc.b,
                  },
                  count: c.count,
                })),
                canvasCount,
              };
              writeSession({
                "patterncraft-preview": JSON.stringify(previewData),
                "patterncraft-palette-settings": JSON.stringify(settings),
              });
              router.push("/upload?step=preview");
            } catch {
              toast.error(
                "Не удалось сохранить схему. Уменьшите размер изображения."
              );
            }
          }}
          className="flex-1 gap-2 rounded-xl bg-gradient-to-r from-amber-600 to-orange-500 text-sm shadow-lg shadow-amber-200"
        >
          Далее
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
