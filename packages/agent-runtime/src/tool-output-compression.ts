import type { ImageContent, TextContent } from "@earendil-works/pi-ai";
import { truncateTextWithMarker } from "./agent-messages.js";

/**
 * Tool-output compression (duck-pi, mirroring AIE's RTK-style trim).
 *
 * The bash tool already caps its own output, but it keeps only the tail:
 * the head (the command echo, the first error, the table header) is gone
 * before the result reaches the model, and non-bash tools have no cap at
 * this layer at all. Here, any tool result whose text exceeds the budget
 * is cut in the middle instead — head and tail survive, and the marker
 * names how much was dropped so the model knows to re-run narrower
 * instead of trusting a silently shortened result.
 *
 * Budget is per result, in characters. PI_TOOL_OUTPUT_MAX_CHARS overrides;
 * 0 disables. Image blocks are never touched.
 */
export const DEFAULT_TOOL_OUTPUT_MAX_CHARS = 30_000;

export function toolOutputMaxChars(env: NodeJS.ProcessEnv = process.env): number {
  const raw = Number(env.PI_TOOL_OUTPUT_MAX_CHARS);
  return Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : DEFAULT_TOOL_OUTPUT_MAX_CHARS;
}

export function compressToolContent(
  content: readonly (TextContent | ImageContent)[],
  maxChars: number = toolOutputMaxChars(),
): (TextContent | ImageContent)[] | undefined {
  if (maxChars <= 0) return undefined;
  const total = content.reduce(
    (sum, block) => sum + (block.type === "text" ? block.text.length : 0),
    0,
  );
  if (total <= maxChars) return undefined;
  let budget = maxChars;
  let changed = false;
  const next = content.map((block) => {
    if (block.type !== "text") return block;
    // Each text block gets a share of the remaining budget proportional to
    // its size, so one huge block cannot evict the others entirely.
    const share = Math.max(0, Math.floor((block.text.length / total) * maxChars));
    const allowance = Math.min(block.text.length, Math.max(share, 0), budget);
    budget -= allowance;
    if (block.text.length <= allowance) return block;
    changed = true;
    const dropped = block.text.length - allowance;
    const marker = `\n…[${dropped} chars truncated]…\n`;
    return { ...block, text: truncateTextWithMarker(block.text, Math.max(allowance, marker.length), marker) };
  });
  return changed ? next : undefined;
}
