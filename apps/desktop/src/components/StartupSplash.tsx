import { useTranslation } from "react-i18next";
// duck-pi boot artwork (1536×1024): duck, wordmark and tagline are baked
// into the image, so the splash is the art full-bleed plus a progress track.
import splashArtUrl from "../assets/brand/splash.png";
import { cx } from "./ui";

/** Full-window boot surface shown until host/settings bootstrap finishes. */
export function StartupSplash({ exiting = false }: { exiting?: boolean }) {
  const { t } = useTranslation();

  return (
    <div
      className={cx("startup-splash", exiting && "is-exiting")}
      role="status"
      aria-live="polite"
      aria-busy={!exiting}
      data-testid="startup-splash"
    >
      <img
        className="startup-splash-art"
        src={splashArtUrl}
        alt=""
        aria-hidden="true"
        draggable={false}
      />
      <div className="startup-splash-card">
        <div className="startup-splash-track" aria-hidden>
          <span className="startup-splash-bar" />
        </div>
        <span className="sr-only">
          {t("app.shellName")} — {t("app.tagline")} — {t("app.starting")}
        </span>
      </div>
    </div>
  );
}
