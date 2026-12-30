"use client";

import Image from "next/image";
import { useState } from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { uploadPath } from "@/lib/app-path";
import { hoops, type Design } from "@/lib/landing-pattern";
import { LanguageLink, useLanguage } from "../language";
import { Skeleton } from "../ui/skeleton";
import { useSample } from "./use-sample";
import { SampleCanvas } from "./sample-canvas";
import styles from "./hoops.module.css";

interface GalleryProps {
  onChoose: (design: Design) => void;
}

function Hoop({ design, onChoose }: GalleryProps & { design: Design }) {
  const { t } = useLanguage();
  const { sample, failed, retry } = useSample(design);
  const [unavailable, setUnavailable] = useState(false);
  return (
    <button
      type="button"
      className="group relative flex min-w-0 flex-col items-center rounded-xl"
      onClick={() => {
        if (failed) retry();
        onChoose(design);
      }}
    >
      <span
        aria-hidden
        className={`${styles.hoop} motion-safe:transition-transform motion-safe:group-hover:-translate-y-1 motion-safe:group-hover:rotate-3`}
        data-design={design.id}
      >
        <span className={styles.clasp} />
        {unavailable ? (
          <Image
            unoptimized
            fill
            src={design.url}
            alt=""
            className="scale-75 object-contain"
          />
        ) : sample ? (
          <SampleCanvas
            mode="hoop"
            pattern={sample.pattern}
            onUnavailable={setUnavailable}
          />
        ) : failed ? (
          <span className="relative text-xs">{t.retry}</span>
        ) : (
          <Skeleton className="absolute size-3/4 rounded-full" />
        )}
      </span>
      <span className="mt-4 flex items-center gap-1 font-serif text-[clamp(0.8rem,3.8vw,1.5rem)] leading-tight font-bold tracking-tight group-hover:text-primary sm:mt-6">
        {t.home.designs[design.id]}
        <ArrowDownRight
          aria-hidden
          className="hidden size-4 text-primary sm:block"
        />
      </span>
      <span className="mt-1 text-[clamp(0.6875rem,2.9vw,0.9375rem)] text-muted-foreground">
        {sample
          ? t.home.dmcColors(sample.pattern.availableThreads.length)
          : null}
      </span>
    </button>
  );
}

export function Gallery({ onChoose }: GalleryProps) {
  const { t } = useLanguage();
  return (
    <section aria-labelledby="gallery-title" className="border-y py-8 md:py-12">
      <div className="flex items-baseline justify-between gap-2">
        <h2
          id="gallery-title"
          className="font-serif text-[clamp(1.5rem,4vw,2.625rem)] leading-tight font-bold tracking-tight"
        >
          {t.home.gallery}
        </h2>
        <LanguageLink
          href={`${uploadPath}?tab=demo`}
          className="inline-flex min-h-10 shrink-0 items-center gap-1 text-xs font-semibold text-primary underline-offset-4 hover:underline sm:text-base"
        >
          {t.home.demo}
          <ArrowUpRight aria-hidden className="size-4" />
        </LanguageLink>
      </div>
      <p className="mt-1 text-sm text-pretty text-muted-foreground sm:text-base">
        {t.home.galleryHint}
      </p>
      <div className="mt-9 grid grid-cols-3 items-start gap-2 sm:mt-14 sm:gap-6">
        {hoops.map((design) => (
          <Hoop key={design.id} design={design} onChoose={onChoose} />
        ))}
      </div>
    </section>
  );
}
