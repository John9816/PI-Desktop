import { useTranslation } from "react-i18next";
import { IconArrowLeft } from "./icons";
import { Button } from "./ui";

/**
 * Bottom-left return affordance shared by the fullscreen destinations the
 * sidebar footer opens (Settings/Usage, Extensions, Notifications): an
 * arrow icon plus a visible label, pinned to the window's bottom-left
 * corner so leaving a fullscreen page never depends on finding a close
 * glyph or remembering Escape.
 */
export function FullscreenBackButton({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  return (
    <Button
      type="button"
      variant="secondary"
      className="fullscreen-back-btn no-drag"
      data-nav="fullscreen-back"
      aria-label={t("nav.back")}
      onClick={onBack}
    >
      <IconArrowLeft size={16} aria-hidden />
      <span>{t("nav.back")}</span>
    </Button>
  );
}
