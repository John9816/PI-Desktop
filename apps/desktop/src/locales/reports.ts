/**
 * duck-pi report library copy, its own i18next namespace like `auth`:
 * the launcher entry and its tab are duck-pi additions, so the strings live
 * with the renderer instead of the shared catalogue every locale must fill.
 */
export const reportsEn = {
  title: "Reports",
  subtitle: "Pages written and updated as the conversation goes on",
  autoSync: "Auto-syncing while this tab is open",
  syncHint: "The agent can render a page, replace it, or patch one panel; an open preview reloads on its own.",
  loading: "Loading reports…",
  empty: "No reports yet",
  emptyHint: "Ask the agent to answer with HTML; it can keep updating the same page as you talk.",
  failed: "Could not read the report library.",
  retry: "Retry",
  refresh: "Refresh",
  sizeUnit: "KB",
};

export const reportsZh = {
  title: "报告",
  subtitle: "对话过程中逐步写成、持续更新的页面",
  autoSync: "本页打开时自动同步",
  syncHint: "Agent 可以生成新页、整页替换或只改一个面板；已打开的预览会自动重载。",
  loading: "正在读取报告…",
  empty: "还没有报告",
  emptyHint: "让 Agent 用 HTML 回答；同一份页面可以在对话中不断补充、更新。",
  failed: "报告库读取失败。",
  retry: "重试",
  refresh: "刷新",
  sizeUnit: "KB",
};
