/**
 * duck-pi report library: the host-owned launcher entry, its tab kind, the
 * file:// URL handed to the embedded browser, and the tab's first paint.
 * Rendered through Vite SSR with only the IPC bridge and the store stubbed.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const API_STUB = fileURLToPath(new URL("./helpers/api.reports-stub.ts", import.meta.url));
const STORE_STUB = fileURLToPath(new URL("./helpers/app-store.reports-stub.ts", import.meta.url));

async function withReportsRender(run) {
  const server = await createServer({
    root: ROOT,
    configFile: false,
    server: { middlewareMode: true, hmr: false, ws: false },
    esbuild: { jsx: "automatic" },
    appType: "custom",
    optimizeDeps: { noDiscovery: true, include: [] },
    plugins: [
      {
        name: "reports-stubs",
        enforce: "pre",
        async resolveId(source, importer) {
          if (!importer) return null;
          const resolved = await this.resolve(source, importer, { skipSelf: true });
          const id = (resolved?.id ?? "").replaceAll("\\", "/");
          if (id.endsWith("/src/lib/api.ts")) return API_STUB;
          if (id.endsWith("/src/stores/app-store.ts")) return STORE_STUB;
          return null;
        },
      },
    ],
  });
  try {
    const tabs = await server.ssrLoadModule("/src/lib/work-panel-tabs.ts");
    const { ReportsTab, toFileUrl, sameReportEntries } = await server.ssrLoadModule("/src/components/workpanel/ReportsTab.tsx");
    const { reportsEn, reportsZh } = await server.ssrLoadModule("/src/locales/reports.ts");
    const i18n = createInstance();
    await i18n.init({
      lng: "en",
      ns: ["reports"],
      defaultNS: "reports",
      resources: { en: { reports: reportsEn }, "zh-CN": { reports: reportsZh } },
    });
    const render = () => renderToStaticMarkup(
      createElement(I18nextProvider, { i18n }, createElement(ReportsTab)),
    );
    await run({ tabs, toFileUrl, sameReportEntries, render, reportsEn, reportsZh });
  } finally {
    await server.close();
  }
}

test("the reports launcher is a host-owned, known singleton tab", async () => {
  await withReportsRender(({ tabs }) => {
    const tab = tabs.toolWorkPanelTab("reports");
    assert.deepEqual(tab, { id: "reports", kind: "reports" });
    assert.equal(tabs.isKnownWorkPanelTab(tab), true);
    assert.equal(tabs.isKnownWorkPanelTab({ id: "x", kind: "unknown" }), false);
  });
});

test("report paths become percent-encoded file URLs", async () => {
  await withReportsRender(({ toFileUrl }) => {
    assert.equal(
      toFileUrl("/Users/me/.answer-me-with-html/pages/topic.html"),
      "file:///Users/me/.answer-me-with-html/pages/topic.html",
    );
    assert.equal(
      toFileUrl("/Users/me/.answer-me-with-html/pages/我的 报告#1.html"),
      "file:///Users/me/.answer-me-with-html/pages/%E6%88%91%E7%9A%84%20%E6%8A%A5%E5%91%8A%231.html",
    );
  });
});

test("the reports tab renders its heading, refresh control and first-paint state", async () => {
  await withReportsRender(({ render }) => {
    const html = render();
    assert.match(html, /class="reports-tab"/);
    assert.match(html, /Reports/);
    assert.match(html, /Pages written and updated as the conversation goes on/);
    assert.match(html, /class="reports-sync"/);
    assert.match(html, /Auto-syncing while this tab is open/);
    assert.match(html, /class="[^"]*reports-refresh/);
    assert.match(html, /Loading reports/);
    assert.doesNotMatch(html, /class="reports-row"/);
  });
});

test("a poll that found no change does not repaint the list", async () => {
  await withReportsRender(({ sameReportEntries }) => {
    const base = [
      { name: "a.html", path: "/p/a.html", size: 100, mtimeMs: 1000 },
      { name: "b.html", path: "/p/b.html", size: 200, mtimeMs: 900 },
    ];
    assert.equal(sameReportEntries([], []), true);
    assert.equal(sameReportEntries(base, base.map((entry) => ({ ...entry }))), true);
    assert.equal(sameReportEntries(base, [...base].reverse()), false);
    assert.equal(sameReportEntries(base, [{ ...base[0], mtimeMs: 1001 }, base[1]]), false);
    assert.equal(sameReportEntries(base, [base[0]]), false);
    assert.equal(sameReportEntries([], [{ name: "new.html", path: "/p/new.html", size: 1, mtimeMs: 1 }]), false);
  });
});

test("report copy is available in both shipped languages", async () => {
  await withReportsRender(({ reportsEn, reportsZh }) => {
    assert.deepEqual(Object.keys(reportsEn).sort(), Object.keys(reportsZh).sort());
    assert.equal(reportsZh.title, "报告");
    assert.equal(reportsEn.title, "Reports");
  });
});
