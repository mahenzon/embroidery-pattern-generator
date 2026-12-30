export interface LabColor {
  l: number;
  a: number;
  b: number;
}

// sRGB bytes, D65 reference white. Linearize the 256 possible channel values once.
const linear = Float64Array.from({ length: 256 }, (_, byte) => {
  const x = byte / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
});

function labCurve(t: number) {
  return t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116;
}

export function rgbToLab(r: number, g: number, b: number): LabColor {
  const red = linear[r],
    green = linear[g],
    blue = linear[b];
  const x = labCurve(
    (0.4124564 * red + 0.3575761 * green + 0.1804375 * blue) / 0.95047
  );
  const y = labCurve(0.2126729 * red + 0.7151522 * green + 0.072175 * blue);
  const z = labCurve(
    (0.0193339 * red + 0.119192 * green + 0.9503041 * blue) / 1.08883
  );
  return { l: 116 * y - 16, a: 500 * (x - y), b: 200 * (y - z) };
}

const DEG = Math.PI / 180;
const TAU = 2 * Math.PI;

function chromaFactor(c: number) {
  const c2 = c * c;
  const c7 = c2 * c2 * c2 * c;
  return Math.sqrt(c7 / (c7 + 25 ** 7));
}

function hue(a: number, b: number) {
  const angle = Math.atan2(b, a);
  return angle < 0 ? angle + TAU : angle;
}

// CIEDE2000 with standard viewing conditions (kL = kC = kH = 1).
// Work in radians and keep the squared result for nearest-neighbor and
// weighted palette error. See Sharma, Wu & Dalal, doi:10.1002/col.20070.
// A nearest-neighbor search may pass its current best squared distance.
// Return Infinity for proven losers, but always evaluate ties.
export function deltaE2000Sq(
  x: LabColor,
  y: LabColor,
  best = Infinity
): number {
  const c1 = Math.sqrt(x.a * x.a + x.b * x.b);
  const c2 = Math.sqrt(y.a * y.a + y.b * y.b);
  const scale = 1 + 0.5 * (1 - chromaFactor((c1 + c2) / 2));
  const ax = scale * x.a,
    ay = scale * y.a;
  const cx = Math.sqrt(ax * ax + x.b * x.b);
  const cy = Math.sqrt(ay * ay + y.b * y.b);
  const meanC = (cx + cy) / 2;
  const l2 = ((x.l + y.l) / 2 - 50) ** 2;
  const dl = (y.l - x.l) / (1 + (0.015 * l2) / Math.sqrt(20 + l2));
  const dc = (cy - cx) / (1 + 0.045 * meanC);
  // |rt| <= 2 sin(60°) = √3. Completing the square in dH gives a
  // lower bound of dc²(1 - rt²/4) >= dc²/4 before any trigonometry.
  if (dl * dl + 0.25 * dc * dc > best) return Infinity;
  const hx = hue(ax, x.b),
    hy = hue(ay, y.b);
  let dh = hy - hx;
  let meanHue = (hx + hy) / 2;
  if (cx === 0 || cy === 0) {
    dh = 0;
    meanHue = hx + hy;
  } else if (Math.abs(dh) > Math.PI + 1e-14) {
    // At exactly 180 degrees take the ordinary mean, allowing for rounding.
    dh += dh > 0 ? -TAU : TAU;
    meanHue += meanHue < Math.PI ? Math.PI : -Math.PI;
  }
  const t =
    1 -
    0.17 * Math.cos(meanHue - 30 * DEG) +
    0.24 * Math.cos(2 * meanHue) +
    0.32 * Math.cos(3 * meanHue + 6 * DEG) -
    0.2 * Math.cos(4 * meanHue - 63 * DEG);
  const dH =
    (2 * Math.sqrt(cx * cy) * Math.sin(dh / 2)) / (1 + 0.015 * meanC * t);
  const rotation = 60 * DEG * Math.exp(-(((meanHue / DEG - 275) / 25) ** 2));
  const rt = -2 * chromaFactor(meanC) * Math.sin(rotation);
  return dl * dl + dc * dc + dH * dH + rt * dc * dH;
}
