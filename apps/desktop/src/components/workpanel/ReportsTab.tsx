/**
 * duck-pi report library: the pages produced by the bundled
 * `answer-me-with-html` skill, newest first. Opening one reuses the embedded
 * browser tab, which already carries the report toolbar (present, annotate,
 * copy image, download, quote into chat, theme and zoom) and live-reloads the
 * file when the skill patches it mid-conversation.
 *
 * The library itself follows along: while this tab is open it re-lists the
 * pages directory, so `am render`, `am patch` and `--replace` show up without
 * a manual refresh. The host watches the directory in the main process for
 * the preview; here a light poll covers the list, which the main process does
 * not broadcast.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, type ReportEntry } from "../../lib/api";
import { browserPluginTab } from "../../lib/work-panel-tabs";
import { useAppStore } from "../../stores/app-store";
import { Button } from "../ui";
import { IconChevronRight, IconFileText, IconRefresh } from "../icons";

/** Poll only while the library tab is mounted (i.e. it is the active tab). */
const AUTO_SYNC_MS = 2000;

/** A sandbox renderer has no pathToFileURL; percent-encode each segment. */
export function toFileUrl(path: string): string {
  return "file://" + path.split("/").map(encodeURIComponent).join("/");
}

/** Avoid a re-render when a poll found no change in the directory. */
export function sameReportEntries(a: ReportEntry[], b: ReportEntry[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((entry, index) => {
    const other = b[index];
    return entry.name === other.name && entry.path === other.path
      && entry.size === other.size && entry.mtimeMs === other.mtimeMs;
  });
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
  const entriesRef = useRef<ReportEntry[] | null>(null);
  const aliveRef = useRef(true);

  const refresh = useCallback(() => {
    void api.listReports()
      .then((result) => {
        if (!aliveRef.current) return;
        const next = result.entries;
        // A poll that found nothing new must not repaint the list.
        if (!sameReportEntries(entriesRef.current ?? [], next)) {
          entriesRef.current = next;
          setEntries(next);
        }
        setError(false);
      })
      .catch(() => {
        if (!aliveRef.current) return;
        if (entriesRef.current === null) {
          entriesRef.current = [];
          setEntries([]);
        }
        setError(true);
      });
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "hidden") refresh();
    }, AUTO_SYNC_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      aliveRef.current = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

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
          <p className="reports-sync" title={t("syncHint")}>{t("autoSync")}</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="reports-refresh"
          aria-label={t("refresh")}
          title={t("refresh")}
          onClick={refresh}
        >
          <IconRefresh size={14} aria-hidden />
        </Button>
      </div>

      {error ? (
        <div className="reports-state" role="alert">
          <p>{t("failed")}</p>
          <Button type="button" variant="secondary" size="sm" onClick={refresh}>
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
