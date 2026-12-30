import { z } from "zod";
import type { ProcessResult } from "./color-processor";
import type {
  paletteSettingsSchema,
  sizeSettingsSchema,
} from "./pattern-state";
import type { PatternRequest, PatternResponse } from "./pattern.worker";

export type PaletteSettings = z.infer<typeof paletteSettingsSchema>;
type Size = z.infer<typeof sizeSettingsSchema>;

const WORKER_IDLE_MS = 120_000;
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

// Validate the transferred buffers and small palettes without a second scan
// of the full stitch grid on the UI thread.
function validResult(result: ProcessResult, size: Size, numColors: number) {
  const { width, height } = size;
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
    return false;
  function total(entries: ProcessResult["colors"], includeCanvas: boolean) {
    const seen = new Set<string>();
    if (!includeCanvas) seen.add("canvas");
    let count = 0;
    for (const entry of entries) {
      if (!paletteEntry.safeParse(entry).success) return NaN;
      if (seen.has(entry.dmc.number)) return NaN;
      seen.add(entry.dmc.number);
      count += entry.count;
    }
    return count;
  }
  return (
    total(colors, true) === cells && total(availableThreads, false) <= cells
  );
}

interface Observer {
  progress: (percent: number) => void;
  complete: (pattern: ProcessResult, original: ImageData) => void;
  fail: () => void;
}

// The job's lifetime is a single visit to the palette/preview. Changing the
// crop, fabric or grid size unmounts the editor and disposes the worker.
export function createPatternJob(
  size: Size,
  sample: (width: number, height: number) => Promise<ImageData>
) {
  let first = true;
  let worker: Worker | undefined;
  let matched: PaletteSettings | undefined;
  let cancel: (() => void) | undefined;

  function closeWorker() {
    worker?.terminate();
    worker = undefined;
    matched = undefined;
  }

  function run(settings: PaletteSettings, observer: Observer) {
    cancel?.();
    const reuse =
      matched?.numColors === settings.numColors &&
      !!matched.standardOnly === !!settings.standardOnly;
    if (!reuse) closeWorker();
    let cancelled = false;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    function stopWaiting() {
      clearTimeout(idleTimer);
      idleTimer = undefined;
    }
    function waitForWorker() {
      stopWaiting();
      idleTimer = setTimeout(() => {
        stopWaiting();
        closeWorker();
        // Repeating a stalled computation on the UI thread could freeze the
        // editor. Let the user retry with a fresh worker instead.
        observer.fail();
      }, WORKER_IDLE_MS);
    }
    const { width, height, canvasColor, embroiderCanvas } = size;
    const options = {
      minIslandSize: settings.detailThreshold,
      colorFrequencies: settings.colorFrequencies,
    };

    async function start() {
      first = false;
      const image = await sample(width, height);
      if (cancelled) return;
      const request = {
        image,
        numColors: settings.numColors,
        options: {
          ...options,
          canvasColor: { ...canvasColor, number: "canvas", name: "Канва" },
          ignoreCanvas: !embroiderCanvas,
          standardOnly: settings.standardOnly,
        },
      };
      // Embedded browsers can block worker creation, loading or messaging.
      // Keep the sampled image usable for the same computation on this thread.
      async function fallback() {
        if (idleTimer === undefined) return;
        stopWaiting();
        closeWorker();
        try {
          const { processImage } = await import("./color-processor");
          if (!cancelled)
            observer.complete(
              processImage(image, request.numColors, request.options),
              image
            );
        } catch {
          if (!cancelled) observer.fail();
        }
      }
      waitForWorker();
      try {
        worker ??= new Worker(new URL("./pattern.worker.ts", import.meta.url), {
          type: "module",
        });
        let lastProgress = -1;
        worker.onmessage = ({ data }: MessageEvent<PatternResponse>) => {
          if (idleTimer === undefined) return;
          if (data === null || typeof data !== "object") {
            void fallback();
            return;
          }
          if ("progress" in data) {
            const { progress } = data;
            if (Number.isFinite(progress) && progress >= 0 && progress <= 100) {
              if (progress <= lastProgress) return;
              lastProgress = progress;
              waitForWorker();
              observer.progress(progress);
            } else void fallback();
            return;
          }
          if (!validResult(data, size, settings.numColors)) {
            void fallback();
            return;
          }
          stopWaiting();
          worker?.removeEventListener("messageerror", fallback);
          matched = settings;
          observer.complete(data, image);
        };
        worker.onerror = (event) => {
          event.preventDefault();
          void fallback();
        };
        // Some browsers expose messageerror only through EventTarget.
        worker.addEventListener("messageerror", fallback, { once: true });
        worker.postMessage(
          (reuse ? { options } : request) satisfies PatternRequest
        );
      } catch {
        await fallback();
      }
    }

    // Debounce expensive rematches while keeping detail controls responsive.
    const timer = setTimeout(
      () => {
        void start().catch(() => {
          if (!cancelled) observer.fail();
        });
      },
      first ? 0 : reuse ? 32 : 120
    );
    cancel = () => {
      if (cancelled) return;
      clearTimeout(timer);
      cancelled = true;
      // Only a completed worker is safe to reuse. Its previous result has
      // already been delivered, so no stale result can reach the next edit.
      if (idleTimer !== undefined) {
        stopWaiting();
        closeWorker();
      }
    };
    return cancel;
  }
  function dispose() {
    cancel?.();
    closeWorker();
    first = true;
  }
  return { run, dispose };
}
