"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Cropper, { type Area } from "react-easy-crop";
import { ArrowLeft, Check, RotateCcw, ZoomIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { readSession, readSettings, writeSession } from "@/lib/pattern-state";
import { cropSchema, type Crop } from "@/lib/source-image";
import "react-easy-crop/react-easy-crop.css";

const presets = [
  ["original", "Оригинал"],
  ["1:1", "1:1"],
  ["3:4", "3:4"],
  ["4:3", "4:3"],
  ["free", "Свободно"],
] as const;

export function ImageCropper() {
  const router = useRouter();
  const [src] = useState(
    () =>
      readSession("patterncraft-original-image") ??
      readSession("patterncraft-image")
  );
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
    if (!src) router.replace("/upload");
  }, [src, router]);

  function reset() {
    setRestoring(false);
    setPreset("original");
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setFree(1);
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
        "patterncraft-image": null,
        "patterncraft-aspect": null,
        "patterncraft-aspect-label": null,
        "patterncraft-preview": null,
      });
      router.push("/upload?step=size");
    } catch {
      toast.error("Не удалось сохранить границы кадра.");
    }
  }

  if (!src) return null;
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">Кадрирование</h1>
          <p className="truncate text-sm text-muted-foreground">{name}</p>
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
      <div className="relative h-[clamp(230px,44dvh,520px)] overflow-hidden rounded-2xl bg-muted">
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
          mediaProps={{
            alt: "Исходное изображение",
            onError: () => {
              toast.error("Срок действия фото истёк. Выберите его заново.");
              router.replace("/upload");
            },
          }}
          showGrid={zoom > 1 || preset !== "original"}
          zoomWithScroll={false}
        />
      </div>
      <div className="flex items-center gap-3">
        <ZoomIn className="size-5 text-primary" />
        <input
          type="range"
          min={1}
          max={3}
          step={0.01}
          aria-label="Масштаб кадра"
          value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
          className="min-w-0 flex-1 accent-primary"
        />
        <span className="w-12 text-right text-sm tabular-nums">
          {Math.round(zoom * 100)}%
        </span>
      </div>
      <p className="text-sm text-muted-foreground">
        Перетащите фото, чтобы выбрать фрагмент.{" "}
        {pixels && `Кадр ${pixels.width} × ${pixels.height} пикс.`}
      </p>
      <div className="flex flex-wrap gap-2">
        {presets.map(([id, label]) => (
          <Button
            key={id}
            size="sm"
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
            onChange={(e) => setFree(Number(e.target.value))}
            className="w-full accent-primary"
          />
        </label>
      )}
      <div className="mt-1 flex justify-between gap-3">
        <Button
          variant="outline"
          onClick={() => router.push(demo ? "/upload?tab=demo" : "/upload")}
        >
          <ArrowLeft data-icon="inline-start" />
          {demo ? "Другой пример" : "Другое фото"}
        </Button>
        <Button disabled={!pixels} onClick={apply}>
          <Check data-icon="inline-start" />
          Применить
        </Button>
      </div>
    </div>
  );
}
