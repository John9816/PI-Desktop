/**
 * Hard sign-in gate: duck-pi requires a duck-pi account before the shell
 * (sidebar, sessions, models, plugins) mounts at all — nothing behind this
 * screen is rendered or reachable while signed out. Signing out from the
 * sidebar, or a session the server refuses, drops the shell and returns here.
 *
 * Deliberately no dismiss, no close button and no Escape: the only way past
 * the gate is AuthGateForm's successful sign-in or registration. Restoring a
 * saved session stays optimistic with respect to the network (being offline
 * is not being signed out), so an offline launch still enters the shell with
 * the saved session; the server's later refusal brings the gate back with
 * the "session expired" notice.
 */
import { useEffect, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import logoDarkUrl from "../../assets/brand/logo-dark.png";
import { WindowControls } from "../../components/WindowControls";
import { AuthGateForm } from "./AuthDialog";
import { restoreAuthSession, useAuthState } from "./auth-store";

export function AuthGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation("auth");
  const { status, sessionExpired } = useAuthState();

  // Restore before the shell exists, so a saved session skips the gate on
  // the very first paint instead of flashing a login form.
  useEffect(() => {
    restoreAuthSession();
  }, []);

  if (status === "signedIn") return <>{children}</>;

  // One tick while the saved session is read from localStorage.
  if (status === "restoring") {
    return (
      <div className="auth-gate auth-gate-boot" data-testid="auth-gate-boot">
        <div className="auth-gate-drag" aria-hidden />
        <span className="auth-gate-boot-label" role="status" aria-live="polite">
          {t("gateRestoring")}
        </span>
      </div>
    );
  }

  return (
    <div className="auth-gate" data-testid="auth-gate">
      <div className="auth-gate-drag" aria-hidden />
      <main className="auth-gate-card">
        <div className="auth-gate-brand">
          <img
            className="auth-gate-logo"
            src={logoDarkUrl}
            alt="duck-pi"
            draggable={false}
          />
        </div>
        <h1 className="auth-gate-title">{t("gateTitle")}</h1>
        <p className="auth-gate-description">{t("gateDescription")}</p>
        {sessionExpired ? (
          <p className="auth-gate-expired" role="status">
            {t("sessionExpired")}
          </p>
        ) : null}
        <AuthGateForm />
      </main>
      <WindowControls />
    </div>
  );
}
