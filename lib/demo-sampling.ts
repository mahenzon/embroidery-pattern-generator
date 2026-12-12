import { DMC_COLORS } from "./dmc-colors";

// SVG rasterizers blend adjacent fills even with canvas smoothing disabled.
// Each stitch gets one of the design's inks, or bare fabric if less than
// half the cell is covered. Uploaded photographs retain their full shading.
export function snapDemoColors(pixels: Uint8ClampedArray, threads: string[]) {
  const palette = DMC_COLORS.filter((c) => threads.includes(c.number));
  if (!palette.length) throw new Error("Missing demo palette");

  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) {
      pixels[i + 3] = 0;
      continue;
    }
    let best = palette[0];
    let distance = Infinity;
    for (const ink of palette) {
      const d =
        (pixels[i] - ink.r) ** 2 +
        (pixels[i + 1] - ink.g) ** 2 +
        (pixels[i + 2] - ink.b) ** 2;
      if (d < distance) {
        best = ink;
        distance = d;
        if (d === 0) break;
      }
    }
    pixels[i] = best.r;
    pixels[i + 1] = best.g;
    pixels[i + 2] = best.b;
    pixels[i + 3] = 255;
  }
}
