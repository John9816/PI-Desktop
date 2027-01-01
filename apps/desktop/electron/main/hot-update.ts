/**
 * Renderer hot update (duck-pi).
 *
 * The packaged app is unsigned on macOS, so electron-updater cannot install
 * full-app updates there. The renderer, however, is plain JS/CSS/HTML: we can
 * ship it as a small zip on GitHub Releases and load it from userData on the
 * next launch, no code signing involved.
 *
 * Release asset convention (see scripts/pack-renderer-update.mjs):
 *   renderer-update.zip   contents of out/renderer (index.html at zip root)
 *   renderer-update.json  { "version": "0.25.1", "sha256": "<hex of zip>" }
 *
 * Flow: on startup (packaged builds only) we ask the GitHub API for the
 * latest release of John9816/PI-Desktop. If its renderer-update.json version
 * is newer than both the bundled app version and any installed hot update,
 * we download + verify + extract it into
 *   <userData>/hot-update/<version>/
 * and point <userData>/hot-update/current.json at it. The window loader
 * (bootstrap/window.ts) prefers that index.html and falls back to the
 * bundled renderer if loading fails, clearing the pointer so a bad hot
 * update cannot brick the app.
 *
 * Disable with DUCK_PI_HOT_UPDATE=0. Override the repo with
 * DUCK_PI_HOT_UPDATE_REPO=owner/repo.
 */
import { app } from "electron";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { inflateRawSync } from "node:zlib";

const DEFAULT_REPO = "John9816/PI-Desktop";
const ZIP_ASSET = "renderer-update.zip";
const JSON_ASSET = "renderer-update.json";
const CHECK_DELAY_MS = 15_000;
const FETCH_TIMEOUT_MS = 30_000;

type HotUpdatePointer = { version: string; dir: string };

function hotUpdateRoot(): string {
  return join(app.getPath("userData"), "hot-update");
}

function pointerPath(): string {
  return join(hotUpdateRoot(), "current.json");
}

export function hotUpdateEnabled(): boolean {
  return app.isPackaged && process.env.DUCK_PI_HOT_UPDATE !== "0";
}

/**
 * Compare dotted versions; pre-release suffixes sort before the release.
 * Pre-release identifiers compare segment by segment and purely numeric
 * segments compare by value, so "beta.10" is newer than "beta.9" (plain
 * string ordering would put "beta.10" before "beta.4" and disable every
 * double-digit hot update against a beta.4 install).
 */
export function compareVersions(a: string, b: string): number {
  const parse = (v: string) => {
    const [core, pre = ""] = v.replace(/^v/, "").split("-", 2);
    return { nums: core.split(".").map((n) => Number(n) || 0), pre };
  };
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < Math.max(pa.nums.length, pb.nums.length); i++) {
    const diff = (pa.nums[i] ?? 0) - (pb.nums[i] ?? 0);
    if (diff !== 0) return diff;
  }
  if (pa.pre === pb.pre) return 0;
  if (pa.pre === "") return 1;
  if (pb.pre === "") return -1;
  const as = pa.pre.split(".");
  const bs = pb.pre.split(".");
  for (let i = 0; i < Math.max(as.length, bs.length); i++) {
    const x = as[i];
    const y = bs[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    const xn = /^\d+$/.test(x);
    const yn = /^\d+$/.test(y);
    if (xn && yn) return Number(x) < Number(y) ? -1 : 1;
    // Semver: numeric identifiers always sort lower than alphanumeric ones.
    if (xn !== yn) return xn ? -1 : 1;
    return x < y ? -1 : 1;
  }
  return 0;
}

