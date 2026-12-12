import { z } from "zod";
import { getDemoImageById, type DemoImage } from "./demo-images";
import { readSession, readSettings, saveSource } from "./pattern-state";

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

export async function decodeImage(src: string) {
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

export function readCrop() {
  const crop = readSettings("patterncraft-crop", cropSchema);
  const src = readSession(
    crop ? "patterncraft-original-image" : "patterncraft-image"
  );
  const demo = getDemoImageById(readSession("patterncraft-demo-id"));
  return src ? { src, crop, demo } : null;
}

export async function sampleCrop(
  source: NonNullable<ReturnType<typeof readCrop>>,
  width: number,
  height: number
) {
  const image = await decodeImage(source.src);
  return sampleImage(image, width, height, source.demo, source.crop);
}

export async function sampleImage(
  image: HTMLImageElement,
  width: number,
  height: number,
  demo?: DemoImage,
  crop?: Crop
) {
  const area = crop ?? {
    x: 0,
    y: 0,
    width: image.naturalWidth,
    height: image.naturalHeight,
  };
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: !!demo });
  if (!ctx) throw new Error("Canvas unavailable");
  // SVGs drawn directly at stitch size blend the colors on each side of a
  // boundary. Sample the center of each stitch from the full-size design.
  let original: HTMLImageElement | HTMLCanvasElement = image;
  if (demo) {
    original = document.createElement("canvas");
    original.width = image.naturalWidth;
    original.height = image.naturalHeight;
    const fullSize = original.getContext("2d");
    if (!fullSize) throw new Error("Canvas unavailable");
    fullSize.drawImage(image, 0, 0);
  }
  ctx.imageSmoothingEnabled =
    !demo && (width < area.width || height < area.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    original,
    area.x,
    area.y,
    area.width,
    area.height,
    0,
    0,
    width,
    height
  );
  if (demo) {
    const { snapDemoColors } = await import("./demo-sampling");
    const pixels = ctx.getImageData(0, 0, width, height);
    snapDemoColors(pixels.data, demo.threads);
    ctx.putImageData(pixels, 0, 0);
  }
  return canvas;
}
