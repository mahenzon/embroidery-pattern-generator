import { zlibSync } from "fflate";
import type { Chart } from "./chart";

const utf8 = new TextEncoder();
const mask = utf8.encode("CrossStitchParadise");

// DIZE v3 uses big-endian integers and byte-length-prefixed UTF-8 strings.
function words(...values: number[]) {
  const bytes = new Uint8Array(2 * values.length);
  const view = new DataView(bytes.buffer);
  values.forEach((value, i) => view.setUint16(2 * i, value));
  return bytes;
}

function uint32(value: number) {
  return words(value >>> 16, value);
}

function join(...parts: Uint8Array[]) {
  const result = new Uint8Array(parts.reduce((n, part) => n + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function field(value: string) {
  const data = utf8.encode(value);
  return join(words(data.length), data);
}

// Only top-level blocks have the second length and masked zlib data.
function record(tag: string, data: Uint8Array) {
  return join(utf8.encode(tag), words(1), uint32(data.length), data);
}

function block(tag: string, data: Uint8Array) {
  const compressed = zlibSync(data, { level: 1 });
  for (let i = 0; i < compressed.length; i++)
    compressed[i] ^= mask[i % mask.length];
  return join(
    utf8.encode(tag),
    words(1),
    uint32(data.length),
    uint32(compressed.length),
    compressed
  );
}

function materials({ threads }: Chart) {
  return join(
    words(threads.length),
    ...threads.map(({ rgb, code, name, symbol, ink }, id) =>
      join(
        words(id, id, id + 1, 0), // ID, order, display number, DMC
        uint32(0xff000000 | rgb),
        field(code),
        field(name),
        field("Arial"),
        record("STRN", new Uint8Array(8).fill(2)),
        record(
          "SYMB",
          join(
            words(symbol, symbol, 0xffff, 0xffff, 0xffff, 0xffff),
            uint32(0xff000000),
            uint32(0xff000000 | ink)
          )
        ),
        record("NOTE", new Uint8Array(18)),
        words(0) // no bead or blend
      )
    )
  );
}

function stitches(chart: Chart) {
  const bytes = new Uint8Array(4 + chart.count * 8);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, chart.count);
  let offset = 4;
  for (const { x, y, id } of chart.stitches()) {
    view.setUint16(offset, x);
    view.setUint16(offset + 2, y);
    view.setUint16(offset + 4, 1); // full cross
    view.setUint16(offset + 6, id);
    offset += 8;
  }
  return bytes;
}

export function writeParadise(chart: Chart): Blob {
  const {
    width,
    height,
    canvasCount,
    fabric,
    fabricName,
    attribution,
    threads,
    count,
    title,
  } = chart;
  return new Blob(
    [
      utf8.encode("DIZE"),
      words(3, 2),
      // PTRN stores only the low 16 bits. STCH carries the full 32-bit count.
      block(
        "PTRN",
        join(
          field("CrossStitchParadise"),
          words(width, height, threads.length, count, 0, 0, 0, 0, canvasCount)
        )
      ),
      block(
        "FBRK",
        join(
          words(0, canvasCount, 0),
          uint32(0xff000000 | fabric),
          field(""),
          field(fabricName),
          field("")
        )
      ),
      block(
        "INFO",
        join(
          field(title),
          field(""),
          field(""),
          field(""),
          field(attribution),
          field("Aida")
        )
      ),
      block("MATS", materials(chart)),
      block("STCH", stitches(chart)),
      block("BACK", uint32(0)),
      block("NODE", new Uint8Array(8)),
      block("SPEC", uint32(0)),
      block("MATS", words(0)), // separate empty section for additional materials
      block("IMGS", uint32(0)),
    ],
    { type: "application/octet-stream" }
  );
}
