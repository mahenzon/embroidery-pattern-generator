type Raster = Pick<ImageData, "data" | "width" | "height">;
type Ink = { r: number; g: number; b: number };
// Label 0 is fabric. Reserve one byte value for unresolved raster edges.
const EDGE = 255;

function rgb(data: Uint8ClampedArray, offset: number) {
  return (data[offset] << 16) | (data[offset + 1] << 8) | data[offset + 2];
}

// Learn solid fills, not the hundreds of intermediate shades on their edges.
// Count only visible pixels so a transparent border cannot turn a photo into
// a flat illustration. Translucent artwork needs the continuous-tone path.
function detectFills({ data, width, height }: Raster) {
  const fills = new Set<number>();
  const exact = new Set<number>();
  const stride = width * 4;
  let visible = 0;
  let solid = 0;
  let translucent = false;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * stride + x * 4;
      if (!data[p + 3]) continue;
      visible++;
      if (data[p + 3] !== 255) {
        translucent = true;
        continue;
      }
      const color = rgb(data, p);
      if (!translucent && exact.size <= 16) exact.add(color);
      if (width < 2 || height < 2) continue;
      const right = x + 1 < width ? p + 4 : p - 4;
      const dy = y + 1 < height ? stride : -stride;
      if (
        data[right + 3] !== 255 ||
        data[p + dy + 3] !== 255 ||
        data[right + dy + 3] !== 255 ||
        color !== rgb(data, right) ||
        color !== rgb(data, p + dy) ||
        color !== rgb(data, right + dy)
      )
        continue;
      solid++;
      fills.add(color);
      if (fills.size > 64) return;
    }
  }
  // Small indexed drawings can consist entirely of one-pixel lines.
  // Only trust such a palette when it has hard edges and few colors.
  const flat = solid >= visible * 0.8;
  const indexed = !translucent && exact.size <= 16;
  if (!flat && !indexed) return;
  return {
    inks: Array.from(indexed ? exact : fills, (c) => ({
      r: c >> 16,
      g: (c >> 8) & 255,
      b: c & 255,
    })),
    // Thin marks in an otherwise flat drawing may also be blended edges.
    // Use the large fills as references before letting sharp marks vote.
    references: flat && indexed && exact.size > fills.size ? fills : undefined,
  };
}

// A mix of two inks can resemble a completely different fill elsewhere.
// Only consult the immediate neighborhood for these ambiguous pixels.
function edgeInk(
  source: Raster,
  labels: Uint8Array,
  inks: Ink[],
  index: number,
  knownPalette: boolean
) {
  const { data, width, height } = source;
  const x = index % width,
    y = Math.floor(index / width);
  const p = index * 4;
  let best = 0,
    distance = Infinity,
    distinct = false;
  for (let j = Math.max(0, y - 2); j <= Math.min(height - 1, y + 2); j++) {
    for (let i = Math.max(0, x - 2); i <= Math.min(width - 1, x + 2); i++) {
      const label = labels[j * width + i];
      if (!label || label === EDGE) continue;
      if (best && label !== best) distinct = true;
      const ink = inks[label - 1];
      const d =
        (data[p] - ink.r) ** 2 +
        (data[p + 1] - ink.g) ** 2 +
        (data[p + 2] - ink.b) ** 2;
      if (d < distance || (d === distance && label < best)) {
        best = label;
        distance = d;
      }
    }
  }
  // A sharp accent surrounded by one fill in an upload may be a genuine
  // one-pixel feature. Preserve just that pixel without smoothing the image.
  if (!knownPalette && best && !distinct && data[p + 3] === 255) return EDGE;
  return best;
}

