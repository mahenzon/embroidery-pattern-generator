"use client";

import { useLanguage } from "./language";

import { useLayoutEffect, useRef } from "react";
import { useChartNavigation } from "./use-chart-navigation";
import { Eye, Maximize2, X, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CanvasPreview, drawBitmap } from "./canvas-preview";
import { chartOffset } from "@/lib/chart-inspection";
import type { ProcessResult } from "@/lib/color-processor";
import {
  canvasSymbolPainter,
  drawPatternPixels,
  symbolInk,
  visibleCells,
} from "@/lib/pattern-rendering";

interface ChartProps {
  pattern: ProcessResult;
  fitSymbols?: boolean;
  highlight: number | null;
  clearHighlight: () => void;
}

export function ChartViewport(props: ChartProps) {
  return (
    <CanvasPreview>
      {(unavailable) => <Chart {...props} unavailable={unavailable} />}
    </CanvasPreview>
  );
}

function Chart({
  pattern,
  fitSymbols,
  highlight,
  clearHighlight,
  unavailable,
}: ChartProps & {
  unavailable: () => void;
}) {
  const { t } = useLanguage();
  const { width, height, colors, imageData, pixelIndices } = pattern;
  const {
    viewport,
    dimensions,
    fit,
    zoom,
    selected,
    symbols,
    changeZoom,
    resetZoom,
    toggleSymbols,
    clearSelection,
    interactions,
  } = useChartNavigation(pattern, fitSymbols);
  const canvas = useRef<HTMLCanvasElement>(null);
  const source = useRef<HTMLCanvasElement | null>(null);
  useLayoutEffect(() => {
    const bitmap = document.createElement("canvas");
    const ready = drawBitmap(
      bitmap,
      imageData,
      highlight === null
        ? undefined
        : (ctx) => drawPatternPixels(ctx, pattern, highlight)
    );
    if (!ready) {
      bitmap.width = 0;
      return unavailable();
    }
    bitmap.addEventListener("contextlost", unavailable);
    source.current = bitmap;
    return () => {
      bitmap.removeEventListener("contextlost", unavailable);
      bitmap.width = 0;
      source.current = null;
    };
  }, [pattern, imageData, highlight, unavailable]);
  const thread = selected
    ? colors[pixelIndices[selected.y * width + selected.x]].dmc
    : null;

  useLayoutEffect(() => {
    const el = viewport.current!;
    const output = canvas.current!;
    const bitmap = source.current;
    if (!bitmap) return;
    const { width: w, height: h } = dimensions;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    output.width = Math.ceil(w * ratio);
    output.height = Math.ceil(h * ratio);
    const ctx = output.getContext("2d");
    if (!ctx || ctx.isContextLost?.()) return unavailable();
    ctx.scale(ratio, ratio);
    ctx.imageSmoothingEnabled = false;
    const paint = symbols ? canvasSymbolPainter(ctx, colors, zoom) : null;
    const dark =
      highlight !== null && symbolInk(colors[highlight].dmc) === "#000";
    const fine = dark ? "#ffffff44" : "#46332c44";
    const major = dark ? "#ffffffbb" : "#46332cbb";
    // A single viewport-sized raster keeps the symbols sharp at any zoom.
    const draw = () => {
      const { left, top } = chartOffset(el, { width, height }, zoom);
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(bitmap, -left, -top, width * zoom, height * zoom);
      if (!paint) return;
      const [x0, x1] = visibleCells(left, w, zoom, width);
      const [y0, y1] = visibleCells(top, h, zoom, height);
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const index = pixelIndices[y * width + x];
          if (highlight === null || index === highlight)
            paint(index, x * zoom - left, y * zoom - top);
        }
      }
      for (let x = x0; x <= x1; x++) {
        ctx.fillStyle = x % 10 ? fine : major;
        ctx.fillRect(x * zoom - left, -top, x % 10 ? 0.5 : 1.5, height * zoom);
      }
      for (let y = y0; y <= y1; y++) {
        ctx.fillStyle = y % 10 ? fine : major;
        ctx.fillRect(-left, y * zoom - top, width * zoom, y % 10 ? 0.5 : 1.5);
      }
    };
    draw();
    output.addEventListener("contextlost", unavailable);
    el.addEventListener("scroll", draw, { passive: true });
    return () => {
      output.removeEventListener("contextlost", unavailable);
      el.removeEventListener("scroll", draw);
    };
  }, [
    viewport,
    dimensions,
    zoom,
    symbols,
    highlight,
    colors,
    pixelIndices,
    imageData,
    width,
    height,
    unavailable,
  ]);

  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border bg-card">
      <div className="flex flex-wrap items-center gap-0.5 border-b p-1 sm:gap-1 sm:p-2">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t.preview.zoomOut}
          title={t.preview.zoomOut}
          disabled={zoom <= fit}
          onClick={() => changeZoom(-1)}
        >
          <ZoomOut />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t.preview.zoomIn}
          title={t.preview.zoomIn}
          disabled={zoom >= 40}
          onClick={() => changeZoom(1)}
        >
          <ZoomIn />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t.preview.fit}
          title={t.preview.fit}
          onClick={resetZoom}
        >
          <Maximize2 />
        </Button>
        <span className="text-xs tabular-nums text-muted-foreground">
          {Math.round((100 * zoom) / fit)}%
        </span>
        <Button
          className="ml-auto px-2 max-[380px]:text-xs"
          size="sm"
          variant={symbols ? "default" : "outline"}
          aria-pressed={symbols}
          onClick={toggleSymbols}
        >
          <Eye className="max-[380px]:hidden" data-icon="inline-start" />
          {t.preview.symbols}
        </Button>
      </div>
      {highlight !== null && (
        <div className="flex flex-wrap items-center justify-between gap-x-2 border-b bg-secondary px-3 py-1 text-sm text-secondary-foreground">
          <span role="status" className="tabular-nums">
            <strong>DMC {colors[highlight].dmc.number}</strong> ·{" "}
            {t.shortCount(colors[highlight].count)}
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              clearHighlight();
              viewport.current?.focus({ preventScroll: true });
            }}
          >
            <X data-icon="inline-start" /> {t.preview.showAll}
          </Button>
        </div>
      )}
      <div
        ref={viewport}
        tabIndex={0}
        role="region"
        aria-label={t.preview.scroll}
        aria-describedby="stitch-help"
        aria-keyshortcuts="Plus - 0 Enter Escape ArrowUp ArrowDown ArrowLeft ArrowRight"
        {...interactions}
        className="pattern-linen h-[clamp(240px,48dvh,520px)] overflow-auto bg-muted focus-visible:-outline-offset-2 lg:h-[clamp(380px,60dvh,650px)]"
      >
        <div
          className="relative"
          style={{
            width: Math.max(dimensions.width, width * zoom),
            height: Math.max(dimensions.height, height * zoom),
          }}
        >
          <canvas
            ref={canvas}
            aria-label={`${t.preview.chart} ${width} × ${height}`}
            className={
              zoom > fit
                ? "sticky top-0 left-0 block max-w-none cursor-grab active:cursor-grabbing"
                : "sticky top-0 left-0 block max-w-none cursor-crosshair"
            }
            style={{ width: dimensions.width, height: dimensions.height }}
          />
          {selected && (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 overflow-clip"
            >
              <span
                className="absolute min-h-1.5 min-w-1.5 -translate-x-1/2 -translate-y-1/2 ring-2 ring-black outline-2 outline-offset-2 outline-white"
                style={{
                  width: zoom,
                  height: zoom,
                  left:
                    Math.max(0, (dimensions.width - width * zoom) / 2) +
                    (selected.x + 0.5) * zoom,
                  top:
                    Math.max(0, (dimensions.height - height * zoom) / 2) +
                    (selected.y + 0.5) * zoom,
                }}
              />
            </div>
          )}
        </div>
      </div>
      <div className="flex min-h-12 items-center justify-between gap-2 border-t px-3 py-1 text-xs sm:text-sm">
        <p
          id="stitch-help"
          className={selected ? "sr-only" : "text-muted-foreground"}
        >
          {t.preview.help}
        </p>
        <p
          role="status"
          aria-atomic="true"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums"
        >
          {selected && thread && (
            <>
              <span>{t.preview.position(selected.y + 1, selected.x + 1)}</span>
              <strong className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="size-4 rounded border border-black/15"
                  style={{
                    backgroundColor: `rgb(${thread.r},${thread.g},${thread.b})`,
                  }}
                />
                {thread.number === "canvas"
                  ? t.preview.bare
                  : `DMC ${thread.number}`}
              </strong>
            </>
          )}
        </p>
        {selected && (
          <Button
            aria-label={t.preview.clear}
            variant="ghost"
            size="icon-sm"
            onClick={clearSelection}
          >
            <X />
          </Button>
        )}
      </div>
    </section>
  );
}
