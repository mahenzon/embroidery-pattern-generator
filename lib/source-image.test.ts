import assert from "node:assert/strict";
import test from "node:test";
import { cropSchema, detectImageType } from "./source-image";

test("identifies uploads from content even with an empty or misleading MIME type", () => {
  for (const [header, expected] of [
    ["ffd8ffe0", "image/jpeg"],
    ["89504e470d0a1a0a", "image/png"],
    ["524946460000000057454250", "image/webp"],
    ["000000186674797068656963", "image/heic"],
    ["524946460000000057415645", null],
    ["", null],
    ["89504e47", null],
  ] as const)
    assert.equal(detectImageType(Buffer.from(header, "hex")), expected);
});
test("rejects empty or malformed crop rectangles", () => {
  const area = { x: 0, y: 5, width: 100, height: 10, preset: "free" };
  assert.ok(cropSchema.safeParse(area).success);
  for (const bad of [
    { x: -1 },
    { width: 0 },
    { height: 1.5 },
    { preset: "unknown" },
  ])
    assert.equal(cropSchema.safeParse({ ...area, ...bad }).success, false);
});
