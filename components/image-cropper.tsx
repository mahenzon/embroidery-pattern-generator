"use client";

import { useEffect, useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { ArrowLeft, Check, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  goToStep,
  readSession,
  readSettings,
  writeSession,
} from "@/lib/pattern-state";
import { cropSchema, type Crop } from "@/lib/source-image";
import "react-easy-crop/react-easy-crop.css";

const presets = [
  ["original", "Оригинал"],
  ["free", "Свободно"],
  ["1:1", "1:1"],
  ["3:4", "3:4"],
  ["4:3", "4:3"],
] as const;

export function ImageCropper() {
  const [src] = useState(() => readSession("patterncraft-original-image"));
  const [name] = useState(() => readSession("patterncraft-image-name"));
  const [demo] = useState(() => readSession("patterncraft-demo-id"));
  const [saved] = useState(() => readSettings("patterncraft-crop", cropSchema));
  const [preset, setPreset] = useState<Crop["preset"]>(
    saved?.preset ?? "original"
  );
  const [natural, setNatural] = useState(
    saved ? saved.width / saved.height : 1
  );
  const [free, setFree] = useState(
    saved?.preset === "free" ? saved.width / saved.height : 1
  );
  const [zoom, setZoom] = useState(1);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [pixels, setPixels] = useState<Area | null>(null);
  const [restoring, setRestoring] = useState(!!saved);
  const aspect = {
    original: natural,
    "1:1": 1,
    "3:4": 3 / 4,
    "4:3": 4 / 3,
    free,
  }[preset];

  useEffect(() => {
    if (!src) goToStep("upload", "replace");
  }, [src]);

  function reset() {
    setRestoring(false);
    setPreset("original");
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setFree(1);
  }

  function adjustZoom(points: number) {
    setZoom(
      (current) =>
        Math.max(100, Math.min(300, Math.round(current * 100) + points)) / 100
    );
  }

  function apply() {
    const area = cropSchema.safeParse({ ...pixels, preset });
    if (!area.success) {
      toast.error("Увеличьте область кадрирования.");
      return;
    }
    try {
      writeSession({
        "patterncraft-crop": JSON.stringify(area.data),
      });
      goToStep("size");
    } catch {
      toast.error("Не удалось сохранить границы кадра.");
    }
  }

  if (!src) return null;
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-3 sm:gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight sm:text-3xl">
            Кадрирование
          </h1>
          <p
            className="truncate text-sm text-muted-foreground"
            title={name ?? undefined}
          >
            {name}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={reset}>
          <RotateCcw data-icon="inline-start" />
          Сбросить
        </Button>
      </div>
      {src.startsWith("blob:") && (
        <p className="text-sm text-muted-foreground">
          Большое фото открыто в памяти вкладки. Завершите работу до
          перезагрузки страницы.
        </p>
      )}
      <div className="pattern-linen relative h-[clamp(215px,39dvh,520px)] overflow-hidden rounded-2xl bg-muted focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 sm:h-[clamp(260px,44dvh,520px)]">
        <Cropper
          image={src}
          crop={crop}
          zoom={zoom}
          aspect={aspect}
          onCropChange={setCrop}
          onZoomChange={setZoom}
          initialCroppedAreaPixels={restoring ? saved : undefined}
          onCropAreaChange={(_, area) => setPixels(area)}
          onMediaLoaded={(size) =>
            setNatural(size.naturalWidth / size.naturalHeight)
          }
          cropperProps={{
            role: "group",
            "aria-label": "Область кадрирования",
            "aria-describedby": "crop-help crop-size",
          }}
          mediaProps={{
            alt: "Исходное изображение",
            onError: () => {
              toast.error("Срок действия фото истёк. Выберите его заново.");
              goToStep("upload", "replace");
            },
          }}
          showGrid={zoom > 1 || preset !== "original"}
          zoomWithScroll={false}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground sm:text-sm">
        <p id="crop-help">
          Увеличьте фото и перемещайте его пальцем или стрелками.
        </p>
        <p id="crop-size" className="font-medium tabular-nums text-foreground">
          {pixels && `Кадр ${pixels.width} × ${pixels.height} пикс.`}
        </p>
      </div>
      <div className="flex items-center gap-2 sm:gap-3">
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Уменьшить фото"
          title="Уменьшить фото"
          disabled={zoom <= 1}
          onClick={() => adjustZoom(-10)}
        >
          <ZoomOut />
        </Button>
        <input
          type="range"
          min={1}
          max={3}
          step={0.01}
          aria-label="Масштаб кадра"
          aria-valuetext={`${Math.round(zoom * 100)}%`}
          value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
          className="h-10 min-w-0 flex-1 accent-primary"
        />
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Увеличить фото"
          title="Увеличить фото"
          disabled={zoom >= 3}
          onClick={() => adjustZoom(10)}
        >
          <ZoomIn />
        </Button>
        <span
          role="status"
          aria-atomic="true"
          className="w-12 text-right text-sm tabular-nums"
        >
          <span className="sr-only">Масштаб кадра </span>
          {Math.round(zoom * 100)}%
        </span>
      </div>
      <div
        role="group"
        aria-label="Форма кадра"
        className="grid grid-cols-6 gap-2 sm:flex"
      >
        {presets.map(([id, label]) => (
          <Button
            key={id}
            size="sm"
            className={
              id === "original" || id === "free"
                ? "col-span-3 sm:flex-1"
                : "col-span-2 sm:flex-1"
            }
            variant={preset === id ? "default" : "outline"}
            aria-pressed={preset === id}
            onClick={() => {
              setRestoring(false);
              setPreset(id);
            }}
          >
            {label}
          </Button>
        ))}
      </div>
      {preset === "free" && (
        <label className="flex flex-col gap-2 text-sm">
          Соотношение сторон {free.toFixed(2)}:1
          <input
            type="range"
            min={0.25}
            max={4}
            step={0.05}
            value={free}
            aria-label="Соотношение сторон"
            aria-valuetext={`${free.toFixed(2).replace(".", ",")} к 1`}
            onChange={(e) => setFree(Number(e.target.value))}
            className="h-10 w-full accent-primary"
          />
        </label>
      )}
      <div className="grid grid-cols-2 gap-2 border-t pt-3 sm:flex sm:justify-between sm:pt-4">
        <Button
          variant="outline"
          className="min-w-0 px-1 text-xs whitespace-normal min-[360px]:text-sm sm:px-4"
          onClick={() => goToStep(demo ? "demo" : "upload")}
        >
          <ArrowLeft data-icon="inline-start" />
          {demo ? "Другой пример" : "Другое фото"}
        </Button>
        <Button
          className="min-w-0 px-1 text-xs min-[360px]:text-sm sm:px-4"
          disabled={!pixels}
          onClick={apply}
        >
          <Check data-icon="inline-start" />
          Применить
        </Button>
      </div>
    </div>
  );
}
