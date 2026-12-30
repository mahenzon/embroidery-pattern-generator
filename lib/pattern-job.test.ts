import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { createPatternJob } from "./pattern-job";
import type { PatternRequest } from "./pattern.worker";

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

function setup(t: TestContext, sample = async () => image) {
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
  const job = createPatternJob(size, sample);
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
    {},
    { ...result, height: 1 },
    { ...result, imageData: new ImageData(new Uint8ClampedArray(400), 20, 5) },
    { ...result, pixelIndices: new Uint8Array(99) },
    { ...result, availableThreads: [null] },
    { ...result, availableThreads: result.colors },
    { ...result, availableThreads: [thread, thread] },
    { ...result, colors: [thread, thread] },
    { ...result, colors: [{ ...result.colors[0], count: 99 }] },
    { ...result, colors: new Array(1) },
  ]) {
    events.length = 0;
    const completion = Promise.withResolvers<void>();
    job.run(settings, {
      ...observer,
      complete: () => {
        observer.complete();
        completion.resolve();
      },
      fail: () => completion.reject(new Error("Retry failed")),
    });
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
