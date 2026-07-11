"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Cropper from "react-easy-crop";
import type { Area, Point, Size } from "react-easy-crop";
import { Crop, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import "react-easy-crop/react-easy-crop.css";

type AspectPreset = "1:1" | "3:4" | "4:3" | "free";

const PRESETS: { id: AspectPreset; label: string }[] = [
  { id: "1:1", label: "1:1" },
  { id: "3:4", label: "3:4" },
  { id: "4:3", label: "4:3" },
  { id: "free", label: "Свободно" },
];

function getPresetAspect(id: AspectPreset, imageAspect: number): number {
  switch (id) {
    case "1:1":
      return 1;
    case "3:4":
      return 3 / 4;
    case "4:3":
      return 4 / 3;
    case "free":
      return imageAspect;
  }
}

export function ImageCropper() {
  const router = useRouter();
  const [imageSrc] = useState<string | null>(() =>
    sessionStorage.getItem("patterncraft-image")
  );
  const [imageName] = useState<string | null>(() =>
    sessionStorage.getItem("patterncraft-image-name")
  );
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [preset, setPreset] = useState<AspectPreset>("1:1");
  const [imageAspect, setImageAspect] = useState(1);
  const [isProcessing, setIsProcessing] = useState(false);
  const [freeCropSize, setFreeCropSize] = useState<Size | null>(null);
  const cropPixelsRef = useRef<Area | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!imageSrc) {
      router.replace("/upload");
    }
  }, [imageSrc, router]);

  const isFree = preset === "free";

  const handlePresetChange = useCallback((id: AspectPreset) => {
    setPreset(id);
    if (id === "free") {
      const el = containerRef.current;
      if (el) {
        const rect = el.getBoundingClientRect();
        const w = Math.round(rect.width * 0.75);
        const h = Math.round(rect.height * 0.7);
        setFreeCropSize({ width: w, height: h });
      }
      setZoom(1);
      setCrop({ x: 0, y: 0 });
    } else {
      setFreeCropSize(null);
    }
  }, []);

  const onCropComplete = useCallback((_: Area, croppedAreaPixels: Area) => {
    cropPixelsRef.current = croppedAreaPixels;
  }, []);

  const onMediaLoaded = useCallback(
    (mediaSize: { width: number; height: number }) => {
      const aspect = mediaSize.width / mediaSize.height;
      setImageAspect(aspect);
    },
    []
  );

  const aspect = getPresetAspect(preset, imageAspect);

  const handleConfirm = useCallback(async () => {
    if (!imageSrc || !cropPixelsRef.current || isProcessing) return;
    setIsProcessing(true);

    const pixels = cropPixelsRef.current;
    const img = new window.Image();
    img.crossOrigin = "anonymous";

    try {
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Failed to load"));
        img.src = imageSrc;
      });

      const canvas = document.createElement("canvas");
      canvas.width = Math.round(pixels.width);
      canvas.height = Math.round(pixels.height);
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(
        img,
        Math.round(pixels.x),
        Math.round(pixels.y),
        Math.round(pixels.width),
        Math.round(pixels.height),
        0,
        0,
        Math.round(pixels.width),
        Math.round(pixels.height)
      );

      const croppedDataUrl = canvas.toDataURL("image/jpeg", 0.92);
      sessionStorage.setItem("patterncraft-image", croppedDataUrl);
      const cropAspect =
        pixels.width > 0 && pixels.height > 0
          ? pixels.width / pixels.height
          : aspect;
      sessionStorage.setItem("patterncraft-aspect", String(cropAspect));
      sessionStorage.setItem(
        "patterncraft-aspect-label",
        isFree ? `~${cropAspect.toFixed(2)}:1` : preset
      );
      router.push("/upload?step=size");
    } catch {
      setIsProcessing(false);
    }
  }, [imageSrc, isProcessing, router, aspect, isFree, preset]);

  const handleCancel = useCallback(() => {
    router.push("/upload");
  }, [router]);

  const handleFreeWidthChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const w = Number(e.target.value);
      setFreeCropSize((prev) => (prev ? { ...prev, width: w } : null));
    },
    []
  );

  const handleFreeHeightChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const h = Number(e.target.value);
      setFreeCropSize((prev) => (prev ? { ...prev, height: h } : null));
    },
    []
  );

  if (!imageSrc) {
    return null;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-amber-950">
            Кадрирование
          </h2>
          {imageName && (
            <p className="text-xs text-amber-700/60">{imageName}</p>
          )}
        </div>
      </div>

      <div
        ref={containerRef}
        className="relative overflow-hidden rounded-2xl bg-black/5"
      >
        <div className="relative h-[50vh] min-h-[320px] w-full sm:h-[60vh]">
          <Cropper
            image={imageSrc}
            crop={crop}
            zoom={zoom}
            aspect={isFree ? 4 / 3 : aspect}
            cropSize={isFree ? (freeCropSize ?? undefined) : undefined}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={onCropComplete}
            onMediaLoaded={onMediaLoaded}
            showGrid={false}
            zoomWithScroll={true}
            style={{
              containerStyle: { borderRadius: "12px" },
            }}
            classes={{
              containerClassName: "react-easy-crop-container",
              cropAreaClassName: "react-easy-crop-crop-area",
            }}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            onClick={() => handlePresetChange(p.id)}
            className={cn(
              "rounded-full px-5 py-1.5 text-xs font-medium transition-all",
              preset === p.id
                ? "bg-amber-600 text-white shadow-sm"
                : "bg-amber-100 text-amber-700 hover:bg-amber-200"
            )}
          >
            {p.id === "free" ? (
              <span className="inline-flex items-center gap-1">
                <Crop className="h-3 w-3" />
                {p.label}
              </span>
            ) : (
              p.label
            )}
          </button>
        ))}
      </div>

      {isFree && freeCropSize && (
        <div className="flex flex-col gap-3 sm:flex-row sm:gap-4">
          <div className="flex flex-1 flex-col gap-1">
            <label className="text-xs font-medium text-amber-800">
              Ширина: {freeCropSize.width}px
            </label>
            <input
              type="range"
              min={80}
              max={Math.round(freeCropSize.width * 2.5)}
              value={freeCropSize.width}
              onChange={handleFreeWidthChange}
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-amber-200 accent-amber-600"
            />
          </div>
          <div className="flex flex-1 flex-col gap-1">
            <label className="text-xs font-medium text-amber-800">
              Высота: {freeCropSize.height}px
            </label>
            <input
              type="range"
              min={80}
              max={Math.round(freeCropSize.height * 2.5)}
              value={freeCropSize.height}
              onChange={handleFreeHeightChange}
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-amber-200 accent-amber-600"
            />
          </div>
        </div>
      )}

      <div className="flex gap-3">
        <Button
          variant="outline"
          onClick={handleCancel}
          className="flex-1 gap-2 rounded-xl text-sm"
        >
          <X className="h-4 w-4" />
          Отмена
        </Button>
        <Button
          disabled={isProcessing}
          onClick={handleConfirm}
          className="flex-1 gap-2 rounded-xl bg-gradient-to-r from-amber-600 to-orange-500 text-sm shadow-lg shadow-amber-200"
        >
          <Check className="h-4 w-4" />
          {isProcessing ? "Обработка..." : "Применить"}
        </Button>
      </div>
    </div>
  );
}
