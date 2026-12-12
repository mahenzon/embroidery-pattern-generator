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

export const canvasColorSchema = z.object({
  r: z.number().int().min(0).max(255),
  g: z.number().int().min(0).max(255),
  b: z.number().int().min(0).max(255),
});
export const sizeSettingsSchema = z.object({
  width: z.number().int().min(10).max(1500),
  height: z.number().int().min(1).max(6000),
  canvasCount: z.union([
    z.literal(14),
    z.literal(16),
    z.literal(18),
    z.literal(20),
    z.literal(22),
    z.literal(25),
    z.literal(28),
  ]),
  canvasColor: canvasColorSchema,
  embroiderCanvas: z.boolean(),
});
export const paletteSettingsSchema = z.object({
  numColors: z.number().int().min(1).max(50),
  standardOnly: z.boolean().optional(),
  detailThreshold: z.number().int().min(1).max(20),
  colorFrequencies: z.record(z.string(), z.number().int().min(0).max(100)),
});

export function readSession(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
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
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> = sessionStorage
): void {
  const previous = Object.fromEntries(
    Object.keys(values).map((key) => [key, storage.getItem(key)])
  );
  try {
    for (const [key, value] of Object.entries(values)) {
      if (value === null) storage.removeItem(key);
    }
    for (const [key, value] of Object.entries(values)) {
      if (value !== null) storage.setItem(key, value);
    }
  } catch (error) {
    // Free new allocations before restoring a larger previous image.
    for (const key of Object.keys(previous)) {
      try {
        storage.removeItem(key);
      } catch {
        /* Storage can also become unavailable during rollback. */
      }
    }
    for (const [key, value] of Object.entries(previous)) {
      try {
        if (value === null) storage.removeItem(key);
        else storage.setItem(key, value);
      } catch {
        /* Storage can also become unavailable during rollback. */
      }
    }
    throw error;
  }
}

export function saveSource(
  dataUrl: string,
  name: string,
  demoId: string | null,
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">
): void {
  writeSession(
    {
      "patterncraft-original-image": dataUrl,
      "patterncraft-image-name": name,
      "patterncraft-demo-id": demoId,
      ...Object.fromEntries(
        [
          "image",
          "crop",
          "aspect",
          "aspect-label",
          "stitch-width",
          "stitch-height",
          "canvas-count",
          "canvas-color",
          "embroider-canvas",
          "size-settings",
          "palette-settings",
          "preview",
        ].map((key) => [`patterncraft-${key}`, null])
      ),
    },
    storage
  );
}
