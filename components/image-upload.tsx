"use client";

import { toastMessage, useLanguage } from "./language";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { goToStep } from "@/lib/pattern-state";
import { DemoCards } from "./demo-cards";
import {
  CircleAlert,
  Images,
  ImagePlus,
  Loader2,
  LockKeyhole,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { demoImages, type DemoImage } from "@/lib/demo-images";
import {
  ImageSourceError,
  prepareSource,
  releaseSource,
  selectSource,
} from "@/lib/source-image";
import { cn } from "@/lib/utils";

const modeClasses =
  "min-w-0 gap-1.5 px-1 py-2 text-muted-foreground whitespace-normal hover:bg-card/60 aria-pressed:border-input aria-pressed:bg-card aria-pressed:font-semibold aria-pressed:text-primary aria-pressed:shadow-xs sm:gap-2";

const categories = [null, ...new Set(demoImages.map((img) => img.category))];

export function ImageUpload({
  showDemos: demo = false,
}: {
  showDemos?: boolean;
}) {
  const { t, locale } = useLanguage();
  const fileInput = useRef<HTMLInputElement>(null);
  const selection = useRef<AbortController | null>(null);
  const [category, setCategory] = useState<DemoImage["category"] | null>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<keyof typeof t.upload.errors | null>(null);

  useEffect(() => {
    const active = selection;
    return () => active.current?.abort();
  }, []);

  function cancelSelection() {
    selection.current?.abort();
    setDragging(false);
    setBusy(null);
    setError(null);
  }

  function switchTab(demos: boolean) {
    cancelSelection();
    goToStep(demos ? "demo" : "upload", "replace");
  }

  async function choose(item: File | DemoImage) {
    selection.current?.abort();
    const controller = new AbortController();
    selection.current = controller;
    const { signal } = controller;
    const isDemo = "url" in item;
    setError(null);
    setBusy(isDemo ? item.id : "file");
    let src: string | undefined;
    try {
      let blob: Blob;
      if (isDemo) {
        const response = await fetch(item.url, { signal });
        if (!response.ok) throw new ImageSourceError("demo");
        blob = await response.blob();
      } else blob = item;
      if (signal.aborted) return;
      src = await prepareSource(blob, isDemo);
      if (signal.aborted) return;
      try {
        selectSource(
          src,
          isDemo ? item.title[locale] : item.name,
          isDemo ? item.id : null,
          blob
        );
      } catch {
        throw new ImageSourceError("storage");
      }
      src = undefined;
      goToStep("crop");
    } catch (cause) {
      if (signal.aborted) return;
      const code = cause instanceof ImageSourceError ? cause.code : "failed";
      setError(code);
      toast.error(toastMessage((t) => t.upload.errors[code]));
      setBusy(null);
    } finally {
      if (src) releaseSource(src);
      if (selection.current === controller) selection.current = null;
    }
  }

  const pasteImage = useEffectEvent((event: ClipboardEvent) => {
    const target = event.target;
    if (
      demo ||
      event.defaultPrevented ||
      !event.clipboardData ||
      (target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.closest(
            'input, textarea, select, [role="textbox"], [role="dialog"], dialog'
          )))
    )
      return;
    const file = Array.from(event.clipboardData.files).find(
      (item) =>
        item.type.startsWith("image/") ||
        (!item.type && /\.(?:jpe?g|png|webp|heic|heif)$/i.test(item.name))
    );
    if (!file) return;
    event.preventDefault();
    void choose(file);
  });

  useEffect(() => {
    if (demo) return;
    const onPaste = (event: ClipboardEvent) => pasteImage(event);
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [demo]);

  return (
    <div className="flex flex-col gap-4" aria-busy={demo && !!busy}>
      <div className="flex flex-col items-center justify-between gap-3 lg:flex-row lg:gap-6">
        <div className="text-center lg:text-left">
          <h1 className="font-serif text-[1.75rem] leading-tight font-bold tracking-tight text-balance sm:text-4xl">
            {demo ? t.editor.demo : t.editor.upload}
          </h1>
          <p className="mt-1 text-sm leading-relaxed text-balance text-muted-foreground sm:text-base">
            {demo ? t.editor.demoHint : t.editor.uploadHint}
          </p>
        </div>
        <div
          role="group"
          aria-label={t.upload.source}
          className="grid w-full max-w-sm shrink-0 grid-cols-2 gap-1 rounded-xl border bg-muted p-1 lg:max-w-xs"
        >
          <Button
            className={modeClasses}
            variant="ghost"
            aria-pressed={!demo}
            onClick={() => switchTab(false)}
          >
            <Upload className="max-[360px]:hidden" data-icon="inline-start" />
            {t.upload.upload}
          </Button>
          <Button
            className={modeClasses}
            variant="ghost"
            aria-pressed={demo}
            onClick={() => switchTab(true)}
          >
            <Images className="max-[360px]:hidden" data-icon="inline-start" />
            {t.upload.examples}
          </Button>
        </div>
      </div>
      {error && (
        <p
          role="alert"
          id="image-error"
          className="mx-auto flex w-full max-w-2xl items-start gap-2 rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          {t.upload.errors[error]}
        </p>
      )}
      {!demo ? (
        <div className="mx-auto w-full lg:mt-2">
          <input
            ref={fileInput}
            type="file"
            aria-label={t.upload.file}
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
            aria-label={t.upload.choose}
            aria-busy={!!busy}
            aria-describedby={
              error
                ? "image-hint image-formats image-error"
                : "image-hint image-formats"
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
              "pattern-linen stitch-frame flex w-full flex-col items-center rounded-3xl border px-5 py-8 text-center shadow-xs after:inset-2 after:rounded-2xl after:border-input/70 motion-safe:transition-colors sm:py-12 [&>*]:pointer-events-none",
              dragging
                ? "border-primary bg-secondary after:border-primary"
                : "bg-card hover:border-primary hover:bg-secondary/40 hover:after:border-primary"
            )}
          >
            <span
              aria-hidden
              className="mb-5 grid size-16 place-items-center rounded-full border border-primary/20 bg-secondary text-primary"
            >
              <ImagePlus className="size-8" strokeWidth={1.6} />
            </span>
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
              {busy ? t.upload.opening : t.upload.choose}
            </span>
            <span
              id="image-hint"
              className="mt-3 text-sm font-medium text-balance"
            >
              {dragging ? t.upload.drop : t.upload.drag}
            </span>
            <span
              id="image-formats"
              className="mt-5 flex flex-col gap-1 text-sm text-balance text-muted-foreground"
            >
              {t.upload.formats}
              <span className="text-xs text-balance">{t.upload.heic}</span>
            </span>
          </button>
          <span role="status" className="sr-only">
            {busy && t.upload.opening}
          </span>
          <p className="mt-4 text-center text-sm text-balance text-muted-foreground">
            <LockKeyhole
              aria-hidden
              className="mr-1.5 inline-block size-4 align-text-bottom"
            />
            {t.upload.privacy}
          </p>
        </div>
      ) : (
        <>
          <div
            role="group"
            aria-label={t.upload.filters}
            className="flex flex-wrap justify-center gap-1.5 sm:gap-2 lg:justify-start"
          >
            {categories.map((cat) => (
              <Button
                key={cat ?? "all"}
                variant={category === cat ? "default" : "ghost"}
                size="sm"
                className="min-h-10 max-w-full rounded-full px-3 text-xs whitespace-normal aria-[pressed=false]:border-border aria-[pressed=false]:bg-card aria-[pressed=false]:hover:border-primary aria-[pressed=false]:hover:text-primary sm:px-4 sm:text-sm"
                aria-pressed={category === cat}
                onClick={() => {
                  if (category === cat) return;
                  cancelSelection();
                  setCategory(cat);
                }}
              >
                {cat ? t.upload.categories[cat] : t.upload.all}
              </Button>
            ))}
          </div>
          <DemoCards category={category} busy={busy} onSelect={choose} />
        </>
      )}
    </div>
  );
}
