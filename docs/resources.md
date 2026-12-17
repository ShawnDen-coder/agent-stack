# Skills 与快捷入口

Agent Stack 通过根 `package.json` 的 `pi` 字段声明默认资源。安装包后仍从业务项目目录运行 `pi`，Pi 沿用自己的模型、登录、会话和项目上下文。

## 默认工作流

| Skill                 | 什么时候使用                                 | 期望得到什么                                                    |
| --------------------- | -------------------------------------------- | --------------------------------------------------------------- |
| `shape`               | 目标或验收条件需要梳理                       | 确认的需求范围、约束与验收条件。                                |
| `ui-prototype`        | 澄清 UI 方向或高频微调界面原型               | 多变体对比、锁定的 `DESIGN.md` 与 `react-grab` 局部改稿工作流。 |
| `implement`           | 需求已确认，开始实现                         | 保留已有工程约定的聚焦修改。                                    |
| `verify`              | 交付前检查行为                               | 真实入口的运行证据，以及尚未验证的部分。                        |
| `quality-tooling`     | 新增成员、迁 workspace、接入 lint 或依赖边界 | 按受影响成员选择工具，验证合法与违规场景。                      |
| `release-engineering` | 版本建议、打包或发版演练                     | 兼容性说明、原生产物和独立消费者验证。                          |

这些是按任务采用的方法。加载 skill 不会自动安装 Python、TypeScript 或 Rust 的工程工具；工具与版本由业务项目持有。查看[已有仓库采用规则](../pi/skills/quality-tooling/references/adoption.md)。

