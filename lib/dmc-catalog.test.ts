import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { deltaE2000Sq, rgbToLab } from "./color-distance";
import { DMC_CATALOG, searchDmc } from "./dmc-catalog";
import { DMC_COLORS, STANDARD_DMC_COLORS } from "./dmc-colors";
import { nearestDmc } from "./dmc-matching";

test("the catalog matches the three DMC cotton product lists, including named whites", () => {
  // SHA-256 of the unique uppercase SKU suffixes, sorted and joined by commas.
  // Pinned from the DMC product pages, not derived from the app's RGB table.
  // See README for the sources and how to repeat the comparison offline.
  for (const [ranges, count, digest] of [
    [
      ["Mouliné Spécial", "Variegated"],
      508,
      "385d7f5d67af7531b509b493fecaa583a79299f4ea3f2cc56a2ba56be08643a2",
    ],
    [
      ["Color Variations"],
      60,
      "54061983450c8b38f1eceeca6b4f69781757743b74450b9269ee0d0080eab506",
    ],
    [
      ["Coloris"],
      24,
      "e1888bc682fad8fafe6ea1f62a11386c30e3a0b661da552f4d8870d7ae91de0c",
    ],
  ] as const) {
    const codes = DMC_CATALOG.filter(
      (e) => !e.retired && ranges.some((range) => range === e.range)
    )
      .map((e) => e.number.toUpperCase())
      .sort();
    assert.equal(codes.length, count);
    assert.equal(
      createHash("sha256").update(codes.join(",")).digest("hex"),
      digest
    );
  }
  assert.equal(DMC_CATALOG.filter((e) => e.retired).length, 57);
  assert.equal(
    new Set(DMC_CATALOG.map((e) => e.number.toLowerCase())).size,
    DMC_CATALOG.length
  );
});

test("only solid swatches are eligible and replacements lead to standard shades", () => {
  assert.equal(DMC_COLORS.length, 489);
  assert.equal(STANDARD_DMC_COLORS.length, 482);
  const rgb = new Set<number>();
  for (const entry of DMC_CATALOG) {
    assert.ok(entry.name.trim());
    if (entry.replacement) {
      assert.ok(
        STANDARD_DMC_COLORS.some((c) => c.number === entry.replacement),
        entry.number
      );
    }
    if (entry.retired || entry.range !== "Mouliné Spécial") {
      assert.equal(entry.color, undefined);
      continue;
    }
    assert.ok(entry.color);
    const { r, g, b } = entry.color;
    for (const channel of [r, g, b])
      assert.ok(Number.isInteger(channel) && channel >= 0 && channel <= 255);
    rgb.add((r << 16) | (g << 8) | b);
    const standard = nearestDmc(r, g, b, true);
    assert.ok(STANDARD_DMC_COLORS.includes(standard));
    assert.equal(standard.number === entry.number, !entry.replacement);
  }
  assert.equal(rgb.size, 489);
});

test("lookup recognizes printed numbers, old charts, English names and special codes", () => {
  for (const [query, expected] of [
    ["1", "01"],
    ["DMC 003", "03"],
    ["DMC #035", "35"],
    ["White", "Blanc"],
    ["BLANC", "Blanc"],
    ["ecru", "Ecru"],
    ["b5200", "B5200"],
    ["Snow White", "B5200"],
    ["DMC 310", "310"],
    ["coloris", "4500"],
    ["DMC 3884", "3884"],
  ])
    assert.equal(searchDmc(query)[0]?.number ?? "", expected, query);
  for (const [number, name] of [
    ["307", "Lemon"],
    ["310", "Black"],
    ["666", "Bright Red"],
    ["01", "White Tin"],
    ["B5200", "Snow White"],
  ])
    assert.equal(searchDmc(number)[0]?.name, name, number);
  assert.equal(searchDmc("3884")[0].replacement, "04");
  assert.equal(searchDmc("806")[0].replacement, "3760");
  assert.equal(searchDmc("724")[0].replacement, undefined);
  assert.equal(searchDmc("Fuchsia").length, 4);
  assert.equal(searchDmc("99999").length, 0);
});

test("optimized search agrees with exhaustive CIEDE2000 across a 16 × 16 × 16 sRGB grid", () => {
  const labs = DMC_COLORS.map(({ r, g, b }) => rgbToLab(r, g, b));
  for (let r = 0; r <= 255; r += 17) {
    for (let g = 0; g <= 255; g += 17) {
      for (let b = 0; b <= 255; b += 17) {
        const sample = rgbToLab(r, g, b);
        const distances = labs.map((lab) => deltaE2000Sq(sample, lab));
        const winner = distances.indexOf(Math.min(...distances));
        assert.equal(
          nearestDmc(r, g, b).number,
          DMC_COLORS[winner].number,
          [r, g, b].join(",")
        );
      }
    }
  }
});
