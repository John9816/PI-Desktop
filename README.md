<div align="center">

<img src="docs/public/readme/logo.png" alt="duck-pi" width="108" />

# duck-pi

### A local-first desktop workspace for AI agents

Projects, sessions, models, plugins, and HTML reports — in one persistent desktop app.

Local-first · Model-agnostic · Plugin-powered · macOS / Windows / Linux

<br />

[![Release](https://img.shields.io/github/v/release/John9816/PI-Desktop?label=release)](https://github.com/John9816/PI-Desktop/releases/latest)
[![CI](https://github.com/John9816/PI-Desktop/actions/workflows/ci.yml/badge.svg)](https://github.com/John9816/PI-Desktop/actions/workflows/ci.yml)
[![License](https://img.shields.io/github/license/John9816/PI-Desktop)](LICENSE)

<br />

**[Download](https://github.com/John9816/PI-Desktop/releases/latest)** ·
[Build a Plugin](docs/plugin-development.md) ·
[简体中文](README.zh-CN.md)

</div>

---

## What is duck-pi?

duck-pi gives AI agents a desktop workspace of their own — not a terminal tab,
not an IDE sidebar. Open a project, start a session, pick a model, and let the
agent read code, edit files, run commands, and report back, while you watch,
steer, and review in a three-pane layout: sessions on the left, conversation
in the middle, work panel on the right.

Everything runs on your machine. Sessions, settings, and credentials stay
local; model requests go directly to the provider you configured.

## Features

### Agent workspace

- **Three modes** — Agent (execute), Plan (review the approach first), Goal
  (define the outcome, the agent drives)
- **Permission levels** — ask every time, allow edits, or fully automatic;
  privileged operations always pass through the permission layer
- **Persistent sessions** — organized by project, searchable, resumable across
  app launches; queue prompts while the agent is running
- **Subagents & worker sessions** — delegate exploration, implementation, or
  review to background agents with their own context
- **Composer** — model search, reasoning levels (omit → max), context usage,
  TTFT/TPS shown live

### HTML reports

- Built-in **answer-me-with-HTML** skill: complex answers become readable
  one-page HTML reports, opened in the right-side work panel
- Present, copy as image, download, add to conversation, annotate, light/dark,
  and font-size controls on the report toolbar

### Models & providers

- AnyRouter preset out of the box; add any OpenAI-compatible or Anthropic
  endpoint, custom gateways, or local models (Ollama, LM Studio)
- Built-in models.dev catalog: search thousands of models with pricing and
  add one to your provider in a click
- Switch models mid-session; different sessions can use different models

### Usage insights

- Local-only usage page: tokens, estimated cost, cache hit rate, tool calls,
  active time
- Activity heatmap, token composition, time composition, session cards, and
  skill load counts — nothing is uploaded

### Performance

- Prompt-cache breakpoints with retention tiers (`PI_CACHE_RETENTION`)
- Tool-output compression: head and tail kept, middle truncated with a marker
- Context auto-compaction, idle prefetch, SQLite (WAL + FTS5) storage,
  per-plugin process isolation

### Plugins

Plugins extend the agent and the desktop itself — panels, work-panel views,
composer controls, tool cards, block renderers, MCP servers, skills, themes,
and background services, declared through `manifest.json` contributes slots.
See the [plugin development guide](docs/plugin-development.md).

### Account & updates

- Optional sign-in (register / log in / reset password by email code);
  the app works without an account
- Auto-update checks against GitHub Releases, plus renderer hot updates:
  interface fixes can ship without reinstalling the whole app

## Install

Download the latest build from
[Releases](https://github.com/John9816/PI-Desktop/releases/latest).

| Platform | Architecture  | Package                                 |
| -------- | ------------- | --------------------------------------- |
| macOS    | Apple Silicon | `.dmg` / `.zip`                         |
| macOS    | Intel         | `.dmg` / `.zip`                         |
| Windows  | x64           | Installer / `.zip`                      |
| Linux    | x64 / ARM64   | `.AppImage` / `.deb` / `.rpm` / `.asar` |

macOS builds are ad-hoc signed. On first launch, right-click the app and
choose **Open** (macOS 15+: System Settings → Privacy & Security → **Open
Anyway**). No terminal command needed.

Linux packages require glibc 2.35+ (Ubuntu 22.04+, Debian 12+, Fedora 36+).

## Getting started

1. Install duck-pi
2. Add a provider and API key in Settings → AI Services (AnyRouter is preset)
3. Open a local project folder
4. Start a session in Agent, Plan, or Goal mode

## Development

Requirements: Node.js `>=22.19`, pnpm `>=10`, stable Rust toolchain.

```bash
git clone https://github.com/John9816/PI-Desktop.git
cd PI-Desktop

pnpm install
cargo build -p host-core
pnpm build:js

pnpm dev
```

Validate:

```bash
pnpm typecheck
pnpm lint
pnpm test
```

Repository layout:

```text
apps/desktop/       Electron app (renderer, main process, preload)
apps/pi-host/       Host sidecar
crates/host-core/   Rust host core (persistence, native state)
packages/           Agent runtime, plugin SDK, shared contracts, i18n
skills/             Built-in skills (answer-me-with-HTML)
docs/               Architecture, specs, plugin guide
```

## License

duck-pi is licensed under the **GNU Lesser General Public License v3.0**.
See [LICENSE](LICENSE) for details.
