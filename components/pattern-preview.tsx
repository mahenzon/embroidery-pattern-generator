"use client";

import { toastMessage, useLanguage } from "./language";

import { useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChartViewport } from "./chart-viewport";
import { EditorHeading } from "./editor-layout";
import { PatternDownloads } from "./pattern-downloads";
import type { ProcessResult } from "@/lib/color-processor";
import type { RGB } from "@/lib/fabric";
import { goToStep, readSession, writeSession } from "@/lib/pattern-state";
import { formatSize } from "@/lib/i18n/locale";
import { formatTime } from "@/lib/pattern-rendering";
import { ThreadLegend } from "./thread-legend";

const validSpeed = (n: number) => Number.isInteger(n) && n >= 1 && n <= 500;

export function PatternPreview({
  pattern,
  canvasCount,
  canvasColor,
}: {
  pattern: ProcessResult;
  canvasCount: number;
  canvasColor: RGB;
}) {
  const { t, locale } = useLanguage();
  const speedInput = useRef<HTMLInputElement>(null);
  const [speedText, setSpeed] = useState(() => {
    const saved = Number(readSession("patterncraft-preview-speed"));
    return validSpeed(saved) ? String(saved) : "100";
  });
  const lastSpeed = useRef(speedText);
  const pdfButton = useRef<HTMLButtonElement>(null);
  const speed = Number(speedText);
  const speedValid = validSpeed(speed);
  const { width, height, colors } = pattern;
  const [highlight, setHighlight] = useState<number | null>(null);
  const chart = useRef<HTMLDivElement>(null);
  const threads = colors.filter((c) => c.dmc.number !== "canvas");
  const stitches = threads.reduce((sum, c) => sum + c.count, 0);

  function highlightThread(index: number) {
    setHighlight(index === highlight ? null : index);
    const panel = chart.current;
    if (!panel) return;
    const target = panel.querySelector<HTMLElement>(
      '[role="region"], [role="alert"] button'
    );
    if (!target) return;
    const { top, bottom } = target.getBoundingClientRect();
    const root = panel.ownerDocument.documentElement;
    const inset = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
    // Keep keyboard navigation in a visible legend. When a stacked chart
    // needs revealing, take focus along with it, including on preview failure.
    if (top >= inset && bottom <= root.clientHeight) return;
    panel.scrollIntoView({ block: "nearest" });
    target.focus({ preventScroll: true });
  }

  return (
    <div className="flex flex-col gap-5">
      <EditorHeading title={t.preview.title}>
        <Button variant="outline" size="sm" onClick={() => goToStep("colors")}>
          <ArrowLeft data-icon="inline-start" />
          {t.back}
        </Button>
      </EditorHeading>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-5">
        <div
          ref={chart}
          className="min-w-0 lg:top-20 lg:[@media(min-height:43rem)]:sticky"
        >
          <ChartViewport
            pattern={pattern}
            highlight={highlight}
            clearHighlight={() => setHighlight(null)}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <PatternDownloads
            pattern={pattern}
            canvasCount={canvasCount}
            canvasColor={canvasColor}
            stitches={stitches}
            speed={speedValid ? speed : null}
            pdfButton={pdfButton}
            onEditSpeed={() => {
              speedInput.current?.focus();
              speedInput.current?.select();
            }}
          />
          <section className="flex flex-col gap-3 rounded-2xl border bg-card p-4 text-sm shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm tabular-nums sm:text-base lg:text-sm">
              <strong>
                {width} × {height}
              </strong>
              <span>{formatSize(width, height, canvasCount, locale)}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-2 tabular-nums">
              <span>{t.preview.fabric(canvasCount)}</span>
              <strong className="text-primary">{t.shortCount(stitches)}</strong>
            </div>
            <label className="flex items-center justify-between gap-2 border-t pt-3">
              {t.preview.speed}
              <Input
                ref={speedInput}
                type="number"
                min={1}
                max={500}
                step={1}
                inputMode="numeric"
                className="h-11 w-20 shrink-0 text-center text-base font-semibold tabular-nums sm:w-24"
                aria-invalid={!speedValid}
                aria-describedby={speedValid ? undefined : "speed-error"}
                value={speedText}
                aria-keyshortcuts="Escape Enter"
                onKeyDown={(event) => {
                  if (
                    event.key === "Escape" &&
                    !speedValid &&
                    !event.nativeEvent.isComposing
                  ) {
                    event.preventDefault();
                    setSpeed(lastSpeed.current);
                  }
                }}
                onKeyUp={(event) => {
                  // Wait for release so holding Enter cannot start a download.
                  if (
                    event.key === "Enter" &&
                    speedValid &&
                    !event.nativeEvent.isComposing &&
                    !event.altKey &&
                    !event.metaKey &&
                    !event.ctrlKey &&
                    !event.shiftKey
                  ) {
                    pdfButton.current?.focus();
                  }
                }}
                onChange={(e) => {
                  setSpeed(e.target.value);
                  if (validSpeed(Number(e.target.value))) {
                    lastSpeed.current = e.target.value;
                    try {
                      writeSession({
                        "patterncraft-preview-speed": e.target.value,
                      });
                    } catch {
                      toast.error(toastMessage((t) => t.preview.speedError));
                    }
                  }
                }}
              />
            </label>
            {!speedValid ? (
              <p
                id="speed-error"
                role="alert"
                className="text-xs text-destructive"
              >
                {t.preview.invalid}
              </p>
            ) : (
              <div
                className="flex flex-wrap justify-between gap-x-2 rounded-lg bg-secondary px-3 py-2 text-secondary-foreground tabular-nums"
                aria-live="polite"
              >
                {t.preview.time}
                <strong>{formatTime(stitches, speed, locale)}</strong>
              </div>
            )}
          </section>
          <ThreadLegend
            colors={colors}
            highlight={highlight}
            onChange={highlightThread}
          />
        </div>
      </div>
      <Button
        className="self-center"
        variant="link"
        onClick={() => goToStep("upload")}
      >
        {t.preview.again}
      </Button>
    </div>
  );
}
