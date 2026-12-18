import { formatCompactTokenCount } from "@pi-desktop/shared";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Panel } from "../../../components/ui";
import { api } from "../../../lib/api";
import { useAppStore } from "../../../stores/app-store";
import { countSkillLoads, type SkillLoadCount } from "./usage-skill-loads";

/**
 * duck-pi usage page (context insights): local-only aggregation over recent
 * sessions. Reads each session's messages once and sums reported usage;
 * nothing is uploaded.
 *
 * Charts, all from data already on UiMessage:
 * - activity heatmap: total tokens per local day (message.createdAt)
 * - token mix: input / output / reasoning / cache read / cache write
 * - time mix: first-token wait (providerWaitMs), streaming
 *   (modelStreamDurationMs), tool execution (toolDurationMs)
 * Dimensions AIE shows that we have no source for (system prompt / tool
 * definitions / skill injection split, thinking vs answer time) are omitted.
 */
type Totals = {
  sessions: number;
  messages: number;
  toolCalls: number;
  input: number;
  output: number;
  reasoning: number;
  cacheRead: number;
  cacheWrite: number;
  total: number;
  cost: number;
  durationMs: number;
  firstTokenMs: number;
  streamingMs: number;
  toolMs: number;
  skillLoads: number;
};

const EMPTY: Totals = {
  sessions: 0, messages: 0, toolCalls: 0, input: 0, output: 0, reasoning: 0,
  cacheRead: 0, cacheWrite: 0, total: 0, cost: 0, durationMs: 0,
  firstTokenMs: 0, streamingMs: 0, toolMs: 0, skillLoads: 0,
};

const HEAT_DAYS = 84;

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function MixBar({ rows }: { rows: Array<{ label: string; value: number; color: string; format: (n: number) => string }> }) {
  const sum = rows.reduce((a, r) => a + r.value, 0);
  if (sum <= 0) return null;
  return (
    <div>
      <div style={{ display: "flex", height: 14, borderRadius: 7, overflow: "hidden" }}>
        {rows.filter((r) => r.value > 0).map((r) => (
          <div key={r.label} title={`${r.label} ${r.format(r.value)}`}
            style={{ width: `${(r.value / sum) * 100}%`, background: r.color }} />
        ))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 16px", marginTop: 8, fontSize: 12 }}>
        {rows.map((r) => (
          <span key={r.label}>
            <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: r.color, marginRight: 6 }} />
            {r.label} {r.format(r.value)} ({((r.value / sum) * 100).toFixed(1)}%)
          </span>
        ))}
      </div>
    </div>
  );
}

