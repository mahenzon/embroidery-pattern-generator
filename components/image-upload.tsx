"use client";

import { useEffect, useRef, useState } from "react";
import { goToStep } from "@/lib/pattern-state";
import Image from "next/image";
import {
  ArrowRight,
  CircleAlert,
  Images,
  Loader2,
  LockKeyhole,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { demoImages, demoSize, type DemoImage } from "@/lib/demo-images";
import { prepareSource, releaseSource, selectSource } from "@/lib/source-image";
import { cn } from "@/lib/utils";

const modeClasses =
  "min-w-0 gap-1.5 px-1 py-2 text-muted-foreground whitespace-normal hover:bg-card/60 aria-pressed:border-input aria-pressed:bg-card aria-pressed:font-semibold aria-pressed:text-primary aria-pressed:shadow-xs sm:gap-2";

const categoryLabels: Record<DemoImage["category"], string> = {
  mini: "Мини-схемы",
  landscape: "Природа",
  insect: "Насекомые",
  tech: "Город и техника",
};

const categories = [null, ...new Set(demoImages.map((img) => img.category))];

function DemoDetails({ demo }: { demo: DemoImage }) {
  const { width, height } = demoSize(demo);
  const count = demo.threads.length;
  return (
    <span
      id={`details-${demo.id}`}
      className="mt-auto flex flex-wrap items-baseline justify-between gap-x-1 gap-y-1 px-2.5 pt-1.5 pb-3 text-xs tabular-nums sm:px-3.5 sm:pb-3.5"
    >
      <span className="text-muted-foreground">
        {width} × {height}
        <span className="sr-only"> крестиков</span>
      </span>
      <span className="font-semibold text-primary">
        {count} {count < 5 ? "цвета" : "цветов"}
        <span className="sr-only"> DMC</span>
      </span>
    </span>
  );
}

export function ImageUpload({
  showDemos: demo = false,
}: {
  showDemos?: boolean;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const selection = useRef(0);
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

  function cancelSelection() {
    selection.current++;
    setDragging(false);
    setBusy(null);
    setError(null);
  }

  function switchTab(demos: boolean) {
    cancelSelection();
    goToStep(demos ? "demo" : "upload", "replace");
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
          isDemo ? item.id : null,
          blob
        );
      } catch {
        throw new Error(
          "Не удалось сохранить данные вкладки. Разрешите браузеру использовать хранилище сайта."
        );
      }
      src = undefined;
      goToStep("crop");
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
    <div className="flex flex-col gap-5" aria-busy={demo && !!busy}>
      <div
        role="group"
        aria-label="Источник изображения"
        className="mx-auto grid w-full max-w-md grid-cols-2 gap-1 rounded-xl border bg-muted p-1"
      >
        <Button
          className={modeClasses}
          variant="ghost"
          aria-pressed={!demo}
          onClick={() => switchTab(false)}
        >
          <Upload className="max-[360px]:hidden" data-icon="inline-start" />
          Загрузить
        </Button>
        <Button
          className={modeClasses}
          variant="ghost"
          aria-pressed={demo}
          onClick={() => switchTab(true)}
        >
          <Images className="max-[360px]:hidden" data-icon="inline-start" />
          Демо-картинки
        </Button>
      </div>
      {error && (
        <p
          role="alert"
          id="image-error"
          className="mx-auto flex w-full max-w-2xl items-start gap-2 rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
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
            aria-busy={!!busy}
            aria-describedby={
              error ? "image-formats image-error" : "image-formats"
            }
            onClick={() => fileInput.current?.click()}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(event.dataTransfer.types.includes("Files"));
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              const file = event.dataTransfer.files[0];
              if (file) void choose(file);
            }}
            className={cn(
              "pattern-linen stitch-frame flex w-full flex-col items-center rounded-2xl border px-5 py-10 text-center shadow-xs after:inset-2 after:rounded-lg after:border-input motion-safe:transition-colors sm:py-14 [&>*]:pointer-events-none",
              dragging
                ? "border-primary bg-secondary after:border-primary"
                : "bg-card hover:border-primary hover:bg-secondary/40 hover:after:border-primary"
            )}
          >
            <span
              className={cn(
                buttonVariants({ size: "lg" }),
                "max-w-full px-3 py-2 font-semibold whitespace-normal"
              )}
            >
              {busy ? (
                <Loader2 aria-hidden className="motion-safe:animate-spin" />
              ) : (
                <Upload aria-hidden />
              )}
              {busy ? "Открываем изображение…" : "Выбрать изображение"}
            </span>
            <span className="mt-3 text-sm font-medium">
              {dragging ? "Отпустите файл здесь" : "или перетащите его сюда"}
            </span>
            <span
              id="image-formats"
              className="mt-5 flex flex-col gap-1 text-sm text-balance text-muted-foreground"
            >
              JPEG, PNG, WebP до 20 МБ
              <span className="text-xs text-balance">
                HEIC, если формат поддерживает браузер
              </span>
            </span>
          </button>
          <span role="status" className="sr-only">
            {busy && "Открываем изображение…"}
          </span>
          <p className="mt-4 flex items-center justify-center gap-2 text-center text-sm text-balance text-muted-foreground">
            <LockKeyhole aria-hidden className="size-4 shrink-0" />
            Фото обрабатывается только в этой вкладке.
          </p>
        </div>
      ) : (
        <>
          <div
            role="group"
            aria-label="Категории примеров"
            className="flex flex-wrap justify-center gap-1.5 sm:gap-2"
          >
            {categories.map((cat) => (
              <Button
                key={cat ?? "all"}
                variant={category === cat ? "default" : "ghost"}
                size="sm"
                className="max-w-full rounded-full px-3 text-xs whitespace-normal aria-[pressed=false]:border-border aria-[pressed=false]:bg-card aria-[pressed=false]:hover:border-primary aria-[pressed=false]:hover:text-primary sm:px-4 sm:text-sm"
                aria-pressed={category === cat}
                onClick={() => {
                  if (category === cat) return;
                  cancelSelection();
                  setCategory(cat);
                }}
              >
                {cat ? categoryLabels[cat] : "Все"}
              </Button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
            {demoImages
              .filter((img) => !category || category === img.category)
              .map((img) => (
                <button
                  key={img.id}
                  type="button"
                  aria-label={`Выбрать: ${img.title}`}
                  aria-describedby={`details-${img.id}`}
                  aria-busy={busy === img.id}
                  aria-disabled={busy === img.id}
                  onClick={() => {
                    if (busy !== img.id) void choose(img);
                  }}
                  className="group flex min-w-0 flex-col rounded-2xl border bg-card text-left shadow-xs hover:border-primary hover:shadow-md focus-visible:border-primary aria-disabled:cursor-progress aria-disabled:border-primary motion-safe:transition-[border-color,box-shadow]"
                >
                  <span className="pattern-linen relative block aspect-[4/3] w-full rounded-t-2xl border-b border-dashed border-input/60 bg-muted/45">
                    <Image
                      src={img.url}
                      loading="eager"
                      alt=""
                      fill
                      unoptimized
                      className="object-contain p-2 sm:p-2.5"
                    />
                    {busy === img.id && (
                      <span className="absolute inset-0 grid place-items-center rounded-t-2xl bg-card/80 text-primary">
                        <Loader2
                          aria-hidden
                          className="size-6 motion-safe:animate-spin"
                        />
                      </span>
                    )}
                  </span>
                  <span className="flex items-start justify-between gap-1 px-2.5 pt-2.5 text-sm font-semibold [overflow-wrap:anywhere] group-hover:text-primary group-focus-visible:text-primary sm:px-3.5 sm:pt-3 sm:text-base">
                    {img.title}
                    <ArrowRight
                      aria-hidden
                      className="mt-0.5 hidden size-4 shrink-0 text-primary sm:block"
                    />
                  </span>
                  <DemoDetails demo={img} />
                </button>
              ))}
          </div>
        </>
      )}
    </div>
  );
}
