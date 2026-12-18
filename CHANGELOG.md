# Changelog

- - -
## 0.9.0 - 2026-12-18
#### Features
- implement Option A Pi benchmark suite, ledger v2, and decision scorecard - (2cb7512) - ShawnDen-coder
#### Bug Fixes
- (**benchmark**) harden live Promptfoo/Pi runners and record 0.8.0 canonical DeepSeek baseline - (d5fe180) - ShawnDen-coder
- (**ci**) make task-ab unit tests work without Python/uv and cross-platform on Windows - (afcca9c) - ShawnDen-coder
- address Coco review P0/P1 findings in benchmark suite and ledger sync - (829d3de) - ShawnDen-coder
#### Documentation
- (**evaluations**) publish 0.8.0 benchmark baseline, charts, and decision scorecard to README and static site - (695358b) - ShawnDen-coder

- - -

## 0.8.0 - 2026-12-17
#### Features
- upgrade to Pi 1.10.0 with /start, /grab, on-demand skills, and eval ledger - (11cfdd7) - ShawnDen-coder

- - -

## 0.7.0 - 2026-12-11
#### Features
- add ui-prototype workflow, /proto preview extension, and dependency upgrades - (b2a5d75) - ShawnDen-coder
#### Bug Fixes
- ensure ui-prototype extension and test work on Windows - (590d6dd) - ShawnDen-coder

- - -

## 0.6.0 - 2026-12-11
#### Features
- bundle web guidance and strengthen writing evals - (955b014) - ShawnDen-coder
- guide code naming and evaluate writing with paired reviews - (6cf40d0) - ShawnDen-coder
#### Bug Fixes
- verify encoded payloads and async completion in writing evals - (e2823ce) - ShawnDen-coder
- preserve pnpm release-age checks for bundled web guidance - (9ddb905) - ShawnDen-coder

- - -

## 0.5.0 - 2026-12-05
#### Features
- expose workflow stages through /stack and guide verification - (7f30827) - ShawnDen-coder
#### Documentation
- align lifecycle diagrams and troubleshooting with /stack actions - (2d55e45) - ShawnDen-coder

- - -

## 0.4.0 - 2026-12-03
#### Features
- configure bundled subagents and remove the Figma plugin - (deaec23) - ShawnDen-coder
#### Documentation
- show how to install a public release in Pi - (4760889) - ShawnDen-coder
#### Miscellaneous Chores
- (**npm**) configure GitHub Packages for the project scope - (5165c1c) - ShawnDen-coder

- - -

## 0.3.0 - 2026-12-02
#### Features
- discover decision evidence during requirement shaping - (6845a0a) - ShawnDen-coder
#### Documentation
- add Rspress documentation site and GitHub Pages workflow - (e7120d8) - ShawnDen-coder
#### Miscellaneous Chores
- (**deps**) update toolkit dependencies and documentation - (612dda1) - ShawnDen-coder

- - -

## 0.2.0 - 2026-12-01
#### Features
- bundle seven default Pi plugins and confirm new requirements - (af45dbd) - ShawnDen-coder
- <span style="background-color: #d73a49; color: white; padding: 2px 6px; border-radius: 3px; font-weight: bold; font-size: 0.85em;">BREAKING</span>replace the managed CLI with native Pi engineering workflows - (c807403) - ShawnDen-coder
- distribute native Pi workflow package - (79d18f8) - ShawnDen-coder
- make Pi collaboration resources checkout-driven - (6e67f74) - ShawnDen-coder
#### Bug Fixes
- skip built-in Pi source identifiers - (10b9b61) - ShawnDen-coder
- diagnose Windows Pi lifecycle verification - (823e9fe) - ShawnDen-coder
- pack Pi package with pnpm - (9257948) - ShawnDen-coder
#### Documentation
- clarify repository directory roles - (63e3e7b) - ShawnDen-coder
- remove redundant dependency layers guide - (9484ab5) - ShawnDen-coder
#### Tests
- focus workflow delivery guarantees - (6bee8ee) - ShawnDen-coder
#### Continuous Integration
- automate semantic releases from master - (9d36ff2) - ShawnDen-coder
- surface npm pack errors on all runners - (4060af7) - ShawnDen-coder
- prioritize native Pi package verification - (f469fad) - ShawnDen-coder
#### Refactoring
- group Pi workflow resources - (24ea49b) - ShawnDen-coder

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
