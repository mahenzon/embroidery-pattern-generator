"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Eye,
  EyeOff,
  Info,
  Clock,
  Ruler,
  Palette,
  Grid3x3,
  Download,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { exportPNG, exportPDF } from "@/lib/pattern-export";
import { toast } from "sonner";

interface SerializedDmcColor {
  number: string;
  name: string;
  r: number;
  g: number;
  b: number;
}

interface SerializedPaletteColor {
  dmc: SerializedDmcColor;
  count: number;
}

interface PreviewData {
  width: number;
  height: number;
  pixelIndices: number[];
  colors: SerializedPaletteColor[];
  canvasCount: number;
}

const SYMBOLS = [
  "\u25A0",
  "\u25C6",
  "\u25CF",
  "\u2605",
  "\u25B2",
  "\u25BC",
  "\u25C7",
  "\u25CB",
  "\u2660",
  "\u2665",
  "\u2666",
  "\u2663",
  "\u2606",
  "\u25B3",
  "\u25BD",
  "\u25C8",
  "\u2726",
  "\u2736",
  "\u2729",
  "\u2733",
  "\u2734",
  "\u25CE",
  "\u25A1",
  "\u25AA",
  "\u25AB",
  "\u25AD",
  "\u2661",
  "\u2662",
  "\u2664",
  "\u2667",
  "\u2B1C",
  "\u2B1B",
  "\u25A3",
  "\u25A4",
  "\u25A5",
  "\u25A6",
  "\u25A7",
  "\u25A8",
  "\u25A9",
  "\u25D0",
  "\u25D1",
  "\u25C9",
  "\u25CD",
  "\u25CA",
  "\u2756",
  "\u2B24",
  "\u25FE",
  "\u25D7",
  "\u25D6",
  "\u25D4",
];

const ZOOM_STEPS = [4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 36, 40];

function formatTime(totalHours: number): string {
  if (totalHours < 1) {
    const mins = Math.round(totalHours * 60);
    return `${mins} мин`;
  }
  const hours = Math.floor(totalHours);
  const mins = Math.round((totalHours - hours) * 60);
  if (mins === 0) return `${hours} ч`;
  return `${hours} ч ${mins} мин`;
}

