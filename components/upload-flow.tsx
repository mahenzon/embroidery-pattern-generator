"use client";

import { useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";
import { Suspense, useEffect, useRef, useState } from "react";
import { readCrop } from "@/lib/source-image";
import { ImageUpload } from "@/components/image-upload";

function StepSkeleton() {
  return <Skeleton className="h-96" />;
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

  const stages = [
    ["upload", "Фото"],
    ["crop", "Кадр"],
    ["size", "Размер"],
    ["colors", "Цвета"],
    ["preview", "Схема"],
  ];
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
      tabIndex={-1}
      className="container mx-auto px-4 py-5 outline-none sm:py-8"
    >
      <ol
        aria-label="Этапы работы"
        className="mx-auto mb-6 grid max-w-2xl grid-cols-5 gap-1 sm:gap-2"
      >
        {stages.map(([id, label], i) => (
          <li
            key={id}
            aria-current={current === i ? "step" : undefined}
            className={`flex flex-col items-center gap-1 border-b-2 pb-2 text-xs sm:flex-row sm:justify-center sm:gap-2 sm:text-sm ${i <= current ? "border-primary text-primary" : "border-border text-muted-foreground"} ${i === current ? "font-bold" : ""}`}
          >
            <span>{i + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      <div className="mx-auto max-w-5xl">
        {step === "crop" ? (
          <ImageCropper />
        ) : step === "size" || step === "colors" || step === "preview" ? (
          <CropWorkspace step={step} />
        ) : (
          <>
            <div className="mb-8 text-center">
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Загрузите изображение
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Выберите фото с устройства или воспользуйтесь демо-картинками
              </p>
            </div>
            <ImageUpload showDemos={searchParams.get("tab") === "demo"} />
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
