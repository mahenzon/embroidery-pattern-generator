"use client";

import { useEffect, useState } from "react";

import {
  ArrowRight,
  FileDown,
  History,
  ImagePlus,
  LockKeyhole,
  Ruler,
  Upload,
  X,
} from "lucide-react";
import { PatternComparison } from "@/components/pattern-comparison";
import { buttonVariants } from "@/components/ui/button-variants";
import { uploadPath } from "@/lib/app-path";
import { resumeStep } from "@/lib/resume-editing";
import { cn } from "@/lib/utils";
import { LanguageLink, useLanguage } from "./language";

const stepIcons = [ImagePlus, Ruler, FileDown];

const actionClasses =
  "min-w-0 px-3 py-2 text-center font-semibold whitespace-normal";

export function Home() {
  const { t } = useLanguage();
  const [resume, setResume] = useState<ReturnType<typeof resumeStep>>(null);
  useEffect(() => {
    // Validate the saved image once per visit, including Back/Forward
    // restores. Language changes should not rescan the full image data.
    const refresh = () => setResume(resumeStep());
    const frame = requestAnimationFrame(refresh);
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) refresh();
    };
    window.addEventListener("pageshow", restore);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8">
      <section className="mx-auto grid max-w-xl items-center gap-5 py-6 sm:gap-8 sm:py-9 lg:max-w-none lg:grid-cols-[1fr_1.06fr] lg:gap-9 xl:gap-12 xl:py-11">
        <div className="min-w-0">
          <h1 className="font-serif text-[clamp(1.875rem,9.25vw,3.625rem)] leading-[1.04] font-bold tracking-[-0.04em] text-balance lg:text-[min(4.65vw,3.5rem)]">
            {t.home.title}{" "}
            <em className="block text-primary">{t.home.emphasis}</em>
          </h1>
          <p className="mt-3 max-w-md leading-relaxed text-pretty text-muted-foreground sm:mt-5 sm:text-lg">
            {t.home.intro}
          </p>
          <div className="mt-4 grid max-w-lg gap-2.5 sm:mt-6 sm:grid-cols-[1.08fr_1fr]">
            <LanguageLink
              href={uploadPath}
              className={cn(buttonVariants({ size: "lg" }), actionClasses)}
            >
              <Upload data-icon="inline-start" />
              {t.home.upload}
            </LanguageLink>
            <LanguageLink
              href={`${uploadPath}?tab=demo`}
              className={cn(
                buttonVariants({ size: "lg", variant: "outline" }),
                actionClasses
              )}
            >
              {t.home.demo}
              <ArrowRight data-icon="inline-end" />
            </LanguageLink>
          </div>
          <p className="mt-3 flex items-center justify-center gap-2 text-center text-sm text-balance text-muted-foreground sm:justify-start">
            <LockKeyhole className="size-4 shrink-0" />
            {t.home.privacy}
          </p>
          {resume && (
            <LanguageLink
              href={`${uploadPath}?step=${resume}`}
              className={cn(
                buttonVariants({ variant: "link" }),
                "mt-1 w-full px-0 sm:w-auto"
              )}
            >
              <History aria-hidden />
              {t.home.resume}
            </LanguageLink>
          )}
        </div>
        <PatternComparison />
      </section>
      <section className="pb-10 sm:pb-14">
        <div className="mb-4 flex items-center gap-4">
          <h2 className="font-serif text-2xl font-bold tracking-tight sm:text-3xl">
            {t.home.how}
          </h2>
          <span className="flex-1 border-t border-dashed border-input/60" />
          <span aria-hidden="true" className="flex text-primary">
            {[0, 1, 2].map((stitch) => (
              <X key={stitch} className="size-3" strokeWidth={3} />
            ))}
          </span>
        </div>
        <ol className="grid gap-5 rounded-2xl border bg-card p-5 md:grid-cols-3 md:gap-x-0 md:gap-y-2 md:divide-x md:divide-dashed md:divide-input/50 md:px-0 md:py-6">
          {t.home.steps.map(({ title, text }, index) => {
            const Icon = stepIcons[index];
            return (
              <li
                key={title}
                className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 md:row-span-2 md:grid-rows-subgrid md:px-5 lg:px-7"
              >
                <span
                  aria-hidden
                  className="grid size-10 place-items-center rounded-xl bg-secondary text-primary"
                >
                  <Icon className="size-5" />
                </span>
                <h3 className="font-serif text-lg leading-tight font-bold tracking-tight sm:text-xl">
                  {title}
                </h3>
                <p className="col-span-2 self-start text-sm leading-relaxed text-pretty text-muted-foreground">
                  {text}
                </p>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