async function readPointer(): Promise<HotUpdatePointer | null> {
  try {
    const parsed = JSON.parse(await readFile(pointerPath(), "utf8")) as HotUpdatePointer;
    if (typeof parsed.version !== "string" || typeof parsed.dir !== "string") return null;
    // Pointer must stay inside the hot-update root.
    const root = resolve(hotUpdateRoot());
    if (!resolve(parsed.dir).startsWith(root + sep)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Index.html of the installed hot update, or null to use the bundled
 * renderer. A hot update older than (or equal to) the bundled app is
 * ignored: a full install always wins.
 */
export async function resolveHotRendererIndex(): Promise<string | null> {
  if (!hotUpdateEnabled()) return null;
  const pointer = await readPointer();
  if (!pointer) return null;
  if (compareVersions(pointer.version, app.getVersion()) <= 0) return null;
  const index = join(pointer.dir, "index.html");
  return existsSync(index) ? index : null;
}

/** Drop the pointer after a failed load so the next launch uses bundled. */
export async function clearHotUpdatePointer(): Promise<void> {
  await rm(pointerPath(), { force: true }).catch(() => undefined);
}

async function fetchWithTimeout(url: string, accept: string): Promise<Response> {
  const res = await fetch(url, {
    headers: { accept, "user-agent": "duck-pi-hot-update" },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`GET ${url} -> ${res.status}`);
  return res;
}

/** Minimal zip extractor: stored + deflate entries, traversal-safe. */
export function extractZip(buffer: Buffer, destDir: string): Promise<void> {
  return (async () => {
    // Find End Of Central Directory record.
    let eocd = -1;
    for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65_557); i--) {
      if (buffer.readUInt32LE(i) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw new Error("zip: end of central directory not found");
    const count = buffer.readUInt16LE(eocd + 10);
    let offset = buffer.readUInt32LE(eocd + 16);
    const dest = resolve(destDir);
    for (let n = 0; n < count; n++) {
      if (buffer.readUInt32LE(offset) !== 0x02014b50) throw new Error("zip: bad central directory");
      const method = buffer.readUInt16LE(offset + 10);
      const compressedSize = buffer.readUInt32LE(offset + 20);
      const nameLen = buffer.readUInt16LE(offset + 28);
      const extraLen = buffer.readUInt16LE(offset + 30);
      const commentLen = buffer.readUInt16LE(offset + 32);
      const localOffset = buffer.readUInt32LE(offset + 42);
      const name = buffer.toString("utf8", offset + 46, offset + 46 + nameLen);
      offset += 46 + nameLen + extraLen + commentLen;
      if (name.endsWith("/")) continue;
      const target = resolve(dest, name);
      if (!target.startsWith(dest + sep)) throw new Error(`zip: unsafe path ${name}`);
      if (buffer.readUInt32LE(localOffset) !== 0x04034b50) throw new Error("zip: bad local header");
      const localNameLen = buffer.readUInt16LE(localOffset + 26);
      const localExtraLen = buffer.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + localNameLen + localExtraLen;
      const compressed = buffer.subarray(dataStart, dataStart + compressedSize);
      const data = method === 0 ? compressed : method === 8 ? inflateRawSync(compressed) : null;
      if (!data) throw new Error(`zip: unsupported method ${method} for ${name}`);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, data);
    }
  })();
}

async function checkAndInstall(log: (msg: string) => void): Promise<void> {
  const repo = process.env.DUCK_PI_HOT_UPDATE_REPO || DEFAULT_REPO;
  const release = (await (
    await fetchWithTimeout(
      `https://api.github.com/repos/${repo}/releases/latest`,
      "application/vnd.github+json",
    )
  ).json()) as { assets?: Array<{ name: string; browser_download_url: string }> };
  const assets = new Map((release.assets ?? []).map((a) => [a.name, a.browser_download_url]));
  const jsonUrl = assets.get(JSON_ASSET);
  const zipUrl = assets.get(ZIP_ASSET);
  if (!jsonUrl || !zipUrl) return;

  const meta = (await (await fetchWithTimeout(jsonUrl, "application/json")).json()) as {
    version?: string;
    sha256?: string;
  };
  if (!meta.version) return;
  const installed = await readPointer();
  const floor = installed && compareVersions(installed.version, app.getVersion()) > 0
    ? installed.version
    : app.getVersion();
  if (compareVersions(meta.version, floor) <= 0) return;

  log(`hot update ${meta.version} available (current floor ${floor}), downloading`);
  const zip = Buffer.from(
    await (await fetchWithTimeout(zipUrl, "application/octet-stream")).arrayBuffer(),
  );
  if (meta.sha256) {
    const digest = createHash("sha256").update(zip).digest("hex");
    if (digest !== meta.sha256.toLowerCase()) {
      throw new Error(`hot update sha256 mismatch: ${digest} != ${meta.sha256}`);
    }
  }

  const root = hotUpdateRoot();
  const staging = join(root, `.staging-${meta.version}`);
  const finalDir = join(root, meta.version);
  await rm(staging, { recursive: true, force: true });
  await mkdir(staging, { recursive: true });
  await extractZip(zip, staging);
  if (!existsSync(join(staging, "index.html"))) {
    await rm(staging, { recursive: true, force: true });
    throw new Error("hot update zip has no index.html at root");
  }
  await rm(finalDir, { recursive: true, force: true });
  await rename(staging, finalDir);
  const pointer: HotUpdatePointer = { version: meta.version, dir: finalDir };
  const tmpPointer = `${pointerPath()}.tmp`;
  await writeFile(tmpPointer, JSON.stringify(pointer));
  await rename(tmpPointer, pointerPath());
  log(`hot update ${meta.version} installed, applies on next launch`);
}

/** Fire-and-forget background check; never blocks or breaks startup. */
export function scheduleHotUpdateCheck(log: (msg: string) => void = () => undefined): void {
  if (!hotUpdateEnabled()) return;
  setTimeout(() => {
    checkAndInstall(log).catch((error: unknown) => {
      log(`hot update check failed: ${error instanceof Error ? error.message : String(error)}`);
    });
  }, CHECK_DELAY_MS).unref?.();
}
