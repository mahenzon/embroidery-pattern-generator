import type { Locale } from "./i18n/locale";
import type { DmcColor } from "./dmc-colors";

export type RGB = Pick<DmcColor, "r" | "g" | "b">;

export const CANVAS_COLORS: (RGB & { label: Record<Locale, string> })[] = [
  { label: { en: "White", ru: "Белый" }, r: 252, g: 251, b: 248 },
  { label: { en: "Cream", ru: "Кремовый" }, r: 248, g: 243, b: 227 },
  { label: { en: "Light gray", ru: "Светло-серый" }, r: 225, g: 225, b: 225 },
  { label: { en: "Natural", ru: "Натуральный" }, r: 240, g: 234, b: 218 },
];

export function fabricOption(color: RGB) {
  return CANVAS_COLORS.find(
    (c) => c.r === color.r && c.g === color.g && c.b === color.b
  );
}
