/**
 * Per-image generation timeout row: lets the user change
 * `settings.imageGeneration.timeoutMs` from Settings > Models instead of
 * editing the settings store by hand. The value is shown in whole seconds
 * (30–900, default 180); an empty field clears the override.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { IMAGE_GENERATION_TIMEOUT_MS, type AppSettings } from "@pi-desktop/shared";
import { Input } from "../ui";
import {
  IMAGE_TIMEOUT_MAX_SECONDS,
  IMAGE_TIMEOUT_MIN_SECONDS,
  interpretImageTimeoutInput,
} from "./image-timeout";

export function ImageGenerationTimeoutRow({
  settings,
  busy = false,
  onCommit,
  onInvalid,
}: {
  settings: AppSettings;
  busy?: boolean;
  onCommit: (timeoutMs: number | undefined) => void;
  onInvalid?: () => void;
}) {
  const { t } = useTranslation();
  const binding = settings.imageGeneration ?? null;
  const currentMs = binding?.timeoutMs;
  const currentSeconds = Math.round((currentMs ?? IMAGE_GENERATION_TIMEOUT_MS) / 1000);
  const [draft, setDraft] = useState(String(currentSeconds));

  useEffect(() => {
    setDraft(String(currentSeconds));
  }, [currentSeconds]);

  // The timeout has nothing to override until an image model is chosen.
  if (!binding) return null;

  const commit = () => {
    const result = interpretImageTimeoutInput(draft, currentMs);
    if (result.kind === "invalid") {
      setDraft(String(currentSeconds));
      onInvalid?.();
      return;
    }
    if (result.kind === "unchanged") {
      setDraft(String(currentSeconds));
      return;
    }
    setDraft(String(Math.round((result.timeoutMs ?? IMAGE_GENERATION_TIMEOUT_MS) / 1000)));
    onCommit(result.timeoutMs);
  };

  return (
    <div className="settings-row model-default-row model-image-timeout-row">
      <div className="settings-row-copy model-default-copy">
        <div className="settings-row-title model-default-label">
          {t("settings.imageModelTimeout")}
        </div>
        <div className="settings-row-detail model-default-value">
          <span className="model-default-empty">{t("settings.imageModelTimeoutHint")}</span>
        </div>
      </div>
      <div className="model-image-timeout-control">
        <Input
          type="number"
          inputMode="numeric"
          min={IMAGE_TIMEOUT_MIN_SECONDS}
          max={IMAGE_TIMEOUT_MAX_SECONDS}
          step={1}
          className="model-image-timeout-input"
          aria-label={t("settings.imageModelTimeout")}
          value={draft}
          disabled={busy}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commit();
              event.currentTarget.blur();
            }
          }}
        />
        <span className="model-image-timeout-unit">{t("settings.imageModelTimeoutUnit")}</span>
      </div>
    </div>
  );
}
