"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Ruler, ArrowRight, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  readSession,
  readSettings,
  sizeSettingsSchema,
  writeSession,
} from "@/lib/pattern-state";

const CANVAS_COUNTS = [14, 16, 18, 20, 22, 25, 28];

const STITCH_VALUES = (() => {
  const values: number[] = [];
  for (let i = 10; i <= 100; i++) values.push(i);
  for (let i = 110; i <= 500; i += 10) values.push(i);
  for (let i = 550; i <= 1500; i += 50) values.push(i);
  return values;
})();

interface CanvasColorOption {
  label: string;
  r: number;
  g: number;
  b: number;
}

const CANVAS_COLORS: CanvasColorOption[] = [
  { label: "Белый", r: 252, g: 251, b: 248 },
  { label: "Кремовый", r: 248, g: 243, b: 227 },
  { label: "Светло-серый", r: 225, g: 225, b: 225 },
  { label: "Натуральный", r: 240, g: 234, b: 218 },
];

const SYMBOLS = [
  "\u25A0",
  "\u25C6",
  "\u25CF",
  "\u2605",
  "\u25B2",
  "\u25BC",
  "\u25C7",
  "\u25CB",
  "\u2660",
  "\u2665",
  "\u2666",
  "\u2663",
  "\u2606",
  "\u25B3",
  "\u25BD",
  "\u25C8",
  "\u2726",
  "\u2736",
  "\u2729",
  "\u2733",
  "\u2734",
  "\u25CE",
  "\u25A1",
  "\u25AA",
  "\u25AB",
  "\u25AD",
  "\u2661",
  "\u2662",
  "\u2664",
  "\u2667",
  "\u2B1C",
  "\u2B1B",
  "\u25A3",
  "\u25A4",
  "\u25A5",
  "\u25A6",
  "\u25A7",
  "\u25A8",
  "\u25A9",
  "\u25D0",
  "\u25D1",
  "\u25C9",
  "\u25CD",
  "\u25CA",
  "\u2756",
  "\u2B24",
  "\u25FE",
  "\u25D7",
  "\u25D6",
  "\u25D4",
];

