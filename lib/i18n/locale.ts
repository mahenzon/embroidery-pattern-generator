export type Locale = "en" | "ru";

export function browserLocale(languages: readonly string[]): Locale {
  return languages.some((language) => /^ru(?:-|$)/i.test(language))
    ? "ru"
    : "en";
}

export function languageOverride(search: string): Locale | null {
  const language = new URLSearchParams(search).get("lang");
  return language === "en" || language === "ru" ? language : null;
}

export function formatSize(
  width: number,
  height: number,
  count: number,
  locale: Locale
) {
  const cm = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return `${cm.format((width * 2.54) / count)} × ${cm.format((height * 2.54) / count)} ${locale === "ru" ? "см" : "cm"}`;
}

const russianPlurals = new Intl.PluralRules("ru");

function russianUnit(count: number, one: string, few: string, many: string) {
  const rule = russianPlurals.select(count);
  return rule === "one" ? one : rule === "few" ? few : many;
}

export function russianCount(
  count: number,
  one: string,
  few: string,
  many: string
) {
  return `${count.toLocaleString("ru")} ${russianUnit(count, one, few, many)}`;
}

export function gridUnit(
  width: number,
  height: number,
  unit: "cells" | "stitches",
  locale: Locale
) {
  if (locale === "en") {
    const singular = unit === "cells" ? "cell" : "stitch";
    return width * height === 1 ? singular : unit;
  }
  return unit === "cells"
    ? russianUnit(height, "клетка", "клетки", "клеток")
    : russianUnit(height, "крестик", "крестика", "крестиков");
}

export function formatGrid(
  width: number,
  height: number,
  unit: "cells" | "stitches",
  locale: Locale
) {
  return `${width} × ${height} ${gridUnit(width, height, unit, locale)}`;
}
