import { renderFile, type FileRequest } from "./export-file";

self.addEventListener("messageerror", () => self.postMessage("retry"));
self.onmessage = async ({ data }: MessageEvent<FileRequest>) => {
  const blob = await renderFile(data).catch(() => null);
  try {
    // A conversion failure (null) won't improve by repeating it locally.
    self.postMessage(blob);
  } catch {
    self.postMessage("retry");
  }
};
