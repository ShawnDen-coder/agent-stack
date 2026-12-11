# Agent Stack

为 Pi 提供 Python、TypeScript 和 Rust 项目的增量开发工作流：从澄清需求、修改代码，到验证、接入工程工具和本地发版演练。

这是一个原生 Pi package。项目继续持有自己的依赖、锁文件、工具配置和 CI；模型、登录与会话由 Pi 管理。许可为 **UNLICENSED**，未授予开源使用许可。

[使用指南](docs/quickstart.md) · [任务示例](docs/usage.md) · [文档导航](#文档导航)

## 怎样使用

在已有业务项目里启动 Pi，直接描述任务：

```text
看看这个项目已经用什么做 lint，告诉我从哪个目录运行哪条命令。这次只读配置。
```

预期得到成员名称、命令及来源，或尚缺少的入口。新需求会先由 Agent 复述并请你确认；确认后再推进。接着说「只给 Python worker 加 Ruff，用 just lint，先别接 CI」，就把范围限定在该成员。

也可以按你现在想做的事输入命令。例如，`/stack plan 给 worker 增加取消功能` 会先规划；方案确认后用 `/stack implement` 实施，最后用 `/stack verify 取消后不会再发起修复` 验收。要复盘一次决策，用 `/stack retro`。[任务示例](docs/usage.md) · [命令速查](docs/resources.md#快捷入口)

## 快速开始

准备 Node.js 24+、pnpm 12.29.0 和 Pi。尚未安装 Pi 时：

```sh
npm install --global @earendil-works/pi-coding-agent@1.9.1
```

下载并登记本地工作副本：

```sh
git clone https://github.com/ShawnDen-coder/agent-stack.git
cd agent-stack
pnpm install --prod --frozen-lockfile --ignore-scripts
pi install .
```

随后在**要开发的业务项目目录**运行 `pi`。需要登录模型时，在 Pi 内输入 `/login`。Pi 会继续加载这份工作副本，请保留其目录。

[只在一个项目使用或单次试用](docs/quickstart.md#选择加载范围) · [安装发布版本](docs/quickstart.md#使用发布版本) · [排查加载问题](docs/troubleshooting.md)

## 包里有什么

| 资源              | 作用                                                                                              |
| ----------------- | ------------------------------------------------------------------------------------------------- |
| 开发约定          | 保留 Pi 与项目已有上下文，按确认的需求范围推进。                                                  |
| Skills 与 prompts | 规划需求、UI 原型快速迭代、实施改动、验收行为、复盘决策，以及工程工具接入和发布演练。             |
| 工程与原型样板    | 按需采用三语言 worker/workspace/lint/依赖边界样板，以及 Vite + React + `react-grab` UI 原型底座。 |
| 随包扩展与插件    | 原型常驻预览（`/proto`）、macOS 桌面操作、子 Agent、上下文压缩、网页访问、结构化提问和文件搜索。  |

[资源与加载范围](docs/resources.md) · [插件入口及本机要求](docs/quickstart.md#随包插件)

## 文档导航

| 你要做什么               | 从这里读起                                                                                                                   |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| 安装、登录、更新或移除   | [使用指南](docs/quickstart.md)                                                                                               |
| 描述需求并验收结果       | [任务示例](docs/usage.md)                                                                                                    |
| 了解默认和可选资源       | [Skills 与快捷入口](docs/resources.md)                                                                                       |
| 解决加载、插件或检查问题 | [常见问题](docs/troubleshooting.md)                                                                                          |
| 理解 Pi 事件与工具选择   | [生命周期](docs/pi-workflow.md)                                                                                              |
| 快速迭代 UI 原型         | [UI 原型样板](pi/skills/ui-prototype/templates/react-grab/README.md)与 [ui-prototype skill](pi/skills/ui-prototype/SKILL.md) |
| 给已有项目接入工具       | [采用规则](pi/skills/quality-tooling/references/adoption.md)与[三语言样板](pi/skills/quality-tooling/templates/README.md)    |
| 约束模块依赖             | [L0–L4 契约](pi/skills/dependency-layers/references/contract.md)与[验证夹具](pi/skills/dependency-layers/fixtures/README.md) |
| 演练业务包发版           | [各语言发版流程](pi/skills/release-engineering/references/languages.md)                                                      |

## 参与维护

修改前阅读[包结构](docs/architecture.md)和[开发与发布](docs/development.md)，修改后运行 `pnpm check`。文档站的预览、构建与 GitHub Pages 配置见[文档站维护](docs/website.md)。

收尾自动 lint 的状态与边界见[设计提案](docs/quality-hooks.md)。发布包、版本标签与外部上传需要明确授权。
