import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadStyles } from "./helpers/styles.mjs";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [appShell, settingsDialog, notificationCenter, backButton, styles] =
  await Promise.all([
    read("../src/features/app/AppShell.tsx"),
    read("../src/features/settings/SettingsDialog.tsx"),
    read("../src/components/NotificationCenter.tsx"),
    read("../src/components/FullscreenBackButton.tsx"),
    loadStyles(),
  ]);

test("the shared back button is an arrow icon plus a visible label", () => {
  assert.match(backButton, /<IconArrowLeft size=\{16\} aria-hidden \/>/);
  assert.match(backButton, /data-nav="fullscreen-back"/);
  assert.match(backButton, /t\("nav\.back"\)/);
  const block = styles.match(/\.fullscreen-back-btn\s*\{[^}]+\}/)?.[0] ?? "";
  // Pinned to the window's bottom-left corner in every fullscreen page.
  assert.match(block, /position:\s*fixed;/);
  assert.match(block, /left:\s*16px;/);
  assert.match(block, /bottom:\s*16px;/);
  assert.match(block, /white-space:\s*nowrap;/);
});

test("Settings (and Usage on its tab) fills the whole window", () => {
  assert.match(settingsDialog, /<FullscreenBackButton onBack=\{onClose\} \/>/);
  const overlay =
    styles.match(/\.settings-dialog-overlay\s*\{[^}]+\}/)?.[0] ?? "";
  assert.match(overlay, /padding:\s*0;/);
  const dialog = styles.match(/\.settings-dialog\s*\{[^}]+\}/)?.[0] ?? "";
  assert.match(dialog, /width:\s*100%;/);
  assert.match(dialog, /height:\s*100%;/);
  assert.match(dialog, /border-radius:\s*0;/);
  assert.doesNotMatch(styles, /width:\s*min\(100%, 1080px\)/);
});

test("Extensions takes the whole window with a bottom-left way back", () => {
  assert.match(appShell, /const pluginsFullscreen = page === "plugins";/);
  assert.match(appShell, /pluginsFullscreen && "plugins-fullscreen"/);
  assert.match(
    appShell,
    /\{pluginsFullscreen && \(\s*<FullscreenBackButton/,
  );
  // Back returns where the user came from, or to chat as the main surface.
  assert.match(appShell, /if \(canNavBack\(\)\) navBack\(\);\s*else setPage\("chat"\);/);
  // Sidebar and work panel step aside but stay mounted.
  assert.match(
    styles,
    /\.app-shell\.plugins-fullscreen \.sidebar,\s*\.app-shell\.plugins-fullscreen \.work-panel,\s*\.app-shell\.plugins-fullscreen \.app-work-panel-toggle\s*\{\s*display:\s*none;/,
  );
  // A maximized work panel yields to the fullscreen page instead of
  // leaving a blank shell, and is restored on return.
  assert.match(
    appShell,
    /const effectiveWorkPanelMaximized = workPanelMaximized && !pluginsFullscreen;/,
  );
});

test("Notifications fill the whole window with a bottom-left way back", () => {
  assert.match(notificationCenter, /notification-fullscreen/);
  assert.match(
    notificationCenter,
    /<FullscreenBackButton onBack=\{\(\) => closePopover\(\)\} \/>/,
  );
  const block = styles.match(/\.notification-popover\s*\{[^}]+\}/)?.[0] ?? "";
  assert.match(block, /position:\s*fixed;/);
  assert.match(block, /inset:\s*0;/);
  assert.doesNotMatch(block, /360px/);
  // No popover anchoring math remains.
  assert.doesNotMatch(notificationCenter, /popoverPos/);
});
