import { exportChart, type ExportRequest } from "./export";

self.onmessage = async ({ data }: MessageEvent<ExportRequest>) => {
  try {
    self.postMessage(await exportChart(data));
  } catch {
    // Report conversion errors separately from a worker that failed to start.
    self.postMessage(null);
  }
};
