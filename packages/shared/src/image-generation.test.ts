import { describe, expect, it } from "vitest";
import {
  IMAGE_BATCH_TIMEOUT_MS,
  IMAGE_GENERATION_TIMEOUT_MAX_MS,
  IMAGE_GENERATION_TIMEOUT_MIN_MS,
  IMAGE_GENERATION_TIMEOUT_MS,
  imageBatchTimeoutMs,
  parseImageGenerationBinding,
} from "./image-generation.js";

describe("image generation timeout configuration", () => {
  it("keeps the per-image override on the parsed binding", () => {
    expect(parseImageGenerationBinding({
      providerId: "provider",
      modelId: "gpt-image-2.5",
      timeoutMs: 300_000,
    })).toEqual({
      providerId: "provider",
      modelId: "gpt-image-2.5",
      timeoutMs: 300_000,
    });
  });

  it("omits the override when the bound does not set one", () => {
    const binding = parseImageGenerationBinding({ providerId: "provider", modelId: "m" });
    expect(binding).toEqual({ providerId: "provider", modelId: "m" });
    expect("timeoutMs" in binding!).toBe(false);
  });

  it("rejects overrides outside the supported bounds or not an integer", () => {
    for (const timeoutMs of [
      IMAGE_GENERATION_TIMEOUT_MIN_MS - 1,
      IMAGE_GENERATION_TIMEOUT_MAX_MS + 1,
      0,
      -1,
      60_000.5,
      "300000",
    ]) {
      expect(() => parseImageGenerationBinding({
        providerId: "provider",
        modelId: "m",
        timeoutMs,
      })).toThrow(/timeoutMs/);
    }
    expect(parseImageGenerationBinding({
      providerId: "provider",
      modelId: "m",
      timeoutMs: IMAGE_GENERATION_TIMEOUT_MIN_MS,
    })?.timeoutMs).toBe(IMAGE_GENERATION_TIMEOUT_MIN_MS);
    expect(parseImageGenerationBinding({
      providerId: "provider",
      modelId: "m",
      timeoutMs: IMAGE_GENERATION_TIMEOUT_MAX_MS,
    })?.timeoutMs).toBe(IMAGE_GENERATION_TIMEOUT_MAX_MS);
  });

  it("keeps the default batch budget and widens it with a longer per-image timeout", () => {
    expect(imageBatchTimeoutMs()).toBe(IMAGE_BATCH_TIMEOUT_MS);
    expect(IMAGE_BATCH_TIMEOUT_MS).toBe(950_000);
    expect(imageBatchTimeoutMs(IMAGE_GENERATION_TIMEOUT_MS)).toBe(950_000);
    expect(imageBatchTimeoutMs(300_000)).toBe(1_550_000);
    expect(imageBatchTimeoutMs(IMAGE_GENERATION_TIMEOUT_MAX_MS)).toBe(4_550_000);
  });
});
