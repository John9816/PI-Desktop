/**
 * duck-pi account sign-in against the owner's navigation-site backend
 * (default https://api.751152.xyz). The renderer never talks to that server
 * directly — its CSP forbids it — so every call crosses one IPC channel and
 * the main process performs the HTTPS request. These are the wire shapes
 * both sides agree on; the backend wraps every reply in
 * `{ code, message, data }` with `code === 0` for success.
 */

/** Default account server; the user may point the client elsewhere. */
export const DEFAULT_AUTH_API_BASE = "https://api.751152.xyz";

/** `POST /api/auth/login|register|refresh` success payload. */
export type AuthLoginResult = {
  token: string;
  tokenType: string;
  expiresInMinutes: number;
  refreshToken: string;
  username: string;
  role: string;
};

/** `GET /api/user/me` success payload. */
export type AuthCurrentUser = {
  id?: number;
  username: string;
  email?: string;
  role: string;
  enabled?: boolean;
  avatarUrl?: string | null;
};

/** `POST /api/auth/email-code|password-reset/email-code` success payload. */
export type AuthEmailCodeResult = {
  resendAfterSeconds: number;
  expiresInSeconds: number;
};

/**
 * One account-server call, as the renderer asks the main process to make it.
 * `baseUrl` travels with every request so the main process stays stateless
 * about which server the user configured.
 */
export type AuthRequest =
  | {
      action: "login";
      baseUrl: string;
      /** Exactly one of username/email is set, matching what the user typed. */
      username?: string;
      email?: string;
      password: string;
    }
  | {
      action: "register";
      baseUrl: string;
      username: string;
      email: string;
      password: string;
      verificationCode: string;
    }
  | { action: "emailCode"; baseUrl: string; email: string }
  | { action: "passwordResetCode"; baseUrl: string; email: string }
  | {
      action: "passwordReset";
      baseUrl: string;
      email: string;
      verificationCode: string;
      newPassword: string;
    }
  | { action: "refresh"; baseUrl: string; refreshToken: string }
  | { action: "logout"; baseUrl: string; refreshToken: string }
  | { action: "me"; baseUrl: string; token: string };

/**
 * Outcome of an account-server call. Failures are values, not throws, so the
 * renderer can tell "the server refused" (show its message, drop the
 * session) apart from "the server could not be reached" (keep the session,
 * retry later) without parsing error strings.
 */
export type AuthResponse<T = unknown> =
  | { ok: true; data: T }
  | {
      ok: false;
      /** Backend business code (`code` in the envelope), when it sent one. */
      code?: number;
      /** HTTP status, when a response arrived at all. */
      status?: number;
      /** Server-provided message, or a local description of the failure. */
      message: string;
      /** True when no response arrived (offline, DNS, timeout, refused). */
      network?: boolean;
    };
