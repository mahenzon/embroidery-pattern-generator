import assert from "node:assert/strict";
import test from "node:test";
import { stitchHeight } from "./pattern-state";
import { widthLimit, widthStops } from "./stitch-width";

test("the largest offered width obeys the same rounding rule as stitchHeight", () => {
  for (const [width, height, limit] of [
    [800, 600, 1500],
    [20, 12001, 9],
    [20, 12000, 10],
    [100, 800, 750],
    [2000, 12001, 999],
  ]) {
    const crop = { width, height };
    assert.equal(widthLimit(crop), limit);
    assert.ok(stitchHeight(limit, crop));
    if (limit < 1500) assert.equal(stitchHeight(limit + 1, crop), undefined);
  }
});

test("exact widths are reachable between coarse slider positions", () => {
  assert.deepEqual(widthStops(9, 10), []);
  assert.deepEqual(widthStops(10, 10), [10]);
  assert.deepEqual(widthStops(137, 137).slice(-3), [120, 130, 137]);
  const stops = widthStops(1500, 137);
  const position = stops.indexOf(137);
  assert.deepEqual(stops.slice(position - 1, position + 2), [130, 137, 140]);
  assert.deepEqual(stops.slice(-3), [1400, 1450, 1500]);
  for (const invalid of [0, NaN, 137.5, 1501])
    assert.deepEqual(widthStops(1500, invalid), widthStops(1500, 100));
});
