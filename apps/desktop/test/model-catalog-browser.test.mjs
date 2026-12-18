/**
 * The models.dev catalog browser's two halves, executed rather than grepped:
 * the main-process snapshot search (ranking, token matching, price/limit
 * projection, truncation total) and the renderer's price formatting plus
 * one-click-add target rules.
 */
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { ModelsDevCatalog } from "../electron/main/models-dev-catalog.ts";
import {
  catalogAddTargets,
  catalogPriceParts,
  formatCatalogPrice,
  providerHasModel,
} from "../src/components/settings/model-catalog-browser.ts";

const fixture = {
  anthropic: {
    name: "Anthropic",
    api: "https://api.anthropic.com",
    models: {
      "claude-sonnet-4-5": {
        id: "claude-sonnet-4-5",
        name: "Claude Sonnet 4.5",
        family: "claude-sonnet",
        reasoning: true,
        tool_call: true,
        limit: { context: 200_000, output: 64_000 },
        cost: { input: 3, output: 15, cache_read: 0.3 },
      },
    },
  },
  openrouter: {
    name: "OpenRouter",
    models: {
      "anthropic/claude-sonnet-4-5": {
        id: "anthropic/claude-sonnet-4-5",
        name: "Claude Sonnet 4.5 (OpenRouter)",
        family: "claude-sonnet",
        reasoning: true,
        limit: { context: 200_000, output: 64_000 },
        cost: { input: 3.3, output: 16.5 },
      },
      "free-model": {
        id: "free-model",
        name: "Free Model",
        reasoning: false,
        limit: { context: 32_000 },
        cost: { input: 0, output: 0 },
      },
    },
  },
};

async function loadedCatalog() {
  const dir = await mkdtemp(join(tmpdir(), "pi-catalog-browser-"));
  const catalogPath = join(dir, "api.json");
  await writeFile(catalogPath, JSON.stringify(fixture), "utf8");
  const catalog = new ModelsDevCatalog({ catalogPath });
  assert.equal(await catalog.ensureLoaded(), true);
  return catalog;
}

test("catalog search matches every token and keeps per-provider rows with prices", async () => {
  const catalog = await loadedCatalog();
  const { entries, total } = catalog.searchCatalog({ query: "claude sonnet" });
  assert.equal(total, 2);
  // Exact model id outranks the prefixed relay spelling.
  assert.equal(entries[0].providerKey, "anthropic");
  assert.equal(entries[0].cost.input, 3);
  assert.equal(entries[0].cost.cacheRead, 0.3);
  assert.equal(entries[0].limit.context, 200_000);
  assert.equal(entries[1].providerKey, "openrouter");
  assert.equal(entries[1].cost.output, 16.5);
});

test("catalog browse with an empty query pages and reports the full total", async () => {
  const catalog = await loadedCatalog();
  const page = catalog.searchCatalog({ query: "", limit: 2 });
  assert.equal(page.entries.length, 2);
  assert.equal(page.total, 3);
  const none = catalog.searchCatalog({ query: "no-such-model-xyz" });
  assert.deepEqual(none, { entries: [], total: 0 });
});

test("price formatting keeps free distinct from unpublished", () => {
  assert.equal(formatCatalogPrice(undefined), null);
  assert.equal(formatCatalogPrice(0), "$0");
  assert.equal(formatCatalogPrice(5), "$5");
  assert.equal(formatCatalogPrice(0.3), "$0.3");
  assert.equal(formatCatalogPrice(0.0025), "$0.0025");
  assert.deepEqual(
    catalogPriceParts(
      { cost: { input: 3, output: 15 } },
      { input: "in", output: "out", cacheRead: "cache" },
    ),
    ["in $3", "out $15"],
  );
  assert.deepEqual(
    catalogPriceParts({}, { input: "in", output: "out", cacheRead: "cache" }),
    [],
  );
});

test("one-click add targets only user-owned services and detects duplicates", () => {
  const mine = { id: "a", authKind: "api_key_and_base_url", models: [{ id: "GPT-X" }] };
  const plugin = { id: "b", authKind: "api_key", ownerPluginId: "demo.plugin", models: [] };
  const account = { id: "c", authKind: "oauth", models: [] };
  const targets = catalogAddTargets([mine, plugin, account]);
  assert.deepEqual(targets.map((provider) => provider.id), ["a"]);
  assert.equal(providerHasModel(mine, "gpt-x"), true);
  assert.equal(providerHasModel(mine, "other"), false);
});
