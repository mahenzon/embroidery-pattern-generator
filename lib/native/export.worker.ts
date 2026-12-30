import { exportChart, type ExportRequest } from "./export";

self.addEventListener("messageerror", () => self.postMessage("retry"));
self.onmessage = async ({ data }: MessageEvent<ExportRequest>) => {
  const blob = await exportChart(data).catch(() => null);
  try {
    // A conversion failure (null) won't improve by repeating it locally.
    self.postMessage(blob);
  } catch {
    self.postMessage("retry");
  }
};
