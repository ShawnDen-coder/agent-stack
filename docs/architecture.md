# 包结构

从 Pi 事件查看工程工具的调用时机、用户选择和收尾逻辑，见 [Pi 生命周期与工程工具流程图](pi-workflow.md)。

Agent Stack 是由 Pi 直接加载的 npm package。根 `package.json` 的 `pi` 字段声明默认扩展、skills 与 prompt templates。checkout 和发布包使用同一组相对路径。

| 位置                                                   | 职责                                                                                                                                                                                                                                                     |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pi/extensions/coding-agent.ts`、`pi/agents/coding.md` | 在 Pi 的 `before_agent_start` 事件中追加共享约定，保留已有上下文，相同约定只追加一次。                                                                                                                                                                   |
| `pi/extensions/ui-prototype.ts`                        | 监听 `session_start` / `session_shutdown`，提供 `/proto`（原型与组件沙盒）、`/grab`（已有前端 `react-grab` 附加与定位）命令以及 `ui_prototype_preview`、`react_grab_inspect` 工具，托管本地预览服务并在输入框上方常驻显示真实 URL 与 `react-grab` 提示。 |
| `pi/extensions/dynamic-skills.ts`                      | 提供 `on_demand_skill` 工具与 `/addon` 命令：让 Agent 离线秒级加载随包低频 skills（`dependency-layers`、`liquid-glass-design-spec`、`modern-web-guidance`、`chrome-extensions`），或在用户确认后拉取远端专项 skills 并热重载。                           |
| `pi/skills/`                                           | 保存可复用的方法、样板与参考。根清单仅常驻高频核心 skills，架构分层与 macOS Liquid Glass 设计规范随包按需加载。                                                                                                                                          |
| `pi/prompts/`、`pi/evals/`                             | 提供规划、实施、验收、复盘等[原生快捷入口](resources.md#快捷入口)和工作流评估样例。                                                                                                                                                                      |
| `scripts/`、`test/`                                    | 维护、验证和发布 npm 产物，仅用于本仓库开发。                                                                                                                                                                                                            |

发版由[release-engineering](../pi/skills/release-engineering/SKILL.md)承接。包内样例提供可独立运行的原生构建与 just 入口。根 justfile 调度本仓的检查、打包、Pi RPC 和消费者验收；发布权限仅由相应业务仓库的流水线持有。

业务仓库持有自己的 lint 配置、依赖、锁文件、CI 和任务入口。开发中途需要某项能力时，`quality-tooling` 指引 Agent 在该仓库增量修改，并验证已有入口与新增能力。三种语言的[工程样板](../pi/skills/quality-tooling/templates/README.md)与 [UI 原型样板](../pi/skills/ui-prototype/templates/react-grab/README.md)均在本仓维护并随 npm 包分发。Agent 按本次任务选取成员、workspace 配置、lint 规则或原型底座。

遇到既有脚手架、工具或规则重叠时，按[采用与迁移规则](../pi/skills/quality-tooling/references/adoption.md)判断。项目按成员启用自动 lint 的生命周期、失败处理与验收场景见[收尾 hook 设计提案](quality-hooks.md)。

用户通过 Pi 选择工作目录、安装来源和资源加载范围。认证、模型、会话、工具安装及个人偏好归设备和 Pi 管理。
