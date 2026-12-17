import { describe, expect, it } from "vitest";
import { compressToolContent, toolOutputMaxChars } from "./tool-output-compression.js";

describe("compressToolContent", () => {
  it("keeps head and tail, marks the cut", () => {
    const text = `HEAD${"x".repeat(1000)}TAIL`;
    const out = compressToolContent([{ type: "text", text }], 200);
    expect(out).toBeDefined();
    const result = (out![0] as { text: string }).text;
    expect(result.startsWith("HEAD")).toBe(true);
    expect(result.endsWith("TAIL")).toBe(true);
    expect(result).toContain("chars truncated");
    expect(result.length).toBeLessThanOrEqual(200);
  });

  it("leaves small results and images alone", () => {
    expect(compressToolContent([{ type: "text", text: "ok" }], 200)).toBeUndefined();
    expect(compressToolContent(
      [{ type: "image", data: "abc", mimeType: "image/png" }], 1,
    )).toBeUndefined();
    expect(compressToolContent([{ type: "text", text: "x".repeat(500) }], 0)).toBeUndefined();
  });

  it("reads the budget from the environment", () => {
    expect(toolOutputMaxChars({ PI_TOOL_OUTPUT_MAX_CHARS: "5000" })).toBe(5000);
    expect(toolOutputMaxChars({ PI_TOOL_OUTPUT_MAX_CHARS: "0" })).toBe(0);
    expect(toolOutputMaxChars({ PI_TOOL_OUTPUT_MAX_CHARS: "junk" })).toBe(30_000);
    expect(toolOutputMaxChars({})).toBe(30_000);
  });
});
