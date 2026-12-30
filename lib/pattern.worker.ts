import { preparePattern } from "./color-processor";
import type { PatternRequest, PatternResponse } from "./pattern-protocol";

// One worker belongs to one source, size, fabric and DMC selection.
// Small follow-up messages only change how those matches are cleaned up.
let matched: ReturnType<typeof preparePattern> | undefined;
self.addEventListener("messageerror", () => self.postMessage("retry"));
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
