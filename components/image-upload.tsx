"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { toast } from "sonner";
import { saveSource } from "@/lib/pattern-state";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Upload, ImageIcon, X, Check, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { demoImages, type DemoImage } from "@/lib/demo-images";

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

const ACCEPTED_EXTENSIONS = ".jpg,.jpeg,.png,.webp";
const MAX_FILE_SIZE = 20 * 1024 * 1024;

type Tab = "upload" | "demo";

const categoryLabels: Record<DemoImage["category"], string> = {
  mini: "Мини-схемы",
  landscape: "Пейзажи",
  insect: "Насекомые",
  tech: "Технологии",
};

export function ImageUpload() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const selectionRef = useRef(0);
  const [stored, setStored] = useState(false);
  useEffect(
    () => () => {
      selectionRef.current++;
    },
    []
  );
  const [tab, setTab] = useState<Tab>("upload");
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<
    DemoImage["category"] | null
  >(null);
  const [loadingDemoId, setLoadingDemoId] = useState<string | null>(null);

  const filteredDemos = activeCategory
    ? demoImages.filter((img) => img.category === activeCategory)
    : demoImages;

  const categories = Array.from(new Set(demoImages.map((img) => img.category)));

  const storeAndNavigate = useCallback(
    (dataUrl: string, fileName: string) => {
      try {
        saveSource(dataUrl, fileName);
        setStored(true);
      } catch {
        setStored(false);
        setError("Не удалось сохранить изображение. Попробуйте другое.");
        toast.error(
          "Не удалось сохранить изображение. Попробуйте меньшее изображение."
        );
        return;
      }
      router.push("/upload?step=crop");
    },
    [router]
  );

  const handleFile = useCallback(
    (file: File) => {
      const selection = ++selectionRef.current;
      setStored(false);
      setPreview(null);
      setLoadingDemoId(null);
      setError(null);

      if (!ACCEPTED_TYPES.includes(file.type)) {
        setError("Неподдерживаемый формат. Используйте JPEG, PNG или WebP.");
        return;
      }

      if (file.size > MAX_FILE_SIZE) {
        setError("Файл слишком большой. Максимальный размер — 20 МБ.");
        return;
      }

      setSelectedFileName(file.name);

      const reader = new FileReader();
      reader.onload = async (e) => {
        if (selection !== selectionRef.current) return;
        const dataUrl = e.target?.result as string;
        try {
          const image = new window.Image();
          await new Promise<void>((resolve, reject) => {
            image.onload = () => resolve();
            image.onerror = () => reject(new Error("Invalid image"));
            image.src = dataUrl;
          });
        } catch {
          if (selection !== selectionRef.current) return;
          setError("Не удалось открыть изображение. Выберите другой файл.");
          toast.error("Не удалось открыть изображение. Выберите другой файл.");
          return;
        }
        if (selection !== selectionRef.current) return;
        setPreview(dataUrl);
        storeAndNavigate(dataUrl, file.name);
      };
      reader.onerror = () => {
        if (selection !== selectionRef.current) return;
        setError("Не удалось прочитать файл.");
        toast.error("Не удалось прочитать файл.");
      };
      reader.readAsDataURL(file);
    },
    [storeAndNavigate]
  );

  const handleDemoSelect = useCallback(
    async (demo: DemoImage) => {
      const selection = ++selectionRef.current;
      setStored(false);
      setLoadingDemoId(demo.id);
      setError(null);
      let dataUrl: string | undefined;

      try {
        const response = await fetch(demo.url);
        if (!response.ok) {
          throw new Error(`Failed to fetch demo image: ${response.status}`);
        }
        const blob = await response.blob();
        const objectUrl = URL.createObjectURL(blob);
        dataUrl = objectUrl;

        const canvas = document.createElement("canvas");
        const img = new window.Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("Failed to load image"));
          img.src = objectUrl;
        });
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas unavailable");
        ctx.fillStyle = "#fcfbf8";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        const dataUrlStr = canvas.toDataURL("image/jpeg", 0.92);
        if (selection !== selectionRef.current) return;
        setPreview(dataUrlStr);
        setSelectedFileName(demo.title);
        storeAndNavigate(dataUrlStr, demo.title);
      } catch {
        if (selection !== selectionRef.current) return;
        setError("Не удалось загрузить демо-картинку. Попробуйте другую.");
        toast.error("Не удалось загрузить демо-картинку. Попробуйте другую.");
      } finally {
        if (dataUrl) URL.revokeObjectURL(dataUrl);
        if (selection === selectionRef.current) setLoadingDemoId(null);
      }
    },
    [storeAndNavigate]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
  }, []);

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) handleFile(file);
      if (fileInputRef.current) fileInputRef.current.value = "";
    },
    [handleFile]
  );

  const handleReset = useCallback(() => {
    selectionRef.current++;
    setStored(false);
    setLoadingDemoId(null);
    setPreview(null);
    setSelectedFileName(null);
    setError(null);
  }, []);

  return (
    <div className="space-y-8">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="flex gap-1 rounded-xl bg-amber-100/50 p-1">
        <button
          onClick={() => setTab("upload")}
          className={cn(
            "flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-all",
            tab === "upload"
              ? "bg-white text-amber-900 shadow-sm"
              : "text-amber-600 hover:text-amber-800"
          )}
        >
          <Upload className="h-4 w-4" />
          Загрузить
        </button>
        <button
          onClick={() => setTab("demo")}
          className={cn(
            "flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-all",
            tab === "demo"
              ? "bg-white text-amber-900 shadow-sm"
              : "text-amber-600 hover:text-amber-800"
          )}
        >
          <ImageIcon className="h-4 w-4" />
          Демо-картинки
        </button>
      </div>

      {tab === "upload" && !preview && (
        <div
          role="button"
          tabIndex={0}
          aria-label="Выбрать изображение"
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => fileInputRef.current?.click()}
          className={cn(
            "gradient-card-craft card-craft-hover flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-16 text-center ring-1 transition-all",
            dragOver
              ? "border-amber-500 bg-amber-50/50 ring-amber-200"
              : "border-amber-200/60 ring-amber-200/20 hover:border-amber-300 hover:ring-amber-200/40"
          )}
        >
          <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-100 to-orange-50 shadow-sm ring-1 ring-amber-200/30">
            <Upload className="h-7 w-7 text-amber-600" />
          </div>
          <p className="text-base font-medium text-amber-900">
            Нажмите, чтобы выбрать файл
          </p>
          <p className="mt-1.5 text-sm text-amber-700/60">
            или перетащите изображение сюда
          </p>
          <p className="mt-4 text-xs text-amber-500/70">
            JPEG, PNG или WebP — до 20 МБ
          </p>
          <input
            ref={fileInputRef}
            type="file"
            aria-label="Файл изображения"
            accept={ACCEPTED_EXTENSIONS}
            onChange={handleInputChange}
            className="hidden"
          />
        </div>
      )}

      {tab === "demo" && !preview && (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setActiveCategory(null)}
              className={cn(
                "rounded-full px-4 py-1.5 text-xs font-medium transition-all",
                activeCategory === null
                  ? "bg-amber-600 text-white shadow-sm"
                  : "bg-amber-100 text-amber-700 hover:bg-amber-200"
              )}
            >
              Все
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={cn(
                  "rounded-full px-4 py-1.5 text-xs font-medium transition-all",
                  activeCategory === cat
                    ? "bg-amber-600 text-white shadow-sm"
                    : "bg-amber-100 text-amber-700 hover:bg-amber-200"
                )}
              >
                {categoryLabels[cat]}
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredDemos.map((demo) => (
              <Card key={demo.id} className="overflow-hidden">
                <div className="relative aspect-[4/3] bg-amber-50">
                  <Image
                    src={demo.url}
                    alt={demo.title}
                    fill
                    className="object-cover"
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                  />
                  <div className="absolute inset-0 bg-black/0 transition-colors hover:bg-black/10" />
                  <div className="absolute right-2 top-2">
                    <Badge variant="secondary" className="text-[10px]">
                      {categoryLabels[demo.category]}
                    </Badge>
                  </div>
                </div>
                <div className="flex items-center justify-between p-3">
                  <span className="text-sm font-medium text-amber-900">
                    {demo.title}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={loadingDemoId === demo.id}
                    onClick={() => handleDemoSelect(demo)}
                    className="gap-1.5 text-xs"
                  >
                    {loadingDemoId === demo.id ? (
                      <>
                        <span className="h-3 w-3 animate-spin rounded-full border-2 border-amber-600 border-t-transparent" />
                        Загрузка...
                      </>
                    ) : (
                      <>
                        <Check className="h-3 w-3" />
                        Выбрать
                      </>
                    )}
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {preview && (
        <div className="gradient-card-craft rounded-2xl p-6 ring-1 ring-amber-200/40">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-medium text-amber-900">
                Изображение загружено
              </h3>
              {selectedFileName && (
                <p className="mt-0.5 text-xs text-amber-700/60">
                  {selectedFileName}
                </p>
              )}
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleReset}
              className="gap-1.5 text-xs"
            >
              <X className="h-3.5 w-3.5" />
              Другое изображение
            </Button>
          </div>

          <div className="relative mx-auto aspect-[4/3] max-h-[60vh] w-full overflow-hidden rounded-xl bg-amber-50">
            <Image
              src={preview}
              alt="Preview"
              fill
              className="object-contain"
              sizes="(max-width: 768px) 100vw, 800px"
            />
          </div>

          <div className="mt-6 flex justify-center">
            <Button
              size="lg"
              disabled={!stored}
              onClick={() => router.push("/upload?step=crop")}
              className="gap-2 rounded-xl bg-gradient-to-r from-amber-600 to-orange-500 px-8 text-base shadow-lg shadow-amber-200"
            >
              Продолжить
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
