import type { SimpleStreamOptions } from "@earendil-works/pi-ai";

/**
 * Prompt-cache retention from the environment (duck-pi, mirroring AIE).
 *
 * The cache_control breakpoints themselves (system prompt, last tool
 * definition, last conversation message) are placed by pi-ai's Anthropic
 * adapter, and its OpenAI-compatible layer adds them when the provider's
 * cacheControlFormat is "anthropic". What pi-desktop never set is the
 * retention tier, so every request used pi-ai's "short" default (5m TTL).
 * PI_CACHE_RETENTION=long opts into the 1h TTL on models that support it;
 * PI_CACHE_RETENTION=none disables prompt caching. An explicit
 * cacheRetention already on the options (compaction, cache warming) wins.
 */
export function cacheRetentionFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): SimpleStreamOptions["cacheRetention"] | undefined {
  const raw = env.PI_CACHE_RETENTION?.trim().toLowerCase();
  if (raw === "long" || raw === "short" || raw === "none") return raw;
  return undefined;
}

export function withCacheRetention(
  options: SimpleStreamOptions,
  env: NodeJS.ProcessEnv = process.env,
): SimpleStreamOptions {
  if (options.cacheRetention !== undefined) return options;
  const retention = cacheRetentionFromEnv(env);
  return retention ? { ...options, cacheRetention: retention } : options;
}
