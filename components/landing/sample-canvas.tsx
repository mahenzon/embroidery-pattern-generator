"use client";

import { threadTitle } from "@/lib/i18n/thread-names";

import { useCallback } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "../ui/button";
import { useLanguage } from "../language";
import { CanvasPreview } from "../canvas-preview";
import { drawSample, threadColor, type Drawing } from "@/lib/landing-rendering";
import type { PaletteColor, PatternGrid } from "@/lib/color-processor";
import { cn } from "@/lib/utils";

interface Props {
  pattern: PatternGrid;
  mode: Drawing;
  className?: string;
}

function Artwork({
  pattern,
  mode,
  className,
  unavailable,
}: Props & { unavailable: () => void }) {
  const { t } = useLanguage();
  const paint = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      if (!canvas) return;
      try {
        drawSample(canvas, pattern, mode);
      } catch {
        return unavailable();
      }
      canvas.addEventListener("contextlost", unavailable);
      return () => {
        canvas.removeEventListener("contextlost", unavailable);
        canvas.width = 0;
      };
    },
    [mode, pattern, unavailable]
  );
  return (
    <canvas
      ref={paint}
      role="img"
      aria-label={mode === "chart" ? t.home.symbolChart : t.home.sample}
      className={cn("size-full object-contain", className)}
    />
  );
}

export function SampleCanvas({
  onUnavailable,
  ...props
}: Props & { onUnavailable?: (failed: boolean) => void }) {
  const fallback = useCallback(() => onUnavailable?.(true), [onUnavailable]);
  if (onUnavailable) return <Artwork {...props} unavailable={fallback} />;
  return (
    <CanvasPreview>
      {(unavailable) => <Artwork {...props} unavailable={unavailable} />}
    </CanvasPreview>
  );
}

export function RetrySample({ onRetry }: { onRetry: () => void }) {
  const { t } = useLanguage();
  return (
    <Button variant="outline" size="sm" onClick={onRetry}>
      <RotateCcw />
      {t.palette.retry}
    </Button>
  );
}

export function Swatches({
  threads,
  compact = false,
}: {
  threads: PaletteColor[];
  compact?: boolean;
}) {
  const { locale } = useLanguage();
  const colors = compact
    ? threads.slice(0, 6).sort((a, b) => a.dmc.r - b.dmc.r)
    : threads;
  return (
    <span
      className={cn(
        "flex flex-wrap gap-y-1",
        compact ? "-space-x-1.5" : "flex-nowrap items-center -space-x-1"
      )}
    >
      {colors.map(({ dmc }) => (
        <span
          key={dmc.number}
          className={cn(
            "rounded-full border border-black/10 ring-2 ring-background",
            compact
              ? "size-[clamp(0.875rem,2.1vw,1.5rem)] max-[359px]:nth-[n+5]:hidden"
              : "aspect-square w-5 sm:w-6"
          )}
          style={{ backgroundColor: threadColor(dmc) }}
          title={`DMC ${dmc.number} · ${threadTitle(dmc.name, locale)}`}
        >
          <span className="sr-only">DMC {dmc.number}</span>
        </span>
      ))}
    </span>
  );
}
