/**
 * duck-pi account dialog: sign in or create an account against the
 * navigation-site backend. One dialog, three modes; registration and
 * password reset add the email verification code the backend requires
 * (reset codes use their own endpoint and purpose). The account server address
 * sits at the bottom — defaulting to api.751152.xyz, editable for a
 * self-hosted backend — and is only persisted once a sign-in succeeds.
 */
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useTranslation } from "react-i18next";
import type { AuthResponse } from "@pi-desktop/shared";
import { IconClose, IconUser } from "../../components/icons";
import {
  Button,
  Field,
  Input,
  OverlayBackdrop,
  PasswordInput,
  SegmentedControl,
  TooltipButton,
} from "../../components/ui";
import { useBlockingOverlay } from "../../lib/blocking-overlay";
import { portalToBody } from "../../lib/portal-visibility";
import { useAppStore } from "../../stores/app-store";
import {
  isRegisterableEmail,
  isValidPassword,
  isValidUsername,
} from "./auth-session";
import {
  closeAuthDialog,
  loginWithPassword,
  registerAccount,
  resetPassword,
  sendEmailCode,
  sendPasswordResetCode,
  setAuthDialogMode,
  useAuthState,
} from "./auth-store";

/** Client-side mirror of the main process's server-address rule. */
function isAcceptableServer(value: string): boolean {
  try {
    const url = new URL(value.trim());
    const loopback =
      url.hostname === "localhost" ||
      url.hostname === "127.0.0.1" ||
      url.hostname === "[::1]";
    return url.protocol === "https:" || (url.protocol === "http:" && loopback);
  } catch {
    return false;
  }
}

export function AuthDialog() {
  const { dialogOpen } = useAuthState();
  // Mounted only while open: the body owns the blocking-overlay claim that
  // hides native plugin views, and its form state starts clean each visit.
  return dialogOpen ? <AuthDialogBody /> : null;
}

/**
 * The same form embedded in the full-window sign-in gate (AuthGate). No
 * overlay, no close button, no cancel: the only way past the gate is a
 * successful sign-in or registration.
 */
export function AuthGateForm() {
  return <AuthDialogBody variant="gate" />;
}