export function UsageSettings() {
  const { t } = useTranslation();
  const sessions = useAppStore((s) => s.sessions);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [perSession, setPerSession] = useState<Array<{ id: string; title: string; total: number; tools: number; skills: number; cacheHit: string }>>([]);
  const [perSkill, setPerSkill] = useState<SkillLoadCount[]>([]);
  const [perDay, setPerDay] = useState<Map<string, number>>(new Map());

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const acc = { ...EMPTY };
      const rows: typeof perSession = [];
      const days = new Map<string, number>();
      const skillCounts = new Map<string, number>();
      for (const session of sessions.slice(0, 50)) {
        try {
          const detail = await api.getSession(session.id);
          acc.sessions += 1;
          let sessionTotal = 0;
          let sessionTools = 0;
          let sessionInput = 0;
          let sessionCacheRead = 0;
          const sessionSkills = countSkillLoads(detail.session?.messages ?? []);
          acc.skillLoads += sessionSkills.total;
          for (const row of sessionSkills.bySkill) {
            skillCounts.set(row.id, (skillCounts.get(row.id) ?? 0) + row.count);
          }
          for (const message of detail.session?.messages ?? []) {
            acc.messages += 1;
            if (message.role === "tool") {
              acc.toolCalls += 1;
              sessionTools += 1;
              acc.toolMs += message.toolDurationMs ?? 0;
            }
            acc.firstTokenMs += message.providerWaitMs ?? message.usage?.modelCall?.firstTokenMs ?? 0;
            acc.streamingMs += message.modelStreamDurationMs ?? 0;
            const usage = message.usage;
            if (!usage) continue;
            acc.input += usage.inputTokens ?? 0;
            sessionInput += usage.inputTokens ?? 0;
            sessionCacheRead += usage.cacheReadTokens ?? 0;
            acc.output += usage.outputTokens ?? 0;
            acc.reasoning += usage.reasoningTokens ?? 0;
            acc.cacheRead += usage.cacheReadTokens ?? 0;
            acc.cacheWrite += usage.cacheWriteTokens ?? 0;
            acc.total += usage.totalTokens ?? 0;
            acc.cost += usage.cost?.total ?? 0;
            acc.durationMs += message.responseDurationMs ?? 0;
            sessionTotal += usage.totalTokens ?? 0;
            const when = new Date(message.createdAt);
            if (!Number.isNaN(when.getTime())) {
              const key = dayKey(when);
              days.set(key, (days.get(key) ?? 0) + (usage.totalTokens ?? 0));
            }
          }
          rows.push({
            id: session.id, title: session.title, total: sessionTotal, tools: sessionTools,
            skills: sessionSkills.total,
            cacheHit: sessionInput + sessionCacheRead === 0
              ? "—"
              : `${((sessionCacheRead / (sessionInput + sessionCacheRead)) * 100).toFixed(1)}%`,
          });
        } catch {
          // A session that fails to load is skipped, not fatal.
        }
      }
      if (!cancelled) {
        setTotals(acc);
        setPerSession(rows.sort((a, b) => b.total - a.total).slice(0, 10));
        setPerDay(days);
        setPerSkill([...skillCounts.entries()]
          .map(([id, count]) => ({ id, count }))
          .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
          .slice(0, 10));
      }
    })();
    return () => { cancelled = true; };
  }, [sessions]);

  const cacheHit = useMemo(() => {
    if (!totals || totals.input + totals.cacheRead === 0) return "—";
    return `${((totals.cacheRead / (totals.input + totals.cacheRead)) * 100).toFixed(1)}%`;
  }, [totals]);

  const heat = useMemo(() => {
    const cells: Array<{ key: string; label: string; value: number }> = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    for (let i = HEAT_DAYS - 1; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86400000);
      cells.push({
        key: dayKey(d),
        label: d.toLocaleDateString(),
        value: perDay.get(dayKey(d)) ?? 0,
      });
    }
    return cells;
  }, [perDay]);

  if (!totals) return <Panel>{t("common.loading")}</Panel>;

  const cards: Array<[string, string]> = [
    [t("settings.usageSessions"), String(totals.sessions)],
    [t("settings.usageTokens"), formatCompactTokenCount(totals.total)],
    [t("settings.usageCost"), `$${totals.cost.toFixed(2)}`],
    [t("settings.usageCacheHit"), cacheHit],
    [t("settings.usageToolCalls"), String(totals.toolCalls)],
    [t("settings.usageSkillLoads"), String(totals.skillLoads)],
    [t("settings.usageActive"), `${Math.round(totals.durationMs / 60000)}m`],
    [t("settings.usageInput"), formatCompactTokenCount(totals.input)],
    [t("settings.usageOutput"), formatCompactTokenCount(totals.output)],
  ];

  const heatMax = Math.max(1, ...heat.map((c) => c.value));
  const minutes = (ms: number) => `${(ms / 60000).toFixed(1)}m`;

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
        <div style={{ fontWeight: 600, marginBottom: 10 }}>{t("settings.usageActivity")}</div>
        <div style={{ display: "grid", gridTemplateRows: "repeat(7, 12px)", gridAutoFlow: "column", gap: 3, overflowX: "auto" }}>
          {heat.map((cell) => (
            <div key={cell.key} title={`${cell.label} · ${formatCompactTokenCount(cell.value)}`}
              style={{
                width: 12, height: 12, borderRadius: 3,
                background: cell.value === 0
                  ? "color-mix(in oklab, currentColor 10%, transparent)"
                  : `color-mix(in oklab, #3fb68b ${25 + Math.round((cell.value / heatMax) * 75)}%, transparent)`,
              }} />
          ))}
        </div>
      </Panel>
      <Panel>
        <div style={{ fontWeight: 600, marginBottom: 10 }}>{t("settings.usageTokenMix")}</div>
        <MixBar rows={[
          { label: t("settings.usageInput"), value: totals.input, color: "#4c8dff", format: formatCompactTokenCount },
          { label: t("settings.usageOutput"), value: totals.output, color: "#3fb68b", format: formatCompactTokenCount },
          { label: t("settings.usageReasoning"), value: totals.reasoning, color: "#b07fe8", format: formatCompactTokenCount },
          { label: t("settings.usageCacheRead"), value: totals.cacheRead, color: "#e8b13f", format: formatCompactTokenCount },
          { label: t("settings.usageCacheWrite"), value: totals.cacheWrite, color: "#e87f4c", format: formatCompactTokenCount },
        ]} />
      </Panel>
      <Panel>
        <div style={{ fontWeight: 600, marginBottom: 10 }}>{t("settings.usageTimeMix")}</div>
        <MixBar rows={[
          { label: t("settings.usageFirstToken"), value: totals.firstTokenMs, color: "#4c8dff", format: minutes },
          { label: t("settings.usageStreaming"), value: totals.streamingMs, color: "#3fb68b", format: minutes },
          { label: t("settings.usageToolTime"), value: totals.toolMs, color: "#e8b13f", format: minutes },
        ]} />
      </Panel>
      <Panel>
        <div style={{ fontWeight: 600, marginBottom: 10 }}>{t("settings.usageSkillLoads")}</div>
        {perSkill.length === 0 ? (
          <div style={{ opacity: 0.7, fontSize: 12 }}>{t("settings.usageSkillLoadsEmpty")}</div>
        ) : perSkill.map((row) => (
          <div key={row.id} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0" }}>
            <span>{row.id}</span>
            <span>{row.count}</span>
          </div>
        ))}
      </Panel>
      <Panel>
        <div style={{ fontWeight: 600, marginBottom: 10 }}>{t("settings.usageSessionCards")}</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 12 }}>
          {perSession.map((row) => (
            <div key={row.id} style={{
              border: "1px solid color-mix(in oklab, currentColor 12%, transparent)",
              borderRadius: 10, padding: 12,
            }}>
              <div style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={row.title}>
                {row.title}
              </div>
              <div style={{ opacity: 0.7, fontSize: 12, marginTop: 6, display: "grid", gap: 2 }}>
                <span>{t("settings.usageTokens")} {formatCompactTokenCount(row.total)}</span>
                <span>{t("settings.usageCacheHit")} {row.cacheHit}</span>
                <span>{t("settings.usageToolCalls")} {row.tools} · {t("settings.usageSkillLoads")} {row.skills}</span>
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
