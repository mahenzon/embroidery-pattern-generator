"use client";

import type { ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "./language";
import { Button } from "./ui/button";

export function EditorHeading({
  title,
  filename,
  children,
}: {
  title: string;
  filename?: string | null;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
      <div className={cn("min-w-0", filename && "flex-1 basis-40")}>
        <h1 className="font-serif text-[1.65rem] leading-tight font-bold tracking-tight text-balance [overflow-wrap:anywhere] max-[380px]:text-xl sm:text-4xl">
          {title}
        </h1>
        {filename && (
          <p
            className="truncate text-sm text-muted-foreground"
            title={filename}
          >
            {filename}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}

export function ArtworkFrame({
  children,
  crop = false,
}: {
  children: ReactNode;
  crop?: boolean;
}) {
  return (
    <div
      className={cn(
        "pattern-linen overflow-hidden rounded-2xl border bg-muted shadow-xs",
        crop
          ? "relative h-[clamp(215px,39dvh,520px)] focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 sm:h-[clamp(260px,40dvh,520px)]"
          : "stitch-frame grid h-[clamp(180px,32dvh,350px)] place-items-center p-3 after:inset-1.5 after:rounded-xl after:border-input/50 lg:h-[clamp(320px,51dvh,460px)]"
      )}
    >
      {children}
    </div>
  );
}

export function PreviewSummary({ children }: { children: ReactNode }) {
  return (
    <div
      aria-live="polite"
      className="flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-3 py-2.5 text-sm tabular-nums sm:px-4 sm:text-base"
    >
      {children}
    </div>
  );
}

export function StepActions({
  disabled,
  onBack,
  onNext,
  cropSource,
}: {
  disabled: boolean;
  onBack: () => void;
  onNext: () => void;
  cropSource?: "demo" | "upload";
}) {
  const { t } = useLanguage();
  const label =
    cropSource === "demo"
      ? t.crop.otherDemo
      : cropSource === "upload"
        ? t.crop.otherImage
        : t.back;
  const action =
    "min-w-0 px-1 text-xs whitespace-normal min-[360px]:text-sm sm:min-w-28 sm:px-4";
  return (
    <div className="grid grid-cols-2 gap-2 border-t pt-3 sm:flex sm:justify-between">
      <Button className={action} variant="outline" onClick={onBack}>
        <ArrowLeft data-icon="inline-start" />
        {label}
      </Button>
      <Button className={action} disabled={disabled} onClick={onNext}>
        {cropSource ? (
          <>
            <Check data-icon="inline-start" />
            {t.crop.apply}
          </>
        ) : (
          <>
            {t.next}
            <ArrowRight data-icon="inline-end" />
          </>
        )}
      </Button>
    </div>
  );
}
