"use client";

import Image from "next/image";
import { useState } from "react";
import { ArrowUpRight, ChevronsLeftRight } from "lucide-react";
import type { Design, Sample } from "@/lib/landing-pattern";
import { useLanguage } from "./language";
import { Button } from "./ui/button";
import { Skeleton } from "./ui/skeleton";
import { RetrySample, SampleCanvas, Swatches } from "./landing/sample-canvas";
import { useSample } from "./landing/use-sample";

export function PatternComparison({
  design,
  onView,
}: {
  design: Design;
  onView: (sample: Sample) => void;
}) {
  const { t } = useLanguage();
  const [split, setSplit] = useState(50);
  const { sample, failed, retry } = useSample(design);
  const threads = sample?.pattern.availableThreads;
  function endpoint(original: boolean) {
    const value = original ? 100 : 0;
    return (
      <Button
        variant="ghost"
        size="sm"
        aria-pressed={split === value}
        className={`absolute top-3 min-h-8 rounded-full bg-[#211e18b8] px-3 text-xs font-semibold text-white backdrop-blur-md hover:bg-[#211e18de] hover:text-white aria-pressed:ring-2 aria-pressed:ring-white sm:top-4 sm:text-sm ${original ? "left-3 sm:left-4" : "right-3 sm:right-4"}`}
        onClick={() => setSplit(split === value ? 50 : value)}
      >
        {original ? t.home.photo : t.home.stitched}
      </Button>
    );
  }
  return (
    <figure className="min-w-0">
      <div className="pattern-linen relative aspect-[4/3] overflow-hidden rounded-2xl bg-muted shadow-[0_8px_20px_-13px_#75553966] focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-ring sm:rounded-3xl">
        <Image
          src={design.url}
          alt={t.home.designs[design.id]}
          aria-hidden={!!sample && split === 0}
          fill
          unoptimized
          priority
          className="object-contain"
        />
        {sample && (
          <>
            <div
              className="absolute inset-0"
              aria-hidden={split === 100}
              style={{ clipPath: `inset(0 0 0 ${split}%)` }}
            >
              <SampleCanvas pattern={sample.pattern} mode="stitched" />
            </div>
            <div
              aria-hidden
              className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow-sm"
              style={{ left: `${split}%` }}
            />
            <span
              aria-hidden
              className="absolute top-[73%] grid size-10 -translate-1/2 place-items-center rounded-full bg-white text-foreground shadow-md sm:size-12"
              style={{ left: `clamp(1.5rem, ${split}%, 100% - 1.5rem)` }}
            >
              <ChevronsLeftRight className="size-5" />
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={split}
              aria-label={t.home.compare}
              aria-valuetext={`${t.home.original} ${split}%, ${t.home.stitched} ${100 - split}%`}
              onChange={(event) => setSplit(Number(event.target.value))}
              className="absolute inset-0 size-full cursor-ew-resize touch-pan-y opacity-0"
            />
            {endpoint(true)}
            {endpoint(false)}
          </>
        )}
      </div>
      <figcaption className="mt-1 flex min-h-11 items-center justify-between gap-2 text-xs text-muted-foreground min-[900px]:text-base">
        {sample && threads ? (
          <>
            <span className="flex items-center gap-2">
              <Swatches threads={threads} compact />
              {t.upload.colors(threads.length)}
            </span>
            <Button
              variant="ghost"
              className="gap-1 px-0 text-inherit font-semibold text-primary hover:bg-transparent hover:text-primary hover:underline"
              disabled={!threads.length}
              onClick={() => onView(sample)}
            >
              {t.home.view}
              <ArrowUpRight />
            </Button>
          </>
        ) : failed ? (
          <RetrySample onRetry={retry} />
        ) : (
          <Skeleton className="h-5 w-32" />
        )}
      </figcaption>
    </figure>
  );
}
