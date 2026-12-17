/**
 * duck-pi account client, main-process side.
 *
 * The renderer cannot call the account server itself (its CSP allows no
 * remote `connect-src`, and a `file://` origin would fail CORS anyway), so
 * sign-in crosses IPC and this module makes the HTTPS request. It is a thin,
 * stateless translator: one `AuthRequest` in, one `AuthResponse` out, with
 * the backend's `{ code, message, data }` envelope unwrapped. Session
 * storage and refresh scheduling live in the renderer, next to the UI that
 * owns them; nothing here persists a token or a password.
 *
 * Credentials cross this module only inside the request body. Failure text
 * returned to the renderer is the server's own message (or a local
 * description of a transport failure) — never an echo of what was sent.
 */
import type { AuthRequest, AuthResponse } from "@pi-desktop/shared";

export const AUTH_REQUEST_TIMEOUT_MS = 20_000;

/** Longest server message echoed back to the sign-in dialog. */
const MAX_MESSAGE_LENGTH = 300;

export type AuthClientOptions = {
  /** Test seam; defaults to the global fetch. */
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

type WireCall = {
  method: "GET" | "POST";
  path: string;
  body?: Record<string, unknown>;
  token?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringField(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  return typeof value === "string" ? value : "";
}

/**
 * The account server the user configured, or null when it is not one this
 * client may send a password to: HTTPS anywhere, plain HTTP only on
 * loopback (a locally running backend during development). A path prefix is
 * kept, so `https://example.com/api-host` style mounts keep working.
 */
export function normalizeAuthBaseUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  const loopback =
    url.hostname === "localhost" ||
    url.hostname === "127.0.0.1" ||
    url.hostname === "::1" ||
    url.hostname === "[::1]";
  if (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) {
    return null;
  }
  if (url.username || url.password) return null;
  const path = url.pathname.replace(/\/+$/, "");
  return `${url.origin}${path}`;
}

/** Translate a renderer request into the backend's wire call, or null. */
function toWireCall(request: Record<string, unknown>): WireCall | null {
  switch (request.action) {
    case "login": {
      const password = stringField(request, "password");
      const username = stringField(request, "username").trim();
      const email = stringField(request, "email").trim();
      if (!password || (!username && !email)) return null;
      return {
        method: "POST",
        path: "/api/auth/login",
        body: email ? { email, password } : { username, password },
      };
    }
    case "register": {
      const username = stringField(request, "username").trim();
      const email = stringField(request, "email").trim();
      const password = stringField(request, "password");
      const verificationCode = stringField(request, "verificationCode").trim();
      if (!username || !email || !password || !verificationCode) return null;
      return {
        method: "POST",
        path: "/api/auth/register",
        body: { username, email, password, verificationCode },
      };
    }
    case "emailCode": {
      const email = stringField(request, "email").trim();
      if (!email) return null;
      return { method: "POST", path: "/api/auth/email-code", body: { email } };
    }
    case "passwordResetCode": {
      const email = stringField(request, "email").trim();
      if (!email) return null;
      return {
        method: "POST",
        path: "/api/auth/password-reset/email-code",
        body: { email },
      };
    }
    case "passwordReset": {
      const email = stringField(request, "email").trim();
      const verificationCode = stringField(request, "verificationCode").trim();
      const newPassword = stringField(request, "newPassword");
      if (!email || !verificationCode || !newPassword) return null;
      return {
        method: "POST",
        path: "/api/auth/password-reset/confirm",
        body: { email, verificationCode, newPassword },
      };
    }
    case "refresh": {
      const refreshToken = stringField(request, "refreshToken");
      if (!refreshToken) return null;
      return {
        method: "POST",
        path: "/api/auth/refresh",
        body: { refreshToken },
      };
    }
    case "logout": {
      const refreshToken = stringField(request, "refreshToken");
      if (!refreshToken) return null;
      return {
        method: "POST",
        path: "/api/auth/logout",
        body: { refreshToken },
      };
    }
    case "me": {
      const token = stringField(request, "token");
      if (!token) return null;
      return { method: "GET", path: "/api/user/me", token };
    }
    default:
      return null;
  }
}

function failure(
  message: string,
  extra: { code?: number; status?: number; network?: boolean } = {},
): AuthResponse {
  return { ok: false, message: message.slice(0, MAX_MESSAGE_LENGTH), ...extra };
}

/**
 * Make one account-server call. Never throws: every outcome the renderer
 * must distinguish (refused vs unreachable) is in the returned value.
 */
export async function performAuthRequest(
  request: AuthRequest | unknown,
  options: AuthClientOptions = {},
): Promise<AuthResponse> {
  if (!isRecord(request)) return failure("Invalid account request.");
  const baseUrl = normalizeAuthBaseUrl(request.baseUrl);
  if (!baseUrl) {
    return failure(
      "The account server address must be an https:// URL (http:// is only allowed for localhost).",
    );
  }
  const call = toWireCall(request);
  if (!call) return failure("Invalid account request.");

  const doFetch = options.fetchImpl ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? AUTH_REQUEST_TIMEOUT_MS;
  let response: Response;
  try {
    response = await doFetch(`${baseUrl}${call.path}`, {
      method: call.method,
      headers: {
        accept: "application/json",
        ...(call.body ? { "content-type": "application/json" } : {}),
        ...(call.token ? { authorization: `Bearer ${call.token}` } : {}),
      },
      ...(call.body ? { body: JSON.stringify(call.body) } : {}),
      signal: AbortSignal.timeout(timeoutMs),
      redirect: "error",
    });
  } catch (error) {
    const timedOut =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");
    return failure(
      timedOut
        ? "The account server did not answer in time."
        : "Could not reach the account server.",
      { network: true },
    );
  }

  const text = await response.text().catch(() => "");
  let envelope: unknown = null;
  try {
    envelope = text ? JSON.parse(text) : null;
  } catch {
    envelope = null;
  }
  if (!isRecord(envelope) || typeof envelope.code !== "number") {
    return failure(
      response.ok
        ? "The account server sent an unexpected reply."
        : `The account server answered HTTP ${response.status}.`,
      { status: response.status },
    );
  }
  const message =
    typeof envelope.message === "string" && envelope.message.trim()
      ? envelope.message.trim()
      : "";
  if (envelope.code !== 0) {
    return failure(message || "The account server refused the request.", {
      code: envelope.code,
      status: response.status,
    });
  }
  return { ok: true, data: envelope.data ?? null };
}