function pixelLuminance(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

export function PatternPreview() {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const wheelContainerRef = useRef<HTMLDivElement>(null);

  const [previewData] = useState<PreviewData | null>(() => {
    try {
      const raw = sessionStorage.getItem("patterncraft-preview");
      return raw ? (JSON.parse(raw) as PreviewData) : null;
    } catch {
      return null;
    }
  });
  const initializedRef = useRef(false);

  const [zoomIndex, setZoomIndex] = useState(() => {
    const saved = sessionStorage.getItem("patterncraft-preview-zoom");
    return saved ? Number.parseInt(saved, 10) : 5;
  });
  const [showSymbols, setShowSymbols] = useState(() => {
    const saved = sessionStorage.getItem("patterncraft-preview-symbols");
    return saved === "1";
  });
  const [speed, setSpeed] = useState(() => {
    const saved = sessionStorage.getItem("patterncraft-preview-speed");
    return saved ? Number.parseInt(saved, 10) : 100;
  });
  const [isExportingPDF, setIsExportingPDF] = useState(false);

  const zoom = ZOOM_STEPS[zoomIndex] ?? 14;

  useEffect(() => {
    if (!previewData && !initializedRef.current) {
      initializedRef.current = true;
      router.replace("/upload");
    }
  }, [previewData, router]);

  const buildOffscreen = useCallback(() => {
    if (!previewData) return null;
    const { width, height, pixelIndices, colors } = previewData;
    const offscreen = document.createElement("canvas");
    offscreen.width = width;
    offscreen.height = height;
    const offCtx = offscreen.getContext("2d");
    if (!offCtx) return null;
    const imgData = offCtx.createImageData(width, height);
    const out = imgData.data;
    for (let i = 0; i < pixelIndices.length; i++) {
      const ci = pixelIndices[i];
      const c = colors[ci];
      const pi = i * 4;
      out[pi] = c.dmc.r;
      out[pi + 1] = c.dmc.g;
      out[pi + 2] = c.dmc.b;
      out[pi + 3] = 255;
    }
    offCtx.putImageData(imgData, 0, 0);
    return offscreen;
  }, [previewData]);

  useEffect(() => {
    sessionStorage.setItem("patterncraft-preview-zoom", String(zoomIndex));
  }, [zoomIndex]);

  useEffect(() => {
    sessionStorage.setItem(
      "patterncraft-preview-symbols",
      showSymbols ? "1" : "0"
    );
  }, [showSymbols]);

  useEffect(() => {
    sessionStorage.setItem("patterncraft-preview-speed", String(speed));
  }, [speed]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !previewData) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const pixelSize = zoom;
    const cw = previewData.width * pixelSize;
    const ch = previewData.height * pixelSize;
    canvas.width = cw;
    canvas.height = ch;

    ctx.imageSmoothingEnabled = false;

    const offscreen = buildOffscreen();
    if (!offscreen) return;
    offscreenRef.current = offscreen;

    ctx.drawImage(offscreen, 0, 0, cw, ch);

    if (showSymbols && pixelSize >= 10) {
      const fontSize = Math.max(8, Math.round(pixelSize * 0.55));
      ctx.font = `bold ${fontSize}px "Courier New", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const halfPx = pixelSize / 2;

      for (let y = 0; y < previewData.height; y++) {
        for (let x = 0; x < previewData.width; x++) {
          const idx = y * previewData.width + x;
          const ci = previewData.pixelIndices[idx];
          const c = previewData.colors[ci];
          const symbol = SYMBOLS[ci % SYMBOLS.length];

          const lum = pixelLuminance(c.dmc.r, c.dmc.g, c.dmc.b);
          ctx.fillStyle = lum > 140 ? "#1a1a1a" : "#f5f5f5";
          ctx.fillText(
            symbol,
            x * pixelSize + halfPx,
            y * pixelSize + halfPx + 1
          );
        }
      }
    }
  }, [previewData, zoom, showSymbols, buildOffscreen]);

  const handleWheel = useCallback((e: WheelEvent) => {
    e.preventDefault();
    setZoomIndex((prev) => {
      const delta = e.deltaY > 0 ? -1 : 1;
      return Math.max(0, Math.min(ZOOM_STEPS.length - 1, prev + delta));
    });
  }, []);

  useEffect(() => {
    const el = wheelContainerRef.current;
    if (!el) return;
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [handleWheel]);

  const zoomIn = () =>
    setZoomIndex((p) => Math.min(ZOOM_STEPS.length - 1, p + 1));
  const zoomOut = () => setZoomIndex((p) => Math.max(0, p - 1));
  const fitToView = () => {
    if (!previewData || !canvasRef.current?.parentElement) return;
    const parent = canvasRef.current.parentElement;
    const pw = parent.clientWidth - 32;
    const ph = parent.clientHeight - 32;
    const fitX = pw / previewData.width;
    const fitY = ph / previewData.height;
    const fitPx = Math.floor(Math.min(fitX, fitY));
    let best = 0;
    for (let i = 0; i < ZOOM_STEPS.length; i++) {
      if (ZOOM_STEPS[i] <= fitPx) best = i;
    }
    setZoomIndex(best);
  };

  if (!previewData) return null;

  const totalStitches = previewData.colors
    .filter((c) => c.dmc.number !== "canvas")
    .reduce((sum, c) => sum + c.count, 0);
  const numColors = previewData.colors.length;
  const cc = previewData.canvasCount;
  const widthCm = (previewData.width / cc) * 2.54;
  const heightCm = (previewData.height / cc) * 2.54;
  const totalHours = speed > 0 ? totalStitches / speed : 0;

  const handleExportPDF = async () => {
    if (isExportingPDF) return;

    setIsExportingPDF(true);
    const id = toast.loading("Подготовка PDF...");
    try {
      // Give React and the browser a frame to paint the loader before the
      // CPU-heavy canvas/PDF generation starts.
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => setTimeout(resolve, 0));
      });
      await exportPDF(previewData, speed, totalStitches);
      toast.success("PDF скачан", { id });
    } catch {
      toast.error("Ошибка при создании PDF", { id });
    } finally {
      setIsExportingPDF(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-2 text-center">
        <h1 className="text-3xl font-bold tracking-tight text-amber-950 sm:text-4xl">
          Предпросмотр схемы
        </h1>
        <p className="mt-2 text-sm text-amber-700/60">
          Проверьте результат перед экспортом
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
        <div className="min-w-0">
          <div
            ref={wheelContainerRef}
            className="gradient-card-craft overflow-hidden rounded-2xl shadow-sm ring-1 ring-amber-200/40"
          >
            <div className="flex items-center justify-between border-b border-amber-200/40 px-4 py-2">
              <div className="flex items-center gap-1">
                <button
                  onClick={zoomOut}
                  disabled={zoomIndex <= 0}
                  className="rounded-lg p-1.5 text-amber-700 transition-colors hover:bg-amber-100 disabled:opacity-30"
                  title="Отдалить"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <button
                  onClick={zoomIn}
                  disabled={zoomIndex >= ZOOM_STEPS.length - 1}
                  className="rounded-lg p-1.5 text-amber-700 transition-colors hover:bg-amber-100 disabled:opacity-30"
                  title="Приблизить"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  onClick={fitToView}
                  className="rounded-lg p-1.5 text-amber-700 transition-colors hover:bg-amber-100"
                  title="По размеру экрана"
                >
                  <Maximize2 className="h-4 w-4" />
                </button>
                <span className="ml-1 min-w-[4rem] text-xs font-medium text-amber-600">
                  {zoom}px
                </span>
                <span className="text-xs text-amber-400">/</span>
                <span className="text-xs text-amber-600">
                  {Math.round((zoom / 14) * 100)}%
                </span>
              </div>
              <button
                onClick={() => setShowSymbols((p) => !p)}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  showSymbols
                    ? "bg-amber-600 text-white"
                    : "bg-amber-100 text-amber-700 hover:bg-amber-200"
                }`}
                title="Показать/скрыть символы цветов"
              >
                {showSymbols ? (
                  <Eye className="h-3.5 w-3.5" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5" />
                )}
                {showSymbols ? "Символы" : "Символы"}
              </button>
            </div>

            <div
              className="flex justify-center overflow-auto p-4"
              style={{ maxHeight: "calc(100vh - 320px)" }}
            >
              <canvas
                ref={canvasRef}
                style={{
                  imageRendering: "pixelated",
                  width: "100%",
                  maxWidth: "100%",
                  height: "auto",
                  display: "block",
                  aspectRatio: `${previewData.width} / ${previewData.height}`,
                }}
              />
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="gradient-card-craft space-y-3 rounded-2xl p-4 shadow-sm ring-1 ring-amber-200/40">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-700/70">
              <Info className="h-3.5 w-3.5" />
              Информация
            </h3>

            <div className="space-y-2">
              <div className="flex items-center justify-between rounded-lg bg-amber-50 px-3 py-2">
                <span className="flex items-center gap-1.5 text-xs text-amber-700">
                  <Grid3x3 className="h-3.5 w-3.5" />
                  Крестиков
                </span>
                <span className="text-sm font-bold text-amber-900">
                  {totalStitches.toLocaleString()}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-amber-50 px-3 py-2">
                <span className="flex items-center gap-1.5 text-xs text-amber-700">
                  <Palette className="h-3.5 w-3.5" />
                  Цветов
                </span>
                <span className="text-sm font-bold text-amber-900">
                  {numColors}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-amber-50 px-3 py-2">
                <span className="flex items-center gap-1.5 text-xs text-amber-700">
                  <Ruler className="h-3.5 w-3.5" />
                  Размер
                </span>
                <span className="text-sm font-bold text-amber-900">
                  {widthCm.toFixed(1)}×{heightCm.toFixed(1)} см
                </span>
              </div>
              <div className="rounded-lg bg-amber-50 px-3 py-2 text-center text-[10px] text-amber-600/70">
                {previewData.width}×{previewData.height} на канве {cc} ct
              </div>
            </div>
          </div>

          <div className="gradient-card-craft rounded-2xl p-4 shadow-sm ring-1 ring-amber-200/40">
            <h3 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-700/70">
              <Clock className="h-3.5 w-3.5" />
              Время вышивки
            </h3>

            <div className="mb-2">
              <label className="mb-1 block text-xs font-medium text-amber-800">
                Скорость (крестиков/час)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={speed}
                  onChange={(e) => {
                    const v = Number.parseInt(e.target.value, 10);
                    if (!Number.isNaN(v) && v >= 1 && v <= 500) {
                      setSpeed(v);
                    }
                  }}
                  className="w-full rounded-xl border border-amber-200 bg-white/70 px-3 py-2 text-center text-sm font-bold text-amber-900 outline-none ring-amber-400/50 focus:ring-2"
                />
              </div>
            </div>

            <div className="rounded-xl bg-gradient-to-r from-amber-100 to-orange-50 px-4 py-3 text-center ring-1 ring-amber-200/40">
              <div className="text-[10px] font-medium uppercase tracking-wider text-amber-600/70">
                Оценка времени
              </div>
              <div className="mt-0.5 text-lg font-bold text-amber-900">
                {speed > 0 ? formatTime(totalHours) : "—"}
              </div>
              <div className="mt-0.5 text-[10px] text-amber-600/70">
                {totalStitches.toLocaleString()} крестиков
              </div>
            </div>
          </div>

          <div className="gradient-card-craft max-h-48 space-y-1.5 overflow-y-auto rounded-2xl p-4 shadow-sm ring-1 ring-amber-200/40">
            <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-700/70">
              <Palette className="h-3.5 w-3.5" />
              Цвета ({numColors})
            </h3>
            {previewData.colors.map((c, i) => (
              <div
                key={c.dmc.number}
                className="flex items-center gap-2 rounded-lg border border-amber-200/50 bg-white/60 px-2.5 py-1.5"
              >
                <div
                  className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-md text-[9px] font-bold shadow-sm ring-1 ring-black/5"
                  style={{
                    backgroundColor: `rgb(${c.dmc.r},${c.dmc.g},${c.dmc.b})`,
                    color:
                      pixelLuminance(c.dmc.r, c.dmc.g, c.dmc.b) > 140
                        ? "#333"
                        : "#fff",
                  }}
                >
                  {SYMBOLS[i % SYMBOLS.length]}
                </div>
                <span className="min-w-0 flex-shrink-0 text-[11px] font-bold text-amber-900">
                  {c.dmc.number}
                </span>
                <span className="ml-auto text-[10px] text-amber-600/70">
                  {c.count} кр.
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <Button
          variant="outline"
          onClick={() => router.push("/upload?step=colors")}
          className="w-full gap-2 rounded-xl text-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          Назад
        </Button>
        <Button
          onClick={async () => {
            const id = toast.loading("Подготовка PNG...");
            try {
              await exportPNG(previewData);
              toast.success("PNG скачан", { id });
            } catch {
              toast.error("Ошибка при создании PNG", { id });
            }
          }}
          className="w-full gap-2 rounded-xl bg-gradient-to-r from-amber-600 to-orange-500 text-sm shadow-lg shadow-amber-200"
        >
          <Download className="h-4 w-4" />
          Скачать PNG
        </Button>
        <Button
          onClick={handleExportPDF}
          disabled={isExportingPDF}
          aria-busy={isExportingPDF}
          className="w-full gap-2 rounded-xl bg-gradient-to-r from-amber-600 to-orange-500 text-sm shadow-lg shadow-amber-200"
        >
          {isExportingPDF ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Download className="h-4 w-4" />
          )}
          {isExportingPDF ? "Создаём PDF..." : "Скачать PDF"}
        </Button>
      </div>
    </div>
  );
}
