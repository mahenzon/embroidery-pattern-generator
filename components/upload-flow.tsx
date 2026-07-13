"use client";

import { useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import { Suspense } from "react";
import { ImageUpload } from "@/components/image-upload";

const ImageCropper = dynamic(
  () =>
    import("@/components/image-cropper").then((m) => ({
      default: m.ImageCropper,
    })),
  { ssr: false }
);

const SizeConfig = dynamic(
  () =>
    import("@/components/size-config").then((m) => ({ default: m.SizeConfig })),
  { ssr: false }
);

const PaletteConfig = dynamic(
  () =>
    import("@/components/palette-config").then((m) => ({
      default: m.PaletteConfig,
    })),
  { ssr: false }
);

const PatternPreview = dynamic(
  () =>
    import("@/components/pattern-preview").then((m) => ({
      default: m.PatternPreview,
    })),
  { ssr: false }
);

function UploadFlowInner() {
  const searchParams = useSearchParams();
  const step = searchParams.get("step");

  return (
    <div className="container mx-auto px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-5xl">
        {step === "crop" ? (
          <ImageCropper />
        ) : step === "size" ? (
          <SizeConfig />
        ) : step === "colors" ? (
          <PaletteConfig />
        ) : step === "preview" ? (
          <PatternPreview />
        ) : (
          <>
            <div className="mb-8 text-center">
              <h1 className="text-3xl font-bold tracking-tight text-amber-950 sm:text-4xl">
                Загрузите изображение
              </h1>
              <p className="mt-2 text-sm text-amber-700/60">
                Выберите фото с устройства или воспользуйтесь демо-картинками
              </p>
            </div>
            <ImageUpload />
          </>
        )}
      </div>
    </div>
  );
}

export function UploadFlow() {
  return (
    <Suspense fallback={null}>
      <UploadFlowInner />
    </Suspense>
  );
}
