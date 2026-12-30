"use client";

import { useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Suspense, useEffect, useRef, useState } from "react";
import { goToStep, readSession } from "@/lib/pattern-state";
import { readCrop } from "@/lib/source-image";
import { cn } from "@/lib/utils";
import { ImageUpload } from "@/components/image-upload";

const stages = [
  ["upload", "Фото"],
  ["crop", "Кадр"],
  ["size", "Размер"],
  ["colors", "Цвета"],
  ["preview", "Схема"],
] as const;

const stageLayout =
  "flex min-h-12 w-full min-w-0 flex-col items-center justify-start gap-1 px-0 py-0.5 text-center text-xs whitespace-normal [overflow-wrap:anywhere] sm:flex-row sm:justify-center sm:gap-2 sm:text-sm";

function EditorSteps({ current }: { current: number }) {
  return (
    <ol
      aria-label="Этапы работы"
      className="mx-auto mb-5 grid max-w-2xl grid-cols-5 gap-1 sm:mb-6 sm:gap-2"
    >
      {stages.map(([id, label], index) => (
        <li key={id} aria-current={index === current ? "step" : undefined}>
          {index < current ? (
            <Button
              variant="ghost"
              className={cn(
                stageLayout,
                "text-primary hover:bg-secondary hover:text-primary"
              )}
              aria-label={`Вернуться к этапу «${label}»`}
              onClick={() =>
                goToStep(
                  id === "upload" && readSession("patterncraft-demo-id")
                    ? "demo"
                    : id
                )
              }
            >
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-secondary">
                <Check aria-hidden className="size-4" />
              </span>
              {label}
            </Button>
          ) : (
            <span
              className={cn(
                stageLayout,
                "border border-transparent",
                index === current
                  ? "font-bold text-primary"
                  : "text-muted-foreground"
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "grid size-6 shrink-0 place-items-center rounded-full text-xs tabular-nums",
                  index === current
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted"
                )}
              >
                {index + 1}
              </span>
              {label}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

function StepSkeleton() {
  return (
    <Skeleton className="h-96 motion-reduce:animate-none" role="status">
      <span className="sr-only">Загружаем этап редактора…</span>
    </Skeleton>
  );
}

const ImageCropper = dynamic(
  () => import("./image-cropper").then((m) => m.ImageCropper),
  { ssr: false, loading: StepSkeleton }
);
const SizeConfig = dynamic(
  () => import("./size-config").then((m) => m.SizeConfig),
  { ssr: false, loading: StepSkeleton }
);
const PaletteConfig = dynamic(
  () => import("./palette-config").then((m) => m.PaletteConfig),
  { ssr: false, loading: StepSkeleton }
);

// Leaving these steps drops the decoded image and grid together. Applying
// another crop always mounts a fresh workspace, including through history.
function CropWorkspace({ step }: { step: "size" | "colors" | "preview" }) {
  const [source] = useState(readCrop);
  return step === "size" ? (
    <SizeConfig source={source} />
  ) : (
    <PaletteConfig source={source} preview={step === "preview"} />
  );
}

function UploadFlowInner() {
  const searchParams = useSearchParams();
  const step = searchParams.get("step");
  const demo = searchParams.get("tab") === "demo";

  const current = Math.max(
    0,
    stages.findIndex(([id]) => step === id)
  );
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    container.current?.focus({ preventScroll: true });
  }, [step]);
  return (
    <div
      ref={container}
      role="group"
      aria-label={`Шаг ${current + 1} из ${stages.length}. ${stages[current][1]}`}
      tabIndex={-1}
      className="container mx-auto px-4 py-4 outline-none sm:py-6"
    >
      <EditorSteps current={current} />
      <div className="mx-auto max-w-5xl">
        {step === "crop" ? (
          <ImageCropper />
        ) : step === "size" || step === "colors" || step === "preview" ? (
          <CropWorkspace step={step} />
        ) : (
          <>
            <div className="mb-8 text-center">
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                {demo ? "Выберите пример" : "Загрузите изображение"}
              </h1>
              <p className="mt-2 text-sm text-balance text-muted-foreground">
                {demo
                  ? "Под рисунком указаны размер в крестиках и число цветов DMC."
                  : "Выберите фото с устройства или попробуйте готовый пример."}
              </p>
            </div>
            <ImageUpload showDemos={demo} />
          </>
        )}
      </div>
    </div>
  );
}

export function UploadFlow() {
  return (
    <Suspense fallback={<StepSkeleton />}>
      <UploadFlowInner />
    </Suspense>
  );
}
