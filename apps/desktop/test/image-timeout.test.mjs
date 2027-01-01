/**
 * Settings > Models per-image timeout field: the draft (seconds) maps to the
 * stored milliseconds, empty clears the override, and out-of-range or
 * non-integer input is refused rather than clamped.
 */
import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";

register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));
const {
  IMAGE_TIMEOUT_MIN_SECONDS,
  IMAGE_TIMEOUT_MAX_SECONDS,
  IMAGE_TIMEOUT_DEFAULT_SECONDS,
  interpretImageTimeoutInput,
} = await import("../src/components/settings/image-timeout.ts");

test("the field bounds follow the shared per-image timeout bounds", () => {
  assert.equal(IMAGE_TIMEOUT_MIN_SECONDS, 30);
  assert.equal(IMAGE_TIMEOUT_MAX_SECONDS, 900);
  assert.equal(IMAGE_TIMEOUT_DEFAULT_SECONDS, 180);
});

test("a whole number of seconds becomes a millisecond override", () => {
  assert.deepEqual(interpretImageTimeoutInput("300", undefined), {
    kind: "commit",
    timeoutMs: 300_000,
  });
  assert.deepEqual(interpretImageTimeoutInput(" 45 ", 180_000), {
    kind: "commit",
    timeoutMs: 45_000,
  });
  assert.deepEqual(interpretImageTimeoutInput("900", 300_000), {
    kind: "commit",
    timeoutMs: 900_000,
  });
});

test("the default value and an empty field are distinguished from a change", () => {
  assert.deepEqual(interpretImageTimeoutInput("180", undefined), { kind: "unchanged" });
  assert.deepEqual(interpretImageTimeoutInput("300", 300_000), { kind: "unchanged" });
  assert.deepEqual(interpretImageTimeoutInput("", undefined), { kind: "unchanged" });
  assert.deepEqual(interpretImageTimeoutInput("", 300_000), {
    kind: "commit",
    timeoutMs: undefined,
  });
});

test("out-of-range and non-integer drafts are refused, not clamped", () => {
  for (const bad of ["29", "901", "0", "-5", "12.5", "abc", "6e2", "300s", "1,000"]) {
    assert.deepEqual(interpretImageTimeoutInput(bad, undefined), { kind: "invalid" }, bad);
  }
});
