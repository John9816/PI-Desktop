/**
 * duck-pi account state for the renderer: one small external store (the
 * `useSyncExternalStore` idiom `lib/blocking-overlay` already uses) holding
 * the session, the configured server, and whether the sign-in dialog is up.
 * Sidebar, banner, and dialog all read it; none of them owns a copy.
 *
 * Sign-in is mandatory: AuthGate renders the sign-in screen instead of the
 * shell until a session is active. Startup restores a saved session
 * immediately, verifies or refreshes it in the background, and only drops it
 * when the server positively refuses it — a network failure keeps the
 * session, because being offline is not being signed out.
 */
import { useSyncExternalStore } from "react";
import {
  DEFAULT_AUTH_API_BASE,
  type AuthCurrentUser,
  type AuthEmailCodeResult,
  type AuthLoginResult,
  type AuthResponse,
} from "@pi-desktop/shared";
import { api } from "../../lib/api";
import {
  accessTokenNeedsRefresh,
  loadAuthApiBase,
  loadAuthBannerDismissed,
  loadAuthSession,
  loginIdentifierFields,
  saveAuthApiBase,
  saveAuthBannerDismissed,
  saveAuthSession,
  sessionFromLogin,
  type AuthSession,
} from "./auth-session";

export type AuthStatus = "restoring" | "signedOut" | "signedIn";

export type AuthState = {
  status: AuthStatus;
  session: AuthSession | null;
  baseUrl: string;
  dialogOpen: boolean;
  dialogMode: "login" | "register" | "reset";
  bannerDismissed: boolean;
  /** Set when startup found the saved session refused by the server. */
  sessionExpired: boolean;
};

let state: AuthState = {
  status: "restoring",
  session: null,
  baseUrl: DEFAULT_AUTH_API_BASE,
  dialogOpen: false,
  dialogMode: "login",
  bannerDismissed: false,
  sessionExpired: false,
};

const listeners = new Set<() => void>();
let refreshTimer: number | undefined;
let restoreStarted = false;

