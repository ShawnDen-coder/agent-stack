---

name: dependency-layers
description: 建立、调整或审查项目的 L0–L4 模块依赖边界，并验证公共入口、依赖方向和覆盖范围。适用于接入或修复架构约束，而非一般业务调试。
---

# 依赖边界

仅采用一条规则时，交付该成员的规则、对应正反例及运行命令。完整分层契约才要求全矩阵验收。

先读 [依赖契约与验收案例](references/contract.md)，它是本 skill 的权威规范。按目标项目职责确定生产源码范围、模块归属、公共入口、L0 消费者和例外；保留项目更严格的规则。不要为了消除违规制造空转发或改变能力要求。

先运行已有检查并区分违规、解析错误与工具缺失。选择目标语言实际可用的依赖图检查器，持续接入时用项目包管理器锁定开发依赖并验证只读入口。一次审查沿用已有环境，本地任务与 CI 按用户选定范围接入。Pi 收尾自动检查仍是设计提案。按需读取：

- Python 的 [Import Linter 映射](references/import-linter.md)。
- TypeScript 的 [dependency-cruiser 映射](references/dependency-cruiser.md)，含版本兼容和 [源码覆盖脚本](scripts/check-layer-coverage.mjs)。
- Rust 的 [Cargo 与 ArchUnitRust 映射](references/rust.md)，区分 workspace 包边界与 crate 内源码依赖。

Python、TypeScript 和 Rust 的[分层夹具](fixtures/README.md)采用同一行为验收，脚本在临时目录运行真实检查器。按受影响成员选用对应配置，已有等效规则时复用，并在业务项目的临时副本复验。其他语言自行选择并验证检查器。完整契约检查全部生产模块，包括孤立文件、类型引用、别名和重导出；解析缺口与动态行为另行报告。

完整契约交付模块表、公共入口、允许范围、精确例外、检查命令和实际结果。静态分析不证明运行行为；未执行或未覆盖的验证明确列出。