function pixelLuminance(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

export function SizeConfig() {
  const router = useRouter();
  const redirectedRef = useRef(false);
  const [saved] = useState(() =>
    readSettings("patterncraft-size-settings", sizeSettingsSchema)
  );

  const [aspect] = useState(() => {
    const value = Number(readSession("patterncraft-aspect"));
    return Number.isFinite(value) && value > 0 ? value : 1;
  });
  const [aspectLabel] = useState(
    () => readSession("patterncraft-aspect-label") ?? "1:1"
  );
  const [sliderIndex, setSliderIndex] = useState(() =>
    STITCH_VALUES.findIndex((v) => v >= (saved?.width ?? 100))
  );
  const [canvasCount, setCanvasCount] = useState<number>(
    saved?.canvasCount ?? 18
  );
  const [canvasColor, setCanvasColor] = useState<CanvasColorOption>(
    CANVAS_COLORS.find(
      (color) =>
        color.r === saved?.canvasColor.r &&
        color.g === saved.canvasColor.g &&
        color.b === saved.canvasColor.b
    ) ?? CANVAS_COLORS[0]
  );
  const [embroiderCanvas, setEmbroiderCanvas] = useState(
    saved?.embroiderCanvas ?? false
  );
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (redirectedRef.current) return;
    const image = readSession("patterncraft-image");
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
    const imageSrc = readSession("patterncraft-image");
    if (!imageSrc || !previewCanvasRef.current) return;
    if (height > 6000) {
      previewCanvasRef.current.width = 0;
      toast.error(
        "Высота схемы превышает 6000 крестиков. Уменьшите ширину или измените кадрирование."
      );
      return;
    }

    let cancelled = false;

    const img = new window.Image();
    img.onload = () => {
      if (cancelled) return;
      if (!previewCanvasRef.current) return;
      try {
        const offscreen = document.createElement("canvas");
        offscreen.width = width;
        offscreen.height = height;
        const offCtx = offscreen.getContext("2d")!;
        offCtx.imageSmoothingEnabled = false;
        offCtx.drawImage(img, 0, 0, width, height);

        const imageData = offCtx.getImageData(0, 0, width, height);
        const { data } = imageData;

        const colorMap = new Map<string, number>();
        const pixelColorIndices: number[] = [];
        for (let i = 0; i < data.length; i += 4) {
          const key = `${data[i]},${data[i + 1]},${data[i + 2]}`;
          if (!colorMap.has(key)) colorMap.set(key, colorMap.size);
          pixelColorIndices.push(colorMap.get(key)!);
        }
        const uniqueColors = Array.from(colorMap.entries()).map(([key]) => {
          const [r, g, b] = key.split(",").map(Number);
          return { r, g, b };
        });

        const container = previewCanvasRef.current.parentElement;
        const containerWidth = container?.clientWidth ?? 500;
        let pixelSize = Math.max(
          8,
          Math.min(20, Math.floor(containerWidth / Math.max(width, 1)))
        );
        const maxCanvasDim = 3000;
        if (
          width * pixelSize > maxCanvasDim ||
          height * pixelSize > maxCanvasDim
        ) {
          pixelSize = Math.max(
            4,
            Math.floor(maxCanvasDim / Math.max(width, height, 1))
          );
        }

        const canvas = previewCanvasRef.current!;
        canvas.width = width * pixelSize;
        canvas.height = height * pixelSize;

        const ctx = canvas.getContext("2d")!;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(offscreen, 0, 0, canvas.width, canvas.height);

        ctx.strokeStyle = "rgba(0,0,0,0.08)";
        ctx.lineWidth = 0.5;
        for (let x = 0; x <= width; x++) {
          ctx.beginPath();
          ctx.moveTo(x * pixelSize, 0);
          ctx.lineTo(x * pixelSize, canvas.height);
          ctx.stroke();
        }
        for (let y = 0; y <= height; y++) {
          ctx.beginPath();
          ctx.moveTo(0, y * pixelSize);
          ctx.lineTo(canvas.width, y * pixelSize);
          ctx.stroke();
        }

        ctx.strokeStyle = "rgba(0,0,0,0.2)";
        ctx.lineWidth = 1;
        for (let x = 0; x <= width; x += 10) {
          ctx.beginPath();
          ctx.moveTo(x * pixelSize, 0);
          ctx.lineTo(x * pixelSize, canvas.height);
          ctx.stroke();
        }
        for (let y = 0; y <= height; y += 10) {
          ctx.beginPath();
          ctx.moveTo(0, y * pixelSize);
          ctx.lineTo(canvas.width, y * pixelSize);
          ctx.stroke();
        }

        if (pixelSize >= 8) {
          const fontSize = Math.max(6, Math.round(pixelSize * 0.55));
          ctx.font = `bold ${fontSize}px "Courier New", monospace`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          const halfPx = pixelSize / 2;

          for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
              const idx = y * width + x;
              const ci = pixelColorIndices[idx];
              const c = uniqueColors[ci];
              const symbol = SYMBOLS[ci % SYMBOLS.length];
              const lum = pixelLuminance(c.r, c.g, c.b);
              ctx.fillStyle = lum > 140 ? "#1a1a1a" : "#f5f5f5";
              ctx.fillText(
                symbol,
                x * pixelSize + halfPx,
                y * pixelSize + halfPx + 1
              );
            }
          }
        }
      } catch {
        toast.error(
          "Не удалось построить предпросмотр. Уменьшите размер схемы."
        );
      }
    };
    img.onerror = () => {
      if (!cancelled) toast.error("Не удалось загрузить предпросмотр.");
    };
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

  const saveAndNavigate = (step: "crop" | "colors") => {
    const parsed = sizeSettingsSchema.safeParse({
      width,
      height,
      canvasCount,
      canvasColor,
      embroiderCanvas,
    });
    if (!parsed.success) {
      if (step === "crop") {
        router.push("/upload?step=crop");
        return;
      }
      toast.error(
        height > 6000
          ? "Высота превышает 6000 крестиков. Уменьшите ширину или измените кадрирование."
          : "Проверьте настройки размера схемы."
      );
      return;
    }
    try {
      writeSession({
        "patterncraft-size-settings": JSON.stringify(parsed.data),
        "patterncraft-stitch-width": String(width),
        "patterncraft-stitch-height": String(height),
        "patterncraft-canvas-count": String(canvasCount),
        "patterncraft-canvas-color": JSON.stringify(parsed.data.canvasColor),
        "patterncraft-embroider-canvas": String(embroiderCanvas),
        "patterncraft-preview": null,
      });
      router.push(`/upload?step=${step}`);
    } catch {
      toast.error(
        "Не удалось сохранить настройки. Освободите место или выберите меньшее изображение."
      );
      if (step === "crop") router.push("/upload?step=crop");
    }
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

        <div className="mb-6 overflow-auto rounded-xl bg-amber-50 ring-1 ring-amber-200/40">
          <canvas
            ref={previewCanvasRef}
            className="mx-auto"
            style={{
              imageRendering: "pixelated",
              maxHeight: "320px",
              display: "block",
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
            aria-label="Ширина схемы, крестиков"
            inputMode="numeric"
            value={width}
            onChange={handleInputChange}
            className="mb-4 w-full rounded-xl border border-amber-200 bg-white/70 px-4 py-2.5 text-center text-2xl font-bold text-amber-900 outline-none ring-amber-400/50 focus:ring-2"
          />
          <div className="relative px-0.5">
            <input
              type="range"
              aria-label="Ширина схемы, крестиков"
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

        <div className="mb-6">
          <label className="mb-2 block text-sm font-medium text-amber-900">
            Цвет канвы
          </label>
          <div className="flex flex-wrap gap-2">
            {CANVAS_COLORS.map((color) => (
              <button
                key={color.label}
                onClick={() => setCanvasColor(color)}
                className={cn(
                  "flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-all",
                  canvasColor.label === color.label
                    ? "bg-amber-600 text-white shadow-sm"
                    : "bg-amber-100 text-amber-700 hover:bg-amber-200"
                )}
              >
                <span
                  className="h-4 w-4 rounded-full shadow-sm ring-1 ring-black/10"
                  style={{
                    backgroundColor: `rgb(${color.r},${color.g},${color.b})`,
                  }}
                />
                {color.label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-amber-600/70">
            Светлые участки, близкие к цвету канвы, останутся незашитыми
          </p>
        </div>

        <div className="mb-6">
          <div className="flex items-center justify-between rounded-xl bg-amber-50 px-4 py-3 ring-1 ring-amber-200/40">
            <div>
              <label className="text-sm font-medium text-amber-900">
                Вышивать канву
              </label>
              <p className="text-xs text-amber-600/70">
                {embroiderCanvas
                  ? "Белые участки будут вышиты ближайшим DMC-цветом"
                  : "Канва остаётся незашитой"}
              </p>
            </div>
            <button
              role="switch"
              aria-label="Вышивать канву"
              aria-checked={embroiderCanvas}
              onClick={() => setEmbroiderCanvas((v) => !v)}
              className={`relative h-6 w-11 rounded-full transition-colors ${
                embroiderCanvas ? "bg-amber-600" : "bg-amber-200"
              }`}
            >
              <span
                className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                  embroiderCanvas ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>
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
          onClick={() => saveAndNavigate("crop")}
          className="flex-1 gap-2 rounded-xl text-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          Назад
        </Button>
        <Button
          onClick={() => saveAndNavigate("colors")}
          className="flex-1 gap-2 rounded-xl bg-gradient-to-r from-amber-600 to-orange-500 text-sm shadow-lg shadow-amber-200"
        >
          Далее
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
