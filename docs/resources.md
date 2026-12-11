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

`dependency-layers` 随包提供，但不在默认 skills 清单中。`quality-tooling` 可按需读取它的参考；若要显式启用，可通过 Pi 的资源配置选择该目录。它提供 [L0–L4 契约](../pi/skills/dependency-layers/references/contract.md)及[三语言夹具](../pi/skills/dependency-layers/fixtures/README.md)。

## 快捷入口

在 Pi 中输入 `/stack`，补全说明会列出四个动作。动作后可以写任务，也可以省略任务，沿用当前对话。

| 你想做什么             | 输入示例                                            | 得到什么                                                              |
| ---------------------- | --------------------------------------------------- | --------------------------------------------------------------------- |
| 先想清楚怎么做         | `/stack plan 给 worker 增加取消功能`                | 需求范围、实施步骤和可观察的验收条件。                                |
| 按确认的方案动手       | `/stack implement`                                  | 在约定范围内修改代码，并检查结果。                                    |
| 检查改动是否达标       | `/stack verify 取消后不会再发起修复`                | 从项目真实入口运行检查，报告通过、失败或未覆盖的行为。                |
| 回顾一次决策           | `/stack retro 为什么漏掉了迟到的回调`               | 一条可复用的经验草案和检验方法。                                      |
| 交给 Agent 判断下一步  | `/stack 加一个 Rust 成员` 或 `/stack`               | 新需求先确认理解，已有任务继续推进。                                  |
| 启动或管理 UI 原型预览 | `/proto start [目录]`、`/proto open`、`/proto stop` | 启动本地原型服务，在输入框上方常驻显示真实 URL 与 `react-grab` 提示。 |

单独输入 `/stack` 会继续已确认且未完成的任务。`/retro` 仍可用于复盘。日常验收用 `/stack verify`，直接操作特定工具时可查看[可选验证包的专用入口](../pi/skills/verify/references/verification-paths.md)。

`pi-subagents` 还提供 `council-mode`、`pi-subagents` skills，以及 `/council`、`/gather-context-and-clarify`、`/parallel-cleanup`、`/parallel-research`、`/parallel-review`、`/review-loop` prompts。这些资源与上游插件一起锁定并随包分发。

## 插件与设备配置

[使用指南的插件表](quickstart.md#随包插件)列出每个插件的入口和前置条件。服务凭证、桌面权限和个人偏好留在设备上；包内不包含这些状态。

共享开发约定通过 `before_agent_start` 追加到 Pi 已有 system prompt，相同内容只追加一次。UI 原型扩展 [ui-prototype.ts](../pi/extensions/ui-prototype.ts) 提供 `/proto [start [目录] | open | stop | status]` 与同名预览工具：启动本地原型服务后，自动解析真实监听 URL 并在 Pi 输入框上方常驻显示预览地址与 `react-grab` 抓取提示，停止或退出 Pi 时自动回收进程。当前没有自动收尾 lint 扩展；检查由 Agent 在编码回合按需运行。详见[生命周期](pi-workflow.md)与[收尾提案](quality-hooks.md)。

### 配置子 Agent

通过 `pi install` 登记 Agent Stack 后，七个原生子 Agent 使用下列默认值。角色使用 `openai-codex` 提供方，只有 Terra 角色默认请求 Fast 服务（默认 Priority）。Pi 1.7.0 及以上版本内置三个模型的目录项，Pi 1.5.2 的内置目录缺少这两个 6.2 模型。运行角色需要账户能访问对应模型。主会话仍由用户选择模型。

| 角色                           | 默认模型      | 推理强度 |
| ------------------------------ | ------------- | -------- |
| `scout`、`worker`、`delegate`  | GPT-6.1 Terra | medium   |
| `researcher`                   | GPT-6.1 Terra | high     |
| `reviewer`、`evidence-auditor` | GPT-6.2 Sol   | high     |
| `oracle`（别名 `advisor`）     | GPT-6.2 Astra | xhigh    |

研究与证据审查角色显式加载随包的 `pi-web-access`，以便前台子会话也能取得网页工具。角色文件源于锁定版本的 `pi-subagents`，保留其工具范围、上下文、交付约定和 MIT 许可。升级插件时应对照其 `agents/` 同步角色定义。

**只调整一个业务项目。** 在运行 Pi 的受信任项目里，把下面的字段合并到 `.pi/settings.json`。这个例子将勘察的推理强度提高到 high。已有的 `packages` 和其他插件配置可以共用这个文件。自定义角色放在同一项目的 `.pi/agents/<角色名>.md`。重新启动 Pi，用 `/subagents` 查看角色。若把 Terra 角色切换到其他提供方，同时设 `"fast": false`。[模型与 Fast 配置](https://github.com/nicobailon/pi-subagents/blob/main/docs/models.md#fast-mode)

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
model: openai-codex/gpt-6.2-sol
thinking: high
tools: read, grep, find, ls
acceptanceRole: read-only
---

找出受改动影响的调用方，检查原有调用是否仍能工作。用文件路径和已有测试说明结论。
```

包内角色优先于内置角色，用户和项目的同名角色可以覆盖它。业务项目也可以通过上面的 `agentOverrides` 仅调整某个字段。Agent Stack 根目录的 `.pi/settings.json` 只在把本仓作为工作项目时生效。现有 `pi/agents/coding.md` 由本包扩展读入主 Agent 的提示。

**个人运行设置。** 多个项目共用的角色覆盖可写在 `~/.pi/agent/settings.json` 的 `subagents` 下。`pi-subagents` 另从 `~/.pi/agent/extensions/subagent/config.json` 读取 `parallel.concurrency` 等运行选项。其他插件按各自的入口读取配置，例如 FFF 默认读 `~/.pi/agent/pi-fff.json`，网页搜索默认读 `~/.pi/agent/web-search.json`。服务密钥保存在设备上。[子 Agent 配置参考](https://github.com/nicobailon/pi-subagents/blob/main/docs/configuration.md) · [角色发现与覆盖](https://github.com/nicobailon/pi-subagents/blob/main/docs/agents.md)

## Modern Web Guidance

包内默认加载上游 `modern-web-guidance` 和 `chrome-extensions` 两个 skill，来自 npm 固定版 `modern-web-guidance@1.0.4` 的原始资源。Web UI、浏览器 API 和扩展开发按对应 skill 使用。资源、搜索索引和 Node CLI 均随包携带，Node 版本要求为 22 以上（本包要求 24 以上）。

上游示例里的 `npx ...@latest` 可能联网下载新版本。要使用随包版本，从 Pi 显示的 `modern-web-guidance/SKILL.md` 所在目录找到 `modern-web.mjs`，在任意业务目录运行：

```sh
DISABLE_TELEMETRY=1 node /path/to/modern-web-guidance/modern-web.mjs search "confirmation modal dialog" --telemetry=false
DISABLE_TELEMETRY=1 node /path/to/modern-web-guidance/modern-web.mjs retrieve dialog --telemetry=false
```

路径以 Pi 实际展示的位置为准。上游 CLI 默认可能发送匿名查询与使用遥测；上例关闭遥测。代码使用 Apache-2.0，指南内容使用 CC-BY-4.0，具体归属和第三方声明见随包的 `LICENSE`、`THIRD_PARTY_NOTICES` 与上游 README。
