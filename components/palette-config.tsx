"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Palette, RotateCcw, ArrowRight, Paintbrush } from "lucide-react";
import { Button } from "@/components/ui/button";
import { processImage, type PaletteColor } from "@/lib/color-processor";

export function PaletteConfig() {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [numColors, setNumColors] = useState(12);
  const [result, setResult] = useState<{
    colors: PaletteColor[];
    dataUrl: string;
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

  useEffect(() => {
    const img = sessionStorage.getItem("patterncraft-image");
    const w = sessionStorage.getItem("patterncraft-stitch-width");
    const h = sessionStorage.getItem("patterncraft-stitch-height");

    if (!img || !w || !h) {
      router.replace("/upload");
      return;
    }

    setImageSrc(img);
    setStitchDims({
      width: Number.parseInt(w, 10),
      height: Number.parseInt(h, 10),
    });
  }, [router]);

  useEffect(() => {
    if (!imageSrc || !stitchDims) return;

    const currentRun = ++counterRef.current;
    setIsProcessing(true);

    const run = async () => {
      try {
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

        const proc = processImage(sourceData, numColors);

        if (currentRun !== counterRef.current) return;

        const outCanvas = document.createElement("canvas");
        outCanvas.width = proc.width;
        outCanvas.height = proc.height;
        const outCtx = outCanvas.getContext("2d")!;
        outCtx.putImageData(proc.imageData, 0, 0);
        const dataUrl = outCanvas.toDataURL("image/png");

        if (currentRun !== counterRef.current) return;

        setResult({
          colors: proc.colors,
          dataUrl,
          width: proc.width,
          height: proc.height,
        });
      } catch {
        /* ignore */
      } finally {
        if (currentRun === counterRef.current) {
          setIsProcessing(false);
        }
      }
    };

    run();
  }, [imageSrc, stitchDims, numColors]);

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setNumColors(Number(e.target.value));
  };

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
            {isProcessing && (
              <div className="mb-3 flex items-center justify-center gap-2 rounded-lg bg-amber-50 py-2">
                <Paintbrush className="h-4 w-4 animate-pulse text-amber-400" />
                <span className="text-xs text-amber-600">Обновляем...</span>
              </div>
            )}

            <div className="mb-6 overflow-hidden rounded-xl bg-amber-50 ring-1 ring-amber-200/40">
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
            </div>

            <div className="mb-6">
              <div className="mb-3 flex items-center gap-2">
                <Palette className="h-4 w-4 text-amber-600" />
                <span className="text-sm font-medium text-amber-900">
                  Цвета DMC ({result.colors.length})
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {result.colors.map((c) => (
                  <div
                    key={c.dmc.number}
                    className="flex items-center gap-2.5 rounded-lg border border-amber-200/50 bg-white/60 px-3 py-2"
                  >
                    <div
                      className="h-6 w-6 flex-shrink-0 rounded-md shadow-sm ring-1 ring-black/5"
                      style={{
                        backgroundColor: `rgb(${c.dmc.r},${c.dmc.g},${c.dmc.b})`,
                      }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-amber-900">
                        {c.dmc.number}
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
          onClick={() => router.push("/upload?step=size")}
          className="flex-1 gap-2 rounded-xl text-sm"
        >
          <RotateCcw className="h-4 w-4" />
          Назад
        </Button>
        <Button
          disabled={!result || isProcessing}
          onClick={() => {
            router.push("/upload");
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
