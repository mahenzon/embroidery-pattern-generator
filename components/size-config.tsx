"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Ruler, ArrowRight, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const CANVAS_COUNTS = [14, 16, 18, 20, 22, 25, 28];

const STITCH_VALUES = (() => {
  const values: number[] = [];
  for (let i = 10; i <= 100; i++) values.push(i);
  for (let i = 110; i <= 500; i += 10) values.push(i);
  for (let i = 550; i <= 1500; i += 50) values.push(i);
  return values;
})();

export function SizeConfig() {
  const router = useRouter();
  const redirectedRef = useRef(false);

  const [aspect] = useState(() => {
    const raw = sessionStorage.getItem("patterncraft-aspect");
    return raw ? Number.parseFloat(raw) : 1;
  });
  const [aspectLabel] = useState(
    () => sessionStorage.getItem("patterncraft-aspect-label") ?? "1:1"
  );
  const [sliderIndex, setSliderIndex] = useState(() =>
    STITCH_VALUES.findIndex((v) => v >= 100)
  );
  const [canvasCount, setCanvasCount] = useState(18);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (redirectedRef.current) return;
    const image = sessionStorage.getItem("patterncraft-image");
    if (!image) {
      redirectedRef.current = true;
      router.replace("/upload");
    }
  }, [router]);

  const width = STITCH_VALUES[sliderIndex] ?? 100;
  const height = useMemo(
    () => Math.max(10, Math.round(width / aspect)),
    [width, aspect]
  );
  const widthCm = useMemo(
    () => (width / canvasCount) * 2.54,
    [width, canvasCount]
  );
  const heightCm = useMemo(
    () => (height / canvasCount) * 2.54,
    [height, canvasCount]
  );

  useEffect(() => {
    const imageSrc = sessionStorage.getItem("patterncraft-image");
    if (!imageSrc || !previewCanvasRef.current) return;

    let cancelled = false;

    const img = new window.Image();
    img.onload = () => {
      if (cancelled) return;

      const offscreen = document.createElement("canvas");
      offscreen.width = width;
      offscreen.height = height;
      const offCtx = offscreen.getContext("2d")!;
      offCtx.imageSmoothingEnabled = false;
      offCtx.drawImage(img, 0, 0, width, height);

      const canvas = previewCanvasRef.current!;
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext("2d")!;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(offscreen, 0, 0);
    };
    img.onerror = () => {};
    img.src = imageSrc;

    return () => {
      cancelled = true;
    };
  }, [width, height]);

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSliderIndex(Number(e.target.value));
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = Number(e.target.value);
    if (Number.isNaN(raw)) return;
    const clamped = Math.max(10, Math.min(1500, Math.round(raw)));
    let best = 0;
    for (let i = 0; i < STITCH_VALUES.length; i++) {
      if (
        Math.abs(STITCH_VALUES[i] - clamped) <
        Math.abs(STITCH_VALUES[best] - clamped)
      ) {
        best = i;
      }
    }
    setSliderIndex(best);
  };

  if (sliderIndex < 0) return null;

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-2 text-center">
        <h1 className="text-3xl font-bold tracking-tight text-amber-950 sm:text-4xl">
          Размер схемы
        </h1>
        <p className="mt-2 text-sm text-amber-700/60">
          Настройте количество крестиков и каунт канвы
        </p>
      </div>

      <div className="gradient-card-craft rounded-2xl p-6 shadow-sm ring-1 ring-amber-200/40 sm:p-8">
        <div className="mb-6 flex items-center gap-2 text-sm text-amber-700/70">
          <Ruler className="h-4 w-4" />
          <span>
            Соотношение сторон: <strong>{aspectLabel}</strong>
          </span>
        </div>

        <div className="mb-6 overflow-hidden rounded-xl bg-amber-50 ring-1 ring-amber-200/40">
          <canvas
            ref={previewCanvasRef}
            className="mx-auto w-full"
            style={{
              imageRendering: "pixelated",
              aspectRatio: `${width} / ${height}`,
              maxHeight: "320px",
            }}
          />
        </div>

        <div className="mb-6">
          <div className="mb-1 flex items-baseline justify-between">
            <label className="text-sm font-medium text-amber-900">
              Ширина, крестиков
            </label>
          </div>
          <input
            type="text"
            inputMode="numeric"
            value={width}
            onChange={handleInputChange}
            className="mb-4 w-full rounded-xl border border-amber-200 bg-white/70 px-4 py-2.5 text-center text-2xl font-bold text-amber-900 outline-none ring-amber-400/50 focus:ring-2"
          />
          <div className="relative px-0.5">
            <input
              type="range"
              min={0}
              max={STITCH_VALUES.length - 1}
              step={1}
              value={sliderIndex}
              onChange={handleSliderChange}
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-amber-200 accent-amber-600"
            />
            <div className="mt-1 flex justify-between px-0.5 text-xs text-amber-500">
              <span>10</span>
              <span>100</span>
              <span>500</span>
              <span>1500</span>
            </div>
          </div>
        </div>

        <div className="mb-6 flex items-center justify-center gap-3 rounded-xl bg-amber-50 px-4 py-3">
          <div className="text-center">
            <div className="text-xs text-amber-600/70">Ширина</div>
            <div className="text-lg font-bold text-amber-900">{width}</div>
            <div className="text-xs text-amber-600">крестиков</div>
          </div>
          <div className="text-2xl text-amber-300">×</div>
          <div className="text-center">
            <div className="text-xs text-amber-600/70">Высота</div>
            <div className="text-lg font-bold text-amber-900">{height}</div>
            <div className="text-xs text-amber-600">крестиков</div>
          </div>
        </div>

        <div className="mb-6">
          <label className="mb-2 block text-sm font-medium text-amber-900">
            Каунт канвы
          </label>
          <div className="flex flex-wrap gap-2">
            {CANVAS_COUNTS.map((count) => (
              <button
                key={count}
                onClick={() => setCanvasCount(count)}
                className={cn(
                  "rounded-xl px-4 py-2 text-sm font-medium transition-all",
                  canvasCount === count
                    ? "bg-amber-600 text-white shadow-sm"
                    : "bg-amber-100 text-amber-700 hover:bg-amber-200"
                )}
              >
                {count}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-amber-600/70">
            Количество клеток на дюйм (2.54 см)
          </p>
        </div>

        <div className="rounded-xl bg-gradient-to-r from-amber-100 to-orange-50 px-5 py-4 text-center ring-1 ring-amber-200/40">
          <div className="text-xs font-medium uppercase tracking-wider text-amber-600/70">
            Размер готовой вышивки
          </div>
          <div className="mt-1 flex items-center justify-center gap-3">
            <div>
              <span className="text-2xl font-bold text-amber-900">
                {widthCm < 10 ? widthCm.toFixed(1) : Math.round(widthCm) + ""}
              </span>
              <span className="ml-1 text-sm text-amber-700/70">см</span>
            </div>
            <span className="text-lg text-amber-300">×</span>
            <div>
              <span className="text-2xl font-bold text-amber-900">
                {heightCm < 10
                  ? heightCm.toFixed(1)
                  : Math.round(heightCm) + ""}
              </span>
              <span className="ml-1 text-sm text-amber-700/70">см</span>
            </div>
          </div>
          <div className="mt-1 text-xs text-amber-600/70">
            {width}×{height} крестиков на канве {canvasCount} ct
          </div>
        </div>
      </div>

      <div className="mt-6 flex gap-3">
        <Button
          variant="outline"
          onClick={() => router.push("/upload?step=crop")}
          className="flex-1 gap-2 rounded-xl text-sm"
        >
          <RotateCcw className="h-4 w-4" />
          Назад
        </Button>
        <Button
          onClick={() => {
            sessionStorage.setItem("patterncraft-stitch-width", String(width));
            sessionStorage.setItem(
              "patterncraft-stitch-height",
              String(height)
            );
            sessionStorage.setItem(
              "patterncraft-canvas-count",
              String(canvasCount)
            );
            router.push("/upload?step=colors");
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
