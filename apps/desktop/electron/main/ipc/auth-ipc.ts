/**
 * The duck-pi account channel.
 *
 * One channel for every account action (login, register, email code,
 * refresh, logout, current user): the renderer owns the session and the UI,
 * the main process only makes the HTTPS call the renderer's CSP forbids.
 * Nothing is stored here, and the log line carries the action and outcome
 * only — never a credential, token, or server message.
 */
import { IPC, type AuthRequest } from "@pi-desktop/shared";
import { performAuthRequest } from "../auth-client";
import type { Logger } from "../logger";
import type { IpcRegistrar } from "./types";

export type AuthIpcDependencies = {
  registrar: IpcRegistrar;
  logger: Pick<Logger, "app">;
};

export function registerAuthIpc({ registrar, logger }: AuthIpcDependencies): void {
  registrar.handle(IPC.invoke.authRequest, async (request: unknown) => {
    const result = await performAuthRequest(request as AuthRequest);
    const action =
      request && typeof request === "object" && "action" in request
        ? String((request as { action?: unknown }).action ?? "")
        : "";
    logger.app("auth", result.ok ? "info" : "warn", "Account request", {
      data: {
        action,
        ok: result.ok,
        ...(result.ok
          ? {}
          : { code: result.code, status: result.status, network: result.network === true }),
      },
    });
    return result;
  });
}
