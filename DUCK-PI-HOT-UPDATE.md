# duck-pi 热更新与 macOS 首次安装

## 热更新（renderer 代码包）

未签名的 macOS 包没法用 electron-updater 自动装新版，但 renderer 是纯
JS/CSS/HTML，可以热更新：

- app 启动 15 秒后（仅打包版）查
  `https://api.github.com/repos/John9816/PI-Desktop/releases/latest`，
  找两个 asset：`renderer-update.zip` 和 `renderer-update.json`
  （`{version, sha256}`）。
- json 里的 version 比内置 app 版本和已装热更新都新时，下载 zip、
  校验 sha256、解压到 `<userData>/hot-update/<version>/`，
  写 `<userData>/hot-update/current.json` 指针。
- 下次启动主窗口优先加载热更新包的 `index.html`；加载失败自动清指针、
  回退内置 renderer，不会砖。
- 全量安装新版后，内置版本 >= 热更新版本，热更新自动失效。
- 关掉：环境变量 `DUCK_PI_HOT_UPDATE=0`；换仓库：
  `DUCK_PI_HOT_UPDATE_REPO=owner/repo`。

实现：`apps/desktop/electron/main/hot-update.ts`，接线在
`bootstrap/window.ts`（加载）和 `bootstrap/startup.ts`（后台检查）。

### 发布一个热更新

```bash
pnpm --filter @pi-desktop/desktop build        # 构建 renderer 到 out/renderer
node scripts/pack-renderer-update.mjs --version 0.25.1
# 生成 dist-hot-update/renderer-update.zip + renderer-update.json
gh release create v0.25.1 dist-hot-update/renderer-update.zip dist-hot-update/renderer-update.json
```

注意 version 必须大于已安装 app 的内置版本，否则不会被采用。
只改 renderer（界面/前端逻辑）时用热更新；改了主进程、preload、
host-core 或依赖原生模块，必须发全量包。

### CI 里自动带上热更新包（workflow 改动，需手动加）

当前 token 没有 workflow scope，`.github/workflows/*` 改不了。
把下面这步加到 `macos-dmg.yml` 的 Upload dmg 之前，或加到
`release.yml` 的打包 job 里，并把两个文件加进 artifact/release assets：

```yaml
      - name: Pack renderer hot update
        run: node scripts/pack-renderer-update.mjs
      - name: Upload hot update bundle
        uses: actions/upload-artifact@v4
        with:
          name: duck-pi-renderer-update
          path: dist-hot-update/*
```

发 Release 时把 `dist-hot-update/renderer-update.zip` 和
`renderer-update.json` 一起传到 Release assets，热更新才生效
（只传 artifact 不够，app 只认 Release）。

## macOS 首次安装免命令行（ad-hoc 签名）

完全未签名的 arm64 app 从网上下载后，Gatekeeper 报「已损坏，无法打开」，
只能 `xattr -cr`。ad-hoc 签名（`codesign --sign -`）后变成普通的
「未识别开发者」：右键 → 打开（旧 macOS），或系统设置 → 隐私与安全性 →
仍要打开（macOS 15+）。不用命令行。

已接进打包流程：`apps/desktop/package.json` 的 `build.afterPack` 指向
`scripts/after-pack-adhoc-sign.mjs`。electron-builder 打包后、生成 dmg 前
自动 ad-hoc 签名（带 hardened runtime + 现有 entitlements）。
配了 `CSC_LINK`（正式 Developer ID 签名）时自动跳过，不影响 release 流水线。
`macos-dmg.yml` 不用改，下次触发打出的 dmg 就带 ad-hoc 签名。

手动给已有的 app 签名：

```bash
codesign --force --deep --sign - --options runtime \
  --entitlements apps/desktop/build/entitlements.mac.plist \
  /Applications/duck-pi.app
```
