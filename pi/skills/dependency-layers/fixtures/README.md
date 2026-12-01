# 用同一个越层案例验证三个生态

每个目录都是一个小型生产代码示例。入口先经场景层调用用例层，最终到达基础层。运行器将选定目录复制到临时位置，运行原生检查，再让同一个入口直接调用用例层。只有检查器退出失败、且报告明确指出 L4 到 L2 的依赖才算负例通过。恢复合法引用后再运行一次。

从 `dependency-layers` skill 目录运行下列命令。也可在已准备好工具的业务项目环境中，用该脚本的绝对路径调用。脚本只修改临时副本。

| 成员       | 检查环境                                                                                          | 夹具入口                                     |
| ---------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Python     | 在 PATH 中提供 Import Linter 的 `lint-imports`，样例用 2.16 验证。                                | `node scripts/verify-fixture.mjs python`     |
| TypeScript | 在 PATH 中提供 `depcruise`，样例用 dependency-cruiser 18.7.2 搭配 TypeScript 6.0.3 验证。         | `node scripts/verify-fixture.mjs typescript` |
| Rust       | 在 PATH 中提供 Cargo，夹具通过自身的开发依赖使用 ArchUnitRust 0.0.4。首次运行可能下载或编译依赖。 | `node scripts/verify-fixture.mjs rust`       |

**应用到业务工程时，只采用规则。** Python 将[Import Linter contracts](python/importlinter.ini)合并到生效配置；TypeScript 将[依赖规则](typescript/dependency-cruiser.cjs)映射到实际路径和公共入口；Rust 将[架构测试](rust/tests/architecture.rs)的选择器映射到真实 crate。项目已经有边界检查时，用这条合法边和违规边检验原入口，满足要求即可复用。fixture 中的 `example`、`l1` 等路径仅服务于演示。

将适用规则、开发依赖和只读任务保存在业务仓库。使用项目锁定的版本验证；采用不同版本时重跑正反例。源夹具验证工具行为，项目副本验证实际配置、源码覆盖和 CI 工作目录。更多反例见[共享契约](../references/contract.md)。
