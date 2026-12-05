---
name: quality-tooling
description: 为 Python、TypeScript 或 Rust 工程选择或迁移脚手架和质量工具，处理已有 lint 与模板冲突，或在开发中途接入 workspace、lint 和 CI。
---

# 工具选型与质量检查

遇到已有脚手架、工具重叠、命令冲突或部分成员需要 lint 时，按[复用、补齐与迁移规则](references/adoption.md)判断。先区分本次检查、长期接入 CI、Pi 自动检查三个请求。安装本套件本身不启用 lint。为目标成员选择[包内三语言样板](templates/README.md)，选型背景见[个人项目选型](references/project-choices.md)。

先确认交付物（库、CLI、服务或应用）和改动所属的 package。读取项目说明、最近一层 manifest、workspace 根的锁文件、justfile 或 package scripts，以及 CI 实际执行的命令。混合仓库按受影响成员选择检查，涉及成员间接口时也运行消费者的测试。

## 用可运行的夹具采用一项实践

接入模型检查、定理证明或界面端到端测试时，按[验证方式与项目入口](../verify/references/verification-paths.md)选择受影响成员的工具与命令。复用该成员已采用的测试框架和锁定版本。

1. **规划时确定行为。** 例如“业务用例不能导入 CLI”“worker 的未使用 import 会让检查失败”。在当前成员查找已生效的规则、生成器或脚本。已采用或已明确要求的能力直接使用；引入新的团队约束时，说明具体收益、涉及成员、会改哪些入口，让用户选择。单纯安装 Pi 包不会更改业务工程。
2. **编码时按语言选实现。** 同一个行为用相同的正反例表达。优先在项目的工具里实现，缺少能力且已获采用时，再从包内样板取用原生配置。先在临时工程试跑，再把适用的规则合并到目标成员，把夹具中的模块名、路径和工具版本映射到项目实际值。脚手架只生成需要的新文件；对已有文件逐项合并。
3. **收尾验证实际接入。** 先过原有基线，再在目标项目临时副本制造预期违规，核对命令、退出码、规则与具体文件；恢复后重跑。把最终只读入口放入项目已有的任务系统，按用户要求接入 CI。记录使用的样例版本或提交和本地差异。再次采用或升级时对比已生效的配置，只合并缺口。普通 lint、架构、类型和测试各自保留可辨认的结果。

L0–L4 分层已有[按语言运行的夹具](../dependency-layers/fixtures/README.md)。新增其他工程实践时，优先沿用“一个原生规则来源、一组合法与违规输入、一个项目验收入口”的方式。生命周期中的提醒和采用时机由 Agent 结合任务判断；持续运行的 hook 另按项目选择。

## 何时建议检查架构

先看项目有没有架构命令、模块表或 CI 规则。已有门禁就按项目约定验证受影响范围。用户明确要求启用或只审查一次时，直接按该范围执行。日常格式调整、单文件原型、尚无独立职责的模块，继续原任务。

拆出独立成员、增加第二个应用入口、出现跨模块私有引用或反向依赖时，先指出一条真实的依赖和影响，再给用户一个可选建议。例如：“这次新增的 worker 和 CLI 都会调用订单用例，但用例又导入了 CLI 的配置。要先看一次依赖图，还是给订单模块加一个持续检查？也可以先继续功能。”用户选一次审查时只读分析；选长期检查时明确受检成员与本地或 CI 入口。暂缓或未答时继续原任务，同一范围不重复提醒；出现新的边界或用户重提再讨论。启用 CI 与 Pi 收尾自动运行分别选择。

采用后，从本 skill 所在目录读取同包的[依赖分层规范与语言入口](../dependency-layers/SKILL.md)，再依该文件的位置读取其参考。先把现有模块映射到实际用到的 L0–L4、写出公共入口与一条禁止边，再选工具。一次审查遇到工具缺失时报告可观察的依赖，不持久安装。

## 按当前任务使用脚手架

开发中的项目可以随时采用模板中的一项能力。先看工作树里的未完成改动，跑一条与本次调整有关的原有命令作为基线。对照模板与现状，已有配置就地合并；重复提出同一需求时，先验证已接入的部分，只补缺口。

