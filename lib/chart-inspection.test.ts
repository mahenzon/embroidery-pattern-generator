import test from "node:test";
import assert from "node:assert/strict";
import {
  chartOffset,
  pickStitch,
  revealStitch,
  zoomTarget,
} from "./chart-inspection";

const view = {
  clientWidth: 300,
  clientHeight: 240,
  scrollLeft: 0,
  scrollTop: 0,
};

test("hit testing ignores centered margins and treats each boundary consistently", () => {
  const grid = { width: 20, height: 10 };
  const pick = (x: number, y: number) => pickStitch(view, grid, 10, x, y);
  assert.deepEqual(chartOffset(view, grid, 10), { left: -50, top: -70 });
  assert.equal(pick(49.99, 70), null);
  assert.equal(pick(50, 69.99), null);
  assert.deepEqual(pick(50, 70), { x: 0, y: 0 });
  assert.deepEqual(pick(60, 80), { x: 1, y: 1 });
  assert.deepEqual(pick(249.99, 169.99), { x: 19, y: 9 });
  assert.equal(pick(250, 169), null);
  assert.equal(pick(249, 170), null);
});

test("zoomed inspection follows scroll while a narrow chart stays centered", () => {
  const grid = { width: 10, height: 6000 };
  const scrolled = { ...view, scrollTop: 71760 };
  assert.deepEqual(pickStitch(scrolled, grid, 12, 209, 239), { x: 9, y: 5999 });
  assert.deepEqual(revealStitch(scrolled, { x: 0, y: 5979 }, 12), {
    left: 0,
    top: 71748,
  });
});

test("keyboard movement reveals only the clipped portion of a stitch", () => {
  const scrolled = { ...view, scrollLeft: 9, scrollTop: 8 };
  assert.deepEqual(revealStitch(scrolled, { x: 1, y: 1 }, 16), {
    left: 9,
    top: 8,
  });
  assert.deepEqual(revealStitch(scrolled, { x: 0, y: 15 }, 16), {
    left: 0,
    top: 16,
  });
  assert.deepEqual(revealStitch(scrolled, { x: 19, y: 0 }, 16), {
    left: 20,
    top: 0,
  });
});

test("wheel zoom keeps a stitch under the pointer across centered and scrollable axes", () => {
  const grid = { width: 100, height: 100 };
  const pointer = { x: 110, y: 80 };
  const target = zoomTarget(view, grid, 2, 8, { pointer });
  assert.deepEqual(target, { left: 130, top: 160 });
  const scrolled = { ...view, scrollLeft: target.left, scrollTop: target.top };
  for (const zoom of [6, 12, 40]) {
    const { left, top } = zoomTarget(scrolled, grid, 8, zoom, { pointer });
    const next = { ...view, scrollLeft: left, scrollTop: top };
    assert.deepEqual(pickStitch(next, grid, zoom, pointer.x, pointer.y), {
      x: 30,
      y: 30,
    });
  }
  assert.deepEqual(zoomTarget(scrolled, grid, 8, 12), { left: 270, top: 300 });
  assert.deepEqual(
    zoomTarget(scrolled, grid, 8, 12, { pointer, selected: { x: 50, y: 60 } }),
    {
      left: 456,
      top: 606,
    }
  );
});

test("resizing preserves the center on both a panned and a formerly fitted axis", () => {
  const scrolled = { ...view, scrollLeft: 220 };
  const grid = { width: 100, height: 20 };
  const nextSize = { width: 200, height: 120 };
  const { left, top } = zoomTarget(scrolled, grid, 10, 12, { nextSize });
  assert.equal((left + nextSize.width / 2) / 12, 37);
  assert.equal((top + nextSize.height / 2) / 12, 10);
});
