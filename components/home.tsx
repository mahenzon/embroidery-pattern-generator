"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import {
  ArrowDown,
  ArrowRight,
  ChevronDown,
  History,
  ImagePlus,
  LockKeyhole,
  SlidersHorizontal,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { uploadPath } from "@/lib/app-path";
import { cat, hoops, type Design, type Sample } from "@/lib/landing-pattern";
import { resumeStep } from "@/lib/resume-editing";
import {
  ImageSourceError,
  prepareSource,
  releaseSource,
} from "@/lib/source-image";
import { Button } from "./ui/button";
import { Skeleton } from "./ui/skeleton";
import { LanguageLink, toastMessage, useLanguage } from "./language";
import { PatternComparison } from "./pattern-comparison";
import { Gallery } from "./landing/gallery";
import { Playground } from "./landing/playground";
import { SampleDialog } from "./landing/sample-dialog";

const Editor = dynamic(
  () => import("./upload-flow").then((m) => m.UploadFlow),
  {
    loading: () => <Skeleton className="mx-auto h-96 max-w-5xl" />,
  }
);

export function Home() {
  // editSample keeps object URLs alive by navigating within the current
  // document. The same editor handles Back/Forward and normal /upload visits.
  const path = usePathname();
  return path.replace(/\/$/, "") === "/upload" ? <Editor /> : <Landing />;
}

function subscribe(update: () => void) {
  const media = matchMedia("(min-width: 768px)");
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}

