import {
  preparePattern,
  type ProcessOptions,
  type ProcessResult,
} from "./color-processor";

export type PatternRequest =
  | { image: ImageData; numColors: number; options: ProcessOptions }
  | { options: Pick<ProcessOptions, "minIslandSize" | "colorFrequencies"> };

export type PatternResponse = { progress: number } | ProcessResult;

// One worker belongs to one source, size, fabric and DMC selection.
// Small follow-up messages only change how those matches are cleaned up.
let matched: ReturnType<typeof preparePattern> | undefined;
self.onmessageerror = () => {
  // Surface request deserialization failures to the caller's error handler.
  throw new Error("Cannot read pattern request");
};
self.onmessage = ({ data }: MessageEvent<PatternRequest>) => {
  let lastUpdate = performance.now();
  function report(progress: number) {
    const now = performance.now();
    if (progress === 100 || now - lastUpdate < 50) return;
    lastUpdate = now;
    self.postMessage({ progress } satisfies PatternResponse);
  }

  if ("image" in data)
    matched = preparePattern(data.image, data.numColors, data.options, report);
  if (!matched) throw new Error("Missing DMC selection");
  const pattern = matched.finish(data.options, report);
  self.postMessage(pattern, {
    transfer: [pattern.imageData.data.buffer, pattern.pixelIndices.buffer],
  });
};
