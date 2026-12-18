import { createHash } from "node:crypto";

/**
 * Tool-retry budget, counted separately from provider retries (duck-pi).
 *
 * Provider failures already have their own bounded counters (429 and
 * transient, see claimProviderRetry in runtime.ts) and never touch this
 * module. Tool failures had no general cap: only Edit/patch commands were
 * guarded (mutation-recovery.ts), so a model could re-issue the identical
 * failing Bash/plugin/MCP call for a whole run, burning a provider round
 * trip each time. This guard counts consecutive failures of the *identical*
 * call (same owner, tool, and arguments) within one run; once the cap is
 * reached the call is refused locally instead of executed again. Changing
 * the arguments is a new signature and is never punished, a success clears
 * that signature, and a landed write clears the owner's history because
 * the environment the failing call ran against has changed.
 *
 * Only a hash of the arguments is retained, never the arguments themselves.
 * PI_TOOL_RETRY_MAX_FAILURES overrides the cap; 0 disables the guard.
 */
export const DEFAULT_TOOL_RETRY_MAX_FAILURES = 5;

/** Bound retained signatures so a long run cannot grow the map without limit. */
const MAX_TRACKED_SIGNATURES = 256;

export function toolRetryMaxFailures(
  env: NodeJS.ProcessEnv = process.env,
): number {
  const raw = Number(env.PI_TOOL_RETRY_MAX_FAILURES);
  return Number.isFinite(raw) && raw >= 0
    ? Math.floor(raw)
    : DEFAULT_TOOL_RETRY_MAX_FAILURES;
}

/** Stable stringify: object key order must not change a call's identity. */
function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "undefined";
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, entry]) => entry !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries
    .map(([key, entry]) => `${JSON.stringify(key)}:${stableStringify(entry)}`)
    .join(",")}}`;
}

export function toolCallSignature(
  owner: string,
  toolName: string,
  params: unknown,
): string {
  const digest = createHash("sha256")
    .update(stableStringify(params))
    .digest("hex")
    .slice(0, 16);
  return `${owner}\0${toolName}\0${digest}`;
}

export class ToolRetryBudget {
  private readonly failures = new Map<string, number>();

  constructor(
    private readonly maxFailures: number = toolRetryMaxFailures(),
  ) {}

  /** Consecutive failures recorded for this exact call in the current run. */
  failureCount(owner: string, toolName: string, params: unknown): number {
    return this.failures.get(toolCallSignature(owner, toolName, params)) ?? 0;
  }

  /** Whether this exact call has exhausted its retry budget. */
  isExhausted(owner: string, toolName: string, params: unknown): boolean {
    return (
      this.maxFailures > 0 &&
      this.failureCount(owner, toolName, params) >= this.maxFailures
    );
  }

  /**
   * Record one settled execution. Denied calls (permission refusals) are
   * not retries the model chose to repeat blindly, so they never count.
   * Returns the consecutive-failure count after recording.
   */
  record(
    owner: string,
    toolName: string,
    params: unknown,
    outcome: { ok: boolean; denied?: boolean },
  ): number {
    const signature = toolCallSignature(owner, toolName, params);
    if (outcome.ok) {
      this.failures.delete(signature);
      return 0;
    }
    if (outcome.denied === true || this.maxFailures <= 0) {
      return this.failures.get(signature) ?? 0;
    }
    const next = (this.failures.get(signature) ?? 0) + 1;
    // Re-insert so eviction drops the least recently failed signature.
    this.failures.delete(signature);
    this.failures.set(signature, next);
    while (this.failures.size > MAX_TRACKED_SIGNATURES) {
      const oldest = this.failures.keys().next().value;
      if (oldest === undefined) break;
      this.failures.delete(oldest);
    }
    return next;
  }

  /** A landed write changed the environment; forget the owner's failures. */
  clearOwner(owner: string): void {
    const prefix = `${owner}\0`;
    for (const signature of this.failures.keys()) {
      if (signature.startsWith(prefix)) this.failures.delete(signature);
    }
  }

  /** New run/prompt: the budget starts over, like the provider counters. */
  reset(): void {
    this.failures.clear();
  }
}

export function toolRetryExhaustedMessage(
  toolName: string,
  failures: number,
): string {
  return (
    `Stopped: ${toolName} with identical arguments already failed ` +
    `${failures} times in this run, so it was not executed again. ` +
    `Change the arguments or the approach, or report the blocker instead ` +
    `of retrying the same call.`
  );
}
