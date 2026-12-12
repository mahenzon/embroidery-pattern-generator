"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ArrowRight, Images, Loader2, LockKeyhole, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { demoImages, demoSize, type DemoImage } from "@/lib/demo-images";
import { prepareSource, releaseSource, selectSource } from "@/lib/source-image";
import { cn } from "@/lib/utils";

const categoryLabels: Record<DemoImage["category"], string> = {
  mini: "Мини-схемы",
  landscape: "Природа",
  insect: "Насекомые",
  tech: "Город и техника",
};

function demoDetails(demo: DemoImage) {
  const { width, height } = demoSize(demo);
  const count = demo.threads.length;
  return `${width} × ${height} · ${count} ${count < 5 ? "цвета" : "цветов"}`;
}

export function ImageUpload({ showDemos = false }: { showDemos?: boolean }) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const selection = useRef(0);
  const [demo, setDemo] = useState(showDemos);
  const [category, setCategory] = useState<DemoImage["category"] | null>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const generation = selection;
    return () => {
      generation.current++;
    };
  }, []);

  function switchTab(demos: boolean) {
    selection.current++;
    setBusy(null);
    setError(null);
    setDemo(demos);
  }

  async function choose(item: File | DemoImage) {
    const id = ++selection.current;
    const isDemo = "url" in item;
    setError(null);
    setBusy(isDemo ? item.id : "file");
    let src: string | undefined;
    try {
      let blob: Blob;
      if (isDemo) {
        const response = await fetch(item.url);
        if (!response.ok)
          throw new Error("Не удалось загрузить пример. Повторите попытку.");
        blob = await response.blob();
      } else blob = item;
      if (selection.current !== id) return;
      src = await prepareSource(blob, isDemo);
      if (selection.current !== id) return;
      try {
        selectSource(
          src,
          isDemo ? item.title : item.name,
          isDemo ? item.id : null
        );
      } catch {
        throw new Error(
          "Не удалось сохранить данные вкладки. Разрешите браузеру использовать хранилище сайта."
        );
      }
      src = undefined;
      router.push("/upload?step=crop");
    } catch (cause) {
      if (selection.current !== id) return;
      const message =
        cause instanceof Error && !(cause instanceof TypeError)
          ? cause.message
          : "Не удалось открыть изображение. Попробуйте ещё раз.";
      setError(message);
      toast.error(message);
      setBusy(null);
    } finally {
      if (src) releaseSource(src);
    }
  }

  return (
    <div className="flex flex-col gap-5" aria-busy={!!busy}>
      <div className="mx-auto flex w-full max-w-md gap-1 rounded-xl bg-muted p-1">
        <Button
          className="flex-1 px-2"
          variant={!demo ? "outline" : "ghost"}
          aria-pressed={!demo}
          onClick={() => switchTab(false)}
        >
          <Upload data-icon="inline-start" />
          Загрузить
        </Button>
        <Button
          className="flex-1 px-2"
          variant={demo ? "outline" : "ghost"}
          aria-pressed={demo}
          onClick={() => switchTab(true)}
        >
          <Images data-icon="inline-start" />
          Демо-картинки
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-center text-sm text-destructive">
          {error}
        </p>
      )}
      {!demo ? (
        <div className="mx-auto w-full max-w-2xl">
          <input
            ref={fileInput}
            type="file"
            aria-label="Файл изображения"
            className="hidden"
            accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/jpeg,image/png,image/webp,image/heic,image/heif"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void choose(file);
              event.target.value = "";
            }}
          />
          <button
            type="button"
            aria-label="Выбрать изображение"
            onClick={() => fileInput.current?.click()}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              const file = event.dataTransfer.files[0];
              if (file) void choose(file);
            }}
            className={cn(
              "flex w-full cursor-pointer flex-col items-center rounded-2xl border-2 border-dashed px-4 py-14 transition-colors sm:py-20",
              dragging
                ? "border-primary bg-secondary"
                : "border-primary/40 bg-card hover:border-primary hover:bg-secondary/40"
            )}
          >
            <span className="mb-5 grid size-14 place-items-center rounded-full bg-secondary text-primary">
              {busy ? (
                <Loader2 className="size-6 animate-spin" />
              ) : (
                <Upload className="size-6" />
              )}
            </span>
            <span className="text-lg font-semibold">
              {busy ? "Открываем изображение…" : "Выбрать файл"}
            </span>
            <span className="mt-1 text-sm text-muted-foreground">
              или перетащите его сюда
            </span>
            <span className="mt-5 text-sm text-muted-foreground">
              JPEG, PNG, WebP до 20 МБ
            </span>
            <span className="text-xs text-muted-foreground">
              HEIC, если формат поддерживает браузер
            </span>
          </button>
          <p className="mt-4 flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <LockKeyhole className="size-4 shrink-0" />
            Фото обрабатывается только в этой вкладке.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap justify-center gap-2">
            {[null, ...new Set(demoImages.map((img) => img.category))].map(
              (cat) => (
                <Button
                  key={cat ?? "all"}
                  variant={category === cat ? "default" : "outline"}
                  size="sm"
                  aria-pressed={category === cat}
                  onClick={() => setCategory(cat)}
                >
                  {cat ? categoryLabels[cat] : "Все"}
                </Button>
              )
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-5">
            {demoImages
              .filter((img) => !category || category === img.category)
              .map((img) => (
                <button
                  key={img.id}
                  aria-label={`Выбрать: ${img.title}`}
                  aria-describedby={`details-${img.id}`}
                  disabled={busy === img.id}
                  onClick={() => choose(img)}
                  className="flex cursor-pointer flex-col overflow-hidden rounded-xl border bg-card text-left shadow-sm hover:border-primary focus-visible:ring-2"
                >
                  <span className="relative block aspect-[4/3] w-full bg-muted">
                    <Image
                      src={img.url}
                      loading="eager"
                      alt=""
                      fill
                      unoptimized
                      className="object-contain"
                    />
                  </span>
                  <span className="flex w-full items-center justify-between gap-1 px-3 pt-3 text-sm font-medium">
                    {img.title}
                    {busy === img.id ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <ArrowRight className="size-4 shrink-0 text-primary" />
                    )}
                  </span>
                  <span
                    id={`details-${img.id}`}
                    className="mt-auto px-3 pt-1 pb-3 text-xs text-muted-foreground tabular-nums"
                  >
                    {demoDetails(img)}
                  </span>
                </button>
              ))}
          </div>
        </>
      )}
    </div>
  );
}
