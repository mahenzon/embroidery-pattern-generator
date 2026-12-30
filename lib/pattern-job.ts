import type { z } from "zod";
import type { ProcessResult } from "./color-processor";
import type {
  paletteSettingsSchema,
  sizeSettingsSchema,
} from "./pattern-state";
import type { PatternRequest, PatternResponse } from "./pattern.worker";

export type PaletteSettings = z.infer<typeof paletteSettingsSchema>;
type Size = z.infer<typeof sizeSettingsSchema>;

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
  let grid: Promise<ImageData> | undefined;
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
    let pending = false;
    const { width, height, canvasColor, embroiderCanvas } = size;
    const options = {
      minIslandSize: settings.detailThreshold,
      colorFrequencies: settings.colorFrequencies,
    };

    async function start() {
      grid ??= sample(width, height).catch((error) => {
        grid = undefined;
        throw error;
      });
      const image = await grid;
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
        if (cancelled || !pending) return;
        pending = false;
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
      pending = true;
      try {
        worker ??= new Worker(new URL("./pattern.worker.ts", import.meta.url), {
          type: "module",
        });
        worker.onmessage = ({ data }: MessageEvent<PatternResponse>) => {
          if (cancelled || !pending) return;
          if (data === "retry") {
            void fallback();
            return;
          }
          if ("progress" in data) {
            observer.progress(data.progress);
            return;
          }
          pending = false;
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
      reuse ? 32 : grid ? 120 : 0
    );
    cancel = () => {
      if (cancelled) return;
      clearTimeout(timer);
      cancelled = true;
      // Only a completed worker is safe to reuse. Its previous result has
      // already been delivered, so no stale result can reach the next edit.
      if (pending) closeWorker();
    };
    return cancel;
  }
  function dispose() {
    cancel?.();
    closeWorker();
    grid = undefined;
  }
  return { run, dispose };
}
