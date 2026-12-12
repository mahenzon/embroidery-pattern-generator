import {
  processImage,
  type ProcessOptions,
  type ProcessResult,
} from "./color-processor";

export interface PatternRequest {
  image: ImageData;
  numColors: number;
  options: ProcessOptions;
}

export type PatternResponse = { progress: number } | ProcessResult;

self.onmessage = ({ data }: MessageEvent<PatternRequest>) => {
  // Skip intermediate messages for fast matches and avoid rendering every
  // swatch on the main thread. The result itself signals completion.
  let lastUpdate = performance.now();
  const pattern = processImage(
    data.image,
    data.numColors,
    data.options,
    (progress) => {
      const now = performance.now();
      if (progress === 100 || now - lastUpdate < 50) return;
      lastUpdate = now;
      self.postMessage({ progress } satisfies PatternResponse);
    }
  );
  self.postMessage(pattern, {
    transfer: [pattern.imageData.data.buffer, pattern.pixelIndices.buffer],
  });
};
