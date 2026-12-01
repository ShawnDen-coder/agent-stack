# 个人项目选型参考

当任务需要选择起点时，先按交付物找一个已有实现，再看它在 CI 里验证了什么。实际接入以[随包样板](../templates/README.md)为起点。下表记录偏好的历史来源。

| 交付物                          | 可借用的做法                                                                                                                                      | 已有验证                                                                                                                                                                                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 新建 Python、TS 或 Rust 工程    | repo-scaffold 用 Cookiecutter 区分单包、workspace、SDK 与服务，过去的项目用它生成过成员。Python 用 uv、Ruff、pytest，Rust 服务模板用 Axum、SQLx。 | [模板与模板测试](https://github.com/ShawnDen-coder/repo-scaffold/tree/89453535dc67d3358852f9ac4459e87265b8714a) · [质量检查记录](https://github.com/ShawnDen-coder/repo-scaffold/actions/runs/32990647435)          |
| 有 Web、API、后台任务的 TS 应用 | full-stack-example 把 web、server、worker 分开，采用 React、TanStack Router、oRPC、Drizzle/PostgreSQL 和 BullMQ。改动共享契约时同时检查调用端。   | [边界、集成、Playwright 与容器烟测](https://github.com/ShawnDen-coder/full-stack-example/actions/runs/42664545092)                                                                                                  |
| 发布给别人调用的 TS SDK         | shotgrid-js-sdk 用 Vite lib 构建 ESM、CJS 和声明，通过 package 测试检查消费入口。普通单元测试沿用 Node test runner。                              | [包入口与测试脚本](https://github.com/ShawnDen-coder/shotgrid-js-sdk/blob/0d7e40c9e2bbbb48b3b3d4fe1725bfb32aa03cef/package.json) · [CI](https://github.com/ShawnDen-coder/shotgrid-js-sdk/actions/runs/39462678260) |
| 跨应用复用 UI 资源              | Craftbase 将 tokens、主题和组件整理为设计系统，verify 串起 Biome、生成物一致性、测试和站点构建。                                                  | [项目结构](https://github.com/ShawnDen-coder/Craftbase/tree/811ead4e1e7c33a1d7d02371fcd88ad9b577afc6) · [Verify foundations](https://github.com/ShawnDen-coder/Craftbase/actions/runs/39902598408)                  |

在 Python 项目里，Ruff 的 120 列、单行 import、Google 风格 docstring 能从脚手架与实际 adapter 两处复核。最低 Python 版本随包的兼容范围调整。[脚手架配置](https://github.com/ShawnDen-coder/repo-scaffold/blob/89453535dc67d3358852f9ac4459e87265b8714a/.ruff.toml) · [adapter 配置](https://github.com/ShawnDen-coder/shotgrid_casbin_adapter/blob/master/.ruff.toml)

TS 项目反复采用 pnpm，但模板与成品可能采用不同的 formatter、测试框架和 hook。选型以当前交付物的消费者和现有 CI 为依据。Rust 的直接证据主要来自自有脚手架，具体 workspace 布局和服务框架按项目选择。
