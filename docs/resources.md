# Skills 与快捷入口

Agent Stack 通过根 `package.json` 的 `pi` 字段声明默认资源。安装包后仍从业务项目目录运行 `pi`，Pi 沿用自己的模型、登录、会话和项目上下文。

## 默认工作流

| Skill                 | 什么时候使用                                 | 期望得到什么                               |
| --------------------- | -------------------------------------------- | ------------------------------------------ |
| `shape`               | 目标或验收条件需要梳理                       | 确认的需求范围、约束与验收条件。           |
| `implement`           | 需求已确认，开始实现                         | 保留已有工程约定的聚焦修改。               |
| `verify`              | 交付前检查行为                               | 真实入口的运行证据，以及尚未验证的部分。   |
| `quality-tooling`     | 新增成员、迁 workspace、接入 lint 或依赖边界 | 按受影响成员选择工具，验证合法与违规场景。 |
| `release-engineering` | 版本建议、打包或发版演练                     | 兼容性说明、原生产物和独立消费者验证。     |

这些是按任务采用的方法。加载 skill 不会自动安装 Python、TypeScript 或 Rust 的工程工具；工具与版本由业务项目持有。查看[已有仓库采用规则](../pi/skills/quality-tooling/references/adoption.md)。

`dependency-layers` 随包提供，但不在默认 skills 清单中。`quality-tooling` 可按需读取它的参考；若要显式启用，可通过 Pi 的资源配置选择该目录。它提供 [L0–L4 契约](../pi/skills/dependency-layers/references/contract.md)及[三语言夹具](../pi/skills/dependency-layers/fixtures/README.md)。

## 快捷入口

| 输入              | 行为                                               |
| ----------------- | -------------------------------------------------- |
| `/stack 任务描述` | 使用共享约定处理需求，新需求先确认理解。           |
| `/stack`          | 沿用已确认且未完成的任务；没有明确任务时询问目标。 |
| `/retro`          | 复盘决策与反复出现的问题，提炼可复用经验。         |

`pi-subagents` 还提供 `council-mode`、`pi-subagents` skills，以及 `/council`、`/gather-context-and-clarify`、`/parallel-cleanup`、`/parallel-research`、`/parallel-review`、`/review-loop` prompts。这些资源与上游插件一起锁定并随包分发。

## 插件与设备配置

[使用指南的插件表](quickstart.md#随包插件)列出每个插件的入口和前置条件。服务凭证、桌面权限和个人偏好留在设备上；包内不包含这些状态。

共享开发约定通过 `before_agent_start` 追加到 Pi 已有 system prompt，相同内容只追加一次。当前没有自动收尾 lint 扩展；检查由 Agent 在编码回合按需运行。详见[生命周期](pi-workflow.md)与[收尾提案](quality-hooks.md)。
