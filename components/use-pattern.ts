"use client";

import { useLanguage } from "./language";
import { useEffect, useEffectEvent, useState } from "react";
import { toast } from "sonner";
import type { ProcessResult } from "@/lib/color-processor";
import { createPatternJob, type PaletteSettings } from "@/lib/pattern-job";
import {
  goToStep,
  readSettings,
  sizeSettingsSchema,
  stitchHeight,
} from "@/lib/pattern-state";
import type { CropSource } from "@/lib/source-image";

function restoreEditor(source: CropSource) {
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
  matched?: PaletteSettings;
  original?: ImageData;
  status: "running" | "ready" | "failed";
  percent?: number;
}

export function usePattern(settings: PaletteSettings, source: CropSource) {
  const { t } = useLanguage();
  const reportFailure = useEffectEvent(() => toast.error(t.palette.failed));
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
            matched: previous?.matched,
          })),
        complete: (pattern, original) =>
          setUpdate({
            settings,
            matched: settings,
            pattern,
            original,
            status: "ready",
          }),
        fail: () => {
          setUpdate({ settings, status: "failed" });
          reportFailure();
        },
      }),
    [editor, settings]
  );

  const current = update?.settings === settings ? update : undefined;
  // Only frequency edits leave the set of available threads unchanged.
  const matched = update?.matched;
  const sameThreads =
    matched?.numColors === settings.numColors &&
    matched.detailThreshold === settings.detailThreshold &&
    !!matched.standardOnly === !!settings.standardOnly;
  return {
    size: editor?.size,
    rematching: !sameThreads,
    pattern: update?.pattern,
    original: current?.original,
    progress: current?.percent ?? null,
    busy: !current || current.status === "running",
    failed: current?.status === "failed",
  };
}
