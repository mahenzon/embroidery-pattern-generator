import assert from "node:assert/strict";
import test from "node:test";
import { inflateSync } from "node:zlib";
import { DMC_COLORS } from "./dmc-colors";
import { buildChartFile, downloadChart, exportPNG } from "./pattern-export";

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

test("failed download insertion preserves the error and releases its URL", async (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "document");
  const failure = new Error("Cannot insert link");
  const remove = t.mock.fn();
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      createElement: () => ({ remove }),
      body: {
        appendChild() {
          throw failure;
        },
      },
    },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "document", previous);
    else Reflect.deleteProperty(globalThis, "document");
  });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  t.mock.method(URL, "createObjectURL", () => "blob:download");
  const revoked: string[] = [];
  t.mock.method(URL, "revokeObjectURL", (url: string) => revoked.push(url));
  await assert.rejects(downloadChart(request), failure);
  assert.equal(remove.mock.callCount(), 1);
  assert.deepEqual(revoked, []);
  t.mock.timers.tick(1000);
  assert.deepEqual(revoked, ["blob:download"]);
});

test("native exports retry transfer failures but not conversion failures", async (t) => {
  let response: unknown;
  let terminated = 0;
  class BrokenTransfer extends EventTarget {
    onmessage?: (event: MessageEvent) => void;
    postMessage() {
      if (response === "stall") return;
      queueMicrotask(() => {
        if (response === "messageerror")
          this.dispatchEvent(new MessageEvent("messageerror"));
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
  const failures = ["messageerror", "retry", { size: 7 }, new Blob()];
  for (response of failures) {
    const blob = await buildChartFile(request);
    assert.ok(blob);
    assert.equal(await blob.slice(0, 4).text(), "DIZE");
  }
  response = null;
  assert.equal(await buildChartFile(request), null);
  assert.equal(terminated, failures.length + 1);

  t.mock.timers.enable({ apis: ["setTimeout"] });
  response = "stall";
  const stalled = buildChartFile(request);
  t.mock.timers.tick(180_000);
  assert.equal(await stalled, null);
  assert.equal(terminated, failures.length + 2);
  response = new Blob(["successful retry"]);
  assert.equal(await buildChartFile(request), response);
  assert.equal(terminated, failures.length + 3);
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

test("PDF overviews preserve every indexed stitch without a browser canvas", async () => {
  // Taller than the raster export limit. The overview in the last part
  // must still include the first row and all the intervening sections.
  const width = 3;
  const height = 6000;
  const pixels = Uint8Array.from(
    { length: width * height },
    (_, i) => (i * 3 + Math.floor(i / width)) % 5
  );
  const colors = DMC_COLORS.slice(0, 5).map((dmc) => ({
    dmc,
    count: pixels.length / 5,
  }));
  const file = await buildChartFile({
    format: "PDF",
    source: { width, height, canvasCount: 14, pixelIndices: pixels, colors },
    speed: 80,
    totalStitches: pixels.length,
    firstTile: 85,
    endTile: 86,
  });
  assert.ok(file);
  const pdf = Buffer.from(await file.arrayBuffer()).toString("latin1");
  const image = pdf.slice(pdf.indexOf("/Subtype /Image"));
  assert.match(image, /\/Width 3\s+\/Height 6000/);
  const palette = image.match(/\/Indexed \/DeviceRGB 4 (\d+) 0 R/);
  assert.ok(palette);
  const paletteStream =
    pdf.indexOf("stream\n", pdf.indexOf("\n" + palette[1] + " 0 obj\n")) + 7;
  assert.deepEqual(
    Buffer.from(pdf.slice(paletteStream, paletteStream + 15), "latin1"),
    Buffer.from(colors.flatMap(({ dmc }) => [dmc.r, dmc.g, dmc.b]))
  );
  // Undo the PDF stream's PNG Sub filter to compare the actual image data.
  assert.match(image, /\/Predictor 11 /);
  const packed = image.slice(
    image.indexOf("stream\n") + 7,
    image.indexOf("\nendstream")
  );
  const rows = inflateSync(Buffer.from(packed, "latin1"));
  assert.equal(rows.length, (width + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width + 1);
    assert.equal(rows[row], 1);
    let sample = 0;
    for (let x = 0; x < width; x++) {
      sample = (sample + rows[row + x + 1]) & 255;
      assert.equal(sample, pixels[y * width + x]);
    }
  }
});
