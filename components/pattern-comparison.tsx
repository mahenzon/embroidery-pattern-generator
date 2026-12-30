"use client";

import { useLanguage } from "./language";

import Image from "next/image";
import { Button } from "./ui/button";
import { ChevronsLeftRight, Grid3X3, Image as ImageIcon } from "lucide-react";
import { useRef, useState } from "react";
import { demoSize, getDemoImageById } from "@/lib/demo-images";
import type { DmcColor } from "@/lib/dmc-colors";
import { DEMO_MIN_STITCHES, prepareSampler } from "@/lib/source-image";

const demo = getDemoImageById("butterfly")!;
const { width, height } = demoSize(demo);
const cell = 16;
const initialSplit = 42;

function threadColor({ r, g, b }: DmcColor) {
  return `rgb(${r}, ${g}, ${b})`;
}

// Paint the fabric and two overlapping strands once per shade, then stamp
// the finished tile at each matching cell in the editor's actual grid.
function stitchTile(dmc: DmcColor) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = cell;
  const ctx = tile.getContext("2d")!;
  ctx.fillStyle = "#fcf7ed";
  ctx.fillRect(0, 0, cell, cell);
  ctx.fillStyle = "#eae1d2";
  ctx.fillRect(0, 0, cell, 1);
  ctx.fillRect(0, 0, 1, cell);
  ctx.fillStyle = "#d5c6b3";
  ctx.fillRect(0, 0, 2, 2);
  if (dmc.number === "canvas") return tile;

  ctx.lineCap = "round";
  for (const direction of [1, -1]) {
    const light = ctx.createLinearGradient(
      8 + direction * 3,
      5,
      8 - direction * 3,
      11
    );
    light.addColorStop(0, "rgba(255,255,255,0)");
    light.addColorStop(0.35, "rgba(255,255,255,0.30)");
    light.addColorStop(0.55, "rgba(255,255,255,0)");
    light.addColorStop(1, "rgba(45,18,8,0.38)");
    ctx.beginPath();
    ctx.moveTo(3, 8 - direction * 5);
    ctx.lineTo(13, 8 + direction * 5);
    ctx.lineWidth = 8;
    ctx.strokeStyle = threadColor(dmc);
    ctx.stroke();
    ctx.strokeStyle = light;
    ctx.stroke();
  }
  return tile;
}

async function stitchSample(
  image: HTMLImageElement,
  canvas: HTMLCanvasElement
) {
  const { processImage } = await import("@/lib/color-processor");
  const sample = await prepareSampler(image, demo);
  const pattern = processImage(sample(width, height), demo.threads.length, {
    minIslandSize: DEMO_MIN_STITCHES,
  });
  canvas.width = width * cell;
  canvas.height = height * cell;
  const ctx = canvas.getContext("2d")!;
  const tiles = pattern.colors.map(({ dmc }) => stitchTile(dmc));
  pattern.pixelIndices.forEach((index, i) => {
    ctx.drawImage(
      tiles[index],
      (i % width) * cell,
      Math.floor(i / width) * cell
    );
  });
  return pattern.colors
    .map(({ dmc }) => dmc)
    .filter((dmc) => dmc.number !== "canvas");
}

export function PatternComparison() {
  const { t, locale } = useLanguage();
  const target = useRef<HTMLCanvasElement>(null);
  const [split, setSplit] = useState(initialSplit);
  const [threads, setThreads] = useState<DmcColor[]>();
  const endpoint = (original: boolean) => {
    const value = original ? 100 : 0;
    const Icon = original ? ImageIcon : Grid3X3;
    return (
      <Button
        size="sm"
        variant="ghost"
        aria-pressed={split === value}
        className="min-w-0 gap-1.5 px-2 text-xs text-muted-foreground aria-pressed:bg-secondary aria-pressed:text-primary sm:text-sm"
        onClick={() => setSplit(split === value ? initialSplit : value)}
      >
        <Icon aria-hidden className="max-[499px]:hidden" />
        {original ? t.home.original : t.home.stitched}
      </Button>
    );
  };
  return (
    <figure className="stitch-frame min-w-0 rounded-3xl border bg-card p-3 shadow-[0_18px_40px_-24px_#69402366] after:inset-1.5 after:rounded-[1.125rem] after:border-input/50 sm:p-4">
      <div className="pattern-linen relative aspect-[4/3] overflow-hidden rounded-xl bg-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring">
        <Image
          src={demo.url}
          alt={demo.title[locale]}
          aria-hidden={!!threads && split === 0}
          fill
          unoptimized
          priority
          className="object-cover"
          onLoad={(event) => {
            if (target.current)
              void stitchSample(event.currentTarget, target.current)
                .then(setThreads)
                .catch(() => setThreads(undefined));
          }}
        />
        <canvas
          ref={target}
          role="img"
          aria-hidden={!threads || split === 100}
          aria-label={t.home.sample}
          className="absolute inset-0 size-full"
          style={{
            clipPath: `inset(0 0 0 ${split}%)`,
            opacity: threads ? 1 : 0,
          }}
        />
        {threads && (
          <>
            <div
              aria-hidden
              className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_6px_#30232166]"
              style={{ left: `${split}%` }}
            />
            <span
              aria-hidden
              className="absolute top-1/2 grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-primary text-primary-foreground shadow-lg"
              style={{ left: `clamp(1.5rem, ${split}%, 100% - 1.5rem)` }}
            >
              <ChevronsLeftRight className="size-5" />
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={split}
              aria-label={t.home.compare}
              aria-valuetext={`${t.home.original} ${split}%, ${t.home.stitched} ${100 - split}%`}
              onChange={(event) => setSplit(Number(event.target.value))}
              className="absolute inset-0 size-full cursor-ew-resize touch-pan-y opacity-0"
            />
          </>
        )}
      </div>
      <figcaption className="grid min-h-14 grid-cols-[1fr_auto_1fr] items-center justify-items-center gap-x-1 pt-2 text-xs font-medium text-muted-foreground tabular-nums max-[499px]:min-h-20 max-[499px]:grid-cols-2">
        {threads ? (
          <>
            <span className="justify-self-start">{endpoint(true)}</span>
            <span className="flex items-center gap-2 max-[499px]:order-last max-[499px]:col-span-2">
              <span className="flex -space-x-1">
                {threads.map((thread) => (
                  <span
                    key={thread.number}
                    className="size-5 rounded-full border-2 border-card sm:size-6"
                    style={{ backgroundColor: threadColor(thread) }}
                    title={`DMC ${thread.number} · ${thread.name}`}
                  >
                    <span className="sr-only">DMC {thread.number}</span>
                  </span>
                ))}
              </span>
              {width} × {height}
            </span>
            <span className="justify-self-end">{endpoint(false)}</span>
          </>
        ) : (
          <span className="col-span-full">{demo.title[locale]}</span>
        )}
      </figcaption>
    </figure>
  );
}
