"use client";

import { useLanguage } from "./language";

import { memo } from "react";
import { RotateCcw, Settings2, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { PaletteColor } from "@/lib/color-processor";
import type { PaletteSettings } from "@/lib/pattern-job";
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "@/components/ui/accordion";
import { DMC_COLORS, STANDARD_DMC_COLORS } from "@/lib/dmc-colors";

interface Props {
  settings: PaletteSettings;
  detailDefault: number;
  threads: PaletteColor[];
  showRestore: boolean;
  rematching: boolean;
  setSettings: (next: PaletteSettings) => void;
}

export const PaletteControls = memo(function PaletteControls({
  settings,
  detailDefault,
  threads,
  showRestore,
  rematching,
  setSettings,
}: Props) {
  const { t } = useLanguage();
  const {
    numColors,
    detailThreshold,
    colorFrequencies,
    standardOnly = false,
  } = settings;

  function setFrequency(number: string, value: number) {
    const next = { ...colorFrequencies };
    if (value === 100) delete next[number];
    else next[number] = value;
    setSettings({ ...settings, colorFrequencies: next });
  }
  return (
    <>
      <label className="flex flex-col gap-2">
        <span className="flex items-center justify-between text-sm font-semibold">
          {t.palette.maximum}
          <strong className="text-lg tabular-nums text-primary">
            {numColors}
          </strong>
        </span>
        <input
          type="range"
          min={1}
          max={50}
          aria-label={t.palette.number}
          value={numColors}
          onChange={(e) =>
            setSettings({ ...settings, numColors: Number(e.target.value) })
          }
          className="h-6 w-full accent-primary"
        />
        <span className="flex justify-between text-xs text-muted-foreground">
          <span>1 · {t.palette.simple}</span>
          <span>50 · {t.palette.shades}</span>
        </span>
      </label>
      <Accordion defaultValue={[]}>
        <AccordionItem value="advanced">
          <AccordionTrigger className="items-center gap-2">
            <Settings2 className="size-4" />
            {t.palette.advanced}
          </AccordionTrigger>
          <AccordionContent>
            <div className="flex flex-col gap-3 px-1 pt-2">
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-1 size-4 shrink-0 accent-primary"
                  checked={standardOnly}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      standardOnly: e.target.checked,
                    })
                  }
                />
                <span className="text-sm font-medium">
                  {t.palette.standard}
                  <span className="mt-1 block text-xs font-normal text-muted-foreground">
                    {standardOnly
                      ? t.palette.standardHint(STANDARD_DMC_COLORS.length)
                      : t.palette.fullHint(DMC_COLORS.length)}
                  </span>
                </span>
              </label>
              <label className="flex flex-col gap-1">
                <span className="flex justify-between text-sm font-medium">
                  {t.palette.threshold}
                  <strong className="tabular-nums text-primary">
                    {detailThreshold}
                  </strong>
                </span>
                <input
                  type="range"
                  min={1}
                  max={20}
                  aria-label={t.palette.threshold}
                  value={detailThreshold}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      detailThreshold: Number(e.target.value),
                    })
                  }
                  className="h-6 w-full accent-primary"
                />
                <span className="text-xs text-muted-foreground">
                  {detailThreshold === 1
                    ? t.palette.allDetails
                    : t.palette.merge(detailThreshold)}
                </span>
              </label>
              {!!threads.length && (
                <>
                  <div className="border-t pt-3">
                    <h3 className="text-sm font-semibold">
                      {t.palette.frequency}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {t.palette.help}
                    </p>
                  </div>
                  <div className="max-h-[13.75rem] overflow-y-auto overscroll-contain px-1 [scrollbar-width:thin] [scrollbar-color:var(--input)_transparent]">
                    {threads.map(({ dmc }) => {
                      if (rematching)
                        return (
                          <div
                            key={dmc.number}
                            className="flex h-11 items-center"
                          >
                            <Skeleton className="h-7 w-full" />
                          </div>
                        );
                      const freq = colorFrequencies[dmc.number] ?? 100;
                      return (
                        <div
                          key={dmc.number}
                          className="flex min-h-11 items-center gap-1 text-xs min-[380px]:gap-2"
                        >
                          <span
                            className="size-5 shrink-0 rounded border"
                            style={{
                              backgroundColor: `rgb(${dmc.r},${dmc.g},${dmc.b})`,
                            }}
                          />
                          <strong className="min-w-9" title={dmc.name}>
                            {dmc.number}
                          </strong>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            aria-label={t.palette.frequencyLabel(dmc.number)}
                            value={freq}
                            aria-valuetext={
                              freq ? freq + "%" : t.palette.excluded
                            }
                            onChange={(e) =>
                              setFrequency(dmc.number, Number(e.target.value))
                            }
                            className="h-8 min-w-0 flex-1 accent-primary"
                          />
                          <span className="w-10 text-right tabular-nums">
                            {freq}%
                          </span>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`${freq ? t.palette.remove : t.palette.add} DMC ${dmc.number}`}
                            title={
                              freq
                                ? t.palette.removeThread
                                : t.palette.addThread
                            }
                            onClick={() =>
                              setFrequency(dmc.number, freq ? 0 : 100)
                            }
                          >
                            {freq ? <Minus /> : <Plus />}
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setSettings({
                    ...settings,
                    detailThreshold: detailDefault,
                    standardOnly: false,
                    colorFrequencies: {},
                  })
                }
              >
                <RotateCcw data-icon="inline-start" />
                {t.palette.reset}
              </Button>
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
      {showRestore && Object.keys(colorFrequencies).length > 0 && (
        <Button
          size="sm"
          variant="outline"
          onClick={() => setSettings({ ...settings, colorFrequencies: {} })}
        >
          <RotateCcw data-icon="inline-start" /> {t.palette.restore}
        </Button>
      )}
    </>
  );
});
