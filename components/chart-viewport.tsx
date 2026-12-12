"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Eye, Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ProcessResult } from "@/lib/color-processor";
import {
  getFitScale,
  getPatternSymbols,
  symbolInk,
  visibleCells,
} from "@/lib/pattern-rendering";

const scales = [0.1, 0.2, 0.5, 1, 2, 3, 4, 6, 8, 10, 12, 16, 20, 24, 32, 40];

export function ChartViewport({ pattern }: { pattern: ProcessResult }) {
  const { width, height, colors, imageData, pixelIndices } = pattern;
  const viewport = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const source = useRef<HTMLCanvasElement | null>(null);
  useLayoutEffect(() => {
    const bitmap = document.createElement("canvas");
    bitmap.width = width;
    bitmap.height = height;
    bitmap.getContext("2d")!.putImageData(imageData, 0, 0);
    source.current = bitmap;
  }, [width, height, imageData]);
  const [dimensions, setDimensions] = useState({ width: 1, height: 1 });
  const [manual, setManual] = useState<number | null>(null);
  const [symbols, setSymbols] = useState(false);
  const fit = getFitScale(
    width,
    height,
    dimensions.width - 16,
    dimensions.height - 16
  );
  const zoom = manual ?? fit;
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
          : {
              x:
                Math.min(width / 2, el.clientWidth / (2 * zoom)) +
                el.scrollLeft / zoom,
              y:
                Math.min(height / 2, el.clientHeight / (2 * zoom)) +
                el.scrollTop / zoom,
            };
      setManual(scale);
      if (scale === null || scale < 12) setSymbols(false);
    },
    [width, height, zoom]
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

  useLayoutEffect(() => {
    const el = viewport.current!;
    const output = canvas.current!;
    const ctx = output.getContext("2d")!;
    const bitmap = source.current!;
    const marks = getPatternSymbols(colors);
    const inks = colors.map((c) => symbolInk(c.dmc));
    const { width: w, height: h } = dimensions;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    output.width = Math.ceil(w * ratio);
    output.height = Math.ceil(h * ratio);
    ctx.scale(ratio, ratio);
    ctx.imageSmoothingEnabled = false;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `bold ${zoom * 0.65}px "Courier New", monospace`;
    // A single viewport-sized raster keeps the symbols sharp at any zoom.
    function draw() {
      const left = el.scrollLeft - Math.max(0, (w - width * zoom) / 2);
      const top = el.scrollTop - Math.max(0, (h - height * zoom) / 2);
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(bitmap, -left, -top, width * zoom, height * zoom);
      if (!symbols) return;
      const [x0, x1] = visibleCells(left, w, zoom, width);
      const [y0, y1] = visibleCells(top, h, zoom, height);
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const index = pixelIndices[y * width + x];
          const mark = marks[index];
          if (!mark) continue;
          ctx.fillStyle = inks[index];
          ctx.fillText(mark, (x + 0.5) * zoom - left, (y + 0.5) * zoom - top);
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
    }
    draw();
    el.addEventListener("scroll", draw, { passive: true });
    return () => el.removeEventListener("scroll", draw);
  }, [dimensions, zoom, symbols, colors, pixelIndices, width, height]);

  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border bg-card">
      <div className="flex flex-wrap items-center gap-1 border-b p-2">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Отдалить"
          disabled={zoom <= fit}
          onClick={() => changeZoom(-1)}
        >
          <ZoomOut />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Приблизить"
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
          className="ml-auto px-2"
          size="sm"
          variant={symbols ? "default" : "outline"}
          aria-pressed={symbols}
          onClick={() => {
            if (!symbols && zoom < 12) setScale(16);
            setSymbols(!symbols);
          }}
        >
          <Eye data-icon="inline-start" />
          Символы
        </Button>
      </div>
      <div
        ref={viewport}
        tabIndex={0}
        role="region"
        aria-label="Прокрутка схемы"
        className="h-[clamp(240px,48dvh,520px)] overflow-auto bg-muted lg:h-[clamp(380px,60dvh,650px)]"
      >
        <div
          style={{
            width: Math.max(dimensions.width, width * zoom),
            height: Math.max(dimensions.height, height * zoom),
          }}
        >
          <canvas
            ref={canvas}
            aria-label={`Схема ${width} × ${height}`}
            className="sticky top-0 left-0 block max-w-none"
            style={{ width: dimensions.width, height: dimensions.height }}
          />
        </div>
      </div>
    </section>
  );
}
