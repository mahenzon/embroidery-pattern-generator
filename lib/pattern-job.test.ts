import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { createPatternJob } from "./pattern-job";
import { readPatternResponse, type PatternRequest } from "./pattern-protocol";
import { processImage } from "./color-processor";

const size = {
  width: 10,
  height: 10,
  canvasCount: 14 as const,
  canvasColor: { r: 252, g: 251, b: 248 },
  embroiderCanvas: false,
};
const settings = { numColors: 12, detailThreshold: 4, colorFrequencies: {} };

Object.defineProperty(globalThis, "ImageData", {
  configurable: true,
  value: class {
    constructor(
      readonly data: Uint8ClampedArray,
      readonly width: number,
      readonly height: number
    ) {}
  },
});
const image = new ImageData(new Uint8ClampedArray(400), 10, 10);

test("the worker protocol accepts real matches before and after all threads are excluded", () => {
  const sample = new ImageData(new Uint8ClampedArray(400), 10, 10);
  for (let i = 0; i < 100; i++)
    sample.data.set(i < 50 ? [227, 29, 66, 255] : [0, 0, 0, 255], i * 4);
  const match = processImage(sample, 2);
  assert.equal(match.colors.length, 2);
  assert.equal(readPatternResponse(match, size, 2), match);
  const excluded = processImage(sample, 2, {
    colorFrequencies: Object.fromEntries(
      match.colors.map(({ dmc }) => [dmc.number, 0])
    ),
  });
  assert.equal(excluded.availableThreads.length, 2);
  assert.equal(excluded.colors[0].dmc.number, "canvas");
  assert.equal(readPatternResponse(excluded, size, 2), excluded);
});

const result = {
  width: 10,
  height: 10,
  imageData: image,
  pixelIndices: new Uint8Array(100),
  colors: [
    {
      dmc: { ...size.canvasColor, name: "Canvas", number: "canvas" },
      count: 100,
    },
  ],
  availableThreads: [],
};

