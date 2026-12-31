/**
 * Stand-in for `features/auth/auth-store` in the AuthGate render test.
 *
 * The real store talks to the account server, localStorage and timers; a
 * static render only needs the state the gate reads, so the test drives the
 * cell directly through `__setGateStubState`.
 */
import { useSyncExternalStore } from "react";

export type GateStubState = {
  status: "restoring" | "signedOut" | "signedIn";
  session: null;
  baseUrl: string;
  dialogOpen: boolean;
  dialogMode: "login" | "register" | "reset";
  bannerDismissed: boolean;
  sessionExpired: boolean;
};

const INITIAL: GateStubState = {
  status: "restoring",
  session: null,
  baseUrl: "https://api.751152.xyz",
  dialogOpen: false,
  dialogMode: "login",
  bannerDismissed: true,
  sessionExpired: false,
};

let state: GateStubState = { ...INITIAL };
const listeners = new Set<() => void>();

export function __resetGateStubState(): void {
  state = { ...INITIAL };
  for (const listener of listeners) listener();
}

export function __setGateStubState(patch: Partial<GateStubState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

export function useAuthState(): GateStubState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}

export function getAuthState(): GateStubState {
  return state;
}

export function restoreAuthSession(): void {}
export function openAuthDialog(): void {}
export function closeAuthDialog(): void {}
export function setAuthDialogMode(): void {}
export function dismissAuthBanner(): void {}
export function clearSessionExpired(): void {}
export function setAuthApiBase(): void {}

const offline = { ok: false as const, message: "", network: true };

export async function loginWithPassword() {
  return offline;
}
export async function registerAccount() {
  return offline;
}
export async function sendEmailCode() {
  return offline;
}
export async function sendPasswordResetCode() {
  return offline;
}
export async function resetPassword() {
  return offline;
}
export async function signOut(): Promise<void> {}