function Landing() {
  const { t, locale } = useLanguage();
  const [resume, setResume] = useState<ReturnType<typeof resumeStep>>(null);
  const [photo, setPhoto] = useState<Design>();
  const [design, setDesign] = useState(hoops[2]);
  const [dialog, setDialog] = useState<Sample>();
  const [expanded, setExpanded] = useState<boolean>();
  const desktop = useSyncExternalStore(
    subscribe,
    () => matchMedia("(min-width: 768px)").matches,
    () => false
  );
  const open = expanded ?? desktop;
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const pending = useRef<AbortController | null>(null);
  const fold = useRef<HTMLButtonElement>(null);
  const hero = photo ?? cat;

  useEffect(() => {
    const refresh = () => setResume(resumeStep());
    const frame = requestAnimationFrame(refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pageshow", refresh);
      pending.current?.abort();
    };
  }, []);
  useEffect(() => () => releaseSource(photo?.url ?? null), [photo]);

  function choose(next: Design) {
    setDesign(next);
    setExpanded(true);
    requestAnimationFrame(() => {
      fold.current?.focus({ preventScroll: true });
      fold.current?.scrollIntoView({ block: "start" });
    });
  }

  async function loadPhoto(item: File) {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    try {
      const url = await prepareSource(item);
      if (controller.signal.aborted) return releaseSource(url);
      const next: Design = { id: "custom", url, file: item };
      setPhoto(next);
      setDesign(next);
      setExpanded(true);
    } catch (error) {
      if (controller.signal.aborted) return;
      const code = error instanceof ImageSourceError ? error.code : "failed";
      toast.error(toastMessage((t) => t.upload.errors[code]));
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-5 max-[360px]:px-3 sm:px-8">
      <section
        aria-labelledby="home-title"
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(event.dataTransfer.types.includes("Files"));
        }}
        onDragLeave={(event) => {
          if (
            !(
              event.relatedTarget instanceof Node &&
              event.currentTarget.contains(event.relatedTarget)
            )
          )
            setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          const item = event.dataTransfer.files[0];
          if (item) void loadPhoto(item);
        }}
        className="relative mx-auto grid max-w-xl items-center gap-6 py-7 text-center md:max-w-none md:grid-cols-[1fr_1.24fr] md:gap-x-[4%] md:py-12 md:text-left xl:py-16"
      >
        <div className="min-w-0">
          <h1
            id="home-title"
            className={`font-serif leading-[1.03] font-bold tracking-[-0.045em] ${locale === "ru" ? "text-[clamp(1.875rem,9.3vw,3.5rem)] md:text-[min(4.5vw,3.375rem)]" : "text-[clamp(2rem,10vw,3.75rem)] md:text-[min(5.4vw,4.125rem)]"}`}
          >
            {t.home.title}{" "}
            <em
              className={`mt-1 block font-normal text-primary ${locale === "ru" ? "text-[1.09em]" : "md:text-[0.91em]"}`}
            >
              {t.home.emphasis}
            </em>
          </h1>
          <p className="mx-auto mt-4 max-w-[35ch] text-base leading-relaxed text-pretty text-muted-foreground md:mx-0 lg:mt-6 lg:text-xl">
            {t.home.intro}
          </p>
          <input
            ref={file}
            type="file"
            className="hidden"
            aria-label={t.upload.file}
            accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/jpeg,image/png,image/webp,image/heic,image/heif"
            onChange={(event) => {
              const item = event.target.files?.[0];
              event.target.value = "";
              if (item) void loadPhoto(item);
            }}
          />
          <div className="mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 md:justify-start lg:mt-8 xl:gap-x-5">
            <Button
              size="lg"
              aria-busy={busy}
              className="min-h-12 rounded-xl px-4 text-base font-semibold min-[880px]:px-6 lg:min-h-14 xl:px-8 xl:text-lg"
              onClick={() => file.current?.click()}
            >
              <Upload className="size-5" />
              {busy ? t.upload.opening : t.home.upload}
            </Button>
            {photo ? (
              <Button
                variant="ghost"
                className="px-0 font-semibold text-primary hover:bg-transparent hover:underline"
                onClick={() => choose(photo)}
              >
                {t.home.tweak}
                <ArrowDown />
              </Button>
            ) : (
              <LanguageLink
                href={uploadPath}
                className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary underline-offset-4 hover:underline lg:text-base"
              >
                {t.home.editor}
                <ArrowRight aria-hidden className="size-4" />
              </LanguageLink>
            )}
          </div>
          <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-muted-foreground md:justify-start lg:mt-4 lg:text-sm">
            <LockKeyhole aria-hidden className="size-4 shrink-0" />
            {t.home.privacy}
          </p>
          {resume && (
            <LanguageLink
              href={`${uploadPath}?step=${resume}`}
              className="mt-1 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-primary underline underline-offset-4"
            >
              <History className="size-4" />
              {t.home.resume}
            </LanguageLink>
          )}
        </div>
        <PatternComparison key={hero.url} design={hero} onView={setDialog} />
        {dragging && (
          <div className="pointer-events-none absolute inset-3 grid place-content-center justify-items-center gap-3 rounded-2xl border-2 border-dashed border-primary bg-background/95 font-semibold text-primary">
            <ImagePlus className="size-8" />
            {t.upload.drop}
          </div>
        )}
      </section>
      <Gallery onChoose={choose} />
      <section aria-labelledby="playground-title">
        <h2 id="playground-title">
          <button
            type="button"
            ref={fold}
            className="flex w-full items-center gap-3 py-7 text-left font-serif text-[clamp(1.375rem,4vw,2.625rem)] leading-tight font-bold tracking-tight sm:gap-4 sm:py-10"
            aria-expanded={open}
            aria-controls="playground"
            onClick={() => setExpanded(!open)}
          >
            <SlidersHorizontal
              aria-hidden
              className="size-[0.8em] text-primary"
            />
            {t.home.adjust}
            <span className="ml-auto grid size-9 shrink-0 place-items-center rounded-full bg-muted sm:size-11">
              <ChevronDown
                aria-hidden
                className={open ? "size-5 rotate-180" : "size-5"}
              />
            </span>
          </button>
        </h2>
        <div id="playground" hidden={!open}>
          {(open || expanded !== undefined) && (
            <Playground
              key={design.url}
              design={design}
              photo={photo}
              onChoose={setDesign}
              onView={setDialog}
            />
          )}
        </div>
      </section>
      {dialog && (
        <SampleDialog
          sample={dialog}
          onClose={() => setDialog(undefined)}
          onAdjust={() => {
            setDialog(undefined);
            choose(dialog.design);
          }}
        />
      )}
    </div>
  );
}