export function prepareArtwork(source: Raster, palette?: readonly Ink[]) {
  const detected = palette ? undefined : detectFills(source);
  const fills = palette ?? detected?.inks;
  if (!fills?.length || fills.length >= EDGE) return;
  // A tie must not depend on scan order or the order of the DMC catalog.
  const inks = [...fills].sort((a, b) => a.r - b.r || a.g - b.g || a.b - b.b);
  const { width: sw, height: sh, data } = source;
  const ids = new Map(
    inks.map(({ r, g, b }, i) => [(r << 16) | (g << 8) | b, i + 1])
  );
  const labels = new Uint8Array(sw * sh);
  for (let i = 0; i < labels.length; i++) {
    const p = i * 4;
    if (!data[p + 3]) continue;
    const color = rgb(data, p);
    labels[i] =
      detected?.references && !detected.references.has(color)
        ? EDGE
        : (ids.get(color) ?? EDGE);
  }
  // Resolve edges separately so their estimated colors never outvote
  // solid pixels. Texture far from any fill (e.g. a photo on a white page)
  // needs continuous-tone sampling even when the page is mostly blank.
  const edges = new Uint8Array(labels.length);
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] !== EDGE) continue;
    edges[i] = edgeInk(source, labels, inks, i, !!palette);
    if (edges[i] || detected?.references) continue;
    if (data[i * 4 + 3] >= 128) return;
    // Disconnected, faint antialiasing cannot form a stitch on its own.
    labels[i] = 0;
  }
  // Resolve all edges against the same original map. An opaque indexed
  // mark with zero or one nearby fill is not a blend of adjacent fills.
  if (detected?.references) {
    for (let i = 0; i < labels.length; i++) {
      if (labels[i] === EDGE && (!edges[i] || edges[i] === EDGE))
        labels[i] = ids.get(rgb(data, i * 4))!;
    }
  }

  return function sample(width: number, height: number) {
    const out = new Uint8ClampedArray(width * height * 4);
    // At integral scales each stitch sees exactly one pixel. Resolve ink
    // once per source pixel and duplicate each finished row vertically.
    if (width % sw === 0 && height % sh === 0) {
      const dx = width / sw,
        dy = height / sh;
      const stride = width * 4;
      for (let y = 0; y < sh; y++) {
        const row = y * dy * stride;
        for (let x = 0; x < sw; x++) {
          const i = y * sw + x;
          const id = labels[i] === EDGE ? edges[i] : labels[i];
          if (!id || data[4 * i + 3] < 128) continue;
          // An unresolved sharp accent keeps the original RGBA.
          const ink = id === EDGE ? undefined : inks[id - 1];
          const r = ink?.r ?? data[4 * i];
          const g = ink?.g ?? data[4 * i + 1];
          const b = ink?.b ?? data[4 * i + 2];
          const alpha = ink ? 255 : data[4 * i + 3];
          let p = row + x * dx * 4;
          for (let k = 0; k < dx; k++) {
            out[p++] = r;
            out[p++] = g;
            out[p++] = b;
            out[p++] = alpha;
          }
        }
        for (let k = 1; k < dy; k++)
          out.copyWithin(row + k * stride, row, row + stride);
      }
      return out;
    }
    const reduction =
      sw > width && sh > height
        ? {
            cells: new Uint8Array(width * height),
            alternatives: new Uint8Array(width * height).fill(EDGE),
          }
        : undefined;
    const votes = new Float64Array(inks.length + 1);
    const words = new Uint32Array(out.buffer);
    const area = 255 * sw * sh;
    // Use integer coordinates in units of 1/width and 1/height source pixels.
    // Fractional edge pixels vote only for the area inside the stitch.
    for (let y = 0; y < height; y++) {
      const top = y * sh,
        bottom = top + sh;
      const firstY = Math.floor(top / height);
      // When both rows fit entirely within one source row their weighted
      // votes are identical. Any row crossing a boundary needs fresh votes.
      if (top - sh >= firstY * height && bottom <= (firstY + 1) * height) {
        const row = y * width * 4;
        out.copyWithin(row, row - width * 4, row);
        continue;
      }
      for (let x = 0; x < width; x++) {
        const left = x * sw,
          right = left + sw;
        const firstX = Math.floor(left / width);
        const index = y * width + x;
        // Two adjacent stitches wholly inside one source column also see
        // identical coverage, including when several rows vote vertically.
        // They cannot fit during horizontal reduction, so the deferred
        // reduction buffers are never active when we copy a finished pixel.
        if (left - sw >= firstX * width && right <= (firstX + 1) * width) {
          words[index] = words[index - 1];
          continue;
        }
        let coverage = 0,
          best = 0,
          edge = -1,
          edgeWeight = 0;
        votes.fill(0);
        for (let sy = firstY; sy * height < bottom; sy++) {
          const dy =
            Math.min(bottom, (sy + 1) * height) - Math.max(top, sy * height);
          for (let sx = firstX; sx * width < right; sx++) {
            const i = sy * sw + sx;
            const id = labels[i];
            if (!id) continue;
            const dx =
              Math.min(right, (sx + 1) * width) - Math.max(left, sx * width);
            const weight = dx * dy * data[i * 4 + 3];
            coverage += weight;
            if (id === EDGE) {
              if (weight > edgeWeight) {
                edgeWeight = weight;
                edge = i;
              }
              continue;
            }
            votes[id] += weight;
            if (
              votes[id] > votes[best] ||
              (votes[id] === votes[best] && id < best)
            )
              best = id;
          }
        }
        // Less than half covered means bare fabric, even on a tinted canvas.
        if (coverage * 2 < area) continue;
        if (!best) best = edges[edge];
        if (reduction) reduction.cells[index] = best;
        if (best === EDGE) {
          out.set(data.subarray(edge * 4, edge * 4 + 4), index * 4);
          continue;
        }
        if (!reduction) {
          if (best) writeInk(out, index, inks[best - 1]);
          continue;
        }
        if (votes[best] === area) continue;
        votes[0] = area - coverage;
        let other = 0;
        for (let id = 1; id < votes.length; id++)
          if (id !== best && votes[id] > votes[other]) other = id;
        if (votes[other] > 0) reduction.alternatives[index] = other;
      }
    }
    if (!reduction) return out;
    const { cells, alternatives } = reduction;
    // At a split boundary an isolated winner makes a speck. Only let it
    // join a touching region that actually covers part of this cell. A
    // solid dot has no alternative. Read the unmodified grid throughout.
    for (let i = 0; i < cells.length; i++) {
      let id = cells[i];
      if (!id || id === EDGE) continue;
      const other = alternatives[i];
      if (
        other !== EDGE &&
        !touches(cells, width, i, id) &&
        touches(cells, width, i, other, true)
      )
        id = other;
      if (id) writeInk(out, i, inks[id - 1]);
    }
    return out;
  };
}

function writeInk(out: Uint8ClampedArray, index: number, ink: Ink) {
  out[4 * index] = ink.r;
  out[4 * index + 1] = ink.g;
  out[4 * index + 2] = ink.b;
  out[4 * index + 3] = 255;
}

function touches(
  cells: Uint8Array,
  width: number,
  i: number,
  id: number,
  stable = false
): boolean {
  // Two adjacent singletons must not trade places.
  const matches = (j: number) =>
    cells[j] === id && (!stable || id === 0 || touches(cells, width, j, id));
  return (
    matches(i - width) ||
    matches(i + width) ||
    (i % width !== 0 && matches(i - 1)) ||
    ((i + 1) % width !== 0 && matches(i + 1))
  );
}
