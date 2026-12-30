"use client";

import { toastMessage, useLanguage } from "./language";

import { useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChartViewport } from "./chart-viewport";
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

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight min-[360px]:text-2xl sm:text-3xl">
          {t.preview.title}
        </h1>
        <Button variant="outline" size="sm" onClick={() => goToStep("colors")}>
          <ArrowLeft data-icon="inline-start" />
          {t.back}
        </Button>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-4">
          <div ref={chart}>
            <ChartViewport
              pattern={pattern}
              highlight={highlight}
              clearHighlight={() => setHighlight(null)}
            />
          </div>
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
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <section className="flex flex-col gap-3 rounded-xl border bg-card p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm tabular-nums sm:text-base">
              <strong>
                {width} × {height}
              </strong>
              <span>{formatSize(width, height, canvasCount, locale)}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-2 tabular-nums">
              <span>{t.preview.fabric(canvasCount)}</span>
              <strong>{t.shortCount(stitches)}</strong>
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
                className="h-11 w-24 shrink-0 text-center text-base tabular-nums"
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
            onChange={(index) => {
              setHighlight(index === highlight ? null : index);
              chart.current?.scrollIntoView({ block: "nearest" });
            }}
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
