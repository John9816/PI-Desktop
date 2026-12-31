/**
 * duck-pi report library: the pages produced by the bundled
 * `answer-me-with-html` skill, newest first. Opening one reuses the embedded
 * browser tab, which already carries the report toolbar (present, annotate,
 * copy image, download, quote into chat, theme and zoom).
 */
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, type ReportEntry } from "../../lib/api";
import { browserPluginTab } from "../../lib/work-panel-tabs";
import { useAppStore } from "../../stores/app-store";
import { Button } from "../ui";
import { IconChevronRight, IconFileText, IconRefresh } from "../icons";

/** A sandbox renderer has no pathToFileURL; percent-encode each segment. */
export function toFileUrl(path: string): string {
  return "file://" + path.split("/").map(encodeURIComponent).join("/");
}

function formatTime(mtimeMs: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(mtimeMs));
  } catch {
    return "";
  }
}

function formatSize(size: number): string {
  return size < 1024 ? `${size} B` : `${(size / 1024).toFixed(1)} KB`;
}

export function ReportsTab() {
  const { t } = useTranslation("reports");
  const openWorkPanelTab = useAppStore((s) => s.openWorkPanelTab);
  const [entries, setEntries] = useState<ReportEntry[] | null>(null);
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    setError(false);
    api.listReports()
      .then((result) => {
        if (alive) setEntries(result.entries);
      })
      .catch(() => {
        if (alive) {
          setEntries([]);
          setError(true);
        }
      });
    return () => {
      alive = false;
    };
  }, [reload]);

  const openReport = useCallback(
    (entry: ReportEntry) => {
      openWorkPanelTab({
        ...browserPluginTab(toFileUrl(entry.path)),
        label: entry.name,
      });
    },
    [openWorkPanelTab],
  );

  return (
    <div className="reports-tab">
      <div className="reports-head">
        <div className="reports-heading">
          <h2 className="reports-title">{t("title")}</h2>
          <p className="reports-subtitle">{t("subtitle")}</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="reports-refresh"
          aria-label={t("refresh")}
          title={t("refresh")}
          onClick={() => setReload((value) => value + 1)}
        >
          <IconRefresh size={14} aria-hidden />
        </Button>
      </div>

      {error ? (
        <div className="reports-state" role="alert">
          <p>{t("failed")}</p>
          <Button type="button" variant="secondary" size="sm" onClick={() => setReload((value) => value + 1)}>
            {t("retry")}
          </Button>
        </div>
      ) : entries === null ? (
        <div className="reports-state">
          <p>{t("loading")}</p>
        </div>
      ) : entries.length === 0 ? (
        <div className="reports-state">
          <p className="reports-state-title">{t("empty")}</p>
          <p className="reports-state-hint">{t("emptyHint")}</p>
        </div>
      ) : (
        <div className="reports-list" role="list" aria-label={t("title")}>
          {entries.map((entry) => (
            <Button
              key={entry.path}
              type="button"
              variant="ghost"
              className="reports-row"
              role="listitem"
              title={entry.path}
              onClick={() => openReport(entry)}
            >
              <span className="reports-row-icon" aria-hidden>
                <IconFileText size={16} />
              </span>
              <span className="reports-row-main">
                <span className="reports-row-name">{entry.name}</span>
                <span className="reports-row-meta">
                  {formatTime(entry.mtimeMs)} · {formatSize(entry.size)}
                </span>
              </span>
              <IconChevronRight className="reports-row-chevron" size={14} aria-hidden />
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
