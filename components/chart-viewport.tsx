"use client";

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Eye, Maximize2, X, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CanvasPreview, drawBitmap } from "./canvas-preview";
import {
  chartOffset,
  pickStitch,
  revealStitch,
  type Cell,
} from "@/lib/chart-inspection";
import type { ProcessResult } from "@/lib/color-processor";
import {
  getFitScale,
  canvasSymbolPainter,
  visibleCells,
} from "@/lib/pattern-rendering";

const scales = [0.1, 0.2, 0.5, 1, 2, 3, 4, 6, 8, 10, 12, 16, 20, 24, 32, 40];
const minSymbolScale = 12;

export function ChartViewport({ pattern }: { pattern: ProcessResult }) {
  return (
    <CanvasPreview>
      {(unavailable) => <Chart pattern={pattern} unavailable={unavailable} />}
    </CanvasPreview>
  );
}

function Chart({
  pattern,
  unavailable,
}: {
  pattern: ProcessResult;
  unavailable: () => void;
}) {
  const { width, height, colors, imageData, pixelIndices } = pattern;
  const viewport = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const source = useRef<HTMLCanvasElement | null>(null);
  useLayoutEffect(() => {
    const bitmap = document.createElement("canvas");
    if (!drawBitmap(bitmap, imageData)) {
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
  }, [imageData, unavailable]);
  const [dimensions, setDimensions] = useState({ width: 1, height: 1 });
  const [manual, setManual] = useState<number | null>(null);
  const [symbols, setSymbols] = useState(false);
  const [selected, setSelected] = useState<Cell | null>(null);
  const thread = selected
    ? colors[pixelIndices[selected.y * width + selected.x]].dmc
    : null;
  const fit = getFitScale(
    width,
    height,
    dimensions.width - 16,
    dimensions.height - 16
  );
  // A resize can make a previous zoom smaller than Fit, or shrink a
  // fit-to-screen chart until its symbols are unreadable.
  const zoom = Math.max(fit, manual ?? 0, symbols ? minSymbolScale : 0);
  const center = useRef({ x: width / 2, y: height / 2 });

  useLayoutEffect(() => {
    const el = viewport.current!;
    const observer = new ResizeObserver(() =>
      setDimensions({ width: el.clientWidth, height: el.clientHeight })
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const setScale = useCallback(
    (scale: number | null) => {
      const el = viewport.current!;
      center.current =
        scale === null
          ? { x: width / 2, y: height / 2 }
          : selected
            ? { x: selected.x + 0.5, y: selected.y + 0.5 }
            : {
                x:
                  Math.min(width / 2, el.clientWidth / (2 * zoom)) +
                  el.scrollLeft / zoom,
                y:
                  Math.min(height / 2, el.clientHeight / (2 * zoom)) +
                  el.scrollTop / zoom,
              };
      setManual(scale);
      if (scale === null || scale < minSymbolScale) setSymbols(false);
    },
    [width, height, zoom, selected]
  );

  const changeZoom = useCallback(
    (direction: number) => {
      const next =
        direction > 0
          ? scales.find((s) => s > zoom)
          : scales.findLast((s) => s < zoom && s > fit);
      setScale(next ?? null);
    },
    [zoom, fit, setScale]
  );

  useEffect(() => {
    const el = viewport.current!;
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      if (event.deltaY > 0 || zoom < 40) changeZoom(event.deltaY > 0 ? -1 : 1);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [changeZoom, zoom]);

  useLayoutEffect(() => {
    const el = viewport.current!;
    el.scrollTo(
      center.current.x * zoom - el.clientWidth / 2,
      center.current.y * zoom - el.clientHeight / 2
    );
  }, [zoom]);

  // Keep the selected cell in view after geometry changes without panning
  // on a pointer selection or disturbing ordinary scrolling.
  const revealSelection = useEffectEvent(() => {
    const el = viewport.current!;
    if (selected) el.scrollTo(revealStitch(el, selected, zoom));
  });
  useLayoutEffect(() => {
    revealSelection();
  }, [dimensions, zoom]);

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
          paint(index, x * zoom - left, y * zoom - top);
        }
      }
      for (let x = x0; x <= x1; x++) {
        ctx.fillStyle = x % 10 ? "#46332c44" : "#46332cbb";
        ctx.fillRect(x * zoom - left, -top, x % 10 ? 0.5 : 1.5, height * zoom);
      }
      for (let y = y0; y <= y1; y++) {
        ctx.fillStyle = y % 10 ? "#46332c44" : "#46332cbb";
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
    dimensions,
    zoom,
    symbols,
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
          aria-label="Отдалить"
          title="Отдалить"
          disabled={zoom <= fit}
          onClick={() => changeZoom(-1)}
        >
          <ZoomOut />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Приблизить"
          title="Приблизить"
          disabled={zoom >= 40}
          onClick={() => changeZoom(1)}
        >
          <ZoomIn />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="По размеру экрана"
          title="По размеру экрана"
          onClick={() => setScale(null)}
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
          onClick={() => {
            if (!symbols && zoom < minSymbolScale) setScale(16);
            setSymbols(!symbols);
          }}
        >
          <Eye className="max-[380px]:hidden" data-icon="inline-start" />
          Символы
        </Button>
      </div>
      <div
        ref={viewport}
        tabIndex={0}
        role="region"
        aria-label="Прокрутка схемы"
        aria-describedby="stitch-help"
        onClick={(event) => {
          const el = event.currentTarget;
          if (event.target !== canvas.current) return;
          const rect = el.getBoundingClientRect();
          el.focus({ preventScroll: true });
          setSelected(
            pickStitch(
              el,
              pattern,
              zoom,
              event.clientX - rect.left,
              event.clientY - rect.top
            )
          );
        }}
        onKeyDown={(event) => {
          if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
            return;
          if (event.key === "Escape") {
            setSelected(null);
            return;
          }
          const dx =
            Number(event.key === "ArrowRight") -
            Number(event.key === "ArrowLeft");
          const dy =
            Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
          if (!dx && !dy && event.key !== "Enter") return;
          event.preventDefault();
          const el = event.currentTarget;
          const cell =
            selected ??
            pickStitch(
              el,
              pattern,
              zoom,
              el.clientWidth / 2,
              el.clientHeight / 2
            );
          if (!cell) return;
          const next = {
            x: Math.max(0, Math.min(width - 1, cell.x + dx)),
            y: Math.max(0, Math.min(height - 1, cell.y + dy)),
          };
          setSelected(next);
          el.scrollTo(revealStitch(el, next, zoom));
        }}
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
            aria-label={`Схема ${width} × ${height}`}
            className="sticky top-0 left-0 block max-w-none cursor-crosshair"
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
          Нажмите на клетку или выберите её стрелками, чтобы узнать цвет нити.
        </p>
        <p
          role="status"
          aria-atomic="true"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums"
        >
          {selected && thread && (
            <>
              <span>
                Ряд {selected.y + 1} · Столбец {selected.x + 1}
              </span>
              <strong className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="size-4 rounded border border-black/15"
                  style={{
                    backgroundColor: `rgb(${thread.r},${thread.g},${thread.b})`,
                  }}
                />
                {thread.number === "canvas"
                  ? "Канва без крестика"
                  : `DMC ${thread.number}`}
              </strong>
            </>
          )}
        </p>
        {selected && (
          <Button
            aria-label="Снять выделение"
            variant="ghost"
            size="icon-sm"
            onClick={() => {
              setSelected(null);
              viewport.current?.focus({ preventScroll: true });
            }}
          >
            <X />
          </Button>
        )}
      </div>
    </section>
  );
}
