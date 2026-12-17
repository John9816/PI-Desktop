/**
 * duck-pi account session: what is persisted, and the validation the
 * sign-in form mirrors from the backend. Pure functions over an injectable
 * storage so the rules are unit-testable without a renderer.
 *
 * The session lives in renderer `localStorage`, like the other
 * presentation-level preferences (startup guide, update cards): it is this
 * window's sign-in, not host state. The access token is short-lived and the
 * refresh token is revocable server-side on sign-out; neither is ever
 * logged or shown.
 */
import type { AuthLoginResult } from "@pi-desktop/shared";

export const AUTH_SESSION_STORAGE_KEY = "duck-pi.auth.session.v1";
export const AUTH_API_BASE_STORAGE_KEY = "duck-pi.auth.apiBase.v1";
export const AUTH_BANNER_DISMISSED_STORAGE_KEY = "duck-pi.auth.bannerDismissed.v1";

export type AuthSession = {
  token: string;
  refreshToken: string;
  username: string;
  email?: string;
  role: string;
  /** Epoch ms when the access token stops being accepted. */
  expiresAt: number;
  /** Server this session belongs to; a session never crosses servers. */
  baseUrl: string;
};

export type AuthStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function defaultAuthStorage(): AuthStorage | null {
  try {
    return typeof globalThis !== "undefined" && "localStorage" in globalThis
      ? globalThis.localStorage
      : null;
  } catch {
    return null;
  }
}

/** Build the persisted session from a login/register/refresh reply. */
export function sessionFromLogin(
  result: AuthLoginResult,
  baseUrl: string,
  now: number,
  previous?: AuthSession | null,
): AuthSession {
  const minutes =
    Number.isFinite(result.expiresInMinutes) && result.expiresInMinutes > 0
      ? result.expiresInMinutes
      : 0;
  return {
    token: result.token,
    refreshToken: result.refreshToken,
    username: result.username || previous?.username || "",
    ...(previous?.email ? { email: previous.email } : {}),
    role: result.role || previous?.role || "USER",
    expiresAt: now + minutes * 60_000,
    baseUrl,
  };
}

function isSession(value: unknown): value is AuthSession {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.token === "string" &&
    record.token.length > 0 &&
    typeof record.refreshToken === "string" &&
    record.refreshToken.length > 0 &&
    typeof record.username === "string" &&
    typeof record.role === "string" &&
    typeof record.expiresAt === "number" &&
    Number.isFinite(record.expiresAt) &&
    typeof record.baseUrl === "string" &&
    record.baseUrl.length > 0
  );
}

export function loadAuthSession(
  storage: AuthStorage | null = defaultAuthStorage(),
): AuthSession | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveAuthSession(
  session: AuthSession | null,
  storage: AuthStorage | null = defaultAuthStorage(),
): void {
  if (!storage) return;
  try {
    if (session) storage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session));
    else storage.removeItem(AUTH_SESSION_STORAGE_KEY);
  } catch {
    // A blocked or full localStorage must not break sign-in for this run.
  }
}

export function loadAuthApiBase(
  storage: AuthStorage | null = defaultAuthStorage(),
): string | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(AUTH_API_BASE_STORAGE_KEY);
    return raw && raw.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function saveAuthApiBase(
  baseUrl: string,
  storage: AuthStorage | null = defaultAuthStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(AUTH_API_BASE_STORAGE_KEY, baseUrl);
  } catch {
    // See saveAuthSession.
  }
}

export function loadAuthBannerDismissed(
  storage: AuthStorage | null = defaultAuthStorage(),
): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(AUTH_BANNER_DISMISSED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveAuthBannerDismissed(
  storage: AuthStorage | null = defaultAuthStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(AUTH_BANNER_DISMISSED_STORAGE_KEY, "1");
  } catch {
    // See saveAuthSession.
  }
}

/** Refresh a little before the access token actually expires. */
export const AUTH_REFRESH_SKEW_MS = 60_000;

export function accessTokenNeedsRefresh(
  session: AuthSession,
  now: number,
  skewMs: number = AUTH_REFRESH_SKEW_MS,
): boolean {
  return now >= session.expiresAt - skewMs;
}

/**
 * The backend only registers QQ mailboxes and @751152.xyz addresses
 * (RegisterRequest's pattern); mirror it so the form can say so before a
 * round trip instead of relaying a validation error.
 */
const REGISTER_EMAIL_PATTERN =
  /^(?:[1-9]\d{4,10}@qq\.com|[a-z0-9][a-z0-9._-]{0,63}@751152\.xyz)$/i;

export function isRegisterableEmail(email: string): boolean {
  return REGISTER_EMAIL_PATTERN.test(email.trim());
}

export function isValidUsername(username: string): boolean {
  const length = Array.from(username.trim()).length;
  return length >= 3 && length <= 50;
}

export function isValidPassword(password: string): boolean {
  return password.length >= 6 && password.length <= 64;
}

/** Login accepts a username or an email; the "@" decides which field. */
export function loginIdentifierFields(identifier: string): {
  username?: string;
  email?: string;
} {
  const trimmed = identifier.trim();
  return trimmed.includes("@") ? { email: trimmed } : { username: trimmed };
}
