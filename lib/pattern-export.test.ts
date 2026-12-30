import assert from "node:assert/strict";
import test from "node:test";
import { DMC_COLORS } from "./dmc-colors";
import { buildChartFile, exportPNG } from "./pattern-export";

test("native exports retry transfer failures but not conversion failures", async (t) => {
  let response: "messageerror" | "retry" | null = "messageerror";
  let terminated = 0;
  class BrokenTransfer {
    onmessageerror?: (event: MessageEvent) => void;
    onmessage?: (event: MessageEvent) => void;
    postMessage() {
      queueMicrotask(() => {
        if (response === "messageerror")
          this.onmessageerror?.(new MessageEvent("messageerror"));
        else this.onmessage?.(new MessageEvent("message", { data: response }));
      });
    }
    terminate() {
      terminated++;
    }
  }
  const previous = Object.getOwnPropertyDescriptor(globalThis, "Worker");
  Object.defineProperty(globalThis, "Worker", {
    configurable: true,
    value: BrokenTransfer,
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "Worker", previous);
    else Reflect.deleteProperty(globalThis, "Worker");
  });
  const request = {
    format: "Paradise" as const,
    source: {
      title: "Test",
      width: 1,
      height: 1,
      canvasCount: 14,
      canvasColor: { r: 255, g: 255, b: 255 },
      colors: [{ dmc: DMC_COLORS[0], count: 1 }],
      pixelIndices: Uint8Array.of(0),
    },
  };
  for (response of ["messageerror", "retry"] as const) {
    const blob = await buildChartFile(request);
    assert.ok(blob);
    assert.equal(await blob.slice(0, 4).text(), "DIZE");
  }
  response = null;
  assert.equal(await buildChartFile(request), null);
  assert.equal(terminated, 3);
});

test("failed PNG encoding releases both scaled and native-size canvases", async (t) => {
  const canvases: { width: number }[] = [];
  let encodedWidth = 0;
  const previous = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      createElement() {
        const canvas = {
          width: 0,
          getContext: () => ({
            createImageData: (w: number, h: number) => ({
              data: new Uint8ClampedArray(w * h * 4),
            }),
            putImageData() {},
            drawImage() {},
          }),
          toBlob(callback: BlobCallback) {
            queueMicrotask(() => {
              encodedWidth = this.width;
              callback(null);
            });
          },
        };
        canvases.push(canvas);
        return canvas;
      },
    },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "document", previous);
    else Reflect.deleteProperty(globalThis, "document");
  });

  for (const [height, expectedWidth, canvasCount] of [
    [6000, 1, 1],
    [2000, 2, 2],
  ]) {
    canvases.length = 0;
    await assert.rejects(
      exportPNG({
        width: 1,
        height,
        colors: [{ dmc: DMC_COLORS[0], count: height }],
        pixelIndices: new Uint8Array(height),
      }),
      /Cannot encode chart/
    );
    assert.equal(encodedWidth, expectedWidth);
    assert.equal(canvases.length, canvasCount);
    assert.ok(canvases.every((canvas) => canvas.width === 0));
  }
});
