# Agent Stack

为 Pi（1.10.0+）提供 Python、TypeScript 和 Rust 项目的增量开发工作流：从澄清需求、UI 原型与前端元素精准定位，到编码实施、真实入口验收、按需加载专项 Skills 与本地发版演练。

这是一个原生 Pi package。业务项目继续持有自己的依赖、锁文件、工具配置和 CI；模型、订阅登录与会话由 Pi 管理。许可为 **UNLICENSED**，未授予开源使用许可。

[使用指南](docs/quickstart.md) · [任务示例](docs/usage.md) · [Skills 与快捷入口](docs/resources.md) · [评估与版本演进](docs/evaluations.md) · [文档导航](#文档导航)

## 安装与自动更新

需要 Node.js 24+ 与 Pi 1.10.0+（安装或升级 Pi 本体：`npm install --global @earendil-works/pi-coding-agent@1.10.0`，或直接运行 `pi update`）。

> **重要**：安装插件时**不要**在末尾附加 `@版本号` 或固定 tag，否则 Pi 会将其视为锁定版本并在自动更新时跳过。

**方式一：通过 Git 源安装（推荐，免配置 npm 令牌，跟踪主分支）**

```sh
pi install git:github.com/ShawnDen-coder/agent-stack
```

**方式二：通过 GitHub Packages npm 源安装（跟踪正式发布版）**

```sh
npm config set @shawnden-coder:registry https://npm.pkg.github.com
npm login --scope=@shawnden-coder --auth-type=legacy --registry=https://npm.pkg.github.com
pi install npm:@shawnden-coder/agent-stack
```

**日常自动更新命令**（裸运行 `pi update` 仅更新 Pi 本体，更新插件请带 `--extensions` 或 `--all`）：

```sh
pi update --extensions   # 自动更新所有已安装的 Pi 插件（含本包）
pi update --all          # 同时更新 Pi 本体与所有已安装的插件
```

如果是本地参与开发本仓库，也可克隆后执行 `pnpm install --prod --frozen-lockfile --ignore-scripts && pi install .` 登记本地工作副本。详见[选择加载范围与 Pi 1.10.0 推荐配置](docs/quickstart.md)。

## 怎样使用

安装后直接到**业务项目目录**运行 `pi`（使用 Google AI Ultra 订阅可在 Pi 内执行 `/login google-ai-ultra`；使用本机 Antigravity 额度先在终端完成 `agy login` 再用 `/model` 切换），直接描述任务：

```text
看看这个项目已经用什么做 lint，告诉我从哪个目录运行哪条命令。这次只读配置。
```

预期得到成员名称、命令及来源，或尚缺少的入口。新需求会先由 Agent 复述并请你确认；确认后再推进。接着说「只给 Python worker 加 Ruff，用 just lint，先别接 CI」，就把范围限定在该成员。

也可以直接使用一级斜杠命令控制阶段或调用前端工具：

- **研发主线**：`/start plan [任务]` 规划需求与验收条件 → `/start implement` 按确认方案实施 → `/start verify [目标]` 从真实入口验收 → `/start retro`（或 `/retro`）复盘沉淀；单独输入 `/start` 继续当前已确认的任务。
- **前端原型与定位**：`/proto init [目录]` 与 `/proto start` 拉起 `Vite + React + Tailwind + react-grab` 沙盒；`/grab attach [目录]` 与 `/grab start` 附加到已有前端项目，浏览器悬停按 `⌘C` 复制元素粘贴到 Pi 精准修复。
- **按需专项能力**：L0–L4 分层边界、macOS Liquid Glass 规范、文档/文章协作审稿规范（`writing-collaboration`）、现代 Web 指南与浏览器扩展由 Agent 自主离线按需加载；外部专项 Skills 也可通过 `/addon` 查看或热加载。

[任务示例](docs/usage.md) · [命令速查](docs/resources.md#快捷入口) · [排查加载问题](docs/troubleshooting.md)

## 包里有什么

| 资源              | 作用                                                                                                                                                      |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 开发约定          | 保留 Pi 与项目已有上下文，按确认的需求范围推进，支持 `<selected_element>` 局部精准修改与低频 Skills 自主按需读取。                                        |
| Skills 与 prompts | `/start`（`plan` / `implement` / `verify` / `retro`）与 `/retro`，配合需求塑形、UI 原型、工程工具接入、发版演练及按需专项规范。                           |
| 工程与设计样板    | 三语言 worker/workspace/lint/L0–L4 依赖边界样板、`react-grab` UI 原型底座，以及 macOS 26+ SwiftUI Liquid Glass 设计规范。                                 |
| 随包扩展与插件    | `/proto` 与 `/grab` 预览定位、`/addon` 动态技能、Antigravity ACP（`agy`）、Google AI Ultra 子 Agent、macOS 桌面操作、网页检索、结构化提问与极速文件搜索。 |

[资源与加载范围](docs/resources.md) · [插件入口与 Pi 1.10.0 配置](docs/quickstart.md#随包插件)

## 版本演进与评估基线

横向行为评估固定在统一基准 **`Pi 1.10.0` + `deepseek/deepseek-flash (thinking=low)` + `Protocol 2`** 上对照并归档至 [pi/evals/ledger.json](pi/evals/ledger.json)（绝不混用不同模型画同一趋势线，也不回填历史未归档分数）。

```mermaid
xychart-beta
    title "版本能力演进：随包总 Skills (柱) vs 默认常驻 Skills (线)"
    x-axis ["0.2.0", "0.3.0", "0.4.0", "0.5.0", "0.6.0", "0.7.0", "0.8.0-next"]
    y-axis "Skills 数量" 0 --> 15
    bar [8, 8, 8, 8, 10, 11, 13]
    line [7, 7, 7, 7, 9, 10, 8]
```

| 实测指标                          | `0.7.0` | `0.8.0-next` | 变化与来源                                                                  |
| --------------------------------- | ------- | ------------ | --------------------------------------------------------------------------- |
| 随包总 Skills / 默认常驻          | 11 / 10 | **13 / 8**   | +2 项新能力，常驻负担反降 20%（5 项离线按需加载，净省 `+1,582 B`）          |
| 发布包 Tarball 体积               | 78.8 MB | **61.8 MB**  | **-21.6%**（移除全局流拦截插件，改走 Pi 1.10 原生 `compaction + codemode`） |
| Pi 隔离首轮冷启动耗时             | 23.9 s  | **8.9 s**    | **-62.8%**（`verify-pi-lifecycle.mjs` 实测）                                |
| 确定性自动化测试（`node --test`） | 33 项   | **57 项**    | 覆盖打包、RPC 生命周期、UI 沙盒、按需加载、Benchmark 与评估账本校验         |

### `0.8.0` 三大支柱实测快照与开发决策指引

| 评估支柱               | 实测核心数据（`Pi 1.10.0` + `deepseek/deepseek-flash`, `thinking=low`, 3 轮）                                                                                                                 | 当前开发流程与扩展决策指引                                                                                        |
| :--------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------- |
| **1. Context 占用**    | 裸 Pi `5,819 B`（4 工具）→ 本包 **`56,761 B`**（34 工具，净增 **`+50,942 B`**）；Top 2：`pi-computer-use` **`19,127 B`**、`coding-agent.ts` **`8,290 B`**                                     | **P1 瘦身**：将 17 个常驻桌面 GUI 工具改为按需/延迟暴露，首轮开销立降 ~38%                                        |
| **2. KV Cache 命中率** | 离线同/跨会话前缀 **100% 稳定**；多轮（Turn 2+）命中率 **`96.68%`**（较裸 Pi `+9.81%`）；跨任务首轮（Turn 1）**`18.38%–19.81%`**                                                              | **P1 提缓存**：将 `coding.md` 移至动态 `<cwd>` 之前，突破跨仓库首轮 ~20% 前缀复用上限                             |
| **3. 任务执行效果**    | 27 题路由总通过 **`92.59%`**（按需召回 **`100%`**、误触发 **`0%`**、`/start` 与 UI **`100%`**；远端确认门禁 `33.33%`）；6 任务端到端 A/B：裸 Pi **`55.56%`** → 本包 **`66.67%`（`+11.11%`）** | **P0 加硬门禁**：在 `dynamic-skills.ts` 代码层强制确认远端安装；**P1 补强 `quality-tooling`** 攻克 A/B 共同失分项 |

完整的 9 扩展 Context 排行榜、6 任务 A/B 明细、六大红线决策记分卡与重跑命令见[评估标准与版本演进](docs/evaluations.md)。

## 文档导航

| 你要做什么                   | 从这里读起                                                                                                                   |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 安装、自动更新与 1.10 配置   | [使用指南](docs/quickstart.md)                                                                                               |
| 描述需求并验收结果           | [任务示例](docs/usage.md)                                                                                                    |
| 了解默认和按需资源           | [Skills 与快捷入口](docs/resources.md)                                                                                       |
| 查看各版本实测趋势与盲评标准 | [评估标准与版本演进](docs/evaluations.md)                                                                                    |
| 解决加载、插件或检查问题     | [常见问题](docs/troubleshooting.md)                                                                                          |
| 理解 Pi 事件与工具选择       | [生命周期](docs/pi-workflow.md)                                                                                              |
| 快速迭代 UI 原型与定位       | [UI 原型样板](pi/skills/ui-prototype/templates/react-grab/README.md)与 [ui-prototype skill](pi/skills/ui-prototype/SKILL.md) |
| 设计 macOS Liquid Glass      | [Liquid Glass 设计规范](pi/skills/liquid-glass-design-spec/SKILL.md)                                                         |
| 给已有项目接入工具           | [采用规则](pi/skills/quality-tooling/references/adoption.md)与[三语言样板](pi/skills/quality-tooling/templates/README.md)    |
| 约束模块依赖                 | [L0–L4 契约](pi/skills/dependency-layers/references/contract.md)与[验证夹具](pi/skills/dependency-layers/fixtures/README.md) |
| 演练业务包发版               | [各语言发版流程](pi/skills/release-engineering/references/languages.md)                                                      |

## 参与维护

修改前阅读[包结构](docs/architecture.md)和[开发与发布](docs/development.md)，修改后运行 `pnpm check`。文档站的预览、构建与 GitHub Pages 配置见[文档站维护](docs/website.md)。

收尾自动 lint 的状态与边界见[设计提案](docs/quality-hooks.md)。发布包、版本标签与外部上传需要明确授权。