function setState(patch: Partial<AuthState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAuthState(): AuthState {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

export function getAuthState(): AuthState {
  return state;
}

/** Adopt a session (or clear it), persist it, and arm the refresh timer. */
function adoptSession(session: AuthSession | null): void {
  saveAuthSession(session);
  if (refreshTimer !== undefined) {
    window.clearTimeout(refreshTimer);
    refreshTimer = undefined;
  }
  setState({
    session,
    status: session ? "signedIn" : "signedOut",
    ...(session ? { sessionExpired: false } : {}),
  });
  if (session) scheduleRefresh(session);
}

function scheduleRefresh(session: AuthSession): void {
  const delay = session.expiresAt - 60_000 - Date.now();
  // setTimeout overflows past ~24.8 days; a token that long-lived simply
  // gets re-checked on the next launch instead.
  if (delay > 2_147_483_647) return;
  refreshTimer = window.setTimeout(
    () => {
      void refreshSession();
    },
    Math.max(delay, 0),
  );
}

/**
 * Exchange the refresh token for a fresh session. Returns false only when
 * the server refused (the session is then dropped); a network failure
 * keeps the current session and reports true so callers do not sign the
 * user out for being offline.
 */
async function refreshSession(): Promise<boolean> {
  const session = state.session;
  if (!session) return false;
  const result = await api
    .authRequest<AuthLoginResult>({
      action: "refresh",
      baseUrl: session.baseUrl,
      refreshToken: session.refreshToken,
    })
    .catch((): AuthResponse<AuthLoginResult> => ({
      ok: false,
      message: "",
      network: true,
    }));
  if (result.ok) {
    // The user may have signed out (or in as someone else) mid-flight.
    if (state.session?.refreshToken !== session.refreshToken) return true;
    adoptSession(sessionFromLogin(result.data, session.baseUrl, Date.now(), session));
    return true;
  }
  if (result.network) {
    // Retry in a few minutes rather than spinning on a dead network.
    if (state.session?.refreshToken === session.refreshToken) {
      refreshTimer = window.setTimeout(() => void refreshSession(), 5 * 60_000);
    }
    return true;
  }
  if (state.session?.refreshToken === session.refreshToken) {
    adoptSession(null);
    setState({ sessionExpired: true });
  }
  return false;
}

/**
 * Startup restore, called once from AuthGate before the shell mounts (the
 * shell's own call is a no-op fallback). The saved session is adopted
 * synchronously so a returning user skips the gate, then verified
 * (`/api/user/me`) or refreshed in the background.
 */
export function restoreAuthSession(): void {
  if (restoreStarted) return;
  restoreStarted = true;
  const baseUrl = loadAuthApiBase() ?? DEFAULT_AUTH_API_BASE;
  const session = loadAuthSession();
  setState({ baseUrl, bannerDismissed: loadAuthBannerDismissed() });
  if (!session) {
    setState({ status: "signedOut" });
    return;
  }
  // A session belongs to the server that issued it; if the configured
  // server changed since, the saved base wins for this session.
  adoptSession(session);
  void (async () => {
    if (accessTokenNeedsRefresh(session, Date.now())) {
      await refreshSession();
      return;
    }
    const result = await api
      .authRequest<AuthCurrentUser>({
        action: "me",
        baseUrl: session.baseUrl,
        token: session.token,
      })
      .catch((): AuthResponse<AuthCurrentUser> => ({
        ok: false,
        message: "",
        network: true,
      }));
    if (state.session?.token !== session.token) return;
    if (result.ok) {
      adoptSession({
        ...session,
        username: result.data.username || session.username,
        ...(result.data.email ? { email: result.data.email } : {}),
        role: result.data.role || session.role,
      });
    } else if (!result.network) {
      // The access token was refused; one refresh attempt decides.
      await refreshSession();
    }
    // Network failure: keep the session as-is and try again next launch.
  })();
}

export function openAuthDialog(
  mode: "login" | "register" | "reset" = "login",
): void {
  setState({ dialogOpen: true, dialogMode: mode, sessionExpired: false });
}

export function closeAuthDialog(): void {
  setState({ dialogOpen: false });
}

export function setAuthDialogMode(
  mode: "login" | "register" | "reset",
): void {
  setState({ dialogMode: mode });
}

export function clearSessionExpired(): void {
  if (state.sessionExpired) setState({ sessionExpired: false });
}

export function dismissAuthBanner(): void {
  saveAuthBannerDismissed();
  setState({ bannerDismissed: true });
}

/**
 * Point the client at another account server. A session issued by the old
 * server is meaningless on the new one, so switching servers signs out
 * locally (the old refresh token is left to expire server-side).
 */
export function setAuthApiBase(baseUrl: string): void {
  const trimmed = baseUrl.trim().replace(/\/+$/, "");
  if (!trimmed || trimmed === state.baseUrl) return;
  saveAuthApiBase(trimmed);
  if (state.session && state.session.baseUrl !== trimmed) adoptSession(null);
  setState({ baseUrl: trimmed });
}

export async function loginWithPassword(
  identifier: string,
  password: string,
  baseUrl: string,
): Promise<AuthResponse<AuthLoginResult>> {
  const result = await api.authRequest<AuthLoginResult>({
    action: "login",
    baseUrl,
    ...loginIdentifierFields(identifier),
    password,
  });
  if (result.ok) {
    setAuthApiBase(baseUrl);
    adoptSession(sessionFromLogin(result.data, baseUrl, Date.now()));
  }
  return result;
}

export async function registerAccount(input: {
  username: string;
  email: string;
  password: string;
  verificationCode: string;
  baseUrl: string;
}): Promise<AuthResponse<AuthLoginResult>> {
  const result = await api.authRequest<AuthLoginResult>({
    action: "register",
    baseUrl: input.baseUrl,
    username: input.username.trim(),
    email: input.email.trim(),
    password: input.password,
    verificationCode: input.verificationCode.trim(),
  });
  if (result.ok) {
    setAuthApiBase(input.baseUrl);
    adoptSession(sessionFromLogin(result.data, input.baseUrl, Date.now()));
  }
  return result;
}

export function sendEmailCode(
  email: string,
  baseUrl: string,
): Promise<AuthResponse<AuthEmailCodeResult>> {
  return api.authRequest<AuthEmailCodeResult>({
    action: "emailCode",
    baseUrl,
    email: email.trim(),
  });
}

export function sendPasswordResetCode(
  email: string,
  baseUrl: string,
): Promise<AuthResponse<AuthEmailCodeResult>> {
  return api.authRequest<AuthEmailCodeResult>({
    action: "passwordResetCode",
    baseUrl,
    email: email.trim(),
  });
}

/**
 * Reset the password with the emailed code. The backend revokes every
 * refresh token on reset, so any local session is dropped too — the user
 * signs in again with the new password.
 */
export async function resetPassword(input: {
  email: string;
  verificationCode: string;
  newPassword: string;
  baseUrl: string;
}): Promise<AuthResponse<null>> {
  const result = await api.authRequest<null>({
    action: "passwordReset",
    baseUrl: input.baseUrl,
    email: input.email.trim(),
    verificationCode: input.verificationCode.trim(),
    newPassword: input.newPassword,
  });
  if (result.ok) {
    setAuthApiBase(input.baseUrl);
    adoptSession(null);
  }
  return result;
}

/** Sign out locally at once; revoking the refresh token is best-effort. */
export async function signOut(): Promise<void> {
  const session = state.session;
  adoptSession(null);
  if (!session) return;
  await api
    .authRequest({
      action: "logout",
      baseUrl: session.baseUrl,
      refreshToken: session.refreshToken,
    })
    .catch(() => undefined);
}
