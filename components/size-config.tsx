"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { readCrop, sampleCrop } from "@/lib/source-image";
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

export function SizeConfig() {
  const router = useRouter();
  const [source] = useState(readCrop);
  const [saved] = useState(() =>
    readSettings("patterncraft-size-settings", sizeSettingsSchema)
  );
  const [value, setValue] = useState(String(saved?.width ?? 100));
  const [canvasCount, setCanvasCount] = useState<number>(
    saved?.canvasCount ?? 18
  );
  const [canvasColor, setCanvasColor] = useState(
    () =>
      CANVAS_COLORS.find(
        (c) =>
          c.r === saved?.canvasColor.r &&
          c.g === saved.canvasColor.g &&
          c.b === saved.canvasColor.b
      ) ?? CANVAS_COLORS[0]
  );
  const [embroiderCanvas, setEmbroiderCanvas] = useState(
    saved?.embroiderCanvas ?? false
  );
  const [failed, setFailed] = useState(false);
  const preview = useRef<HTMLCanvasElement>(null);
  const area = source?.crop;
  const [legacyAspect] = useState(
    () => Number(readSession("patterncraft-aspect")) || 1
  );
  const aspect = area ? area.width / area.height : legacyAspect;
  const width = Number(value);
  const height = Math.max(1, Math.round(width / aspect));
  const validWidth = sizeSettingsSchema.shape.width.safeParse(width).success;
  const valid = validWidth && height <= 6000;
  const sliderIndex = STITCH_VALUES.reduce(
    (best, n, i) =>
      Math.abs(n - width) < Math.abs(STITCH_VALUES[best] - width) ? i : best,
    0
  );

  useEffect(() => {
    if (!source) {
      router.replace("/upload");
      return;
    }
    if (!valid) return;
    let cancelled = false;
    const timeout = setTimeout(async () => {
      try {
        const image = await sampleCrop(source, width, height);
        if (cancelled || !preview.current) return;
        const canvas = preview.current;
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas unavailable");
        ctx.drawImage(image, 0, 0);
        setFailed(false);
      } catch {
        if (!cancelled) setFailed(true);
      }
    }, 80);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [source, valid, width, height, router]);

  function navigate(step: "crop" | "colors") {
    const settings = sizeSettingsSchema.safeParse({
      width,
      height,
      canvasCount,
      canvasColor,
      embroiderCanvas,
    });
    if (settings.success) {
      try {
        writeSession({
          "patterncraft-size-settings": JSON.stringify(settings.data),
          "patterncraft-canvas-color": JSON.stringify(
            settings.data.canvasColor
          ),
          "patterncraft-embroider-canvas": String(embroiderCanvas),
          "patterncraft-preview": null,
        });
      } catch {
        toast.error("Не удалось сохранить размер схемы.");
        if (step === "colors") return;
      }
    } else if (step === "colors") return;
    router.push(`/upload?step=${step}`);
  }
  if (!source) return null;
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
        Размер схемы
      </h1>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="flex flex-col gap-3 lg:sticky lg:top-20">
          <div className="grid h-[clamp(170px,30dvh,300px)] place-items-center overflow-hidden rounded-xl border bg-muted p-3 lg:h-[420px]">
            <canvas
              ref={preview}
              aria-label="Предварительный размер схемы без подбора ниток"
              className="size-full min-h-0 min-w-0 object-contain"
              style={{
                imageRendering: "pixelated",
                backgroundColor: `rgb(${canvasColor.r},${canvasColor.g},${canvasColor.b})`,
              }}
            />
          </div>
          {failed && (
            <p role="alert" className="text-sm text-destructive">
              Не удалось открыть кадр. Вернитесь к выбору фото.
            </p>
          )}
          {valid && (
            <div
              className="flex items-center justify-between gap-2 rounded-xl border bg-card px-4 py-3 tabular-nums"
              aria-live="polite"
            >
              <div>
                <p className="text-xs text-muted-foreground">Клеток в схеме</p>
                <p className="font-semibold">
                  {width} × {height}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground">
                  На канве {canvasCount} ct
                </p>
                <p className="font-semibold">
                  {((width * 2.54) / canvasCount).toFixed(1)} ×{" "}
                  {((height * 2.54) / canvasCount).toFixed(1)} см
                </p>
              </div>
            </div>
          )}
        </div>
        <div className="flex flex-col gap-5 rounded-2xl border bg-card p-4 sm:p-6">
          <div>
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="stitch-width" className="text-sm font-semibold">
                Ширина схемы, крестиков
              </label>
              <Input
                id="stitch-width"
                type="text"
                inputMode="numeric"
                value={value}
                aria-invalid={!validWidth}
                onChange={(event) => {
                  if (/^\d*$/.test(event.target.value))
                    setValue(event.target.value);
                }}
                className="w-24 text-center text-lg font-bold tabular-nums"
              />
            </div>
            <input
              type="range"
              min={0}
              max={STITCH_VALUES.length - 1}
              value={sliderIndex}
              aria-label="Ширина схемы, крестиков"
              aria-valuetext={String(STITCH_VALUES[sliderIndex])}
              className="mt-2 h-6 w-full accent-primary"
              onChange={(e) =>
                setValue(String(STITCH_VALUES[Number(e.target.value)]))
              }
            />
            <div className="relative flex justify-between text-xs text-muted-foreground">
              <span>10</span>
              <span className="absolute left-[60%] -translate-x-1/2">100</span>
              <span className="absolute left-[86%] -translate-x-1/2">500</span>
              <span>1500</span>
            </div>
            {!valid && (
              <p role="alert" className="mt-2 text-sm text-destructive">
                {!validWidth
                  ? "Введите целое число от 10 до 1500."
                  : "Высота превышает 6000 крестиков. Уменьшите ширину или измените кадр."}
              </p>
            )}
            {valid && area && width > area.width && (
              <p className="mt-2 text-sm text-muted-foreground">
                В кадре всего {area.width} пикс. по ширине. Увеличение схемы не
                добавит деталей.
              </p>
            )}
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Каунт канвы</legend>
            <div className="flex flex-wrap gap-1.5">
              {CANVAS_COUNTS.map((count) => (
                <Button
                  key={count}
                  size="sm"
                  className="flex-1 px-2"
                  aria-pressed={count === canvasCount}
                  variant={count === canvasCount ? "default" : "outline"}
                  onClick={() => setCanvasCount(count)}
                >
                  {count}
                </Button>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Число клеток в дюйме (2,54 см). Чем оно выше, тем меньше вышивка.
            </p>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Цвет канвы</legend>
            <div className="grid grid-cols-2 gap-2">
              {CANVAS_COLORS.map((c) => (
                <Button
                  key={c.label}
                  size="sm"
                  className="justify-start px-2"
                  aria-pressed={c === canvasColor}
                  variant={c === canvasColor ? "default" : "outline"}
                  onClick={() => setCanvasColor(c)}
                >
                  <span
                    className="size-4 shrink-0 rounded-full border border-black/15"
                    style={{ backgroundColor: `rgb(${c.r},${c.g},${c.b})` }}
                  />
                  {c.label}
                </Button>
              ))}
            </div>
          </fieldset>
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              role="switch"
              aria-label="Вышивать канву"
              checked={embroiderCanvas}
              onChange={(e) => setEmbroiderCanvas(e.target.checked)}
              className="mt-1 size-4 shrink-0 accent-primary"
            />
            <span className="text-sm font-semibold">
              Вышивать канву
              <span className="mt-1 block text-xs font-normal text-muted-foreground">
                {embroiderCanvas
                  ? "Светлый фон будет вышит. Прозрачные клетки останутся пустыми."
                  : "Светлый фон у краёв останется пустым. Белые детали внутри рисунка сохранятся."}
              </span>
            </span>
          </label>
          <div className="flex justify-between gap-3">
            <Button variant="outline" onClick={() => navigate("crop")}>
              <ArrowLeft data-icon="inline-start" />
              Назад
            </Button>
            <Button
              disabled={!valid || failed}
              onClick={() => navigate("colors")}
            >
              Далее
              <ArrowRight data-icon="inline-end" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
