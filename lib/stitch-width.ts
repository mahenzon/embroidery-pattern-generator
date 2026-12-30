import { sizeSettingsSchema } from "./pattern-state";

const { width, height } = sizeSettingsSchema.shape;
export const minWidth = width.minValue!;
export const maxWidth = width.maxValue!;
export const maxHeight = height.maxValue!;

// stitchHeight rounds a half stitch up. The height constraint is therefore
// strict at maxHeight + 0.5. A very tall crop may have no valid width.
export function widthLimit(crop: { width: number; height: number }) {
  const cutoff = ((maxHeight + 0.5) * crop.width) / crop.height;
  return Math.min(maxWidth, Math.ceil(cutoff) - 1);
}

// Keep the coarse stops above 100 and 500, but always expose the final legal
// width. A typed width between stops needs its own keyboard position.
export function widthStops(limit: number, current: number) {
  const stops: number[] = [];
  for (let n = minWidth; n <= limit; n += n < 100 ? 1 : n < 500 ? 10 : 50) {
    stops.push(n);
  }
  if (!stops.length) return stops;
  if (stops.at(-1) !== limit) stops.push(limit);
  if (Number.isInteger(current) && current >= minWidth && current <= limit) {
    const index = stops.findIndex((n) => n >= current);
    if (stops[index] !== current) stops.splice(index, 0, current);
  }
  return stops;
}
