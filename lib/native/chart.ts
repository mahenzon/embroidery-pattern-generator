import type { PatternGrid } from "../color-processor";
import { fabricOption, type RGB } from "../fabric";
import type { Locale } from "../i18n/locale";
import { symbolInk } from "../pattern-rendering";

export type ChartSource = PatternGrid & {
  canvasCount: number;
  canvasColor: RGB;
  title: string;
};

// SAGA readers can truncate symbol codes to one byte. Use distinct printable
// glyphs available in both the embedded Noto Sans and Paradise's Arial.
const glyphs = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789+*=#%@&?!/<>$(){}~";
const attribution = {
  en: "DMC colors adapted from craft-color-codes by MakeBead",
  ru: "Цвета DMC адаптированы по данным craft-color-codes от MakeBead",
};

function rgb({ r, g, b }: RGB) {
  return (r << 16) | (g << 8) | b;
}

export function prepareChart(source: ChartSource, locale: Locale = "en") {
  const { width, height, canvasCount, canvasColor, pixelIndices, colors } =
    source;
  if (pixelIndices.length !== width * height)
    throw new Error("Invalid grid size");

  // A fully stitched pattern can start with a real thread at index zero.
  // Never identify bare fabric by its index or by matching an RGB color.
  const counts = new Uint32Array(colors.length);
  for (const index of pixelIndices) {
    if (index >= colors.length) throw new Error("Missing palette entry");
    counts[index]++;
  }
  const indices = new Int16Array(colors.length).fill(-1);
  let nextId = 0;
  let count = 0;
  const threads = colors.flatMap(({ dmc }, index) => {
    if (dmc.number === "canvas" || !counts[index]) return [];
    const id = nextId++;
    indices[index] = id;
    count += counts[index];
    return [
      {
        code: dmc.number,
        name: dmc.name,
        rgb: rgb(dmc),
        ink: symbolInk(dmc) === "#fff" ? 0xffffff : 0,
        symbol: glyphs.charCodeAt(id),
        count: counts[index],
      },
    ];
  });
  if (!count) throw new Error("Empty chart");
  if (threads.length > glyphs.length) throw new Error("Too many threads");

  const title = source.title
    .replace(/\.(png|jpe?g|heic|heif|webp|svg)$/i, "")
    .replace(/[^\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, " ")
    .trim();
  const fabric = rgb(canvasColor);
  return {
    width,
    height,
    canvasCount,
    fabric,
    fabricName:
      fabricOption(canvasColor)?.label[locale] ??
      "#" + fabric.toString(16).padStart(6, "0"),
    attribution: `${attribution[locale]} (https://makebead.com/), CC BY 4.0 https://creativecommons.org/licenses/by/4.0/`,
    title: Array.from(title).slice(0, 120).join("") || "PatternCraft",
    threads,
    count,
    *stitches() {
      for (let i = 0; i < pixelIndices.length; i++) {
        const id = indices[pixelIndices[i]];
        if (id !== -1) yield { x: i % width, y: Math.floor(i / width), id };
      }
    },
  };
}

export type Chart = ReturnType<typeof prepareChart>;
