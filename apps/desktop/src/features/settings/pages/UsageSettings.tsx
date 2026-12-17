import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatCompactTokenCount } from "@pi-desktop/shared";
import { api } from "../../../lib/api";
import { useAppStore } from "../../../stores/app-store";
import { Panel } from "../../../components/ui";

/**
 * duck-pi usage page (context insights): local-only aggregation over recent
 * sessions. Reads each session's messages once and sums reported usage;
 * nothing is uploaded.
 */
type Totals = {
  sessions: number;
  messages: number;
  toolCalls: number;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  total: number;
  cost: number;
  durationMs: number;
};

const EMPTY: Totals = {
  sessions: 0, messages: 0, toolCalls: 0, input: 0, output: 0,
  cacheRead: 0, cacheWrite: 0, total: 0, cost: 0, durationMs: 0,
};

export function UsageSettings() {
  const { t } = useTranslation();
  const sessions = useAppStore((s) => s.sessions);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [perSession, setPerSession] = useState<Array<{ id: string; title: string; total: number; tools: number }>>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const acc = { ...EMPTY };
      const rows: typeof perSession = [];
      for (const session of sessions.slice(0, 50)) {
        try {
          const detail = await api.getSession(session.id);
          acc.sessions += 1;
          let sessionTotal = 0;
          let sessionTools = 0;
          for (const message of detail.session?.messages ?? []) {
            acc.messages += 1;
            if (message.role === "tool") { acc.toolCalls += 1; sessionTools += 1; }
            const usage = message.usage;
            if (!usage) continue;
            acc.input += usage.inputTokens ?? 0;
            acc.output += usage.outputTokens ?? 0;
            acc.cacheRead += usage.cacheReadTokens ?? 0;
            acc.cacheWrite += usage.cacheWriteTokens ?? 0;
            acc.total += usage.totalTokens ?? 0;
            acc.cost += usage.cost?.total ?? 0;
            acc.durationMs += message.responseDurationMs ?? 0;
            sessionTotal += usage.totalTokens ?? 0;
          }
          rows.push({ id: session.id, title: session.title, total: sessionTotal, tools: sessionTools });
        } catch {
          // A session that fails to load is skipped, not fatal.
        }
      }
      if (!cancelled) {
        setTotals(acc);
        setPerSession(rows.sort((a, b) => b.total - a.total).slice(0, 10));
      }
    })();
    return () => { cancelled = true; };
  }, [sessions]);

  const cacheHit = useMemo(() => {
    if (!totals || totals.input + totals.cacheRead === 0) return "—";
    return `${((totals.cacheRead / (totals.input + totals.cacheRead)) * 100).toFixed(1)}%`;
  }, [totals]);

  if (!totals) return <Panel>{t("common.loading")}</Panel>;

  const cards: Array<[string, string]> = [
    [t("settings.usageSessions"), String(totals.sessions)],
    [t("settings.usageTokens"), formatCompactTokenCount(totals.total)],
    [t("settings.usageCost"), `$${totals.cost.toFixed(2)}`],
    [t("settings.usageCacheHit"), cacheHit],
    [t("settings.usageToolCalls"), String(totals.toolCalls)],
    [t("settings.usageActive"), `${Math.round(totals.durationMs / 60000)}m`],
    [t("settings.usageInput"), formatCompactTokenCount(totals.input)],
    [t("settings.usageOutput"), formatCompactTokenCount(totals.output)],
  ];

  return (
    <div className="settings-stack">
      <Panel>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))", gap: 12 }}>
          {cards.map(([label, value]) => (
            <div key={label}>
              <div style={{ opacity: 0.7, fontSize: 12 }}>{label}</div>
              <div style={{ fontSize: 22, fontWeight: 600 }}>{value}</div>
            </div>
          ))}
        </div>
      </Panel>
      <Panel>
        {perSession.map((row) => (
          <div key={row.id} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0" }}>
            <span>{row.title}</span>
            <span>{formatCompactTokenCount(row.total)} · {row.tools} tools</span>
          </div>
        ))}
      </Panel>
    </div>
  );
}
