"use client";

import { useLanguage } from "./language";
import { formatGrid } from "@/lib/i18n/locale";

import { memo, useEffect } from "react";
import { usePaletteHistory } from "./use-palette-history";
import dynamic from "next/dynamic";
import { Progress } from "@base-ui/react/progress";
import {
  ArrowLeft,
  ArrowRight,
  Loader2,
  Palette,
  RotateCcw,
  Undo2,
  Redo2,
  Image as ImageIcon,
} from "lucide-react";
import { usePattern } from "./use-pattern";
import type { PaletteColor } from "@/lib/color-processor";
import { Button } from "@/components/ui/button";
import { PaletteControls } from "./palette-controls";
import { CanvasPreview, PaletteBitmap } from "./canvas-preview";
import { Skeleton } from "@/components/ui/skeleton";
import { useStepSettings } from "./use-step-settings";
import { type CropSource, DEMO_MIN_STITCHES } from "@/lib/source-image";
import {
  goToStep,
  paletteSettingsSchema,
  readSettings,
} from "@/lib/pattern-state";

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

function ColorProgress({ percent }: { percent: number | null }) {
  const { t, locale } = useLanguage();
  return (
    <div className="pointer-events-none absolute max-w-[90%] rounded-2xl border bg-card px-4 py-2.5 text-sm shadow-sm">
      <div className="flex items-center gap-2">
        <Loader2
          aria-hidden
          className="size-4 shrink-0 text-primary motion-safe:animate-spin"
        />
        <span role="status">{t.palette.progress}</span>
        {percent !== null && (
          <span
            aria-hidden
            className="text-xs font-semibold tabular-nums text-primary"
          >
            {percent}%
          </span>
        )}
      </div>
      {percent !== null && (
        <Progress.Root
          value={percent}
          aria-label={t.palette.matching}
          locale={locale}
        >
          <Progress.Track className="mt-2 h-1 overflow-hidden rounded-full bg-secondary">
            <Progress.Indicator className="rounded-full bg-primary motion-safe:transition-[width] motion-safe:duration-100" />
          </Progress.Track>
        </Progress.Root>
      )}
    </div>
  );
}

