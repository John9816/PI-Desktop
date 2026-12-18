import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";

register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));
const { scheduleIdlePrefetch } = await import("../src/lib/idle-prefetch.ts");

/** Manual idle scheduler: queued callbacks run only when flushed. */
function manualScheduler() {
  const queue = [];
  return {
    schedule(callback) {
      queue.push(callback);
      return () => {
        const index = queue.indexOf(callback);
        if (index >= 0) queue.splice(index, 1);
      };
    },
    flush() {
      queue.splice(0).forEach((callback) => callback());
    },
    get pending() {
      return queue.length;
    },
  };
}

const tick = () => new Promise((resolve) => setImmediate(resolve));

test("prefetches sequentially, one loader per idle slot", async () => {
  const scheduler = manualScheduler();
  const loaded = [];
  scheduleIdlePrefetch(
    [
      async () => loaded.push("a"),
      async () => loaded.push("b"),
    ],
    scheduler.schedule,
  );
  assert.deepEqual(loaded, []);
  scheduler.flush();
  await tick();
  assert.deepEqual(loaded, ["a"]);
  assert.equal(scheduler.pending, 1);
  scheduler.flush();
  await tick();
  assert.deepEqual(loaded, ["a", "b"]);
  assert.equal(scheduler.pending, 0);
});

test("a failed prefetch does not stop the rest", async () => {
  const scheduler = manualScheduler();
  const loaded = [];
  scheduleIdlePrefetch(
    [
      async () => {
        throw new Error("chunk failed");
      },
      async () => loaded.push("b"),
    ],
    scheduler.schedule,
  );
  scheduler.flush();
  await tick();
  scheduler.flush();
  await tick();
  assert.deepEqual(loaded, ["b"]);
});

test("cancel stops pending and future prefetches", async () => {
  const scheduler = manualScheduler();
  const loaded = [];
  const cancel = scheduleIdlePrefetch(
    [async () => loaded.push("a"), async () => loaded.push("b")],
    scheduler.schedule,
  );
  cancel();
  scheduler.flush();
  await tick();
  assert.deepEqual(loaded, []);
});
