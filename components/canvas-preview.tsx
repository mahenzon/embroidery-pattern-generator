"use client";

import { useLanguage } from "./language";

import { useCallback, useState, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RGB } from "@/lib/fabric";

// A browser can refuse a canvas or reclaim it under memory pressure.
// Retry just the drawing surface, keeping the computed chart and exports.
export function CanvasPreview({
  children,
  onRetry,
}: {
  children: (unavailable: () => void) => ReactNode;
  onRetry?: () => void;
}) {
  const { t } = useLanguage();
  const [failed, setFailed] = useState(false);
  const unavailable = useCallback(() => setFailed(true), []);
  if (!failed) return children(unavailable);
  return (
    <div
      role="alert"
      className="flex min-h-40 flex-col items-center justify-center gap-3 rounded-xl border bg-card p-4 text-center text-sm"
    >
      {t.palette.unavailable}
      <Button
        variant="outline"
        onClick={() => {
          setFailed(false);
          onRetry?.();
        }}
      >
        <RotateCcw data-icon="inline-start" /> {t.palette.retry}
      </Button>
    </div>
  );
}

export function PaletteBitmap({
  image,
  unavailable,
  busy,
  fabric,
}: {
  image: ImageData;
  unavailable: () => void;
  busy: boolean;
  fabric?: RGB;
}) {
  const { t } = useLanguage();
  const paint = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      if (!canvas) return;
      if (!drawBitmap(canvas, image)) return unavailable();
      canvas.addEventListener("contextlost", unavailable);
      return () => {
        canvas.removeEventListener("contextlost", unavailable);
        canvas.width = 0;
      };
    },
    [image, unavailable]
  );
  return (
    <canvas
      ref={paint}
      aria-label={fabric ? t.palette.before : t.palette.after}
      aria-busy={busy}
      className="size-full min-h-0 min-w-0 object-contain"
      style={{
        imageRendering: "pixelated",
        backgroundColor: fabric && `rgb(${fabric.r},${fabric.g},${fabric.b})`,
      }}
    />
  );
}

export function drawBitmap(
  canvas: HTMLCanvasElement,
  image: ImageData,
  paint?: (ctx: CanvasRenderingContext2D) => void
) {
  try {
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d");
    if (!ctx || ctx.isContextLost?.()) return false;
    if (paint) paint(ctx);
    else ctx.putImageData(image, 0, 0);
    return !ctx.isContextLost?.();
  } catch {
    return false;
  }
}
