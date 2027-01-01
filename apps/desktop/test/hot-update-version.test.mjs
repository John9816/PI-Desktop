/**
 * Renderer hot updates only load when their version sorts newer than the
 * packaged app. Pre-release identifiers used to be compared as plain
 * strings, which made beta.10 older than beta.4 and silently fell back to
 * the bundled renderer (so no new UI shipped from beta.10 onwards).
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "vite";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const ELECTRON_STUB = fileURLToPath(new URL("./helpers/electron.hot-update-stub.ts", import.meta.url));

async function withHotUpdate(run) {
  const server = await createServer({
    root: ROOT,
    configFile: false,
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: { alias: { electron: ELECTRON_STUB } },
    ssr: { noExternal: ["electron"] },
  });
  try {
    const mod = await server.ssrLoadModule("/electron/main/hot-update.ts");
    await run(mod);
  } finally {
    await server.close();
  }
}

test("double-digit betas sort after single-digit betas", async () => {
  await withHotUpdate(({ compareVersions }) => {
    assert.ok(compareVersions("0.25.0-beta.10", "0.25.0-beta.4") > 0);
    assert.ok(compareVersions("0.25.0-beta.11", "0.25.0-beta.10") > 0);
    assert.ok(compareVersions("0.25.0-beta.9", "0.25.0-beta.10") < 0);
    assert.equal(compareVersions("0.25.0-beta.10", "0.25.0-beta.10"), 0);
  });
});

test("core versions win, and a release beats any pre-release", async () => {
  await withHotUpdate(({ compareVersions }) => {
    assert.ok(compareVersions("0.25.1-beta.1", "0.25.0-beta.99") > 0);
    assert.ok(compareVersions("0.25.0", "0.25.0-beta.99") > 0);
    assert.ok(compareVersions("0.25.0-beta.4", "0.25.0") < 0);
    assert.ok(compareVersions("v0.26.0-beta.2", "0.25.0") > 0);
    assert.ok(compareVersions("0.25.0-beta.2", "0.25.0-beta.2.1") < 0);
    assert.ok(compareVersions("0.25.0-beta.2", "0.25.0-rc.1") < 0);
  });
});

test("a beta.10 hot update pointer resolves instead of falling back", async () => {
  const userData = await mkdtemp(join(tmpdir(), "duckpi-hot-"));
  const previous = process.env.DUCKPI_TEST_USERDATA;
  process.env.DUCKPI_TEST_USERDATA = userData;
  try {
    const dir = join(userData, "hot-update", "0.25.0-beta.10");
    await mkdir(dir, { recursive: true });
    const index = join(dir, "index.html");
    await writeFile(index, "<!doctype html><title>beta.10</title>");
    await writeFile(
      join(userData, "hot-update", "current.json"),
      JSON.stringify({ version: "0.25.0-beta.10", dir }),
    );
    await withHotUpdate(async ({ resolveHotRendererIndex }) => {
      assert.equal(await resolveHotRendererIndex(), index);
    });
  } finally {
    if (previous === undefined) delete process.env.DUCKPI_TEST_USERDATA;
    else process.env.DUCKPI_TEST_USERDATA = previous;
    await rm(userData, { recursive: true, force: true });
  }
});
