import assert from "node:assert/strict";
import { createDecipheriv } from "node:crypto";
import test from "node:test";
import { inflateSync } from "node:zlib";
import { unzipSync } from "fflate";
import { DMC_COLORS } from "./dmc-colors";
import { CANVAS_COLORS } from "./fabric";
import type { Locale } from "./i18n/locale";
import { prepareChart, type ChartSource } from "./native/chart";
import { exportChart } from "./native/export";

const fabric = { r: 252, g: 251, b: 248 };
const source: ChartSource = {
  title: 'Огонь & "лёд" <1>.png',
  width: 4,
  height: 2,
  canvasCount: 16,
  canvasColor: fabric,
  // Blanc is indistinguishable from bare fabric by RGB. The unused thread
  // must not introduce a gap in either application's material IDs.
  colors: ["Blanc", "canvas", "310", "01"].map((number) => ({
    dmc:
      number === "canvas"
        ? { ...fabric, number, name: "Канва" }
        : DMC_COLORS.find((c) => c.number === number)!,
    count: 0,
  })),
  pixelIndices: Uint8Array.of(0, 1, 3, 1, 1, 1, 0, 3),
};

// Check the serialized bytes independently of the writers and browser APIs.
async function readDize(source: ChartSource, locale?: Locale) {
  const blob = await exportChart({ format: "Paradise", source, locale });
  const bytes = Buffer.from(await blob.arrayBuffer());
  assert.equal(bytes.subarray(0, 8).toString("hex"), "44495a4500030002");
  const blocks: Buffer[] = [];
  const mask = Buffer.from("CrossStitchParadise");
  let offset = 8;
  for (const tag of [
    "PTRN",
    "FBRK",
    "INFO",
    "MATS",
    "STCH",
    "BACK",
    "NODE",
    "SPEC",
    "MATS",
    "IMGS",
  ]) {
    assert.equal(bytes.toString("ascii", offset, offset + 4), tag);
    assert.equal(bytes.readUInt16BE(offset + 4), 1);
    const length = bytes.readUInt32BE(offset + 6);
    const size = bytes.readUInt32BE(offset + 10);
    offset += 14;
    const block = inflateSync(
      bytes
        .subarray(offset, offset + size)
        .map((b, i) => b ^ mask[i % mask.length])
    );
    assert.equal(block.length, length);
    blocks.push(block);
    offset += size;
  }
  assert.equal(offset, bytes.length);
  return blocks;
}

async function readSaga(source: ChartSource, locale?: Locale) {
  const blob = await exportChart({ format: "SAGA", source, locale });
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  assert.ok(files["_NotoSans.ttf"].length > 1000);
  assert.match(
    Buffer.from(files["OFL.txt"]).toString(),
    /SIL OPEN FONT LICENSE/
  );
  function xml(name: string) {
    const encoded = Buffer.from(files[name + ".xpub"]).toString("ascii");
    const decipher = createDecipheriv(
      "aes-256-cbc",
      "i0dLlD2bl3432rMboA6YbTOYiKWtc31n",
      "00RWpTlqTYwxMKRU"
    );
    return Buffer.concat([
      decipher.update(encoded, "base64"),
      decipher.final(),
    ]).toString("utf8");
  }
  return { info: xml("info"), hoops: xml("hoops"), blocks: xml("hoop_0") };
}

test("native downloads localize fabric and attribution while keeping DMC identifiers", async () => {
  for (const locale of ["en", "ru"] as const) {
    const credit = locale === "ru" ? "Цвета DMC" : "DMC colors";
    for (const canvasColor of CANVAS_COLORS) {
      const input = { ...source, canvasColor };
      const { hoops } = await readSaga(input, locale);
      const [, cloth, info] = await readDize(input, locale);
      assert.ok(
        hoops.includes(`canva_color_name="${canvasColor.label[locale]}"`)
      );
      assert.ok(hoops.includes(credit));
      assert.ok(hoops.includes('ColorId="Blanc"'));
      assert.ok(cloth.includes(Buffer.from(canvasColor.label[locale])));
      assert.ok(info.includes(Buffer.from(credit)));
    }
  }
  assert.equal(prepareChart(source).fabricName, "White");
  assert.equal(prepareChart(source, "ru").fabricName, "Белый");
});

test("Paradise preserves the cloth, UTF-8 title, material IDs and full crosses", async () => {
  const [header, cloth, info, threads, crosses] = await readDize(source);
  assert.equal(
    header.subarray(21).toString("hex"),
    "000400020002000400000000000000000010"
  );
  assert.equal(cloth.readUInt16BE(2), 16);
  assert.equal(cloth.readUInt32BE(6), 0xfffcfbf8);
  assert.equal(
    info.toString("utf8", 2, 2 + info.readUInt16BE(0)),
    'Огонь & "лёд" <1>'
  );
  assert.equal(threads.readUInt16BE(0), 2);
  assert.ok(threads.includes(Buffer.from("\u0000\u0005Blanc")));
  assert.ok(threads.includes(Buffer.from("\u0000\u000201")));
  assert.equal(
    crosses.toString("hex"),
    [
      "00000004",
      "0000000000010000",
      "0002000000010001",
      "0002000100010000",
      "0003000100010001",
    ].join("")
  );
});

