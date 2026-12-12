"use client";

import Image from "next/image";
import { ChevronsLeftRight } from "lucide-react";
import { useRef, useState } from "react";
import { getDemoImageById } from "@/lib/demo-images";

const demo = getDemoImageById("butterfly")!;

// Draw crossed strands from the same DMC conversion used by the editor.
async function stitchSample(
  image: HTMLImageElement,
  canvas: HTMLCanvasElement
) {
  const { processImage } = await import("@/lib/color-processor");
  const width = 72,
    height = 54,
    cell = 16;
  const sample = document.createElement("canvas");
  sample.width = width;
  sample.height = height;
  const source = sample.getContext("2d")!;
  source.imageSmoothingQuality = "high";
  source.drawImage(image, 0, 0, width, height);
  const pattern = processImage(source.getImageData(0, 0, width, height), 16);
  canvas.width = width * cell;
  canvas.height = height * cell;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fcf7ed";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.lineCap = "round";
  for (let i = 0; i < pattern.pixelIndices.length; i++) {
    const { dmc } = pattern.colors[pattern.pixelIndices[i]];
    const x = (i % width) * cell,
      y = Math.floor(i / width) * cell;
    ctx.fillStyle = "#dfd5c6";
    ctx.fillRect(x, y, 2, 2);
    if (dmc.number === "canvas") continue;
    ctx.strokeStyle = `rgb(${dmc.r},${dmc.g},${dmc.b})`;
    for (const direction of [1, -1]) {
      ctx.beginPath();
      ctx.moveTo(x + 2, y + (direction === 1 ? 2 : 14));
      ctx.lineTo(x + 14, y + (direction === 1 ? 14 : 2));
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.save();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.stroke();
      ctx.restore();
    }
  }
}

export function PatternComparison() {
  const target = useRef<HTMLCanvasElement>(null);
  const [split, setSplit] = useState(38);
  const [ready, setReady] = useState(false);
  return (
    <figure className="relative min-w-0">
      <div className="rounded-3xl border bg-card p-2 shadow-[0_12px_42px_-18px_#69402340] sm:p-3">
        <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-muted focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
          <Image
            src={demo.url}
            alt={demo.title}
            fill
            unoptimized
            priority
            className="object-cover"
            onLoad={(event) => {
              if (target.current)
                void stitchSample(event.currentTarget, target.current)
                  .then(() => setReady(true))
                  .catch(() => setReady(false));
            }}
          />
          <canvas
            ref={target}
            aria-label="Образец вышивки крестиком"
            className="absolute inset-0 size-full"
            style={{
              clipPath: `inset(0 0 0 ${split}%)`,
              opacity: ready ? 1 : 0,
            }}
          />
          {ready && (
            <>
              <div
                className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-sm"
                style={{ left: `${split}%` }}
              >
                <span className="absolute top-1/2 grid size-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-foreground shadow-md">
                  <ChevronsLeftRight className="size-5" />
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={split}
                aria-label="Сравнить оригинал и вышивку"
                aria-valuetext={`Оригинал ${split}%, вышивка ${100 - split}%`}
                onChange={(event) => setSplit(Number(event.target.value))}
                className="absolute inset-0 size-full cursor-ew-resize opacity-0"
              />
            </>
          )}
        </div>
        <figcaption className="flex items-center justify-between px-2 pt-3 pb-1 text-xs font-medium text-muted-foreground sm:text-sm">
          <span>Оригинал</span>
          <span>{ready ? "Вышивка · 72 × 54" : "Бабочка на цветке"}</span>
        </figcaption>
      </div>
    </figure>
  );
}