function AuthDialogBody({ variant = "dialog" }: { variant?: "dialog" | "gate" }) {
  const { t } = useTranslation("auth");
  const { dialogMode, baseUrl } = useAuthState();
  const isGate = variant === "gate";
  const showToast = useAppStore((s) => s.showToast);
  useBlockingOverlay();

  const [identifier, setIdentifier] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [code, setCode] = useState("");
  const [server, setServer] = useState(baseUrl);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const firstInputRef = useRef<HTMLInputElement | null>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => firstInputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // The gate has no way out: only the dialog dismisses on Escape.
      if (isGate) return;
      if (event.key === "Escape" && !busyRef.current) {
        event.preventDefault();
        closeAuthDialog();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isGate]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  const serverValue = server.trim().replace(/\/+$/, "");

  const describeFailure = (result: AuthResponse): string => {
    if (result.ok) return "";
    if (result.network) return t("errors.network");
    return result.message || t("errors.generic");
  };

  const validateServer = (): boolean => {
    if (isAcceptableServer(serverValue)) return true;
    setError(t("errors.serverInvalid"));
    return false;
  };

  const onSendCode = async () => {
    if (sendingCode || resendIn > 0) return;
    if (!isRegisterableEmail(email)) {
      setError(t("errors.emailInvalid"));
      return;
    }
    if (!validateServer()) return;
    setError(null);
    setSendingCode(true);
    try {
      const result =
        dialogMode === "reset"
          ? await sendPasswordResetCode(email, serverValue)
          : await sendEmailCode(email, serverValue);
      if (result.ok) {
        setResendIn(Math.max(result.data?.resendAfterSeconds ?? 60, 1));
        showToast(t("codeSent"), { variant: "success" });
      } else {
        setError(describeFailure(result));
      }
    } catch {
      setError(t("errors.network"));
    } finally {
      setSendingCode(false);
    }
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busyRef.current) return;
    if (!validateServer()) return;
    if (dialogMode === "login") {
      if (!identifier.trim()) return setError(t("errors.identifierRequired"));
      if (!password) return setError(t("errors.passwordLength"));
    } else if (dialogMode === "reset") {
      if (!isRegisterableEmail(email)) return setError(t("errors.emailInvalid"));
      if (!code.trim()) return setError(t("errors.codeRequired"));
      if (!isValidPassword(password)) return setError(t("errors.passwordLength"));
      if (password !== confirmPassword)
        return setError(t("errors.passwordMismatch"));
    } else {
      if (!isValidUsername(username)) return setError(t("errors.usernameLength"));
      if (!isRegisterableEmail(email)) return setError(t("errors.emailInvalid"));
      if (!isValidPassword(password)) return setError(t("errors.passwordLength"));
      if (!code.trim()) return setError(t("errors.codeRequired"));
    }
    setError(null);
    busyRef.current = true;
    setBusy(true);
    try {
      if (dialogMode === "reset") {
        const reset = await resetPassword({
          email,
          verificationCode: code,
          newPassword: password,
          baseUrl: serverValue,
        });
        if (reset.ok) {
          showToast(t("passwordResetDone"), { variant: "success" });
          setIdentifier(email.trim());
          setPassword("");
          setConfirmPassword("");
          setCode("");
          setAuthDialogMode("login");
        } else {
          setError(describeFailure(reset));
        }
        return;
      }
      const result =
        dialogMode === "login"
          ? await loginWithPassword(identifier, password, serverValue)
          : await registerAccount({
              username,
              email,
              password,
              verificationCode: code,
              baseUrl: serverValue,
            });
      if (result.ok) {
        // The gate hands straight over to the shell, which owns the toast
        // host; a toast queued before it mounts would be lost anyway.
        if (!isGate) {
          showToast(
            t(dialogMode === "login" ? "welcomeBack" : "accountCreated", {
              username: result.data.username,
            }),
            { variant: "success" },
          );
        }
        closeAuthDialog();
      } else {
        setError(describeFailure(result));
      }
    } catch {
      setError(t("errors.network"));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const serverField = (
    <Field label={t("server")} hint={t("serverHint")}>
      <Input
        value={server}
        onChange={(event) => setServer(event.target.value)}
        placeholder="https://api.751152.xyz"
        autoComplete="url"
        inputMode="url"
        disabled={busy}
      />
    </Field>
  );

  const modesBlock =
    dialogMode === "reset" ? (
      <div className="auth-dialog-reset-head">
        <span className="auth-dialog-reset-title">{t("forgotPassword")}</span>
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={() => {
            setAuthDialogMode("login");
            setError(null);
          }}
        >
          {t("backToSignIn")}
        </Button>
      </div>
    ) : (
      <SegmentedControl
        className="auth-dialog-modes"
        label={t("account")}
        value={dialogMode}
        onChange={(mode) => {
          setAuthDialogMode(mode);
          setError(null);
        }}
        options={[
          { value: "login", label: t("signIn") },
          { value: "register", label: t("signUp") },
        ]}
      />
    );

  const formBlock = (
    <form className="auth-dialog-form" onSubmit={(event) => void onSubmit(event)}>
      {dialogMode === "reset" ? (
            <>
              <Field label={t("email")} hint={t("resetEmailHint")}>
                <Input
                  ref={firstInputRef}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder={t("emailPlaceholder")}
                  autoComplete="email"
                  inputMode="email"
                  disabled={busy}
                />
              </Field>
              <Field label={t("verificationCode")}>
                <div className="auth-code-row">
                  <Input
                    className="auth-code-input"
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    placeholder={t("verificationCodePlaceholder")}
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    disabled={busy}
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={busy || sendingCode || resendIn > 0}
                    onClick={() => void onSendCode()}
                  >
                    {sendingCode
                      ? t("sendingCode")
                      : resendIn > 0
                        ? t("resendCode", { seconds: resendIn })
                        : t("sendCode")}
                  </Button>
                </div>
              </Field>
            </>
          ) : dialogMode === "login" ? (
            <Field label={t("identifier")}>
              <Input
                ref={firstInputRef}
                value={identifier}
                onChange={(event) => setIdentifier(event.target.value)}
                placeholder={t("identifierPlaceholder")}
                autoComplete="username"
                disabled={busy}
              />
            </Field>
          ) : (
            <>
              <Field label={t("username")}>
                <Input
                  ref={firstInputRef}
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  placeholder={t("usernamePlaceholder")}
                  autoComplete="username"
                  disabled={busy}
                />
              </Field>
              <Field label={t("email")} hint={t("emailHint")}>
                <Input
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder={t("emailPlaceholder")}
                  autoComplete="email"
                  inputMode="email"
                  disabled={busy}
                />
              </Field>
              <Field label={t("verificationCode")}>
                <div className="auth-code-row">
                  <Input
                    className="auth-code-input"
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    placeholder={t("verificationCodePlaceholder")}
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    disabled={busy}
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={busy || sendingCode || resendIn > 0}
                    onClick={() => void onSendCode()}
                  >
                    {sendingCode
                      ? t("sendingCode")
                      : resendIn > 0
                        ? t("resendCode", { seconds: resendIn })
                        : t("sendCode")}
                  </Button>
                </div>
              </Field>
            </>
          )}

          <Field label={t(dialogMode === "reset" ? "newPassword" : "password")}>
            <PasswordInput
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={t("passwordPlaceholder")}
              autoComplete={dialogMode === "login" ? "current-password" : "new-password"}
              showLabel={t("showPassword")}
              hideLabel={t("hidePassword")}
              disabled={busy}
            />
          </Field>

          {dialogMode === "reset" ? (
            <Field label={t("confirmPassword")}>
              <PasswordInput
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder={t("passwordPlaceholder")}
                autoComplete="new-password"
                showLabel={t("showPassword")}
                hideLabel={t("hidePassword")}
                disabled={busy}
              />
            </Field>
          ) : null}

          {dialogMode === "login" ? (
            <div className="auth-dialog-forgot">
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  if (isRegisterableEmail(identifier)) setEmail(identifier.trim());
                  setPassword("");
                  setError(null);
                  setAuthDialogMode("reset");
                }}
              >
                {t("forgotPassword")}
              </Button>
            </div>
          ) : null}

          {isGate ? (
            <details className="auth-gate-advanced">
              <summary className="auth-gate-advanced-summary">
                {t("gateServerToggle")}
              </summary>
              {serverField}
            </details>
          ) : (
            serverField
          )}

          {error ? (
            <p className="auth-dialog-error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="auth-dialog-actions">
            {isGate ? null : (
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={closeAuthDialog}
              >
                {t("cancel")}
              </Button>
            )}
            <Button type="submit" variant="primary" disabled={busy}>
              {busy
                ? t(
                    dialogMode === "login"
                      ? "signingIn"
                      : dialogMode === "reset"
                        ? "resettingPassword"
                        : "creatingAccount",
                  )
                : t(
                    dialogMode === "login"
                      ? "signIn"
                      : dialogMode === "reset"
                        ? "resetPassword"
                        : "signUp",
                  )}
            </Button>
          </div>
    </form>
  );

  if (isGate) {
    return (
      <div className="auth-gate-form">
        {modesBlock}
        {formBlock}
      </div>
    );
  }

  const dialog = (
    <OverlayBackdrop
      className="overlay auth-dialog-overlay"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busyRef.current) {
          closeAuthDialog();
        }
      }}
    >
      <div
        className="dialog auth-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-dialog-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="auth-dialog-head">
          <div className="auth-dialog-heading">
            <h2 id="auth-dialog-title" className="auth-dialog-title">
              <IconUser size={16} aria-hidden />
              {t("dialogTitle")}
            </h2>
            <p className="auth-dialog-description">{t("dialogDescription")}</p>
          </div>
          <TooltipButton
            type="button"
            className="auth-dialog-close"
            tooltip={t("close")}
            ariaLabel={t("close")}
            disabled={busy}
            onClick={closeAuthDialog}
          >
            <IconClose size={16} />
          </TooltipButton>
        </div>

        {modesBlock}
        {formBlock}
      </div>
    </OverlayBackdrop>
  );

  return typeof document === "undefined" ? dialog : portalToBody(dialog);
}
