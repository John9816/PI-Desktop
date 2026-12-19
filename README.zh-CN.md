<div align="center">

<img src="docs/public/readme/logo.png" alt="duck-pi" width="108" />

# duck-pi

### 本地优先的 AI 智能体桌面工作台

项目、会话、模型、插件、HTML 报告——都在一个常驻桌面应用里。

本地优先 · 模型自由 · 插件扩展 · macOS / Windows / Linux

<br />

[![Release](https://img.shields.io/github/v/release/John9816/PI-Desktop?label=release)](https://github.com/John9816/PI-Desktop/releases/latest)
[![CI](https://github.com/John9816/PI-Desktop/actions/workflows/ci.yml/badge.svg)](https://github.com/John9816/PI-Desktop/actions/workflows/ci.yml)
[![License](https://img.shields.io/github/license/John9816/PI-Desktop)](LICENSE)

<br />

**[下载](https://github.com/John9816/PI-Desktop/releases/latest)** ·
[插件开发](docs/plugin-development.md) ·
[English](README.md)

</div>

---

## duck-pi 是什么？

duck-pi 给 AI 智能体一个自己的桌面工作台——不是终端标签页，也不是 IDE
侧边栏。打开项目、开一个会话、选好模型，智能体读代码、改文件、跑命令、
汇报结果，你在三栏布局里盯着、引导、审查：左边会话，中间对话，右边工作面板。

一切都在你自己的机器上运行。会话、设置、凭据都存在本地；模型请求直连你
配置的服务商。

## 功能

### 智能体工作台

- **三种模式**——智能体（直接执行）、规划（先审方案）、目标（定结果，
  智能体自己推进）
- **权限三档**——每次询问、允许编辑、全自动；特权操作始终过权限层
- **持久会话**——按项目分组、可搜索、重启应用可续；智能体运行时可排队发消息
- **子智能体与工作会话**——把探索、实现、审查委派给独立上下文的后台智能体
- **输入区**——模型搜索、推理档位（omit → max）、上下文占比、TTFT/TPS 常显

### HTML 报告

- 内置 **answer-me-with-HTML** 技能：复杂回答生成可读的一页 HTML 报告，
  在右侧工作面板打开预览
- 报告工具栏：演示、复制为图片、下载、加入对话、标注、明暗切换、字号缩放

### 模型与服务商

- AnyRouter 预置开箱即用；可加任意 OpenAI 兼容 / Anthropic 端点、
  自定义网关、本地模型（Ollama、LM Studio）
- 内置 models.dev 模型目录：搜索上万模型并看价格，一键添加到你的服务商
- 会话中途可换模型；不同会话可用不同模型

### 用量洞察

- 纯本地用量页：Token、估算费用、缓存命中、工具调用、活跃时长
- 活动热力图、Token 构成、耗时构成、会话卡片、技能加载次数——不上传任何数据

### 性能

- 提示词缓存断点 + TTL 档位（`PI_CACHE_RETENTION`）
- 工具输出压缩：保留头尾、中间截断并标注
- 上下文自动压缩、启动空闲预取、SQLite（WAL + FTS5）存储、插件进程隔离

### 插件

插件同时扩展智能体和桌面本身——面板、工作面板视图、输入区控件、工具卡片、
块渲染器、MCP 服务、技能、主题、后台服务，通过 `manifest.json` 的
contributes 槽位声明。见[插件开发指南](docs/plugin-development.md)。

### 账号与更新

- 可选登录（注册 / 登录 / 邮箱验证码找回密码）；不登录也能用
- 自动更新检查 GitHub Releases，另有界面热更新：界面修复不用重装整个应用

## 安装

从 [Releases](https://github.com/John9816/PI-Desktop/releases/latest) 下载最新版。

| 平台    | 架构          | 安装包                                  |
| ------- | ------------- | --------------------------------------- |
| macOS   | Apple Silicon | `.dmg` / `.zip`                         |
| macOS   | Intel         | `.dmg` / `.zip`                         |
| Windows | x64           | 安装程序 / `.zip`                       |
| Linux   | x64 / ARM64   | `.AppImage` / `.deb` / `.rpm` / `.asar` |

macOS 包为 ad-hoc 签名。首次打开右键选「打开」（macOS 15+ 到系统设置 →
隐私与安全性 →「仍要打开」），不用命令行。

Linux 包需要 glibc 2.35+（Ubuntu 22.04+、Debian 12+、Fedora 36+）。

## 快速开始

1. 安装 duck-pi
2. 设置 → AI 服务，填服务商和 API Key（AnyRouter 已预置）
3. 打开一个本地项目文件夹
4. 用智能体 / 规划 / 目标模式开会话

## 开发

环境要求：Node.js `>=22.19`、pnpm `>=10`、stable Rust 工具链。

```bash
git clone https://github.com/John9816/PI-Desktop.git
cd PI-Desktop

pnpm install
cargo build -p host-core
pnpm build:js

pnpm dev
```

验证：

```bash
pnpm typecheck
pnpm lint
pnpm test
```

仓库结构：

```text
apps/desktop/       Electron 应用（渲染层、主进程、preload）
apps/pi-host/       Host sidecar
crates/host-core/   Rust host core（持久化、原生状态）
packages/           Agent runtime、插件 SDK、共享契约、i18n
skills/             内置技能（answer-me-with-HTML）
docs/               架构、规格、插件指南
```

## 许可证

duck-pi 采用 **GNU Lesser General Public License v3.0**。
详见 [LICENSE](LICENSE)。
