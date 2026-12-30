"use client";

import { useState, useRef, useEffect } from "react";
import { ArrowRight, ArrowLeft, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useStepSettings } from "./use-step-settings";
import type { CropSource } from "@/lib/source-image";
import { demoSize } from "@/lib/demo-images";
import {
  goToStep,
  CANVAS_COUNTS,
  readSettings,
  sizeSettingsSchema,
  stitchHeight,
} from "@/lib/pattern-state";
import {
  maxHeight,
  maxWidth,
  minWidth,
  widthLimit,
  widthStops,
} from "@/lib/stitch-width";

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

export function SizeConfig({ source }: { source: CropSource }) {
  const [saved] = useState(() =>
    readSettings("patterncraft-size-settings", sizeSettingsSchema)
  );
  const initialWidth =
    saved?.width ?? (source?.demo ? demoSize(source.demo).width : 100);
  const [value, setValue] = useState(String(initialWidth));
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
  const [previewStatus, setPreviewStatus] = useState<
    "pending" | "ready" | "failed"
  >("pending");
  const preview = useRef<HTMLCanvasElement>(null);
  const area = source?.crop;
  const width = /^\d+$/.test(value) ? Number(value) : NaN;
  const height = area && stitchHeight(width, area);
  const validWidth = sizeSettingsSchema.shape.width.safeParse(width).success;
  const valid = validWidth && height !== undefined;
  const limit = area ? widthLimit(area) : maxWidth;
  const [lastWidth, setLastWidth] = useState(Math.min(initialWidth, limit));
  const stops = widthStops(limit, width);
  const sliderIndex =
    width > limit ? stops.length - 1 : Math.max(0, stops.indexOf(width));
  const suggestedWidth = Math.min(
    limit,
    Math.max(minWidth, Number.isNaN(width) ? lastWidth : width)
  );
  const enlarged = valid && area && width > area.width;
  const ready = valid && previewStatus === "ready";

  function changeWidth(next: string) {
    if (next === value) return;
    if (valid) setLastWidth(width);
    setValue(next);
    setPreviewStatus("pending");
  }

  useEffect(() => {
    if (!source) {
      goToStep("upload", "replace");
      return;
    }
    if (!valid || previewStatus !== "pending") return;
    let cancelled = false;
    const timeout = setTimeout(async () => {
      try {
        const image = await source.sample(width, height);
        if (cancelled || !preview.current) return;
        const canvas = preview.current;
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas unavailable");
        ctx.putImageData(image, 0, 0);
        setPreviewStatus("ready");
      } catch {
        if (!cancelled) setPreviewStatus("failed");
      }
    }, 80);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [source, valid, width, height, previewStatus]);

  const saveSettings = useStepSettings(
    "patterncraft-size-settings",
    sizeSettingsSchema.safeParse({
      width,
      height,
      canvasCount,
      canvasColor,
      embroiderCanvas,
    }).data,
    "Не удалось сохранить размер схемы."
  );

  function navigate(step: "crop" | "colors") {
    if (step === "crop" || saveSettings()) goToStep(step);
  }
  if (!source) return null;
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
        Размер схемы
      </h1>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-20">
          <div className="pattern-linen relative grid h-[clamp(170px,30dvh,300px)] place-items-center overflow-hidden rounded-xl border bg-muted p-3 lg:h-[420px]">
            <canvas
              ref={preview}
              aria-label="Предварительный размер схемы без подбора ниток"
              aria-busy={valid && previewStatus === "pending"}
              className="size-full min-h-0 min-w-0 object-contain"
              style={{
                visibility: ready ? "visible" : "hidden",
                imageRendering: "pixelated",
                backgroundColor: `rgb(${canvasColor.r},${canvasColor.g},${canvasColor.b})`,
              }}
            />
            {!valid ? (
              <p className="absolute px-5 text-center text-sm text-muted-foreground">
                {limit < minWidth
                  ? "Нужен более широкий кадр"
                  : "Укажите ширину для предпросмотра"}
              </p>
            ) : previewStatus === "pending" ? (
              <Skeleton
                role="status"
                className="absolute inset-3 bg-card/80 motion-reduce:animate-none"
              >
                <span className="sr-only">Обновляем предпросмотр…</span>
              </Skeleton>
            ) : (
              previewStatus === "failed" && (
                <div
                  role="alert"
                  className="absolute flex flex-col items-center gap-2 px-4 text-center text-sm"
                >
                  Не удалось открыть кадр. Повторите попытку или выберите другое
                  фото.
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPreviewStatus("pending")}
                  >
                    <RotateCcw data-icon="inline-start" /> Повторить
                  </Button>
                </div>
              )
            )}
          </div>
          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-3 py-3 text-sm tabular-nums sm:px-4 sm:text-base"
            aria-live="polite"
          >
            <div>
              <p className="text-xs text-muted-foreground">Клеток в схеме</p>
              <p className="font-semibold">
                {valid ? `${width} × ${height}` : "—"}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted-foreground">
                На канве {canvasCount} ct
              </p>
              <p className="font-semibold">
                {valid
                  ? `${((width * 2.54) / canvasCount).toFixed(1)} × ${((height * 2.54) / canvasCount).toFixed(1)} см`
                  : "—"}
              </p>
            </div>
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-5 rounded-2xl border bg-card p-4 sm:p-6">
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
                aria-invalid={!valid}
                aria-describedby={
                  !valid ? "width-error" : enlarged ? "width-note" : undefined
                }
                aria-keyshortcuts="ArrowUp ArrowDown Shift+ArrowUp Shift+ArrowDown Escape"
                onKeyDown={(event) => {
                  if (
                    event.ctrlKey ||
                    event.metaKey ||
                    event.altKey ||
                    event.nativeEvent.isComposing ||
                    limit < minWidth
                  )
                    return;
                  if (event.key === "Escape" && !valid) {
                    event.preventDefault();
                    changeWidth(String(lastWidth));
                    return;
                  }
                  if (event.key !== "ArrowUp" && event.key !== "ArrowDown")
                    return;
                  event.preventDefault();
                  const delta =
                    (event.key === "ArrowUp" ? 1 : -1) *
                    (event.shiftKey ? 10 : 1);
                  const next = valid ? width + delta : suggestedWidth;
                  changeWidth(
                    String(Math.max(minWidth, Math.min(limit, next)))
                  );
                }}
                onChange={(event) => changeWidth(event.target.value)}
                className="h-11 w-24 shrink-0 text-center text-lg font-bold tabular-nums"
              />
            </div>
            {stops.length > 1 && (
              <>
                <input
                  type="range"
                  min={0}
                  max={stops.length - 1}
                  value={sliderIndex}
                  aria-label="Ширина схемы, крестиков"
                  aria-valuetext={String(stops[sliderIndex])}
                  aria-describedby={enlarged ? "width-note" : undefined}
                  className="mt-1 h-10 w-full accent-primary"
                  onChange={(e) =>
                    changeWidth(String(stops[Number(e.target.value)]))
                  }
                />
                <div
                  className="@container relative flex justify-between text-xs text-muted-foreground"
                  data-width-labels=""
                  aria-hidden="true"
                >
                  <span>{minWidth}</span>
                  {[100, 500].map((tick) => {
                    const position = stops.indexOf(tick) / (stops.length - 1);
                    return position > 0 && position < 0.88 ? (
                      <span
                        key={tick}
                        className={`absolute -translate-x-1/2 ${position > 0.78 ? "hidden @[24rem]:block" : ""}`}
                        style={{ left: `${position * 100}%` }}
                      >
                        {tick}
                      </span>
                    ) : null;
                  })}
                  <span>{limit}</span>
                </div>
              </>
            )}
            {!valid && (
              <div className="mt-2 space-y-2">
                <p
                  id="width-error"
                  role="alert"
                  className="text-sm text-destructive"
                >
                  {limit < minWidth
                    ? "Кадр слишком узкий. Вернитесь к кадрированию и выберите более широкий фрагмент."
                    : limit === minWidth
                      ? `Для этого кадра подходит только ширина ${minWidth}.`
                      : width > limit && limit < maxWidth
                        ? `Высота превышает ${maxHeight} крестиков. Уменьшите ширину до ${limit} или измените кадр.`
                        : `Введите целое число от ${minWidth} до ${limit}.`}
                </p>
                {limit < minWidth ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate("crop")}
                  >
                    Изменить кадр
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => changeWidth(String(suggestedWidth))}
                  >
                    Задать ширину {suggestedWidth}
                  </Button>
                )}
              </div>
            )}
            {enlarged && (
              <p id="width-note" className="mt-2 text-sm text-muted-foreground">
                В кадре всего {area.width} пикс. по ширине. Увеличение схемы не
                добавит деталей.
              </p>
            )}
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Каунт канвы</legend>
            <div className="grid grid-cols-4 gap-1.5 min-[420px]:grid-cols-7">
              {CANVAS_COUNTS.map((count) => (
                <Button
                  key={count}
                  size="sm"
                  className="min-w-0 px-1"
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
                  className="min-w-0 justify-start gap-1 px-1.5 text-xs whitespace-normal min-[380px]:gap-2 min-[380px]:px-2 min-[380px]:text-sm"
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
            <Button disabled={!ready} onClick={() => navigate("colors")}>
              Далее
              <ArrowRight data-icon="inline-end" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