export function PaletteConfig({
  source,
  preview,
}: {
  source: CropSource;
  preview: boolean;
}) {
  const { t, locale } = useLanguage();
  const detailDefault = source?.demo
    ? DEMO_MIN_STITCHES
    : defaults.detailThreshold;
  const {
    settings,
    setSettings,
    canUndo,
    canRedo,
    move,
    comparing: compareRequested,
    setComparing,
    interactions,
  } = usePaletteHistory(
    () =>
      readSettings("patterncraft-palette-settings", paletteSettingsSchema) ?? {
        ...defaults,
        detailThreshold: detailDefault,
      }
  );
  const { size, pattern, original, busy, failed, progress, rematching } =
    usePattern(settings, source);
  const comparing = compareRequested && !!original && !preview;
  const bitmap = comparing ? original : pattern?.imageData;
  const stitches =
    pattern?.colors.reduce(
      (sum, { count, dmc }) => (dmc.number === "canvas" ? sum : sum + count),
      0
    ) ?? 0;
  const canPreview = !!pattern && !busy && !failed && stitches > 0;
  const showingPreview = preview && canPreview;

  useEffect(() => {
    if (preview && !busy && !canPreview) goToStep("colors", "replace");
  }, [preview, busy, canPreview]);

  const saveSettings = useStepSettings(
    "patterncraft-palette-settings",
    size && paletteSettingsSchema.safeParse(settings).data,
    "palette"
  );

  function navigate(step: "size" | "preview") {
    if (step === "size" || saveSettings()) goToStep(step);
  }
  if (!size || (preview && busy))
    return (
      <div className="relative grid place-items-center">
        <Skeleton className="h-96 w-full" aria-label={t.palette.loading} />
        {size && <ColorProgress percent={progress} />}
      </div>
    );
  if (showingPreview)
    return (
      <PatternPreview
        pattern={pattern}
        canvasCount={size.canvasCount}
        canvasColor={size.canvasColor}
      />
    );
  return (
    <div className="flex flex-col gap-5" {...interactions}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {t.palette.title}
        </h1>
        <div className="flex flex-wrap items-center gap-1">
          <Button
            size="icon-sm"
            variant="outline"
            aria-label={t.palette.undo}
            title={t.palette.undo}
            aria-keyshortcuts="Control+z Meta+z"
            disabled={!canUndo}
            onClick={() => move("undo")}
          >
            <Undo2 />
          </Button>
          <Button
            size="icon-sm"
            variant="outline"
            aria-label={t.palette.redo}
            title={t.palette.redo}
            aria-keyshortcuts="Control+y Control+Shift+z Meta+Shift+z"
            disabled={!canRedo}
            onClick={() => move("redo")}
          >
            <Redo2 />
          </Button>
          <Button
            size="sm"
            variant={comparing ? "default" : "outline"}
            aria-pressed={comparing}
            disabled={!original}
            onClick={() => setComparing(!comparing)}
          >
            <ImageIcon data-icon="inline-start" />
            {t.palette.compare}
          </Button>
        </div>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-20">
          <div className="pattern-linen relative grid h-[clamp(200px,35dvh,350px)] place-items-center overflow-hidden rounded-xl border bg-muted p-3 lg:h-[460px]">
            {bitmap ? (
              <CanvasPreview>
                {(unavailable) => (
                  <PaletteBitmap
                    image={bitmap}
                    unavailable={unavailable}
                    busy={busy}
                    fabric={comparing ? size.canvasColor : undefined}
                  />
                )}
              </CanvasPreview>
            ) : (
              <Skeleton className="size-full" />
            )}
            {busy && <ColorProgress percent={progress} />}
            {failed && (
              <div
                role="alert"
                className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-card p-5 text-center text-sm"
              >
                {t.palette.failed}
                <Button variant="outline" onClick={() => move("retry")}>
                  <RotateCcw data-icon="inline-start" /> {t.retry}
                </Button>
              </div>
            )}
          </div>
          <div
            className="flex flex-wrap justify-between gap-2 text-sm tabular-nums"
            aria-live="polite"
          >
            <span>{formatGrid(size.width, size.height, "cells", locale)}</span>
            {canPreview && <strong>{t.stitches(stitches)}</strong>}
          </div>
          {!failed && !busy && !stitches && (
            <div
              role="status"
              className="flex flex-col items-center gap-2 rounded-xl border bg-card p-4 text-center text-sm"
            >
              <div className="grid size-10 place-items-center rounded-full bg-muted">
                <Palette className="size-5" />
              </div>
              {t.palette.empty}
              {pattern?.availableThreads.length ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setSettings({ ...settings, colorFrequencies: {} })
                  }
                >
                  {t.palette.restore}
                </Button>
              ) : settings.detailThreshold > 1 ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setSettings({ ...settings, detailThreshold: 1 })
                  }
                >
                  {t.palette.details}
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate("size")}
                >
                  {t.palette.fabric}
                </Button>
              )}
            </div>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-4 rounded-2xl border bg-card p-4 sm:p-6">
          <PaletteControls
            settings={settings}
            setSettings={setSettings}
            detailDefault={detailDefault}
            threads={pattern?.availableThreads ?? []}
            rematching={rematching}
            showRestore={!!stitches}
          />
          <div className="flex justify-between gap-2">
            <Button variant="outline" onClick={() => navigate("size")}>
              <ArrowLeft data-icon="inline-start" />
              {t.back}
            </Button>
            <Button disabled={!canPreview} onClick={() => navigate("preview")}>
              {t.next}
              <ArrowRight data-icon="inline-end" />
            </Button>
          </div>
          {pattern && !rematching && stitches > 0 && (
            <PaletteThreads colors={pattern.colors} busy={busy} />
          )}
        </div>
      </div>
    </div>
  );
}

const PaletteThreads = memo(function PaletteThreads({
  colors,
  busy,
}: {
  colors: PaletteColor[];
  busy: boolean;
}) {
  const { t } = useLanguage();
  const threads = colors.filter(({ dmc }) => dmc.number !== "canvas");
  return (
    <section className="min-w-0 border-t pt-4" aria-busy={busy}>
      <h2 id="palette-threads" className="mb-3 text-sm font-semibold">
        {t.palette.colors} ({threads.length})
      </h2>
      <ul
        aria-labelledby="palette-threads"
        className="grid max-h-80 grid-cols-1 gap-x-4 gap-y-3 overflow-y-auto sm:grid-cols-2"
      >
        {threads.map(({ dmc, count }) => (
          <li key={dmc.number} className="flex min-w-0 items-center gap-2.5">
            <span
              className="size-9 shrink-0 rounded-lg border border-black/10"
              style={{ backgroundColor: `rgb(${dmc.r},${dmc.g},${dmc.b})` }}
            />
            <div className="min-w-0 flex-1 text-xs">
              <div className="flex flex-wrap items-baseline justify-between gap-x-1 pr-1 tabular-nums">
                <strong className="text-sm">{dmc.number}</strong>
                <span>{t.shortCount(count)}</span>
              </div>
              <div
                className="truncate text-muted-foreground"
                title={dmc.name}
                lang="en"
              >
                {dmc.name}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
});
