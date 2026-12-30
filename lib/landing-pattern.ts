import { homePath, uploadPath } from "./app-path";
import type { ProcessResult } from "./color-processor";
import { getDemoImageById, type DemoImage } from "./demo-images";
import { CANVAS_COLORS } from "./fabric";
import {
  paletteSettingsSchema,
  sizeSettingsSchema,
  stitchHeight,
  type InitialPattern,
} from "./pattern-state";
import {
  cropSchema,
  DEMO_MIN_STITCHES,
  ImageSourceError,
  prepareSampler,
  prepareSource,
  releaseSource,
  selectSource,
} from "./source-image";

export interface Design {
  id: "cat" | "sunset" | "tulips" | "mountains" | "butterfly" | "custom";
  url: string;
  demo?: DemoImage;
  file?: File;
}

function hoop(id: Design["id"], demoId: string): Design {
  const demo = getDemoImageById(demoId)!;
  return { id, url: demo.url, demo };
}

export const hoops = [
  hoop("tulips", "botanical-pattern"),
  hoop("mountains", "mountain-lake"),
  hoop("butterfly", "butterfly"),
];
export const cat: Design = {
  id: "cat",
  url: homePath + "assets/landing/ginger-cat.webp",
};
export const designs: Design[] = [
  cat,
  { id: "sunset", url: homePath + "assets/landing/sunset.svg" },
  ...hoops,
];

export function optionsFor(design: Design) {
  const count = design.demo?.threads.length;
  return {
    width: count ? 72 : 80,
    limit: count ?? (design.id === "sunset" ? 12 : 20),
    choices: count
      ? Array.from({ length: count - 1 }, (_, i) => i + 2)
      : design.id === "sunset"
        ? [4, 8, 12, 16]
        : [4, 8, 12, 20],
  };
}

export function previewSettings(
  design: Design,
  image: { width: number; height: number },
  width: number,
  limit: number
): InitialPattern {
  const crop = cropSchema.parse({ ...image, x: 0, y: 0, preset: "original" });
  return {
    crop,
    size: sizeSettingsSchema.parse({
      width,
      height: stitchHeight(width, crop),
      canvasColor: CANVAS_COLORS[0],
      canvasCount: 14,
      embroiderCanvas: !design.demo,
    }),
    palette: paletteSettingsSchema.parse({
      numColors: limit,
      detailThreshold: design.demo ? DEMO_MIN_STITCHES : 1,
      colorFrequencies: {},
    }),
  };
}

export interface Sample {
  design: Design;
  settings: InitialPattern;
  pattern: ProcessResult;
}

async function prepareDesign(design: Design) {
  const image = new Image();
  image.src = design.url;
  const [, { processImage }] = await Promise.all([
    image.decode(),
    import("./color-processor"),
  ]);
  const dimensions = { width: image.naturalWidth, height: image.naturalHeight };
  const render = await prepareSampler(image, design.demo);
  // Share the sampler and the most recent small grid between the comparison,
  // hoops and controls. Do not retain a grid for every slider position.
  let last: Sample | undefined;
  return (width: number, limit: number) => {
    if (
      last &&
      last.pattern.width === width &&
      last.settings.palette.numColors === limit
    )
      return last;
    const settings = previewSettings(design, dimensions, width, limit);
    const { size, palette } = settings;
    const pattern = processImage(render(width, size.height), limit, {
      minIslandSize: palette.detailThreshold,
      ignoreCanvas: !size.embroiderCanvas,
    });
    last = { design, settings, pattern };
    return last;
  };
}

const samplers = new WeakMap<Design, ReturnType<typeof prepareDesign>>();

export function samplerFor(design: Design) {
  let load = samplers.get(design);
  if (!load) {
    load = prepareDesign(design).catch((error) => {
      samplers.delete(design);
      throw error;
    });
    samplers.set(design, load);
  }
  return load;
}

// Opening the editor is the only action that replaces a previous session.
// Use the original file, not a crop or a screenshot of the preview.
export async function editSample(
  sample: Sample,
  title: string,
  signal: AbortSignal
) {
  const { design, settings } = sample;
  let blob: Blob;
  if (design.file) blob = design.file;
  else {
    const response = await fetch(design.url, { signal });
    if (!response.ok) throw new ImageSourceError("demo");
    blob = await response.blob();
  }
  const src = await prepareSource(blob, !design.file);
  if (signal.aborted) return releaseSource(src);
  try {
    selectSource(
      src,
      design.file?.name ?? title,
      design.demo?.id ?? (design.file ? null : design.id),
      blob,
      settings
    );
  } catch {
    releaseSource(src);
    throw new ImageSourceError("storage");
  }
  // Stay in this document so a large File's object URL remains valid.
  // Refreshes and direct links still load the normal /upload route.
  const url = new URL(location.href);
  url.pathname = uploadPath;
  url.searchParams.set("step", "preview");
  url.hash = "";
  window.history.pushState(null, "", url);
}
