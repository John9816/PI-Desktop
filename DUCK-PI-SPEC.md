# duck-pi 规格（参照 AIE Desktop 截图整理，个人版）

AIE 是 PI-Desktop 企业分支：改名+内部更新源、企业账号+OpenVPN、托管模型网关、
本地 compat 服务把 Qoder/QwenWork/TokenSwitch 发布为模型来源、托管 CLI、
内部插件（AIPanel/Langfuse/用量上报/RTK/会话编排）、审计表与用量上报队列。

## duck-pi 个人版要做的
1. 品牌 duck-pi（已完成）
2. answer-me-with-HTML 内置 skill（已完成），右侧 Work panel HTML 报告预览：
   演示/加入对话/复制为图片/下载图片/上传报告，明暗/字号/标注
3. 左侧：最近对话 + 项目分组，底部图标栏（设置/扩展/用量/通知）
4. 中间对话流，Composer：智能体/规划/目标，权限（每次询问/允许编辑/全自动），
   模型选择（推理强度 omit~max，上下文），TTFT/TPS 显示
5. AI 服务设置：多 provider（AnyRouter 默认，自定义端点），models.dev 目录
6. 用量页（上下文洞察）：Token/费用/缓存命中/工具调用/活跃时长，
   Token 构成、耗时构成、活动热力图、会话卡片。本地统计，不上报
7. 插件插槽：manifest contributes views/contextCards/composerControl/toolCard/blockRenderer
8. macOS dmg 打包（GitHub Actions release）

## 实现状态 2026-12-17
- answer-me-with-HTML 注册为内置 skill（duck-pi/answer-me-with-html），全量在
  apps/desktop/resources/skills/，生成后用 BrowserPreview 工具在右侧面板预览
- 用量页：设置 → 用量，本地聚合最近 50 会话 Token/费用/缓存/工具调用
- AnyRouter provider 预置（responses，https://anyrouter.top/v1）
- Composer 模式（智能体/规划/目标）与权限 picker 上游已有，确认存在
- .github/workflows/macos-dmg.yml 手动触发打 unsigned dmg

## 实现状态 2026-12-18（非企业清单审计补齐）
- 左侧：最近对话+项目分组已有；底部栏补扩展/用量/通知图标（通知含未读徽标）
- Composer：模式/权限三档/模型搜索/推理档位/上下文占比已有；TTFT/TPS 改常显 chip
- AI 服务：多 provider/自定义端点/models.dev 快照已有；补全目录搜索浏览+价格+一键添加
- 用量页：热力图/构成图/缓存命中已有；补会话卡片网格、技能加载次数统计
- 报告面板：演示/复制图片/下载已有；补加入对话/标注画笔/明暗滤镜/字号缩放
- 缓存：断点/TTL 档位/空闲预热（默认关）/90% 自动压缩均已有
- 性能：工具输出压缩/SQLite WAL+FTS5/插件进程隔离已有；补工具重试预算、启动 idle 预取
- 插件槽位 views/contextCards/composerControl/toolCard/blockRenderer 全部已有
- 未实机验证 Electron UI；标注不持久化、明暗为滤镜反色（最小可用）
