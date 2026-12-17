#!/usr/bin/env node
/**
 * Pack the built renderer as a hot-update bundle for GitHub Releases.
 *
 * Usage:
 *   node scripts/pack-renderer-update.mjs [--version x.y.z] [--out dir]
 *
 * Reads apps/desktop/out/renderer (run `pnpm --filter @pi-desktop/desktop
 * build` first), writes <out>/renderer-update.zip (index.html at zip root)
 * and <out>/renderer-update.json ({version, sha256}). Upload both as assets
 * of a GitHub Release on John9816/PI-Desktop; installed apps pick it up on
 * startup and apply it on the next launch (see
 * apps/desktop/electron/main/hot-update.ts). The version must be greater
 * than the bundled app version of installs that should receive it.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const argValue = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const rendererDir = join(root, "apps/desktop/out/renderer");
if (!existsSync(join(rendererDir, "index.html"))) {
  console.error(`No built renderer at ${rendererDir}; build the desktop app first.`);
  process.exit(1);
}
const pkg = JSON.parse(readFileSync(join(root, "apps/desktop/package.json"), "utf8"));
const version = argValue("--version") || pkg.version;
const outDir = resolve(argValue("--out") || join(root, "dist-hot-update"));
mkdirSync(outDir, { recursive: true });

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

// CRC-32 (IEEE) table for zip entries.
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const files = walk(rendererDir).sort();
const chunks = [];
const central = [];
let offset = 0;
for (const file of files) {
  const name = relative(rendererDir, file).split("\\").join("/");
  const data = readFileSync(file);
  const compressed = deflateRawSync(data, { level: 9 });
  const useDeflate = compressed.length < data.length;
  const stored = useDeflate ? compressed : data;
  const nameBuffer = Buffer.from(name, "utf8");
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x0800, 6); // UTF-8 names
  local.writeUInt16LE(useDeflate ? 8 : 0, 8);
  local.writeUInt32LE(crc32(data), 14);
  local.writeUInt32LE(stored.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBuffer.length, 26);
  chunks.push(local, nameBuffer, stored);

  const entry = Buffer.alloc(46);
  entry.writeUInt32LE(0x02014b50, 0);
  entry.writeUInt16LE(20, 4);
  entry.writeUInt16LE(20, 6);
  entry.writeUInt16LE(0x0800, 8);
  entry.writeUInt16LE(useDeflate ? 8 : 0, 10);
  entry.writeUInt32LE(crc32(data), 16);
  entry.writeUInt32LE(stored.length, 20);
  entry.writeUInt32LE(data.length, 24);
  entry.writeUInt16LE(nameBuffer.length, 28);
  entry.writeUInt32LE(offset, 42);
  central.push(entry, nameBuffer);
  offset += local.length + nameBuffer.length + stored.length;
}
const centralSize = central.reduce((sum, b) => sum + b.length, 0);
const eocd = Buffer.alloc(22);
eocd.writeUInt32LE(0x06054b50, 0);
eocd.writeUInt16LE(files.length, 8);
eocd.writeUInt16LE(files.length, 10);
eocd.writeUInt32LE(centralSize, 12);
eocd.writeUInt32LE(offset, 16);

const zip = Buffer.concat([...chunks, ...central, eocd]);
const zipPath = join(outDir, "renderer-update.zip");
writeFileSync(zipPath, zip);
const meta = { version, sha256: createHash("sha256").update(zip).digest("hex") };
writeFileSync(join(outDir, "renderer-update.json"), `${JSON.stringify(meta, null, 2)}\n`);
console.log(
  `renderer-update ${version}: ${files.length} files, ${(statSync(zipPath).size / 1024).toFixed(0)} KiB -> ${outDir}`,
);
console.log("Upload renderer-update.zip + renderer-update.json to a GitHub Release.");
