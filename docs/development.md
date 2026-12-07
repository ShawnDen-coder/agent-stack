# 开发与发布

开发环境使用 Node.js 24+ 以及根 `package.json` 指定版本的 pnpm。在仓库根运行：

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm check
```

`pnpm check` 执行 Biome 只读检查、扩展及文档站配置 TypeScript 类型检查和 Node 测试。编辑 `pi/` 即可更新工作流；需要默认加载的新资源在根 manifest 的 `pi` 字段登记。在本仓库根目录执行一次 `pi install .`，之后从业务项目启动 `pi` 即可试用当前工作副本。

## 依赖版本与升级

2026-12-02 核对了 npm、PyPI、crates.io 和官方 GitHub Releases 的稳定版本。根依赖继续使用精确版本，传递依赖由 `pnpm-lock.yaml` 固定；以 manifest、锁文件及 CI 配置为执行依据。

| 范围               | 当前版本                                                                    |
| ------------------ | --------------------------------------------------------------------------- |
| 包管理器与静态检查 | pnpm 12.25.1、Biome 2.6.9、TypeScript 7.0.2、`@types/node` 26.6.11          |
| 文档站             | Rspress 2.1.5、rspress-plugin-mermaid 2.0.0                                 |
| 打包与配置工具     | semver 7.8.6、tar 8.0.4、yaml 2.9.1                                         |
| Python 样板与验收  | Ruff 0.17.6、pytest 9.2.0、Import Linter 2.17、uv 0.13.12、hatchling 1.33.0 |
| 任务与版本工具     | just 1.59.0、Cocogitto 7.0.0                                                |
| 依赖边界验收       | dependency-cruiser 18.9.0、独立分析用 TypeScript 6.0.3、ArchUnitRust 0.0.4  |

当时随包的 Pi 插件和验收用 Pi 1.7.0 在此次核对时已是最新稳定版，版本保持不变；Pi 1.5.2 继续作为兼容性验收基线。Node 运行下限仍是 24，类型声明版本不代表提高运行下限。GitHub Actions 更新到官方稳定发布的固定 SHA。

TypeScript 6.0.3 是有验证依据的例外：dependency-cruiser 18.9.0 不支持 TypeScript 7.0 的编译器 API，实测会输出空图。CI 因此在独立目录安装最新兼容的 6.x，根项目和工程样板使用 7.0.2。兼容范围与升级条件见[检查器兼容性](../pi/skills/dependency-layers/references/dependency-cruiser.md#检查器兼容性)。

升级时先运行 `pnpm outdated` 核对直接依赖，再用 `pnpm update --latest --ignore-scripts` 更新并审查主要版本变化。pnpm 自身升级后，先用 `pnpm install --no-frozen-lockfile --ignore-scripts` 同步包管理器锁信息，再验证冻结安装。同步样板、CI 与文档后，执行 `pnpm check`、文档构建、tarball 验证及真实 Pi 加载；样板工具有改动时，从同一 tarball 重跑对应的正反例。不要用强制覆盖所有传递依赖的方式越过上游兼容范围。

## 文档站

用户文档和工程参考由 Rspress 生成 GitHub Pages 站点。修改文档后运行 `pnpm docs:build`，本地预览用 `pnpm docs:dev`。内容来源、链接检查和部署步骤见[文档站维护](website.md)。

## 打包与发布

在 macOS 或 Linux 从仓库根运行：

```sh
node scripts/package-npm.mjs
node scripts/verify-locked-pi-package.mjs release/package.tgz
```

发布包通过 `bundleDependencies` 携带固定版本的插件和写作评估解析器，根 manifest 的 `pi` 字段列出其扩展、skills 与 prompts。更新上游版本时，用 tarball 核对资源路径和 Windows x64、ARM64 两套 FFF 原生库。pnpm 的 hoisted 布局使插件位于清单声明的路径，Pi 的宿主 API 由加载扩展的 Pi 提供。

第一步用仓库锁定版本的 pnpm 打包，在临时目录用 npm 安装并比对资源、执行扩展 hook，对同一 tarball 做发布 dry-run，写入 `release/package.tgz` 及 SHA-256。第二步临时安装验收用的固定版本 Pi，通过真实 RPC 检查包内 skills 与 `/stack`、`/retro` 的加载、普通重启后的资源和设置。已有本地 Pi 时，也可用 `node scripts/verify-pi-package.mjs release/package.tgz /绝对路径/pi` 验证该版本。

合入 `master` 后，Version 工作流用 Cocogitto 检查自上个版本以来的 Conventional Commits。`fix` 升 patch，`feat` 升 minor。从 1.0 起，带 `!` 或 `BREAKING CHANGE:` 的提交升 major。沿用 Cocogitto 的 0.x 规则，首次 1.0.0 由维护者决定。普通 `docs`、`chore` 提交会累积到下次发版。[Cocogitto 自动版本规则](https://docs.cocogitto.io/guide/bump.html)

有新版本时，Version 更新 `package.json` 和 `CHANGELOG.md`，将版本提交和裸 SemVer tag 原子推送到仓库，再以该 tag 显式启动 Release。Release 核对 tag、commit、主分支历史和包版本，将通过验收的同一份 tarball 依次交付到 GitHub Packages 和 GitHub Release，后者附带校验和。手动推送版本 tag 仍可用于预发布。[GitHub Actions 工作流触发规则](https://docs.github.com/en/actions/concepts/security/github_token)

若 tag 已推送但 Release 未启动，可重跑 Version 的失败调度作业，或执行 `gh workflow run release.yml --ref <tag>`。若 Release 已启动，重跑该次 Release 的失败作业可以复用已经验收的产物。行为评估可另按 [consumer-handoff 样例](../pi/evals/consumer-handoff/README.md) 执行。

改动主 Agent 的表达或命名约定时，用 `pnpm eval:writing` 在开发集和独立留出集分别做配对盲评。同一模型分别加载旧版和新版指令，在相同任务上生成答案。评审先检查事实和代码行为，再比较可读性。题目、评分标准、运行命令和判定门槛见[写作与命名评估](../pi/evals/writing/README.md)。`pnpm check` 包含评分器的离线正反例。

在 macOS 或 Linux 安装 uv、pnpm、Cargo 和 Clippy 后，运行 `bash scripts/verify-quality-templates.sh release/package.tgz`，从同一产物检验三语言样板的成员发现、启动、lint 违规和恢复。

## just 与发版演练

修改收尾 hook 的状态或修复预算时，运行 `just hook-model` 验证模型和反例。Java、TLC 和 Python 的准备方式见[收尾 hook 验收场景](quality-hooks.md#实现时的验收场景)。

在根目录运行 `just --list` 查看入口。`just check` 复用 pnpm，`just version-plan` 在干净 checkout 预览 Cocogitto 计算的版本。从 `just pack` 得到同一份 release/package.tgz 后：

- `just templates` 验三语言私有 worker 的 workspace、成员 justfile、只读 lint 与违规恢复。
- `just layers` 验 Import Linter、dependency-cruiser 和 Cargo 架构测试。需事先在 PATH 准备相应工具；CI 使用 [固定工具环境](../.github/actions/verify-engineering/action.yml)。
- `just release-fixtures` 在临时目录构建 wheel/sdist、npm tgz 和 .crate，并从独立消费者执行。需 uv、pnpm、npm、Node 24、Cargo 和 just。
- `just eval-quality` 运行[混合仓库范围评分器](../pi/evals/quality-adoption/README.md)，含一次检查、持续接入和越界修改反例。真实模型的选择另按同页协议记录。
- `just pi-check` 在 Pi 1.5.2 和 1.7.0 上验证包加载；在 1.7.0 上还用本地 provider 检查四个 `/stack` 动作的参数传递、单独输入 `/stack verify` 时的上下文、正常回合的事件顺序、指引注入和零工具调用。`just release-check` 依序执行本地门禁、打包与以上验收，适用于 macOS 或 Linux。Windows CI 也会用 Pi 1.7.0 加载新打出的包，检查插件注册。

本包的 tag、SemVer、预发布渠道、GHR 资产校验和部分发布的处理见[版本与 GitHub Release](../pi/skills/release-engineering/references/version-release.md)。三语言业务项目按[各自的原生发布流程](../pi/skills/release-engineering/references/languages.md)选择交付入口。
