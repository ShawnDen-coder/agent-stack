# Changelog

- - -

### 原生 Pi 包迁移说明

- 默认随包加载 pi-figma-kit、pi-computer-use、pi-subagents、billion-context、pi-web-access、@juicesharp/rpiv-ask-user-question 和 @ff-labs/pi-fff。pi-computer-use 的桌面操作仅支持 macOS。

- **破坏性变更**：退役 `agent-stack` CLI、受管组件安装、Herdr 集成和独立二进制分发。旧 checkout 的 `stack/` 加载路径改为仓库根目录。[迁移步骤](https://github.com/ShawnDen-coder/agent-stack/blob/master/docs/quickstart.md)
- 新的 Pi package 提供 coding Agent、工程协作 skills、Python / TypeScript / Rust 工具选型与增量接入指引，以及 `/retro` 模板。
- 随包提供三语言成员 justfile、分层夹具、发版演练和 SemVer / GitHub Release 指引。维护流程校验独立消费者及 GitHub Release 回读资产。

## 0.1.1 — 2026-11-28

- 修复 GitHub Packages 上传路径。发布脚本将已验收的 tarball 转为绝对路径，避免 npm 将其解释为 Git 仓库地址。
- PR 和发布构建用同一 tarball 执行离线 `npm publish --dry-run`，核对实际发布参数。

## 0.1.0 — 2026-11-28

- 首个 Git tag。Node.js 24+ 的 npm CLI 和四个平台的独立可执行文件已通过构建验收。npm 上传失败，GitHub Release 创建步骤跳过。
- `agent-stack validate` 校验 checkout 中的声明及共享锁，`lock` 从受支持的目标创建首份共享锁。
- 原生 macOS 支持完整 coding setup、doctor 与 Herdr pane 中的 `run coding`。Windows x64 支持 Herdr-only 安装。
- 已有 Pi 可以通过 `pi install` 从 Git checkout 加载 coding Agent 和三个共享 skills。
