/**
 * duck-pi report library: the historical pages produced by the bundled
 * `answer-me-with-html` skill.
 *
 * The renderer is sandboxed (`contextIsolation`, `sandbox`, no file:// XHR),
 * so it cannot see `~/.answer-me-with-html/pages`. This channel is deliberately
 * narrow: one fixed directory under the user's home, file names only, no
 * content, no recursion, never a caller-supplied path. Everything else stays
 * in the workspace-scoped `fs/*` channels.
 */
import { homedir } from "node:os";
import { join } from "node:path";
import { readdir, stat } from "node:fs/promises";
import { IPC } from "@pi-desktop/shared";
import type { IpcRegistrar } from "./types";

/** Only the pages the skill writes; a bounded list keeps the panel cheap. */
const MAX_REPORTS = 200;

export type ReportEntry = {
  name: string;
  /** Absolute path, handed back to the browser tab as a file:// URL. */
  path: string;
  size: number;
  mtimeMs: number;
};

export function reportsDirectory(): string {
  return join(homedir(), ".answer-me-with-html", "pages");
}

async function readReportEntries(): Promise<ReportEntry[]> {
  const root = reportsDirectory();
  let names: string[];
  try {
    names = await readdir(root);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") return [];
    throw error;
  }
  const entries = await Promise.all(
    names
      .filter((name) => /\.html?$/i.test(name))
      .map(async (name): Promise<ReportEntry | null> => {
        const path = join(root, name);
        try {
          const info = await stat(path);
          if (!info.isFile()) return null;
          return { name, path, size: info.size, mtimeMs: info.mtimeMs };
        } catch {
          // A page removed between readdir and stat is not a library entry.
          return null;
        }
      }),
  );
  return entries
    .filter((entry): entry is ReportEntry => entry !== null)
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
    .slice(0, MAX_REPORTS);
}

export function registerReportsIpc({ registrar }: { registrar: IpcRegistrar }): void {
  registrar.handle(IPC.invoke.reportsList, async () => ({
    entries: await readReportEntries(),
  }));
}
