import assert from "node:assert/strict";
import test from "node:test";
import { initialHistory, paletteHistory } from "./palette-history";

const base = { numColors: 12, detailThreshold: 2, colorFrequencies: {} };
const initial = initialHistory(base);
const edit = (numColors: number, group?: symbol) =>
  ({ type: "edit", settings: { ...base, numColors }, group }) as const;
const undo = { type: "undo" } as const;
const redo = { type: "redo" } as const;

test("each drag is one edit and dragging back restores the redo branch", () => {
  const first = Symbol();
  let state = paletteHistory(initial, edit(13, first));
  state = paletteHistory(state, edit(20, first));
  const second = Symbol();
  state = paletteHistory(state, edit(23, second));
  state = paletteHistory(state, edit(27, second));
  assert.deepEqual(
    state.past.map((p) => p.numColors),
    [12, 20]
  );
  state = paletteHistory(state, undo);
  assert.equal(state.present.numColors, 20);
  const third = Symbol();
  state = paletteHistory(state, edit(22, third));
  state = paletteHistory(state, edit(20, third));
  assert.equal(paletteHistory(state, redo).present.numColors, 27);
  assert.equal(paletteHistory(state, undo).present.numColors, 12);
  assert.deepEqual(paletteHistory(state, edit(15)).future, []);
});

test("no-op, retry, and frequency edits have distinct semantics", () => {
  assert.equal(paletteHistory(initial, undo), initial);
  assert.equal(paletteHistory(initial, redo), initial);
  const settings = { ...base, colorFrequencies: { "310": 0, "666": 50 } };
  const state = paletteHistory(initial, { type: "edit", settings });
  assert.equal(
    paletteHistory(state, {
      type: "edit",
      settings: {
        ...base,
        standardOnly: false,
        colorFrequencies: { "666": 50, "310": 0 },
      },
    }),
    state
  );
  const retried = paletteHistory(state, { type: "retry" });
  assert.deepEqual(retried.present, state.present);
  assert.notEqual(retried.present, state.present);
  assert.equal(paletteHistory(retried, undo).present, base);
});

test("palette undo retains at most thirty previous settings", () => {
  let state = initial;
  for (let n = 1; n <= 50; n++)
    state = paletteHistory(state, edit(n, Symbol()));
  for (let n = 0; n < 50; n++) state = paletteHistory(state, undo);
  assert.equal(state.present.numColors, 20);
  assert.equal(state.future.length, 30);
});

test("retry after undo preserves an excluded thread in redo", () => {
  const excluded = { ...base, colorFrequencies: { "310": 0 } };
  const state = paletteHistory(initial, { type: "edit", settings: excluded });
  const retried = paletteHistory(paletteHistory(state, undo), {
    type: "retry",
  });
  assert.equal(
    paletteHistory(retried, redo).present.colorFrequencies["310"],
    0
  );
});
