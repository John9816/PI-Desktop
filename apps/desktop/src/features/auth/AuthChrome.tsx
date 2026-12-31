/**
 * The account surface inside the shell: the sidebar account row (who you
 * are + sign out when signed in; the permanent entry point to the dialog),
 * plus the signed-out prompt banner. Since AuthGate holds signed-out users
 * outside the shell, the banner is only a fallback for a session that is
 * dropped while the shell is still mounted.
 */
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { IconClose, IconLogOut, IconUser } from "../../components/icons";
import { Button, TooltipButton } from "../../components/ui";
import { useAppStore } from "../../stores/app-store";
import {
  clearSessionExpired,
  dismissAuthBanner,
  openAuthDialog,
  signOut,
  useAuthState,
} from "./auth-store";

/**
 * Slim prompt under the titlebar, shown until dismissed once. Also the
 * place that surfaces "your saved session was refused" as a toast, since
 * it is mounted for the whole shell lifetime.
 */
export function AuthBanner() {
  const { t } = useTranslation("auth");
  const { status, bannerDismissed, sessionExpired } = useAuthState();
  const showToast = useAppStore((s) => s.showToast);

  useEffect(() => {
    if (!sessionExpired) return;
    showToast(t("sessionExpired"), { variant: "warning" });
    clearSessionExpired();
  }, [sessionExpired, showToast, t]);

  if (status !== "signedOut" || bannerDismissed) return null;
  return (
    <div className="auth-banner no-drag" role="status">
      <IconUser size={14} aria-hidden />
      <span className="auth-banner-text">{t("bannerText")}</span>
      <Button
        type="button"
        variant="primary"
        size="sm"
        onClick={() => openAuthDialog("login")}
      >
        {t("bannerAction")}
      </Button>
      <TooltipButton
        type="button"
        className="auth-banner-dismiss"
        tooltip={t("bannerDismiss")}
        ariaLabel={t("bannerDismiss")}
        onClick={dismissAuthBanner}
      >
        <IconClose size={14} />
      </TooltipButton>
    </div>
  );
}

/** Sidebar account row, directly above the Settings footer. */
export function AuthAccountRow() {
  const { t } = useTranslation("auth");
  const { status, session } = useAuthState();
  const showToast = useAppStore((s) => s.showToast);

  if (status === "restoring") return null;

  if (!session) {
    return (
      <div className="auth-account-row no-drag">
        <button
          type="button"
          className="auth-account-main"
          data-nav="auth-sign-in"
          aria-haspopup="dialog"
          onClick={() => openAuthDialog("login")}
        >
          <IconUser size={15} aria-hidden />
          <span className="auth-account-label">{t("signIn")}</span>
          <span className="auth-account-sub">{t("signedOut")}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="auth-account-row no-drag">
      <div
        className="auth-account-main is-signed-in"
        title={t("signedInAs", { username: session.username })}
      >
        <IconUser size={15} aria-hidden />
        <span className="auth-account-label">{session.username}</span>
        {session.email ? (
          <span className="auth-account-sub">{session.email}</span>
        ) : null}
      </div>
      <TooltipButton
        type="button"
        className="auth-account-sign-out"
        tooltip={t("signOut")}
        ariaLabel={t("signOut")}
        data-nav="auth-sign-out"
        onClick={() => {
          void signOut().then(() =>
            showToast(t("signedOutToast"), { variant: "success" }),
          );
        }}
      >
        <IconLogOut size={14} />
      </TooltipButton>
    </div>
  );
}
