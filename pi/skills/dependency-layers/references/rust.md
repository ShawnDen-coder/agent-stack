# Rust 的 crate 与模块分层

先定位实际要管的边。跨 workspace package 时，用 `cargo metadata --format-version 1` 的 `workspace_members` 与 `resolve.nodes[].deps` 识别本地包的直接依赖，按 package ID 映射层级。区分生产、dev、build 依赖及 target/feature 条件。项目已有检查这些边的 xtask 或架构测试就沿用。Cargo 的包图只到 package 粒度；同一 crate 内从启动入口越过场景直接调用用例，要用源码级检查。[Cargo metadata](https://doc.rust-lang.org/cargo/commands/cargo-metadata.html)

## 同一 crate 的相邻层检查

可选 ArchUnitRust（crate 名 `archunit`）作为业务 crate 的开发依赖。以下测试按 0.0.4 API 编写，放在目标项目的 `tests/architecture.rs`。示例把四个生产文件分别映射到层；实际项目可将选择器换成目录，并把 `lib.rs`、`main.rs`、其他 bin 和重导出入口列入模块表，说明纯结构声明的处理方式。只有三层时省去 L4 的声明和约束。[ArchUnitRust 分层 API](https://docs.rs/archunit/0.0.4/archunit/#named-layer-policies)

完整可执行样例见 [tests/architecture.rs](../fixtures/rust/tests/architecture.rs)。

从目标 package 运行 `cargo test --test architecture`，从 workspace 根可用 `cargo test -p <包名> --test architecture`。先让入口调用场景并通过，再在临时副本把同一个调用改为直接引用用例；两份源码都须能编译，后者应由架构测试报告 L4 → L2。随后恢复。保留测试原有的退出状态，把实际验证过的命令接到用户选择的本地或 CI 入口。

## 哪些约束另验

- 该 API 按文件选择层。匹配多个层时首个生效，未归层端点和同层边跳过；用生产源码清单对照分析图，核对零匹配、重叠和孤立文件。同层多个模块另验公共入口和模块环。源码图的诊断也须检查。
- 用 Rust 的私有模块、有限可见性和明确的 `pub use` 表达公共入口；`pub(crate)` 对整个 crate 可见。对重导出或类型别名绕过边界的例子跑真实负例，必要时增加文件级规则。L0 的框架注册、I/O adapter 和第三方 crate 按消费者分别约束。
- 列出 `cfg`、可选 feature、宏生成路径与实际构建的 targets。对静态工具无法解析的边列明缺口，用对应 feature 的编译或行为测试补充证据。Clippy 与 rustfmt 保留原有职责。跨语言调用（如 TS 经 HTTP 调 Python 或 Rust）另测协议契约。