**单包迁为 monorepo。** 先确定实际需要的成员、它们之间的依赖，以及用户原来从哪里启动、测试或导入。按当前生态建立 workspace：pnpm 在 `pnpm-workspace.yaml` 登记成员，uv 在根 `pyproject.toml` 的 `[tool.uv.workspace]` 登记，Cargo 在根 `Cargo.toml` 的 `[workspace]` 登记。根包可以继续承载业务代码；需要移动已有包时，一起调整相对路径、成员间依赖、打包入口和 CI 工作目录。用包管理器更新相应锁文件。从根枚举成员、核对本地依赖确实解析到目标成员，再跑旧入口和受影响成员的检查。例如 pnpm 可用 `pnpm -r list --depth -1` 核对成员名。

**往已存在的 workspace 加成员。** 沿用项目已有的成员创建方式。缺少约定时，从[包内样板](templates/README.md)选对应语言的成员目录，调整包名、入口与依赖，在已有 workspace 登记并验证。发布设置只按交付需要调整。

**给现有代码补 lint。** 例如「只给 Python worker 加 lint」：定位 worker 的源码范围、开发依赖和实际 CI 入口，复用已有工具或在所属环境引入 Ruff。运行只读检查取得现有违规清单，并提供限定范围的本地任务。如果用户要求接入 CI，让对应 job 调用同一入口。历史违规与本次变更分开记录，按商定范围处理；已有格式化、测试和其他语言的任务继续各用其入口。独立验证新增规则确实拦截，见下方验收入口。

**从零建工程。** 从包内样板的成员目录取所需文件；只有需要多个成员时才采用 workspace 根配置。为新库或服务按交付物调整构建与入口，以实际消费者验证。

## 按语言补齐缺口

- **Python**。新工程可采用 uv、Ruff、pytest。按项目的 dev extra 或依赖组准备锁定环境，分别运行 `ruff check --no-fix .`、`ruff format --check .` 和 `pytest`（从项目虚拟环境定位 Ruff，缺失时报告环境未就绪）。共享配置中反复出现 120 列、单行 import、Google 风格 docstring；接入时对齐项目的最低 Python 版本、源码范围和既有格式。类型检查沿用项目声明的检查器，对发布包再用 `uv build` 检查构建。[包内 Ruff 样板](templates/python/packages/worker/ruff.toml)
- **TypeScript**。从 `packageManager` 和锁文件确定执行器。在已准备好的 pnpm 12 + Biome 环境中可用 `pnpm --config.verify-deps-before-run=error exec biome check .`，缺依赖或锁过期时报告环境问题，类型检查和测试调用项目 scripts。保留已有 Prettier 或 ESLint 的职责；Prettier 仅覆盖格式。SDK 重点验证打包后的导入、声明文件和支持的模块格式；应用按变更运行集成或端到端测试。[SDK 验收入口](https://github.com/ShawnDen-coder/shotgrid-js-sdk/blob/0d7e40c9e2bbbb48b3b3d4fe1725bfb32aa03cef/package.json)
- **Rust**。复用项目 toolchain，从工作区根运行 `cargo fmt --all --check`。以 `cargo clippy --workspace --all-targets -- -D warnings` 和 `cargo test --workspace` 作为工作区基线，按 CI 的 target 和有效 feature 组合裁剪或扩展。发布前按交付目标运行 `cargo build`。项目配置了依赖审计时单独运行对应检查，记录其数据库或网络前提。[包内 Cargo 样板](templates/rust/crates/worker/Cargo.toml)

## 验收入口

读命令体再决定哪些命令适合检查。比如 full-stack-example 的 `pnpm check` 包含 `--write`，其 CI 用 `pnpm exec biome check .`；Craftbase 的 `pnpm check` 核对生成物，完整入口是 `pnpm verify`。保留团队熟悉的命令名，把自动修复留给本地显式操作。[全栈 CI](https://github.com/ShawnDen-coder/full-stack-example/blob/7ab541f2721729ee8cb6caf2b5a2ead0ff7d58f5/.github/workflows/ci.yml) · [Craftbase scripts](https://github.com/ShawnDen-coder/Craftbase/blob/811ead4e1e7c33a1d7d02371fcd88ad9b577afc6/package.json)

新增 lint 门禁时，在临时副本选一个纳入检查的源文件，制造一处已启用规则能识别的错误。从 CI 使用的入口确认诊断指向该文件和规则、退出码非零，恢复后重跑。交付时列明所用模板或已有配置、实际运行的命令、覆盖的成员及尚缺的环境。

成员将交付库、CLI、二进制或 Pi 资源时，转到同包的[发版工作流](../release-engineering/SKILL.md)核对版本与真实产物。阶段选择和 Pi 事件见[工程实践的使用时机](references/lifecycle.md)。
