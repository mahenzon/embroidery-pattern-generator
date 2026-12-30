"use client";

import Image from "next/image";
import { useState } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import {
  designs,
  optionsFor,
  type Design,
  type Sample,
} from "@/lib/landing-pattern";
import { formatSize } from "@/lib/i18n/locale";
import { useLanguage } from "../language";
import { Button } from "../ui/button";
import { Skeleton } from "../ui/skeleton";
import { RetrySample, SampleCanvas, Swatches } from "./sample-canvas";
import { useSample } from "./use-sample";

interface Props {
  design: Design;
  photo?: Design;
  onChoose: (design: Design) => void;
  onView: (sample: Sample) => void;
}

const modes = ["original", "stitched", "chart"] as const;
const segment =
  "min-h-10 min-w-0 flex-1 rounded-md px-1 text-xs font-medium text-muted-foreground aria-pressed:shadow-sm sm:text-sm lg:text-base";

export function Playground({ design, photo, onChoose, onView }: Props) {
  const { t, locale } = useLanguage();
  const defaults = optionsFor(design);
  const [mode, setMode] = useState<(typeof modes)[number]>("stitched");
  const [width, setWidth] = useState(defaults.width);
  const [limit, setLimit] = useState(defaults.limit);
  const { sample, failed, retry, updating } = useSample(design, {
    width,
    limit,
  });
  const all = photo ? [photo, ...designs] : designs;
  const pattern = sample?.pattern;
  const threads = pattern?.availableThreads;
  return (
    <div className="grid items-center gap-6 pb-10 md:grid-cols-[1.27fr_1fr] md:gap-[5%] md:pb-16">
      <div className="min-w-0">
        <div
          className="pattern-linen relative grid aspect-[4/3] place-items-center overflow-hidden rounded-2xl bg-muted"
          aria-busy={updating}
        >
          {mode === "original" ? (
            <Image
              fill
              unoptimized
              src={design.url}
              alt={t.home.designs[design.id]}
              className="object-contain"
            />
          ) : pattern ? (
            <SampleCanvas
              pattern={pattern}
              mode={mode}
              className="absolute inset-0"
            />
          ) : failed ? (
            <RetrySample onRetry={retry} />
          ) : (
            <Skeleton className="size-full" />
          )}
        </div>
        <div
          role="group"
          aria-label={t.home.mode}
          className="mt-3 flex rounded-xl bg-muted p-1 sm:mt-4"
        >
          {modes.map((value) => (
            <Button
              key={value}
              variant="ghost"
              className={
                segment + " aria-pressed:bg-card aria-pressed:text-primary"
              }
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
            >
              {t.home[value]}
            </Button>
          ))}
        </div>
      </div>
      <div className="min-w-0 space-y-5 lg:space-y-6">
        <div className="relative flex h-12 items-center justify-between rounded-xl border bg-card px-3">
          <Image
            alt=""
            width={36}
            height={28}
            unoptimized
            src={design.url}
            className="h-7 w-9 rounded-md bg-muted object-cover"
          />
          <select
            className="absolute inset-0 size-full cursor-pointer appearance-none rounded-xl bg-transparent pr-9 pl-15 text-base font-semibold"
            aria-label={t.home.design}
            value={design.id}
            onChange={(event) => {
              const next = all.find((item) => item.id === event.target.value);
              if (next) onChoose(next);
            }}
          >
            {all.map((item) => (
              <option key={item.id} value={item.id}>
                {t.home.designs[item.id]}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden className="pointer-events-none size-4" />
        </div>
        <div>
          <label
            htmlFor="sample-width"
            className="flex items-center justify-between font-semibold"
          >
            {t.home.width}
            <strong aria-hidden className="text-lg text-primary tabular-nums">
              {width}
            </strong>
          </label>
          <input
            id="sample-width"
            type="range"
            min={40}
            max={140}
            step={4}
            value={width}
            className="block h-9 w-full accent-primary"
            onChange={(event) => setWidth(event.target.valueAsNumber)}
          />
          <p
            className="min-h-5 text-sm text-muted-foreground tabular-nums"
            aria-live="polite"
          >
            {pattern &&
              t.home.physical(
                formatSize(pattern.width, pattern.height, 14, locale)
              )}
          </p>
        </div>
        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 id="dmc-options" className="font-semibold">
              {t.palette.colors}
            </h3>
            {threads && threads.length !== limit && (
              <span className="text-sm text-muted-foreground">
                {t.home.used(threads.length, limit)}
              </span>
            )}
          </div>
          <div
            className="flex rounded-xl bg-muted p-1"
            role="group"
            aria-labelledby="dmc-options"
          >
            {defaults.choices.map((n) => (
              <Button
                variant="ghost"
                className={
                  segment +
                  " aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                }
                aria-pressed={n === limit}
                key={n}
                onClick={() => setLimit(n)}
              >
                {n}
              </Button>
            ))}
          </div>
          <div className="mt-3 min-h-6">
            {threads?.length ? (
              <Swatches threads={threads} />
            ) : pattern ? (
              <p role="status" className="text-sm">
                {t.palette.empty}
              </p>
            ) : null}
          </div>
        </div>
        <Button
          size="lg"
          className="w-full text-base font-semibold"
          disabled={updating || !threads?.length}
          onClick={() => sample && onView(sample)}
        >
          {t.home.details}
          <ArrowRight />
        </Button>
      </div>
    </div>
  );
}