`dependency-layers`、`liquid-glass-design-spec`（来自 [Duoasa/Liquid-Glass-Design-Spec](https://github.com/Duoasa/Liquid-Glass-Design-Spec)）、`writing-collaboration`（文档与技术文章协作审稿规范）、`modern-web-guidance` 和 `chrome-extensions` 均随包离线提供，但不在默认常驻 `pi.skills` 清单中，避免无关项目背负额外上下文。当任务涉及对应领域时，Agent 会通过 [dynamic-skills.ts](../pi/extensions/dynamic-skills.ts) 的 `on_demand_skill` 工具**自主按需读取**；遇到本机尚未安装的远端专项 skill（如 `formal-verify`），Agent 会先请求你确认一次再拉取至 `~/.agents/skills/`（也可手动执行 `/addon list | add | remove`）。包内提供 [L0–L4 契约](../pi/skills/dependency-layers/references/contract.md)、[三语言夹具](../pi/skills/dependency-layers/fixtures/README.md)、[macOS Liquid Glass 设计规范](../pi/skills/liquid-glass-design-spec/SKILL.md)与[文章协作规范](../pi/skills/writing-collaboration/SKILL.md)。

## 快捷入口

在 Pi 中输入 `/start`，补全说明会列出四个动作。动作后可以写任务，也可以省略任务以沿用当前对话。

| 你想做什么             | 输入示例                                                   | 得到什么                                                                           |
| ---------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 先想清楚怎么做         | `/start plan 给 worker 增加取消功能`                       | 需求范围、实施步骤和可观察的验收条件。                                             |
| 按确认的方案动手       | `/start implement`                                         | 在约定范围内修改代码，并检查结果。                                                 |
| 检查改动是否达标       | `/start verify 取消后不会再发起修复`                       | 从项目真实入口运行检查，报告通过、失败或未覆盖的行为。                             |
| 回顾一次决策           | `/start retro 为什么漏掉了迟到的回调`                      | 一条可复用的经验草案和检验方法。                                                   |
| 交给 Agent 判断下一步  | `/start 加一个 Rust 成员` 或 `/start`                      | 新需求先确认理解，已有任务继续推进。                                               |
| 搭建或预览 UI 原型沙盒 | `/proto init [目录]`、`/proto start [目录]`、`/proto stop` | 初始化或启动本地原型/单组件沙盒，常驻显示真实 URL 与 `react-grab` 提示。           |
| 附加到已有前端定位修复 | `/grab attach [目录]`、`/grab start [目录]`、`/grab stop`  | 检测框架并给出 DEV-only 接入指引，托管预览并用 `⌘C / Ctrl+C` 抓取定位。            |
| 查看或管理按需 Skills  | `/addon list`、`/addon add <来源>`、`/addon remove <名称>` | 查看随包离线按需项、拉取远端专项 skill 并自动热重载（日常由 Agent 自主判断加载）。 |

单独输入 `/start` 会继续已确认且未完成的任务。`/retro` 仍可用于复盘。日常验收用 `/start verify`，直接操作特定工具时可查看[可选验证包的专用入口](../pi/skills/verify/references/verification-paths.md)。

`pi-subagents` 还提供 `council-mode`、`pi-subagents` skills，以及 `/council`、`/gather-context-and-clarify`、`/parallel-cleanup`、`/parallel-research`、`/parallel-review`、`/review-loop` prompts。这些资源与上游插件一起锁定并随包分发。

## 插件与设备配置

[使用指南的插件表](quickstart.md#随包插件)列出每个插件的入口和前置条件。服务凭证、桌面权限和个人偏好留在设备上；包内不包含这些状态。

共享开发约定通过 `before_agent_start` 追加到 Pi 已有 system prompt，相同内容只追加一次。UI 原型与前端定位扩展 [ui-prototype.ts](../pi/extensions/ui-prototype.ts) 提供 `/proto [init [目录] | start [目录] | open | stop | status]`、`/grab [attach [目录] | start [目录] | open | stop | status]`，以及 `ui_prototype_preview`、`react_grab_inspect` 工具：既能一键拉起原型或单组件调优沙盒，也能检测已有前端项目的框架并 DEV-only 接入 `react-grab`，启动预览后自动解析真实监听 URL 并在 Pi 输入框上方常驻显示预览地址与抓取提示，停止或退出 Pi 时自动回收进程。当前没有自动收尾 lint 扩展；检查由 Agent 在编码回合按需运行。详见[生命周期](pi-workflow.md)与[收尾提案](quality-hooks.md)。

### 配置子 Agent

通过 `pi install` 登记 Agent Stack 后，七个原生子 Agent 默认面向 **Google AI Ultra 订阅**（`google-ai-ultra` 提供方，要求 Pi 1.9.0+ / 1.10.0，在 Pi 内执行 `/login google-ai-ultra` 登录即可共享套餐月度额度）。按角色职责与额度效率分层定档：高频勘察与编码执行保持 `medium`，深度调研、代码评审与架构一致性核查使用 `high`。主会话仍由用户自行选择模型（包括 `google-ai-ultra` 或 `pi-antigravity` 提供的 `agy` 模型）。

| 角色                                     | 默认模型                            | 推理强度 |
| ---------------------------------------- | ----------------------------------- | -------- |
| `scout`                                  | `google-ai-ultra/gemini-4-hydrogen` | medium   |
| `worker`、`delegate`                     | `google-ai-ultra/gemini-4-neon`     | medium   |
| `researcher`                             | `google-ai-ultra/gemini-4-neon`     | high     |
| `reviewer`、`evidence-auditor`、`oracle` | `google-ai-ultra/gemini-4-carbon`   | high     |

研究与证据审查角色显式加载随包的 `pi-web-access`，以便前台子会话也能取得网页工具。角色文件源于锁定版本的 `pi-subagents`，保留其工具范围、上下文、交付约定和 MIT 许可。升级插件时应对照其 `agents/` 同步角色定义。

**只调整一个业务项目。** 在运行 Pi 的受信任项目里，把下面的字段合并到 `.pi/settings.json`。这个例子将勘察的推理强度提高到 high（也可在此将某个角色的 `model` 覆盖为其他已登录提供方，如 `openai-codex/gpt-6.3-astra`）。已有的 `packages` 和其他插件配置可以共用这个文件。自定义角色放在同一项目的 `.pi/agents/<角色名>.md`。重新启动 Pi，用 `/subagents` 查看角色。[模型配置说明](https://github.com/nicobailon/pi-subagents/blob/main/docs/models.md)

```json
{
  "subagents": {
    "agentOverrides": {
      "scout": { "thinking": "high" }
    }
  }
}
```

**随 Agent Stack 分发角色。** 角色目录 `pi/subagents/` 已登记在根 `package.json` 的 `pi.subagents.agents` 中。添加新角色时在该目录增加一个 Markdown 文件即可。例如，为 `pi/subagents/contract-reviewer.md` 指定评审模型和只读工具：

```markdown
---

name: contract-reviewer
description: 从调用方检查公共接口的兼容性
model: google-ai-ultra/gemini-4-carbon
thinking: high
tools: read, grep, find, ls
acceptanceRole: read-only
---

找出受改动影响的调用方，检查原有调用是否仍能工作。用文件路径和已有测试说明结论。
```

包内角色优先于内置角色，用户和项目的同名角色可以覆盖它。业务项目也可以通过上面的 `agentOverrides` 仅调整某个字段。Agent Stack 根目录的 `.pi/settings.json` 只在把本仓作为工作项目时生效。现有 `pi/agents/coding.md` 由本包扩展读入主 Agent 的提示。

**个人运行设置。** 多个项目共用的角色覆盖可写在 `~/.pi/agent/settings.json` 的 `subagents` 下。`pi-subagents` 另从 `~/.pi/agent/extensions/subagent/config.json` 读取 `parallel.concurrency` 等运行选项。其他插件按各自的入口读取配置，例如 FFF 默认读 `~/.pi/agent/pi-fff.json`，网页搜索默认读 `~/.pi/agent/web-search.json`。服务密钥保存在设备上。[子 Agent 配置参考](https://github.com/nicobailon/pi-subagents/blob/main/docs/configuration.md) · [角色发现与覆盖](https://github.com/nicobailon/pi-subagents/blob/main/docs/agents.md)

## Modern Web Guidance 与按需设计规范

包内随 `modern-web-guidance@1.0.5` 携带 `modern-web-guidance` 与 `chrome-extensions` 两个离线 skill，同时内置 `liquid-glass-design-spec`（macOS 26+ SwiftUI 原生 Liquid Glass 规范与收敛 Token，MIT © Duoasa）。为减少非相关项目的常驻上下文，它们均通过 `on_demand_skill` 由 Agent 在遇到 Web UI、浏览器扩展或 macOS Liquid Glass 任务时自动离线加载。资源、搜索索引和 Node CLI 均随包携带，Node 版本要求为 22 以上（本包要求 24 以上）。

上游示例里的 `npx ...@latest` 可能联网下载新版本。要使用随包版本，从 Pi 显示的 `modern-web-guidance/SKILL.md` 所在目录找到 `modern-web.mjs`，在任意业务目录运行：

```sh
DISABLE_TELEMETRY=1 node /path/to/modern-web-guidance/modern-web.mjs search "confirmation modal dialog" --telemetry=false
DISABLE_TELEMETRY=1 node /path/to/modern-web-guidance/modern-web.mjs retrieve dialog --telemetry=false
```

路径以 Pi 实际展示的位置为准。上游 CLI 默认可能发送匿名查询与使用遥测；上例关闭遥测。代码使用 Apache-2.0，指南内容使用 CC-BY-4.0，具体归属和第三方声明见随包的 `LICENSE`、`THIRD_PARTY_NOTICES` 与上游 README。
