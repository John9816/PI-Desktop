/**
 * electron-builder afterPack hook: ad-hoc sign the macOS app when no real
 * signing identity is configured.
 *
 * A completely unsigned arm64 app downloaded from the internet is reported
 * by Gatekeeper as "已损坏，无法打开" (damaged) and the only fix is
 * `xattr -cr` in a terminal. An ad-hoc signature (codesign --sign -) makes
 * it a normal unidentified-developer app instead: first launch via
 * right-click -> 打开 (older macOS) or System Settings -> Privacy &
 * Security -> Open Anyway (macOS 15+). No command line needed.
 *
 * Skipped when CSC_LINK is set (real Developer ID signing in release.yml)
 * or on non-mac targets. afterPack runs before electron-builder's own
 * signing step; with CSC_IDENTITY_AUTO_DISCOVERY=false that step is a
 * no-op, so the ad-hoc signature survives into the dmg/zip.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

export default async function afterPack(context) {
  if (context.electronPlatformName !== "darwin") return;
  if (process.env.CSC_LINK) return; // real signing configured; leave it alone
  if (process.platform !== "darwin") return; // codesign only exists on macOS

  const appPath = join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  if (!existsSync(appPath)) {
    console.warn(`[adhoc-sign] app not found at ${appPath}, skipping`);
    return;
  }
  const entitlements = join(context.packager.projectDir, "build/entitlements.mac.plist");
  const args = ["--force", "--deep", "--sign", "-", "--options", "runtime"];
  if (existsSync(entitlements)) args.push("--entitlements", entitlements);
  args.push(appPath);
  console.log(`[adhoc-sign] codesign ${args.join(" ")}`);
  execFileSync("codesign", args, { stdio: "inherit" });
  execFileSync("codesign", ["--verify", "--deep", "--strict", appPath], { stdio: "inherit" });
}
