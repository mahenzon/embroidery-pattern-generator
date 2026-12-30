import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { resumeStep } from "./resume-editing";

function session(t: TestContext) {
  const values = new Map<string, string>();
  const globals = {
    location: new URL("https://example.org/"),
    sessionStorage: { getItem: (key: string) => values.get(key) ?? null },
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  return values;
}

test("home never offers to reopen missing, unsafe or document-bound photos", (t) => {
  const values = session(t);
  assert.equal(resumeStep(), null);
  for (const image of [
    "https://example.org/photo.png",
    "data:image/png;base64,!",
    "blob:https://example.org/expired",
  ]) {
    values.set("patterncraft-original-image", image);
    assert.equal(resumeStep(), null);
  }
  t.mock.method(sessionStorage, "getItem", () => {
    throw new DOMException("Denied", "SecurityError");
  });
  assert.equal(resumeStep(), null);
});

test("resume stops at the last usable step after a partial edit or recrop", (t) => {
  const values = session(t);
  values.set("patterncraft-original-image", "data:image/png;base64,iVBORw==");
  assert.equal(resumeStep(), "crop");
  const crop = { x: 0, y: 0, width: 120, height: 60, preset: "original" };
  values.set("patterncraft-crop", JSON.stringify(crop));
  assert.equal(resumeStep(), "size");
  values.set(
    "patterncraft-size-settings",
    JSON.stringify({
      width: 96,
      height: 48,
      canvasCount: 18,
      canvasColor: { r: 255, g: 255, b: 255 },
      embroiderCanvas: false,
    })
  );
  values.set("patterncraft-palette-settings", "{");
  assert.equal(resumeStep(), "size");
  values.set(
    "patterncraft-palette-settings",
    JSON.stringify({ numColors: 12, detailThreshold: 4, colorFrequencies: {} })
  );
  assert.equal(resumeStep(), "colors");
  values.set("patterncraft-crop", JSON.stringify({ ...crop, height: 90 }));
  assert.equal(resumeStep(), "size");
  values.set("patterncraft-crop", JSON.stringify({ ...crop, width: 0 }));
  assert.equal(resumeStep(), "crop");
});
