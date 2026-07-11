import { ImageUpload } from "@/components/image-upload";
import { ImageCropper } from "@/components/image-cropper";
import { SizeConfig } from "@/components/size-config";
import { PaletteConfig } from "@/components/palette-config";
import { PatternPreview } from "@/components/pattern-preview";

export default async function UploadPage({
  searchParams,
}: {
  searchParams: Promise<{ step?: string }>;
}) {
  const { step } = await searchParams;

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
