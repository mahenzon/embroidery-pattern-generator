"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { threadName, threadTitle } from "@/lib/i18n/thread-names";

import { Button } from "./ui/button";
import { useLanguage } from "./language";
import { getPatternSymbols, SYMBOL_SIZE } from "@/lib/stitch-symbols";
import { symbolInk } from "@/lib/pattern-rendering";
import type { PaletteColor } from "@/lib/color-processor";

export function useThreadHighlight() {
  const [highlight, setHighlight] = useState<number | null>(null);
  const chart = useRef<HTMLDivElement>(null);

  // Measure after the highlight controls have appeared. Leave focus in the
  // legend when both panes fit, and reveal the chart when they are stacked.
  useLayoutEffect(() => {
    const panel = chart.current;
    if (!panel || highlight === null) return;
    const target = panel.querySelector<HTMLElement>(
      '[role="region"], [role="alert"] button'
    );
    if (!target) return;
    const dialog = panel.closest('[role="dialog"]')?.getBoundingClientRect();
    const root = panel.ownerDocument.documentElement;
    const inset =
      dialog?.top ?? (parseFloat(getComputedStyle(root).scrollPaddingTop) || 0);
    const { top, bottom } = target.getBoundingClientRect();
    if (top >= inset && bottom <= (dialog?.bottom ?? root.clientHeight)) return;
    panel.scrollIntoView({ block: "nearest" });
    target.focus({ preventScroll: true });
  }, [highlight]);

  return {
    chart,
    highlight,
    highlightThread: (index: number) =>
      setHighlight(highlight === index ? null : index),
    clearHighlight: () => setHighlight(null),
  };
}

export function ThreadLegend({
  colors,
  highlight,
  onChange,
}: {
  colors: PaletteColor[];
  highlight: number | null;
  onChange: (index: number) => void;
}) {
  const { t, locale } = useLanguage();
  const symbols = getPatternSymbols(colors);
  return (
    <section className="rounded-2xl border bg-card p-4 shadow-xs">
      <h2
        id="preview-threads"
        className="font-serif text-xl leading-tight font-bold tracking-tight"
      >
        {t.preview.threads} ({symbols.filter(Boolean).length})
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        {t.preview.threadHint}
      </p>
      <ul
        aria-labelledby="preview-threads"
        className="-mx-1.5 mt-2 max-h-80 space-y-0.5 overflow-y-auto [scrollbar-width:thin]"
      >
        {colors.map(({ dmc, count }, i) => {
          const mark = symbols[i];
          if (!mark) return null;
          return (
            <li key={dmc.number}>
              <Button
                variant="ghost"
                className="w-full justify-start gap-2 px-1.5 py-1 text-left text-xs aria-pressed:border-primary aria-pressed:bg-secondary focus-visible:-outline-offset-2"
                aria-pressed={i === highlight}
                onClick={() => onChange(i)}
              >
                <span
                  className="grid size-8 shrink-0 place-items-center rounded-lg border"
                  style={{
                    backgroundColor: `rgb(${dmc.r},${dmc.g},${dmc.b})`,
                    color: symbolInk(dmc),
                  }}
                >
                  <svg
                    viewBox={`0 0 ${SYMBOL_SIZE} ${SYMBOL_SIZE}`}
                    role="img"
                    aria-label={`${t.preview.symbol} ${mark.label}`}
                    className="size-full"
                    fill="currentColor"
                    fillRule="evenodd"
                  >
                    <path d={mark.path} />
                  </svg>
                </span>
                <span className="min-w-0">
                  <strong aria-hidden>{dmc.number}</strong>
                  <span className="sr-only">
                    {t.preview.highlight(dmc.number)}
                  </span>
                  <span
                    lang={locale}
                    className="block text-muted-foreground whitespace-normal [overflow-wrap:anywhere]"
                    title={threadTitle(dmc.name, locale)}
                  >
                    {threadName(dmc.name, locale)}
                  </span>
                </span>
                <span className="ml-auto shrink-0 tabular-nums">
                  {t.shortCount(count)}
                </span>
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
