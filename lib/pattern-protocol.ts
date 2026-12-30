import { z } from "zod";
import type { ProcessOptions, ProcessResult } from "./color-processor";

export type PatternRequest =
  | { image: ImageData; numColors: number; options: ProcessOptions }
  | { options: Pick<ProcessOptions, "minIslandSize" | "colorFrequencies"> };

export type PatternResponse = { progress: number } | ProcessResult | "retry";

const channel = z.int().min(0).max(255);
const paletteEntry = z.object({
  count: z.int().positive(),
  dmc: z.object({
    number: z.string().min(1),
    name: z.string().min(1),
    r: channel,
    g: channel,
    b: channel,
  }),
});

// Structured cloning does not enforce TypeScript types. Reject malformed
// responses before a bad index can reach the renderer, undo stack or exports.
export function readPatternResponse(
  message: unknown,
  { width, height }: { width: number; height: number },
  numColors: number
): PatternResponse {
  if (!message || typeof message !== "object") return "retry";
  if ("progress" in message) {
    const { progress } = message;
    return typeof progress === "number" &&
      Number.isInteger(progress) &&
      progress >= 0 &&
      progress <= 100
      ? { progress }
      : "retry";
  }
  const result = message as ProcessResult;
  const cells = width * height;
  const { imageData, pixelIndices, colors, availableThreads } = result;
  if (
    result.width !== width ||
    result.height !== height ||
    !(imageData instanceof ImageData) ||
    imageData.width !== width ||
    imageData.height !== height ||
    !(imageData.data instanceof Uint8ClampedArray) ||
    imageData.data.length !== cells * 4 ||
    !(pixelIndices instanceof Uint8Array) ||
    pixelIndices.length !== cells ||
    !Array.isArray(colors) ||
    colors.length > numColors + 1 ||
    !Array.isArray(availableThreads) ||
    availableThreads.length > numColors
  )
    return "retry";

  const available = new Set<string>();
  let total = 0;
  for (const entry of availableThreads) {
    if (!paletteEntry.safeParse(entry).success) return "retry";
    const code = entry.dmc.number;
    if (code === "canvas" || available.has(code)) return "retry";
    available.add(code);
    total += entry.count;
  }
  if (total > cells) return "retry";

  // A thread may disappear on exclusion. Fabric may appear even when there
  // was none before. Every remaining entry must be unique.
  available.add("canvas");
  let remaining = cells;
  for (const entry of colors) {
    if (
      !paletteEntry.safeParse(entry).success ||
      !available.delete(entry.dmc.number)
    )
      return "retry";
    remaining -= entry.count;
  }
  if (remaining !== 0) return "retry";
  for (let i = 0; i < cells; i++) {
    if (pixelIndices[i] >= colors.length) return "retry";
  }
  return result;
}
