"use client";

import { Dialog } from "@base-ui/react/dialog";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, SlidersHorizontal, X } from "lucide-react";
import { editSample, type Sample } from "@/lib/landing-pattern";
import { formatSize } from "@/lib/i18n/locale";
import { ImageSourceError } from "@/lib/source-image";
import { useLanguage } from "../language";
import { Button } from "../ui/button";
import { ChartViewport } from "../chart-viewport";
import { ThreadLegend, useThreadHighlight } from "../thread-legend";

interface Props {
  sample: Sample;
  onClose: () => void;
  onAdjust: () => void;
}

export function SampleDialog({ sample, onClose, onAdjust }: Props) {
  const { t, locale } = useLanguage();
  const { pattern, design } = sample;
  const { chart, highlight, highlightThread, clearHighlight } =
    useThreadHighlight();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<keyof typeof t.upload.errors>();
  const request = useRef<AbortController | null>(null);
  const stitches = pattern.availableThreads.reduce(
    (sum, c) => sum + c.count,
    0
  );
  useEffect(() => () => request.current?.abort(), []);
  async function edit() {
    const controller = new AbortController();
    request.current = controller;
    setError(undefined);
    setBusy(true);
    try {
      await editSample(sample, t.home.designs[design.id], controller.signal);
    } catch (e) {
      if (controller.signal.aborted) return;
      setBusy(false);
      setError(e instanceof ImageSourceError ? e.code : "failed");
    }
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 max-h-[94dvh] w-[min(68rem,96vw)] -translate-1/2 overflow-y-auto rounded-2xl bg-background p-3 shadow-xl sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <Dialog.Title className="font-serif text-2xl font-bold tracking-tight sm:text-3xl">
              {t.home.details}
            </Dialog.Title>
            <Dialog.Close
              render={
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={t.install.close}
                />
              }
            >
              <X />
            </Dialog.Close>
          </div>
          <Dialog.Description className="mt-1 mb-4 text-sm text-muted-foreground">
            {t.home.designs[design.id]} · {pattern.width} × {pattern.height} ·{" "}
            {t.home.physical(
              formatSize(pattern.width, pattern.height, 14, locale)
            )}{" "}
            · {t.stitches(stitches)}
          </Dialog.Description>
          <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1.6fr)_minmax(16rem,1fr)]">
            <div className="min-w-0" ref={chart}>
              <ChartViewport
                pattern={pattern}
                highlight={highlight}
                clearHighlight={clearHighlight}
                fitSymbols
              />
            </div>
            <div className="flex min-w-0 flex-col gap-3">
              <ThreadLegend
                colors={pattern.colors}
                highlight={highlight}
                onChange={highlightThread}
              />
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {t.upload.errors[error]}
                </p>
              )}
              <Button onClick={edit} disabled={busy}>
                {busy ? t.upload.opening : t.home.edit}
                <ArrowRight />
              </Button>
              <Button
                variant="ghost"
                className="text-primary"
                onClick={onAdjust}
              >
                <SlidersHorizontal />
                {t.home.tweak}
              </Button>
            </div>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
