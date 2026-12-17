import { describe, expect, it } from "vitest";
import { cacheRetentionFromEnv, withCacheRetention } from "./cache-retention.js";

describe("cacheRetentionFromEnv", () => {
  it("reads long/short/none, ignores anything else", () => {
    expect(cacheRetentionFromEnv({ PI_CACHE_RETENTION: "long" })).toBe("long");
    expect(cacheRetentionFromEnv({ PI_CACHE_RETENTION: " Long " })).toBe("long");
    expect(cacheRetentionFromEnv({ PI_CACHE_RETENTION: "none" })).toBe("none");
    expect(cacheRetentionFromEnv({ PI_CACHE_RETENTION: "forever" })).toBeUndefined();
    expect(cacheRetentionFromEnv({})).toBeUndefined();
  });

  it("never overrides an explicit retention", () => {
    expect(withCacheRetention({ cacheRetention: "none" }, { PI_CACHE_RETENTION: "long" }))
      .toEqual({ cacheRetention: "none" });
    expect(withCacheRetention({}, { PI_CACHE_RETENTION: "long" }))
      .toEqual({ cacheRetention: "long" });
    expect(withCacheRetention({}, {})).toEqual({});
  });
});
