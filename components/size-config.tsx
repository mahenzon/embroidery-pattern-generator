"use client";

import { useLanguage } from "./language";
import {
  ArtworkFrame,
  EditorHeading,
  PreviewSummary,
  StepActions,
} from "./editor-layout";

import { useState, useRef, useEffect } from "react";
import { Check, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useStepSettings } from "./use-step-settings";
import { drawBitmap } from "./canvas-preview";
import type { CropSource } from "@/lib/source-image";
import { formatSize } from "@/lib/i18n/locale";
import { demoSize } from "@/lib/demo-images";
import { CANVAS_COLORS, fabricOption } from "@/lib/fabric";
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

export function SizeConfig({ source }: { source: CropSource }) {
  const { t, locale } = useLanguage();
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
    () => (saved && fabricOption(saved.canvasColor)) ?? CANVAS_COLORS[0]
  );
  const [embroiderCanvas, setEmbroiderCanvas] = useState(
    saved?.embroiderCanvas ?? false
  );
  const [previewStatus, setPreviewStatus] = useState<
    "pending" | "ready" | "failed"
  >("pending");
  const preview = useRef<HTMLCanvasElement>(null);
  const widthInput = useRef<HTMLInputElement>(null);
  const submitWhenReady = useRef(false);
  const area = source?.crop;
  // Keep the text untouched while an IME is composing full-width digits.
  const digits = value.replace(/[０-９]/g, (digit) =>
    String(digit.charCodeAt(0) - 0xff10)
  );
  const width = /^\d+$/.test(digits) ? Number(digits) : NaN;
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
    submitWhenReady.current = false;
    if (valid) setLastWidth(width);
    setValue(next);
    setPreviewStatus("pending");
  }

  useEffect(() => {
    if (!source) {
      goToStep("upload", "replace");
      return;
    }
    const canvas = preview.current;
    if (!valid || !canvas || previewStatus === "failed") return;
    let cancelled = false;
    const fail = () => {
      cancelled = true;
      submitWhenReady.current = false;
      setPreviewStatus("failed");
    };
    canvas.addEventListener("contextlost", fail);
    const paint = async () => {
      if (cancelled) return;
      try {
        const image = await source.sample(width, height);
        if (cancelled || canvas !== preview.current) return;
        if (!drawBitmap(canvas, image)) return fail();
        setPreviewStatus("ready");
      } catch {
        if (!cancelled) fail();
      }
    };
    const timeout =
      previewStatus === "pending" ? setTimeout(paint, 80) : undefined;
    return () => {
      cancelled = true;
      canvas.removeEventListener("contextlost", fail);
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
    "size"
  );

  function navigate(step: "crop" | "colors") {
    if (step === "crop" || saveSettings()) goToStep(step);
  }

  useEffect(() => {
    if (ready && submitWhenReady.current) {
      submitWhenReady.current = false;
      if (saveSettings()) goToStep("colors");
    }
  }, [ready, saveSettings]);
  if (!source) return null;
  return (
    <div className="flex flex-col gap-5">
      <EditorHeading title={t.size.title} />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-20">
          <ArtworkFrame>
            <canvas
              key={previewStatus === "failed" ? "failed" : "preview"}
              ref={preview}
              aria-label={t.size.preview}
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
                {limit < minWidth ? t.size.wider : t.size.enterWidth}
              </p>
            ) : previewStatus === "pending" ? (
              <Skeleton
                role="status"
                className="absolute inset-3 bg-card/80 motion-reduce:animate-none"
              >
                <span className="sr-only">{t.size.updating}</span>
              </Skeleton>
            ) : (
              previewStatus === "failed" && (
                <div
                  role="alert"
                  className="absolute flex flex-col items-center gap-2 px-4 text-center text-sm"
                >
                  {t.size.failed}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setPreviewStatus("pending");
                      widthInput.current?.focus();
                    }}
                  >
                    <RotateCcw data-icon="inline-start" /> {t.retry}
                  </Button>
                </div>
              )
            )}
          </ArtworkFrame>
          <PreviewSummary>
            <div>
              <p className="text-xs text-muted-foreground">
                {t.size.dimensions}
              </p>
              <p className="font-semibold">
                {valid ? `${width} × ${height}` : "—"}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted-foreground">
                {t.size.finished(canvasCount)}
              </p>
              <p className="font-semibold">
                {valid ? formatSize(width, height, canvasCount, locale) : "—"}
              </p>
            </div>
          </PreviewSummary>
        </div>
        <div className="flex min-w-0 flex-col gap-4 rounded-2xl border bg-card p-4 shadow-xs sm:p-5">
          <div>
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="stitch-width" className="text-sm font-semibold">
                {t.size.width}
              </label>
              <Input
                ref={widthInput}
                id="stitch-width"
                type="text"
                inputMode="numeric"
                enterKeyHint="next"
                onBlur={() => {
                  submitWhenReady.current = false;
                }}
                value={value}
                aria-invalid={!valid}
                aria-describedby={
                  !valid ? "width-error" : enlarged ? "width-note" : undefined
                }
                aria-keyshortcuts="ArrowUp ArrowDown Shift+ArrowUp Shift+ArrowDown Escape Enter"
                onKeyDown={(event) => {
                  if (
                    event.ctrlKey ||
                    event.metaKey ||
                    event.altKey ||
                    event.nativeEvent.isComposing ||
                    event.nativeEvent.keyCode === 229 ||
                    limit < minWidth
                  )
                    return;
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !event.repeat
                  ) {
                    event.preventDefault();
                    if (ready) navigate("colors");
                    else
                      submitWhenReady.current =
                        valid && previewStatus === "pending";
                    return;
                  }
                  if (event.key === "Escape") {
                    event.preventDefault();
                    submitWhenReady.current = false;
                    if (!valid) changeWidth(String(lastWidth));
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
                className="h-11 w-20 shrink-0 text-center text-lg font-bold text-primary tabular-nums sm:w-24"
              />
            </div>
            {stops.length > 1 && (
              <>
                <input
                  type="range"
                  min={0}
                  max={stops.length - 1}
                  value={sliderIndex}
                  aria-label={t.size.width}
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
                    ? t.size.narrow
                    : limit === minWidth
                      ? t.size.only(minWidth)
                      : width > limit && limit < maxWidth
                        ? t.size.tooTall(maxHeight, limit)
                        : t.size.range(minWidth, limit)}
                </p>
                {limit < minWidth ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate("crop")}
                  >
                    {t.size.recrop}
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      changeWidth(String(suggestedWidth));
                      widthInput.current?.focus();
                    }}
                  >
                    {t.size.setWidth(suggestedWidth)}
                  </Button>
                )}
              </div>
            )}
            {enlarged && (
              <p id="width-note" className="mt-2 text-sm text-muted-foreground">
                {t.size.enlarged(area.width)}
              </p>
            )}
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">
              {t.size.count}
            </legend>
            <div className="grid grid-cols-4 gap-1.5 min-[420px]:grid-cols-7">
              {CANVAS_COUNTS.map((count) => (
                <Button
                  key={count}
                  size="sm"
                  className="min-w-0 px-1 tabular-nums aria-pressed:border-primary aria-pressed:font-bold"
                  aria-pressed={count === canvasCount}
                  variant={count === canvasCount ? "default" : "outline"}
                  onClick={() => setCanvasCount(count)}
                >
                  {count}
                </Button>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {t.size.countHelp}
            </p>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">
              {t.size.color}
            </legend>
            <div className="grid grid-cols-2 gap-2">
              {CANVAS_COLORS.map((c) => (
                <Button
                  key={c.label.en}
                  size="sm"
                  className="min-w-0 justify-start gap-1 px-1.5 text-left text-xs whitespace-normal aria-pressed:border-primary aria-pressed:bg-secondary aria-pressed:font-semibold aria-pressed:text-secondary-foreground max-[360px]:px-1 min-[380px]:gap-2 min-[380px]:px-2 min-[380px]:text-sm"
                  aria-pressed={c === canvasColor}
                  variant="outline"
                  onClick={() => setCanvasColor(c)}
                >
                  <span
                    aria-hidden
                    className="grid size-6 shrink-0 place-items-center rounded-md border border-black/25 text-[#30211f] max-[360px]:size-[18px] sm:size-7"
                    style={{ backgroundColor: `rgb(${c.r},${c.g},${c.b})` }}
                  >
                    {c === canvasColor && (
                      <Check
                        className="size-4 max-[360px]:size-3.5"
                        strokeWidth={3}
                      />
                    )}
                  </span>
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    {c.label[locale]}
                  </span>
                </Button>
              ))}
            </div>
          </fieldset>
          <label className="flex min-h-11 cursor-pointer items-start gap-2.5">
            <input
              type="checkbox"
              role="switch"
              aria-label={t.size.stitchBackground}
              checked={embroiderCanvas}
              onChange={(e) => setEmbroiderCanvas(e.target.checked)}
              className="mt-0.5 size-5 shrink-0 cursor-pointer accent-primary"
            />
            <span className="text-sm font-semibold">
              {t.size.stitchBackground}
              <span className="mt-1 block text-xs font-normal text-muted-foreground">
                {embroiderCanvas ? t.size.include : t.size.exclude}
              </span>
            </span>
          </label>
          <StepActions
            disabled={!ready}
            onBack={() => navigate("crop")}
            onNext={() => navigate("colors")}
          />
        </div>
      </div>
    </div>
  );
}
