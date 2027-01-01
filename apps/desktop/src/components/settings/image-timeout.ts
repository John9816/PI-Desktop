/**
 * The per-image timeout field lives in seconds; `settings.imageGeneration`
 * stores milliseconds. These bounds mirror IMAGE_GENERATION_TIMEOUT_MIN_MS /
 * MAX_MS so the settings page and the runtime accept the same values.
 */
import {
  IMAGE_GENERATION_TIMEOUT_MAX_MS,
  IMAGE_GENERATION_TIMEOUT_MIN_MS,
  IMAGE_GENERATION_TIMEOUT_MS,
} from "@pi-desktop/shared";

export const IMAGE_TIMEOUT_MIN_SECONDS = Math.ceil(IMAGE_GENERATION_TIMEOUT_MIN_MS / 1000);
export const IMAGE_TIMEOUT_MAX_SECONDS = Math.floor(IMAGE_GENERATION_TIMEOUT_MAX_MS / 1000);
export const IMAGE_TIMEOUT_DEFAULT_SECONDS = Math.round(IMAGE_GENERATION_TIMEOUT_MS / 1000);

export type ImageTimeoutInputResult =
  | { kind: "invalid" }
  | { kind: "unchanged" }
  | { kind: "commit"; timeoutMs: number | undefined };

/**
 * Interpret the timeout field's draft: an empty field clears the override and
 * falls back to the default; a whole number of seconds inside the shared
 * bounds becomes milliseconds. Anything else is refused, never clamped.
 */
export function interpretImageTimeoutInput(
  draft: string,
  currentMs: number | undefined,
): ImageTimeoutInputResult {
  const trimmed = draft.trim();
  const currentSeconds = Math.round((currentMs ?? IMAGE_GENERATION_TIMEOUT_MS) / 1000);
  if (trimmed === "") {
    return currentMs === undefined
      ? { kind: "unchanged" }
      : { kind: "commit", timeoutMs: undefined };
  }
  if (!/^\d+$/.test(trimmed)) return { kind: "invalid" };
  const seconds = Number(trimmed);
  if (seconds < IMAGE_TIMEOUT_MIN_SECONDS || seconds > IMAGE_TIMEOUT_MAX_SECONDS) {
    return { kind: "invalid" };
  }
  if (seconds === currentSeconds) return { kind: "unchanged" };
  return { kind: "commit", timeoutMs: seconds * 1000 };
}