test("SAGA matches the palette, calculator counts and unstitched cells", async () => {
  const { info, hoops, blocks } = await readSaga(source);
  assert.match(hoops, /chart_name="Огонь &amp; &quot;лёд&quot; &lt;1&gt;"/);
  assert.match(
    hoops,
    /is_protected="0".*color="fcfbf8".*canva_x="16" canva_y="16"/
  );
  assert.match(
    hoops,
    /ColorUID="0" Font="_NotoSans" Unicode="0041".*SymbolColor="000000".*threads_full="2"/
  );
  assert.match(hoops, /ColorId="Blanc" RGB="fcfbf8"/);
  assert.match(info, /colorId="Blanc" full="2"/);
  assert.match(info, /colorId="01" full="2"/);
  assert.doesNotMatch(info, /310|canvas/);
  assert.match(blocks, /size_x="4" size_y="2"/);
  assert.deepEqual(
    [
      ...blocks.matchAll(
        /<block x="(\d+)" y="(\d+)" type="full_cross" ColorUID="(\d+)"\/>/g
      ),
    ].map((m) => m.slice(1).map(Number)),
    [
      [0, 0, 0],
      [2, 0, 1],
      [2, 1, 0],
      [3, 1, 1],
    ]
  );
});

test("large full-coverage charts keep all 50 symbols and cross serialization boundaries", async () => {
  const large = {
    ...source,
    width: 350,
    height: 200,
    canvasColor: { r: 225, g: 225, b: 225 },
    colors: DMC_COLORS.slice(0, 50).map((dmc) => ({ dmc, count: 1400 })),
    pixelIndices: Uint8Array.from({ length: 70000 }, (_, i) => i % 50),
  };
  const [, cloth, , threads, stitches] = await readDize(large);
  assert.equal(cloth.readUInt32BE(6), 0xffe1e1e1);
  assert.equal(threads.readUInt16BE(0), 50);
  assert.equal(stitches.readUInt32BE(0), 70000);
  assert.equal(stitches.length, 4 + 8 * 70000);
  const { hoops, blocks } = await readSaga(large);
  assert.match(hoops, /color="e1e1e1"/);
  const symbols = [...hoops.matchAll(/Unicode="00([a-f0-9]{2})"/g)].map(
    (m) => m[1]
  );
  assert.equal(new Set(symbols).size, 50);
  // A single Node decryption must span all Web Crypto batches, including
  // the final partial block, without resetting CBC or losing any records.
  let index = 0;
  for (const [, x, y, id] of blocks.matchAll(
    /<block x="(\d+)" y="(\d+)" type="full_cross" ColorUID="(\d+)"\/>/g
  )) {
    assert.equal(+x, index % 350);
    assert.equal(+y, Math.floor(index / 350));
    assert.equal(+id, index % 50);
    index++;
  }
  assert.equal(index, 70000);
  assert.ok(blocks.endsWith("</blocks>"));
});

test("reject empty charts, broken grids and out-of-range palette indices", () => {
  assert.throws(
    () => prepareChart({ ...source, pixelIndices: new Uint8Array(8).fill(1) }),
    /Empty/
  );
  assert.throws(() => prepareChart({ ...source, width: 7 }), /grid/);
  assert.throws(
    () => prepareChart({ ...source, pixelIndices: new Uint8Array(8).fill(4) }),
    /palette/
  );
});

test("SAGA and Paradise serialize all solid DMC codes with their own RGB and name", async () => {
  for (let start = 0; start < DMC_COLORS.length; start += 50) {
    const swatches = DMC_COLORS.slice(start, start + 50);
    const input = {
      ...source,
      width: swatches.length,
      height: 1,
      colors: swatches.map((dmc) => ({ dmc, count: 1 })),
      pixelIndices: Uint8Array.from(swatches, (_, i) => i),
    };
    const { hoops } = await readSaga(input);
    const [, , , materials] = await readDize(input);
    assert.equal(materials.readUInt16BE(0), swatches.length);
    for (const { number, name, r, g, b } of swatches) {
      const hex = Buffer.from([r, g, b]).toString("hex");
      assert.ok(
        hoops.includes(`ColorId="${number}" RGB="${hex}" Name="${name}"`),
        number
      );
      const encoded = Buffer.concat([
        Buffer.from([255, r, g, b, 0, Buffer.byteLength(number)]),
        Buffer.from(number),
        Buffer.from([0, Buffer.byteLength(name)]),
        Buffer.from(name),
      ]);
      assert.ok(materials.includes(encoded), number);
    }
  }
});
