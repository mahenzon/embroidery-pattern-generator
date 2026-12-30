"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { ProcessResult } from "@/lib/color-processor";
import { createPatternJob, type PaletteSettings } from "@/lib/pattern-job";
import {
  goToStep,
  readSettings,
  sizeSettingsSchema,
  stitchHeight,
} from "@/lib/pattern-state";
import type { readCrop } from "@/lib/source-image";

type Source = ReturnType<typeof readCrop>;

function restoreEditor(source: Source) {
  const saved = readSettings("patterncraft-size-settings", sizeSettingsSchema);
  if (!saved || !source) return;
  // History may reopen this step after a recrop without revisiting Next.
  const height = stitchHeight(saved.width, source.crop);
  if (height === undefined) return;
  const size = { ...saved, height };
  return { size, job: createPatternJob(size, source.sample) };
}

interface Update {
  settings: PaletteSettings;
  pattern?: ProcessResult;
  original?: ImageData;
  status: "running" | "ready" | "failed";
  percent?: number;
}

export function usePattern(settings: PaletteSettings, source: Source) {
  const [editor] = useState(() => restoreEditor(source));
  const [update, setUpdate] = useState<Update>();

  useEffect(() => {
    if (!editor) {
      goToStep(source ? "size" : "upload", "replace");
      return;
    }
    return editor.job.dispose;
  }, [editor, source]);

  useEffect(
    () =>
      editor?.job.run(settings, {
        progress: (percent) =>
          setUpdate((previous) => ({
            settings,
            percent,
            status: "running",
            pattern: previous?.pattern,
          })),
        complete: (pattern, original) =>
          setUpdate({ settings, pattern, original, status: "ready" }),
        fail: () => {
          setUpdate({ settings, status: "failed" });
          toast.error(
            "Не удалось построить схему. Уменьшите размер или откройте фото заново."
          );
        },
      }),
    [editor, settings]
  );

  const current = update?.settings === settings ? update : undefined;
  return {
    size: editor?.size,
    pattern: update?.pattern,
    original: current?.original,
    progress: current?.percent ?? null,
    busy: !current || current.status === "running",
    failed: current?.status === "failed",
  };
}
