import { processImage, type ProcessOptions } from "./color-processor";

export interface PatternRequest {
  image: ImageData;
  numColors: number;
  options: ProcessOptions;
}

self.onmessage = ({ data }: MessageEvent<PatternRequest>) => {
  const pattern = processImage(data.image, data.numColors, data.options);
  self.postMessage(pattern, {
    transfer: [pattern.imageData.data.buffer, pattern.pixelIndices.buffer],
  });
};
