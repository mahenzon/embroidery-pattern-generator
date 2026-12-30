import { z } from "zod";
import { prepareArtwork } from "./artwork-sampling";
import { getDemoImageById, type DemoImage } from "./demo-images";
import { readSession, readSettings, saveSource } from "./pattern-state";

// Demo artwork already has clean edges. A pair of stitches can be a
// deliberate feature, such as a stem or an antenna.
export const DEMO_MIN_STITCHES = 2;

export const cropSchema = z.object({
  x: z.number().int().nonnegative(),
  y: z.number().int().nonnegative(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  preset: z.enum(["1:1", "3:4", "4:3", "original", "free"]),
});
export type Crop = z.infer<typeof cropSchema>;

export function detectImageType(bytes: Uint8Array) {
  const magic = String.fromCharCode(...bytes.slice(0, 12));
  if (magic.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (magic.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  if (magic.startsWith("RIFF") && magic.slice(8) === "WEBP")
    return "image/webp";
  if (/^ftyp(heic|heix|hevc|hevx|mif1)$/.test(magic.slice(4)))
    return "image/heic";
  return null;
}

async function decodeImage(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  if (!image.naturalWidth || !image.naturalHeight)
    throw new Error("Empty image");
  return image;
}

export async function prepareSource(blob: Blob, demo = false) {
  if (blob.size > 20 * 1024 * 1024)
    throw new Error("Максимальный размер файла — 20 МБ.");
  const type = demo
    ? blob.type
    : detectImageType(new Uint8Array(await blob.slice(0, 12).arrayBuffer()));
  if (!type)
    throw new Error(
      "Не удалось распознать изображение. Выберите JPEG, PNG или WebP."
    );
  const imageBlob = blob.slice(0, blob.size, type);
  const url = URL.createObjectURL(imageBlob);
  try {
    await decodeImage(url);
    // Keep only small originals in the existing tab session. A blob URL
    // avoids a second, base64-encoded copy of larger files.
    if (blob.size > 2 * 1024 * 1024) return url;
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(imageBlob);
    });
    URL.revokeObjectURL(url);
    return data;
  } catch {
    URL.revokeObjectURL(url);
    throw new Error(
      type === "image/heic"
        ? "Этот браузер не открывает HEIC. Сохраните фото в JPEG или PNG."
        : "Не удалось открыть изображение. Проверьте файл или выберите другой."
    );
  }
}

export function releaseSource(src: string | null) {
  if (src?.startsWith("blob:")) URL.revokeObjectURL(src);
}

export function selectSource(src: string, name: string, demoId: string | null) {
  const previous = readSession("patterncraft-original-image");
  saveSource(src, name, demoId);
  releaseSource(previous);
}

export type CropSource = ReturnType<typeof readCrop>;

export function readCrop() {
  const crop = readSettings("patterncraft-crop", cropSchema);
  const src = readSession("patterncraft-original-image");
  if (!src || !crop) return null;
  const demo = getDemoImageById(readSession("patterncraft-demo-id"));
  // One crop owns one sampler and the most recent grid. Size and palette
  // share this read-only bitmap until the dimensions change or we recrop.
  let sampler: Promise<ImageSampler> | undefined;
  let last: ImageData | undefined;
  return {
    crop,
    demo,
    async sample(width: number, height: number) {
      sampler ??= decodeImage(src)
        .then((image) => prepareSampler(image, demo, crop))
        .catch((error) => {
          // Share in-flight work, but let a later edit retry a failed decode.
          sampler = undefined;
          throw error;
        });
      const render = await sampler;
      if (last?.width !== width || last.height !== height) {
        last = render(width, height);
      }
      return last;
    },
  };
}

type ImageSampler = (width: number, height: number) => ImageData;

export async function prepareSampler(
  image: HTMLImageElement,
  demo?: DemoImage,
  crop?: Crop
): Promise<ImageSampler> {
  const area = crop ?? {
    x: 0,
    y: 0,
    width: image.naturalWidth,
    height: image.naturalHeight,
  };
  if (
    area.x + area.width > image.naturalWidth ||
    area.y + area.height > image.naturalHeight
  )
    throw new Error("Crop exceeds image bounds");

  // The cropper rounds its origin to whole pixels. On a centered, odd-sized
  // crop this shifts vector artwork by half a pixel. SVG supports rendering
  // at the exact center without resampling any raster pixels.
  function origin(start: number, length: number, original: number) {
    const center = (original - length) / 2;
    return demo && Math.abs(center - start) === 0.5 ? center : start;
  }

  function raster(width: number, height: number, smooth: boolean) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    try {
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Canvas unavailable");
      ctx.imageSmoothingEnabled = smooth;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(
        image,
        origin(area.x, area.width, image.naturalWidth),
        origin(area.y, area.height, image.naturalHeight),
        area.width,
        area.height,
        0,
        0,
        width,
        height
      );
      return ctx.getImageData(0, 0, width, height);
    } finally {
      // getImageData owns a copy. Release the scratch surface immediately,
      // including when the browser runs out of canvas memory.
      canvas.width = 0;
    }
  }

  // Inspect the crop before scaling to stitches. Bound the analysis bitmap
  // for camera images and sample photographs directly from the original.
  const scale = Math.min(
    1,
    8192 / Math.max(area.width, area.height),
    Math.sqrt(4_000_000 / (area.width * area.height))
  );
  const pixels = raster(
    Math.max(1, Math.round(area.width * scale)),
    Math.max(1, Math.round(area.height * scale)),
    false
  );
  let palette;
  if (demo) {
    const { DMC_COLORS } = await import("./dmc-colors");
    palette = DMC_COLORS.filter((color) => demo.threads.includes(color.number));
    if (palette.length !== demo.threads.length)
      throw new Error("Missing demo palette");
  }
  const sample = prepareArtwork(pixels, palette);
  return (width, height) => {
    const data = sample?.(width, height);
    if (data) return new ImageData(data, width, height);
    return raster(width, height, width < area.width || height < area.height);
  };
}
