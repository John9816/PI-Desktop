import { describe, expect, it } from "vitest";
import {
  ToolRetryBudget,
  toolCallSignature,
  toolRetryMaxFailures,
} from "./tool-retry-budget.js";

describe("ToolRetryBudget", () => {
  it("counts consecutive failures of the identical call up to the cap", () => {
    const budget = new ToolRetryBudget(3);
    const params = { command: "npm test" };
    expect(budget.isExhausted("parent", "Bash", params)).toBe(false);
    expect(budget.record("parent", "Bash", params, { ok: false })).toBe(1);
    expect(budget.record("parent", "Bash", params, { ok: false })).toBe(2);
    expect(budget.isExhausted("parent", "Bash", params)).toBe(false);
    expect(budget.record("parent", "Bash", params, { ok: false })).toBe(3);
    expect(budget.isExhausted("parent", "Bash", params)).toBe(true);
  });

  it("does not punish changed arguments, other tools, or other owners", () => {
    const budget = new ToolRetryBudget(1);
    budget.record("parent", "Bash", { command: "npm test" }, { ok: false });
    expect(budget.isExhausted("parent", "Bash", { command: "npm run build" }))
      .toBe(false);
    expect(budget.isExhausted("parent", "Read", { command: "npm test" }))
      .toBe(false);
    expect(budget.isExhausted("delegate-1", "Bash", { command: "npm test" }))
      .toBe(false);
  });

  it("ignores argument key order when identifying a call", () => {
    expect(toolCallSignature("parent", "Bash", { a: 1, b: { c: 2, d: 3 } }))
      .toBe(toolCallSignature("parent", "Bash", { b: { d: 3, c: 2 }, a: 1 }));
  });

  it("clears on success, on owner clear, and on reset; denials never count", () => {
    const budget = new ToolRetryBudget(2);
    const params = { path: "x.txt" };
    budget.record("parent", "Read", params, { ok: false, denied: true });
    expect(budget.failureCount("parent", "Read", params)).toBe(0);
    budget.record("parent", "Read", params, { ok: false });
    budget.record("parent", "Read", params, { ok: true });
    expect(budget.failureCount("parent", "Read", params)).toBe(0);

    budget.record("parent", "Read", params, { ok: false });
    budget.record("other", "Read", params, { ok: false });
    budget.clearOwner("parent");
    expect(budget.failureCount("parent", "Read", params)).toBe(0);
    expect(budget.failureCount("other", "Read", params)).toBe(1);
    budget.reset();
    expect(budget.failureCount("other", "Read", params)).toBe(0);
  });

  it("is disabled at a zero cap and reads the cap from the environment", () => {
    const budget = new ToolRetryBudget(0);
    for (let i = 0; i < 10; i++) {
      budget.record("parent", "Bash", { command: "x" }, { ok: false });
    }
    expect(budget.isExhausted("parent", "Bash", { command: "x" })).toBe(false);
    expect(toolRetryMaxFailures({ PI_TOOL_RETRY_MAX_FAILURES: "2" })).toBe(2);
    expect(toolRetryMaxFailures({ PI_TOOL_RETRY_MAX_FAILURES: "0" })).toBe(0);
    expect(toolRetryMaxFailures({ PI_TOOL_RETRY_MAX_FAILURES: "junk" })).toBe(5);
    expect(toolRetryMaxFailures({})).toBe(5);
  });
});
