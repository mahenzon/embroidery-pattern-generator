import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { createPatternJob } from "./pattern-job";
import type { PatternRequest, PatternResponse } from "./pattern.worker";

const size = {
  width: 10,
  height: 10,
  canvasCount: 14 as const,
  canvasColor: { r: 252, g: 251, b: 248 },
  embroiderCanvas: false,
};
const settings = { numColors: 12, detailThreshold: 4, colorFrequencies: {} };

function setup(t: TestContext, sample = async () => ({}) as ImageData) {
  const workers: TestWorker[] = [];
  class TestWorker extends EventTarget {
    messages: PatternRequest[] = [];
    stopped = false;
    onmessage?: (event: MessageEvent<Partial<PatternResponse>>) => void;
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
    reply(data: Partial<PatternResponse>) {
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
  first.reply({ width: 10 });
  job.run({ ...settings, detailThreshold: 7 }, observer);
  await flush();
  assert.equal(workers.length, 1);
  assert.deepEqual(first.messages[1], {
    options: { minIslandSize: 7, colorFrequencies: {} },
  });
  first.reply({ width: 10 });
  job.run({ ...settings, standardOnly: true }, observer);
  await flush();
  assert.ok(first.stopped);
  assert.ok("image" in workers[1].messages[0]);
  workers[1].reply({ width: 10 });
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
  workers[0].reply({ width: 10 });
  await flush();
  assert.equal(workers.length, 2);
  assert.ok(workers[0].stopped);
  const request = workers[1].messages[0];
  assert.ok("image" in request && request.numColors === 6);
  workers[1].reply({ width: 10 });
  assert.deepEqual(events, [10, "done"]);
});

test("a rejected grid can be sampled again on retry", async (t) => {
  let attempts = 0;
  const { job, observer, events, workers, flush } = setup(t, async () => {
    if (++attempts === 1) throw new Error("decode");
    return {} as ImageData;
  });
  job.run(settings, observer);
  await flush();
  assert.deepEqual(events, ["failed"]);
  job.run(settings, observer);
  await flush();
  workers[0].reply({ width: 10 });
  assert.deepEqual(events, ["failed", "done"]);
});
