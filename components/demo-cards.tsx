"use client";

import Image from "next/image";
import { useState, useEffect } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { useLanguage } from "./language";
import { demoImages, demoSize, type DemoImage } from "@/lib/demo-images";
import { gridUnit } from "@/lib/i18n/locale";

const demoCodes = new Set(demoImages.flatMap(({ threads }) => threads));

function DemoDetails({ demo }: { demo: DemoImage }) {
  const { t, locale } = useLanguage();
  const { width, height } = demoSize(demo);
  const count = demo.threads.length;
  return (
    <span
      id={`details-${demo.id}`}
      className="mt-auto flex flex-wrap items-baseline justify-between gap-x-1 gap-y-1 px-2.5 pt-1.5 pb-3 text-xs tabular-nums sm:px-3.5 sm:pb-3.5"
    >
      <span className="text-muted-foreground">
        {width} × {height}
        <span className="sr-only">
          {" "}
          {gridUnit(width, height, "stitches", locale)}
        </span>
      </span>
      <span className="font-semibold text-primary">
        {t.upload.colors(count)}
        <span className="sr-only"> DMC</span>
      </span>
    </span>
  );
}

export function DemoCards({
  category,
  busy,
  onSelect,
}: {
  category: DemoImage["category"] | null;
  busy: string | null;
  onSelect: (demo: DemoImage) => void;
}) {
  const { t, locale } = useLanguage();
  const [swatches, setSwatches] = useState<Map<string, string>>();

  // Decorative color chips should neither delay the picker nor make the
  // upload-only path download the DMC chart.
  useEffect(() => {
    let active = true;
    void import("@/lib/dmc-colors")
      .then(({ DMC_COLORS }) => {
        if (active)
          setSwatches(
            new Map(
              DMC_COLORS.filter(({ number }) => demoCodes.has(number)).map(
                ({ number, r, g, b }) => [number, `rgb(${r},${g},${b})`]
              )
            )
          );
      })
      .catch(() => {
        // The design and thread count remain available without the chips.
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
      {demoImages
        .filter((img) => !category || category === img.category)
        .map((img) => (
          <button
            key={img.id}
            type="button"
            aria-label={t.upload.select(img.title[locale])}
            aria-describedby={`details-${img.id}`}
            aria-busy={busy === img.id}
            aria-disabled={busy === img.id}
            onClick={() => {
              if (busy !== img.id) onSelect(img);
            }}
            className="group flex min-w-0 flex-col rounded-2xl border bg-card text-left shadow-xs hover:border-primary hover:shadow-md focus-visible:border-primary aria-disabled:cursor-progress aria-disabled:border-primary motion-safe:transition-[border-color,box-shadow]"
          >
            <span className="pattern-linen relative block aspect-[4/3] w-full rounded-t-2xl border-b border-dashed border-input/60 bg-muted/50 group-hover:bg-secondary/40">
              <Image
                src={img.url}
                loading="eager"
                alt=""
                fill
                unoptimized
                className="object-contain px-2 pt-1.5 pb-3 motion-safe:transition-transform motion-safe:group-hover:scale-105 sm:px-2.5 sm:pt-2 sm:pb-3.5"
              />
              {swatches && (
                <span
                  aria-hidden
                  className="absolute bottom-0 left-2.5 flex translate-y-1/2 -space-x-0.5 sm:left-3.5"
                >
                  {img.threads.map((code) => (
                    <span
                      key={code}
                      className="size-3.5 rounded-full border-2 border-card sm:size-4"
                      style={{ backgroundColor: swatches.get(code) }}
                    />
                  ))}
                </span>
              )}
              {busy === img.id && (
                <span className="absolute inset-0 grid place-items-center rounded-t-2xl bg-card/80 text-primary">
                  <Loader2
                    aria-hidden
                    className="size-6 motion-safe:animate-spin"
                  />
                </span>
              )}
            </span>
            <span className="flex items-start justify-between gap-1 px-2.5 pt-3.5 text-sm font-semibold [overflow-wrap:anywhere] group-hover:text-primary group-focus-visible:text-primary sm:px-3.5 sm:pt-4 sm:text-base">
              {img.title[locale]}
              <ArrowRight
                aria-hidden
                className="mt-0.5 hidden size-4 shrink-0 text-primary sm:block"
              />
            </span>
            <DemoDetails demo={img} />
          </button>
        ))}
    </div>
  );
}
