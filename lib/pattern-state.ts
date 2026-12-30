import { z } from "zod";

type EditorStep = "upload" | "demo" | "crop" | "size" | "colors" | "preview";

// All steps belong to the same client-side editor. Next.js synchronizes
// useSearchParams with the History API without fetching a new server page.
export function goToStep(step: EditorStep, mode: "push" | "replace" = "push") {
  const url = new URL(window.location.href);
  url.searchParams.delete("step");
  url.searchParams.delete("tab");
  if (step === "demo") url.searchParams.set("tab", "demo");
  else if (step !== "upload") url.searchParams.set("step", step);
  if (url.href === window.location.href) return;
  if (mode === "replace") window.history.replaceState(null, "", url);
  else window.history.pushState(null, "", url);
}

export const CANVAS_COUNTS = [14, 16, 18, 20, 22, 25, 28] as const;
const channel = z.number().int().min(0).max(255);
export const sizeSettingsSchema = z.object({
  width: z.number().int().min(10).max(1500),
  height: z.number().int().min(1).max(6000),
  canvasCount: z.literal(CANVAS_COUNTS),
  canvasColor: z.object({ r: channel, g: channel, b: channel }),
  embroiderCanvas: z.boolean(),
});

export function stitchHeight(
  width: number,
  crop: { width: number; height: number }
) {
  // Multiply first so a half stitch isn't rounded down by an imprecise aspect ratio.
  const height = Math.max(1, Math.round((width * crop.height) / crop.width));
  return sizeSettingsSchema.shape.height.safeParse(height).data;
}

export const paletteSettingsSchema = z.object({
  numColors: z.number().int().min(1).max(50),
  standardOnly: z.boolean().optional(),
  detailThreshold: z.number().int().min(1).max(20),
  colorFrequencies: z.record(z.string(), z.number().int().min(0).max(100)),
});

type Session = Pick<Storage, "getItem" | "setItem" | "removeItem">;

// Validate the full FileReader payload without decoding a second image buffer.
// Keep the body scan separate from the header and avoid repeating base64 groups
// in a regexp, which can exhaust the stack on multi-megabyte photos.
export function imageDataType(value: string, expectedBytes?: number) {
  const header =
    /^data:(image\/(?:jpeg|png|webp|heic|svg\+xml))(?:;[^,;=#\r\n]+=[^,;#\r\n]*)*;base64,/i.exec(
      value
    );
  if (!header) return;
  const length = value.length - header[0].length;
  if (!length || length % 4 !== 0) return;
  const padding = value.endsWith("==") ? 2 : value.endsWith("=") ? 1 : 0;
  if (
    expectedBytes !== undefined &&
    (length / 4) * 3 - padding !== expectedBytes
  )
    return;
  const body = value.slice(header[0].length, value.length - padding);
  if (/[^a-zA-Z0-9+/]/.test(body)) return;
  return header[1].toLowerCase();
}

// Both the cropper and the sampler feed this value directly to an image.
// Only restore local URLs produced by FileReader or createObjectURL.
function isLocalSource(value: string) {
  if (value.startsWith("blob:")) {
    return new URL(value).origin === location.origin;
  }
  return !!imageDataType(value);
}

export function readSession(key: string): string | null {
  try {
    const value = sessionStorage.getItem(key);
    if (
      key === "patterncraft-original-image" &&
      (!value || !isLocalSource(value))
    )
      return null;
    return value;
  } catch {
    return null;
  }
}

export function readSettings<T>(
  key: string,
  schema: z.ZodType<T>
): T | undefined {
  try {
    const value = schema.safeParse(JSON.parse(readSession(key) ?? "null"));
    return value.success ? value.data : undefined;
  } catch {
    return undefined;
  }
}

// Keep the last usable workflow intact if a quota failure interrupts a write.
export function writeSession(
  values: Record<string, string | null>,
  storage: Session = sessionStorage
): void {
  const changes = Object.entries(values)
    .map(([key, value]) => ({ key, value, previous: storage.getItem(key) }))
    .filter(({ value, previous }) => value !== previous);
  const removals = changes.filter(({ value }) => value === null);
  // Shrink existing values before growing others (e.g. a shorter filename
  // can make room for a larger photo). Keep removals deferred as below.
  const shrinks = ({ value, previous }: (typeof changes)[number]) =>
    value !== null && previous !== null && value.length < previous.length;
  changes.sort((a, b) => Number(shrinks(b)) - Number(shrinks(a)));
  const applied: typeof changes = [];
  function clearObsolete() {
    for (const change of removals) {
      storage.removeItem(change.key);
      applied.push(change);
    }
    removals.length = 0;
  }
  try {
    for (const change of changes) {
      if (change.value === null) continue;
      try {
        storage.setItem(change.key, change.value);
      } catch (error) {
        // A denied store may still allow removals. Only free space early
        // when the browser specifically reports a quota failure.
        if (
          !removals.length ||
          !(error instanceof DOMException) ||
          error.name !== "QuotaExceededError"
        )
          throw error;
        clearObsolete();
        storage.setItem(change.key, change.value);
      }
      applied.push(change);
    }
    clearObsolete();
  } catch (error) {
    // Each intermediate state already fit the quota. Rewind only successful
    // writes so a denied setItem cannot erase the value it failed to replace.
    for (const { key, previous } of applied.reverse()) {
      try {
        if (previous === null) storage.removeItem(key);
        else storage.setItem(key, previous);
      } catch {
        /* Storage can also become unavailable during rollback. */
      }
    }
    throw error;
  }
}

export interface InitialPattern {
  crop: import("./source-image").Crop;
  size: z.infer<typeof sizeSettingsSchema>;
  palette: z.infer<typeof paletteSettingsSchema>;
}

export function saveSource(
  src: string,
  name: string,
  demoId: string | null,
  storage?: Session,
  initial?: InitialPattern
): void {
  writeSession(
    {
      "patterncraft-original-image": src,
      "patterncraft-image-name": name,
      "patterncraft-demo-id": demoId,
      "patterncraft-crop": initial ? JSON.stringify(initial.crop) : null,
      "patterncraft-size-settings": initial
        ? JSON.stringify(initial.size)
        : null,
      "patterncraft-palette-settings": initial
        ? JSON.stringify(initial.palette)
        : null,
    },
    storage
  );
}
