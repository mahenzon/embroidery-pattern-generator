import type { z } from "zod";
import type { ProcessResult } from "./color-processor";
import type {
  paletteSettingsSchema,
  sizeSettingsSchema,
} from "./pattern-state";
import { readPatternResponse, type PatternRequest } from "./pattern-protocol";

export type PaletteSettings = z.infer<typeof paletteSettingsSchema>;
type Size = z.infer<typeof sizeSettingsSchema>;

const WORKER_IDLE_MS = 120_000;
const HISTORY_BYTES = 12 * 1024 * 1024;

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

  // Undo and redo return the exact immutable settings objects from history.
  // Keep the most recent results only for this crop. Each result owns one
  // RGBA bitmap and a byte per stitch. The sampler shares the original.
  const capacity = Math.min(
    6,
    Math.floor(HISTORY_BYTES / (size.width * size.height * 5))
  );
  const history = new Map<PaletteSettings, ProcessResult>();
  function remember(settings: PaletteSettings, result: ProcessResult) {
    if (capacity < 2) return;
    history.delete(settings);
    history.set(settings, result);
    if (history.size > capacity) history.delete(history.keys().next().value!);
  }

  function closeWorker() {
    worker?.terminate();
    worker = undefined;
    matched = undefined;
  }

  function run(settings: PaletteSettings, observer: Observer) {
    cancel?.();
    const cached = history.get(settings);
    const reuse =
      matched?.numColors === settings.numColors &&
      !!matched.standardOnly === !!settings.standardOnly;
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
      if (cached) {
        // The worker still owns its last real match. A new edit after
        // undo must compare against that match, not this displayed one.
        remember(settings, cached);
        observer.complete(cached, image);
        return;
      }
      // Discard the old match only once the next rematch actually starts.
      // A slider can cross several values and return during the debounce.
      if (!reuse) closeWorker();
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
        worker.onmessage = (event: MessageEvent<unknown>) => {
          if (idleTimer === undefined) return;
          const data = readPatternResponse(
            event.data,
            size,
            settings.numColors
          );
          if (data === "retry") {
            void fallback();
            return;
          }
          if ("progress" in data) {
            if (data.progress <= lastProgress) return;
            lastProgress = data.progress;
            waitForWorker();
            observer.progress(data.progress);
            return;
          }
          stopWaiting();
          worker?.removeEventListener("messageerror", fallback);
          matched = settings;
          remember(settings, data);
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
      first || cached ? 0 : reuse ? 32 : 120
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
    cancel = undefined;
    closeWorker();
    history.clear();
    first = true;
  }
  return { run, dispose };
}