function setup(t: TestContext, sample = async () => image, grid = size) {
  const workers: TestWorker[] = [];
  class TestWorker extends EventTarget {
    messages: PatternRequest[] = [];
    stopped = false;
    onmessage?: (event: MessageEvent<unknown>) => void;
    constructor() {
      super();
      workers.push(this);
    }
    terminate() {
      this.stopped = true;
    }
    postMessage(data: PatternRequest) {
      this.messages.push(data);
    }
    reply(data: unknown) {
      this.onmessage?.(new MessageEvent("message", { data }));
    }
  }
  const previous = Object.getOwnPropertyDescriptor(globalThis, "Worker");
  Object.defineProperty(globalThis, "Worker", {
    configurable: true,
    value: TestWorker,
  });
  const job = createPatternJob(grid, sample);
  t.after(() => {
    job.dispose();
    if (previous) Object.defineProperty(globalThis, "Worker", previous);
    else Reflect.deleteProperty(globalThis, "Worker");
  });
  const events: (number | string)[] = [];
  const observer = {
    progress: (percent: number) => events.push(percent),
    complete: () => events.push("done"),
    fail: () => events.push("failed"),
  };
  t.mock.timers.enable({ apis: ["setTimeout"] });
  async function flush() {
    t.mock.timers.runAll();
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
  return { job, observer, events, workers, flush };
}

test("only cleanup edits reuse a finished match and never resend the bitmap", async (t) => {
  const { job, observer, workers, flush } = setup(t);
  job.run(settings, observer);
  await flush();
  const first = workers[0];
  assert.ok("image" in first.messages[0]);
  first.reply(result);
  job.run({ ...settings, detailThreshold: 7 }, observer);
  await flush();
  assert.equal(workers.length, 1);
  assert.deepEqual(first.messages[1], {
    options: { minIslandSize: 7, colorFrequencies: {} },
  });
  first.reply(result);
  job.run({ ...settings, standardOnly: true }, observer);
  await flush();
  assert.ok(first.stopped);
  assert.ok("image" in workers[1].messages[0]);
  workers[1].reply(result);
  job.run({ ...settings, standardOnly: true, numColors: 3 }, observer);
  await flush();
  assert.ok(workers[1].stopped);
  assert.ok("image" in workers[2].messages[0]);
  job.dispose();
  assert.ok(workers[2].stopped);
});

test("cancelled workers and pending timers cannot publish stale results", async (t) => {
  const { job, observer, workers, events, flush } = setup(t);
  job.run(settings, observer);
  await flush();
  workers[0].reply({ progress: 10 });
  job.run({ ...settings, numColors: 5 }, observer);
  job.run({ ...settings, numColors: 6 }, observer);
  workers[0].reply({ progress: 75 });
  workers[0].reply(result);
  await flush();
  assert.equal(workers.length, 2);
  assert.ok(workers[0].stopped);
  const request = workers[1].messages[0];
  assert.ok("image" in request && request.numColors === 6);
  workers[1].reply(result);
  assert.deepEqual(events, [10, "done"]);
});

test("a rejected grid can be sampled again on retry", async (t) => {
  let attempts = 0;
  const { job, observer, events, workers, flush } = setup(t, async () => {
    if (++attempts === 1) throw new Error("decode");
    return image;
  });
  job.run(settings, observer);
  await flush();
  assert.deepEqual(events, ["failed"]);
  job.run(settings, observer);
  await flush();
  workers[0].reply(result);
  assert.deepEqual(events, ["failed", "done"]);
});

test("malformed worker replies retry once with the original sample", async (t) => {
  const { job, observer, events, workers, flush } = setup(t);
  const thread = {
    dmc: { name: "Black", number: "310", r: 0, g: 0, b: 0 },
    count: 50,
  };
  for (const reply of [
    null,
    undefined,
    "retry",
    { progress: NaN },
    { progress: 101 },
    { progress: 1.25 },
    {},
    { ...result, height: 1 },
    { ...result, imageData: new ImageData(new Uint8ClampedArray(400), 20, 5) },
    { ...result, pixelIndices: new Uint8Array(99) },
    { ...result, pixelIndices: new Uint8Array(100).fill(1, 99) },
    { ...result, colors: [{ ...thread, count: 100 }] },
    { ...result, availableThreads: [null] },
    { ...result, availableThreads: result.colors },
    { ...result, availableThreads: [thread, thread] },
    { ...result, colors: [thread, thread] },
    { ...result, colors: [{ ...result.colors[0], count: 99 }] },
    { ...result, colors: new Array(1) },
  ]) {
    events.length = 0;
    const completion = Promise.withResolvers<void>();
    // Each malformed response must exercise a fresh match.
    job.run(
      { ...settings },
      {
        ...observer,
        complete: () => {
          observer.complete();
          completion.resolve();
        },
        fail: () => completion.reject(new Error("Retry failed")),
      }
    );
    await flush();
    const worker = workers.at(-1)!;
    worker.reply(reply);
    assert.ok(worker.stopped);
    worker.reply(result);
    worker.dispatchEvent(new Event("messageerror"));
    await completion.promise;
    assert.deepEqual(events, ["done"]);
  }
});

test("history also reuses completed matches when worker delivery fails", async (t) => {
  const { job, observer, events, workers, flush } = setup(t);
  const completion = Promise.withResolvers<void>();
  job.run(settings, {
    ...observer,
    complete: () => {
      observer.complete();
      completion.resolve();
    },
    fail: () => completion.reject(new Error("Fallback failed")),
  });
  await flush();
  workers[0].dispatchEvent(new Event("messageerror"));
  await completion.promise;
  assert.ok(workers[0].stopped);
  job.run({ ...settings, numColors: 6 }, observer);
  await flush();
  workers[1].reply(result);
  job.run(settings, observer);
  await flush();
  assert.deepEqual(events, ["done", "done", "done"]);
  assert.equal(workers.length, 2);
  assert.equal(workers[1].messages.length, 1);
});

test("completed workers ignore duplicate replies, progress and errors", async (t) => {
  const { job, observer, events, workers, flush } = setup(t);
  job.run(settings, observer);
  await flush();
  const worker = workers[0];
  worker.reply(result);
  worker.reply(result);
  worker.reply({ progress: 40 });
  worker.dispatchEvent(new Event("messageerror"));
  assert.deepEqual(events, ["done"]);
  assert.equal(worker.stopped, false);
});

test("an idle worker fails once and a retry gets a fresh worker", async (t) => {
  const { job, observer, events, workers, flush } = setup(t);
  job.run(settings, observer);
  await flush();
  const worker = workers[0];
  t.mock.timers.tick(100_000);
  worker.reply({ progress: 10 });
  t.mock.timers.tick(119_999);
  assert.equal(worker.stopped, false);
  t.mock.timers.tick(1);
  assert.equal(worker.stopped, true);
  assert.deepEqual(events, [10, "failed"]);
  job.run(settings, observer);
  await flush();
  worker.reply(result);
  worker.dispatchEvent(new Event("messageerror"));
  assert.ok("image" in workers[1].messages[0]);
  workers[1].reply(result);
  t.mock.timers.tick(120_000);
  assert.deepEqual(events, [10, "failed", "done"]);
  assert.equal(workers[1].stopped, false);
});

test("cancelled jobs cannot time out during the next run", async (t) => {
  const { job, observer, events, workers, flush } = setup(t);
  const cancel = job.run(settings, observer);
  await flush();
  cancel();
  t.mock.timers.tick(120_000);
  assert.ok(workers[0].stopped);
  assert.deepEqual(events, []);
});

test("repeated or decreasing progress cannot keep stalled work alive", async (t) => {
  const { job, observer, events, workers, flush } = setup(t);
  job.run(settings, observer);
  await flush();
  const worker = workers[0];
  worker.reply({ progress: 10 });
  t.mock.timers.tick(60_000);
  worker.reply({ progress: 10 });
  worker.reply({ progress: 9 });
  t.mock.timers.tick(60_000);
  assert.deepEqual(events, [10, "failed"]);
  assert.ok(worker.stopped);
});

test("undo and redo reuse their own bitmap without changing the worker's match", async (t) => {
  const { job, observer, workers, flush } = setup(t);
  const completed: unknown[] = [];
  const watch = {
    ...observer,
    complete: (pattern: unknown, original: ImageData) => {
      assert.equal(original, image);
      completed.push(pattern);
    },
  };
  const changed = { ...settings, numColors: 13 };
  const other = { ...result, pixelIndices: result.pixelIndices.slice() };
  job.run(settings, watch);
  await flush();
  workers[0].reply(result);
  job.run(changed, watch);
  await flush();
  workers[1].reply(other);

  for (const [edit, expected] of [
    [settings, result],
    [changed, other],
    [settings, result],
  ] as const) {
    job.run(edit, watch);
    await flush();
    assert.equal(completed.at(-1), expected);
    assert.equal(workers.length, 2);
    assert.equal(workers[1].messages.length, 1);
  }
  // The worker still has 13 colors. A detail edit on the restored 12-color
  // result must send the original bitmap and start a fresh match.
  job.run({ ...settings, detailThreshold: 6 }, watch);
  await flush();
  assert.ok(workers[1].stopped);
  assert.ok("image" in workers[2].messages[0]);
  assert.equal(completed.length, 5);
});

test("cancel, least-recent eviction, explicit retry and disposal invalidate history work", async (t) => {
  const { job, observer, workers, flush, events } = setup(t);
  const entries = Array.from({ length: 7 }, (_, i) => ({
    ...settings,
    detailThreshold: i + 1,
  }));
  for (const entry of entries.slice(0, 6)) {
    job.run(entry, observer);
    await flush();
    workers[0].reply(result);
  }
  const cancel = job.run(entries[0], observer);
  cancel();
  await flush();
  assert.equal(events.length, 6);
  job.run(entries[0], observer);
  await flush();
  assert.equal(events.length, 7);
  job.run(entries[6], observer);
  await flush();
  workers[0].reply(result);
  job.run(entries[1], observer);
  await flush();
  assert.equal(workers[0].messages.length, 8);
  workers[0].reply(result);
  job.run({ ...entries[1] }, observer);
  await flush();
  assert.equal(workers[0].messages.length, 9);
  workers[0].reply(result);
  job.dispose();
  job.run(entries[1], observer);
  await flush();
  assert.equal(workers.length, 2);
  assert.ok("image" in workers[1].messages[0]);
});

test("skip result caching when two bitmaps would exceed the history budget", async (t) => {
  const grid = { ...size, width: 1280, height: 1024 };
  const count = grid.width * grid.height;
  const original = new ImageData(
    new Uint8ClampedArray(4 * count),
    grid.width,
    grid.height
  );
  const { job, observer, workers, flush } = setup(
    t,
    async () => original,
    grid
  );
  job.run(settings, observer);
  await flush();
  workers[0].reply({
    width: grid.width,
    height: grid.height,
    imageData: original,
    pixelIndices: new Uint8Array(count),
    colors: [{ ...result.colors[0], count }],
    availableThreads: [],
  });
  job.run(settings, observer);
  await flush();
  assert.equal(workers[0].messages.length, 2);
  assert.ok(!("image" in workers[0].messages[1]));
});
