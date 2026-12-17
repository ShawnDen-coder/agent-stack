# 使用 Agent Stack

## 第一次在业务项目中加载

先在终端运行 `node --version` 和 `pi --version`。本包要求 Node.js 24+，推荐使用已在仓库验收的 **Pi 1.10.0**（或更新版本）：

```sh
npm install --global @earendil-works/pi-coding-agent@1.10.0
pi --version
```

日常可直接通过**不锁版本的来源**安装本包，这样后续执行 `pi update --extensions` 或 `pi update --all` 时就能自动更新（注意：裸执行 `pi update` 只更新 Pi 本体）：

```sh
# 推荐：Git 源直装（跟踪主分支，无需配置 GitHub Packages npm 令牌）
pi install git:github.com/ShawnDen-coder/agent-stack
```

使用本地工作副本参与维护时，准备 pnpm 12.29.0，在 **Agent Stack 仓库根目录**安装锁定的插件依赖并登记工作副本：

```sh
pnpm install --prod --frozen-lockfile --ignore-scripts
pi install .
```

Pi 会在用户配置中登记这个目录，以后从各项目启动时都会加载它。请保留这份工作副本。然后到**要开发的业务项目目录**运行：

```sh
pi
```

如果 Pi 提示没有可用模型，可在交互界面执行 `/login google-ai-ultra` 登录你的 Google AI Ultra 订阅（或先在终端完成 `agy login` 再用 `/model` 选择随包 `pi-antigravity` 提供的模型）。直接描述新需求，或输入 `/start plan` 加上想规划的需求。Agent 会先复述自己的理解，等你确认后再展开细节。方案确认后用 `/start implement` 动手，已有改动可直接用 `/start verify` 验收。[命令速查](resources.md#快捷入口)

只想了解现状时可以直接问，例如 `/start 只看 worker 的配置，告诉我怎么跑 lint`。单独输入 `/start` 可以继续已确认且未完成的任务；复盘某次决策时输入 `/start retro` 或 `/retro`。

## 随包插件

| 插件                                 | 在 Pi 中如何使用                                                                                                                                        |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pi-computer-use`                    | 通过 `gui_screenshot` 等工具操作 macOS 桌面。需要 Xcode Command Line Tools、屏幕录制和辅助功能权限。上游尚未提供 Windows 桌面后端。                     |
| `pi-subagents`                       | 输入 `/subagents` 查看角色。随包角色默认面向 Google AI Ultra 订阅（`/login google-ai-ultra`）按任务分配 Gemini 4 Hydrogen / Neon / Carbon 与推理挡位。  |
| `pi-web-access`                      | 输入 `/websearch` 发起搜索，按所选服务配置凭证。                                                                                                        |
| `@juicesharp/rpiv-ask-user-question` | Agent 可调用 `ask_user_question` 在交互会话中展示选项。                                                                                                 |
| `@ff-labs/pi-fff`                    | 输入 `/fff-health` 查看原生文件搜索状态。发布包包含 Windows x64 和 ARM64 搜索库。                                                                       |
| `pi-antigravity`                     | 通过官方 `agy acp` 桥接调用本机 Antigravity 认证与额度，支持 `/model` 切换及 `/antigravity.doctor`、`/antigravity.usage` 等命令。需要本机已登录 `agy`。 |

本包另外内置两个自研工作流扩展：

- `ui-prototype`：输入 `/proto init [目录]` 与 `/proto start [目录]` 可快速拉起原型或单组件调优沙盒；输入 `/grab attach [目录]` 与 `/grab start [目录]` 可附加到已有前端项目并常驻显示真实本地 URL 与 `react-grab` 抓取提示。
- `dynamic-skills`：提供 `on_demand_skill` 工具与 `/addon` 命令，让 Agent 按任务自主离线加载 `dependency-layers`、`liquid-glass-design-spec`、`modern-web-guidance`、`chrome-extensions`，或经你确认后拉取远端专项 Skills 并热重载。

> **为什么不再捆绑第三方上下文压缩插件（如 `billion-context`）**：Pi 1.9 / 1.10 已重写原生 `+codemode`（`inlineBudget` 默认 `0`，通过 `api()` 按需检索并批处理工具输出）并内置增量 `compaction` 与缓存告警。移除第三方全局流拦截插件可省去每轮固定框架开销，并保持 Prompt Cache 命中统计准确；确有单独需要的用户仍可自行 `pi install npm:billion-context`。

全新安装发布版时，只需登记 Agent Stack。此前逐个安装过插件的用户，可先用 `pi list` 核对原有来源。决定改用随包版本后，在原登记范围逐个移除重复项，例如用户级 `pi remove npm:pi-subagents`，完成后重启 Pi。插件更新随 Agent Stack 版本交付。为业务项目配置子 Agent 或随包分发角色，见[子 Agent 的配置位置](resources.md#配置子-agent)。

## 从只读检查走到持续采用

1. 先问「只读 worker 的配置，告诉我现在怎么跑 lint」。预期是工作目录、工具版本的来源和命令，或缺少哪一项。
2. 如果只想看一次结果，再说「在准备好的环境跑一次，先别改配置」。如果想保留一个命令，则说「只给 worker 接入 Ruff，用 just lint，先别改根 CI」。接入后在临时副本中检查一个合法文件，再用未使用的 import 验证 F401。
3. 遇到架构问题可以只选一条规则，例如「订单用例不可引用 CLI」。Agent 会按需读取随包的分层规范，先验证你点名的依赖边。
4. 做完功能后可输入 `/start retro`（或 `/retro`）草拟可复用的经验。发版也可以直接说「给 Python SDK 建议下个版本，本地构建 wheel 并验一次安装」。

## 选择加载范围

上面的用户级登记可用 `pi list` 查看。要撤销，在同一个 Agent Stack 仓库根目录运行 `pi remove .`。

如果只想在一个项目中使用，可以跳过用户级登记，在**业务项目根目录**运行下面的命令。示例假设两个仓库在同一父目录；若位置不同，将 `../agent-stack` 换成相应的相对路径。

```sh
pi install --local ../agent-stack
pi
```

这一步将包来源写入业务项目的 `.pi/settings.json`。重新启动交互式 Pi，检查项目资源并在信任提示中选择是否加载。在受信任项目里用 `pi list` 查看 Project packages。Pi 1.7.0 及以上版本在未受信任的项目中可能显示空列表；确认愿意为本次命令信任当前目录时，可用 `pi list --approve` 复核。撤销时在同一受信任的目录运行 `pi remove --local ../agent-stack`；若只授予单次信任，撤销命令也需要 `--approve`。

若只想试一次，可在同一业务目录运行 `pi -e ../agent-stack`，作用范围仅限本次会话。要使用随包的子 Agent 模型配置，请按上文登记包来源，以便 `pi-subagents` 发现角色目录。

## 从旧 CLI 或 checkout 路径迁移

1. 原来用 `agent-stack run … coding` 启动的，先按上文登记工作副本，以后在原业务目录直接运行 `pi`。
2. 原来用 `-e /路径/agent-stack/stack` 的，删去路径末尾的 `/stack`。若曾持久登记旧 package，用 `pi list` 找到对应来源，执行 `pi remove <旧来源>`。再按上文用相同范围登记仓库根目录。移除和安装项目级来源时都加上 `--local`。
3. 若曾用旧 setup 写入独立资源路径，检查 Pi settings 中指向旧 checkout 的 skills 和 extensions，移除已失效或重复的条目。保留个人资源和登录、会话数据。新包只提供工作流资源；升级包不会卸载设备上的旧工具。

## 使用发布版本与自动更新

若希望通过 `pi update --extensions`（或 `pi update --all`）自动跟踪更新，请使用**不固定版本号**的来源安装：

```sh
# 方式 A：Git 主分支源（免 npm 认证）
pi install git:github.com/ShawnDen-coder/agent-stack

# 方式 B：GitHub Packages npm 源（需先完成一次 @shawnden-coder scope 登录）
npm config set @shawnden-coder:registry https://npm.pkg.github.com
npm login --scope=@shawnden-coder --auth-type=legacy --registry=https://npm.pkg.github.com
pi install npm:@shawnden-coder/agent-stack
```

后续升级只需运行：

```sh
pi update --extensions   # 仅更新所有已安装插件
pi update --all          # 同时更新 Pi 本体与所有插件
```

若出于可复现验收目的需要**锁定特定历史版本**（锁定后 `pi update --extensions` 不会改动它），再显式指定版本号或 Release 附件 URL：

```sh
pi install "npm:@shawnden-coder/agent-stack@0.7.0"
# 或匿名下载公开 GitHub Release 附件：
pi install "npm:@shawnden-coder/agent-stack@https://github.com/ShawnDen-coder/agent-stack/releases/download/0.7.0/package.tgz"
```

其他版本的发布附件见 [GitHub Releases](https://github.com/ShawnDen-coder/agent-stack/releases)。`0.1.1` 仅提供历史 CLI。[GitHub Packages 认证说明](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-npm-registry#authenticating-to-github-packages)

## Pi 1.10.0 推荐个人配置（Google AI Ultra + codemode）

以下配置属于本机个人偏好（写入 `~/.pi/agent/settings.json`，与已有 `packages` 等字段合并即可），针对 Pi 1.10.0 与 Google AI Ultra 订阅做了 5 项关键调优：

1. **分模型定推理挡位（`modelThinkingLevels`）**：全局默认设为 `medium`，将主力深思留给 `gemini-4-carbon`，把高频编码的 `gemini-4-neon` 锁在 `medium`，省额度且响应更快。
2. **精简 `Ctrl+P` 轮切列表（`enabledModels`）**：只保留日常真正切换的几个主力模型与对应思考挡位。
3. **开启 1.10 原生 `+codemode`**：`inlineBudget` 默认即为 `0`，大量 MCP 工具通过 `api()` 按需查询并在沙盒内过滤长输出，无需再挂重叠的上下文压缩插件。
4. **打开缓存与推理告警（`notices`）**：一旦发生 Prompt Cache 失效重计费、推理块丢弃或触发自动压缩，终端直接亮提示。
5. **精简启动刷屏并启用官方 Schema 校验**：`quietStartup: "header"` + `collapseChangelog: true`，配合 `$schema` 在编辑器里直接提示拼写错误（如果你还维护了 `~/.pi/agent/mcp.json` 或 `.pi/mcp.json`，也可加上 `"$schema": "https://pi.dev/schemas/mcp.schema.json"`）。

```json
{
  "$schema": "https://pi.dev/schemas/settings.schema.json",
  "defaultProvider": "google-ai-ultra",
  "defaultModel": "gemini-4-neon",
  "defaultThinkingLevel": "medium",
  "modelThinkingLevels": {
    "google-ai-ultra/gemini-4-carbon": "high",
    "google-ai-ultra/gemini-4-neon": "medium",
    "google-ai-ultra/gemini-4-hydrogen": "medium",
    "google-ai-ultra/gemini-3.5-flash-lite": "low"
  },
  "enabledModels": [
    "google-ai-ultra/gemini-4-carbon:high",
    "google-ai-ultra/gemini-4-neon:medium",
    "google-ai-ultra/gemini-4-hydrogen:medium",
    "google-ai-ultra/gemini-3.5-flash-lite:low"
  ],
  "defaultTools": ["+codemode"],
  "notices": {
    "cacheMisses": true,
    "reasoningDrops": true,
    "compactionCosts": true
  },
  "quietStartup": "header",
  "collapseChangelog": true
}
```

## Pi 的本机状态

按次加载沿用 Pi 自己的登录、设置和会话。若想为这个工作流单独保存 agent 状态，可仅为本次进程设置：

```sh
PI_CODING_AGENT_DIR="$HOME/.local/state/agent-stack/pi" \
  pi -e "/绝对路径/agent-stack"
```

Pi 仍可发现用户和项目的原生资源，例如 `~/.agents/skills`。

## 可选：个人 skills 与 MCP

以下是设备个人选择，不属于共享 package。在 Pi 全局 settings（默认 `~/.pi/agent/settings.json`）中，将以下成员**追加到各自已有数组**；没有数组时再创建。保留原有 settings、其他 skills、extensions 和 packages：

```json
{
  "skills": ["~/.codex/skills"]
}
```

`~/.agents/skills` 由 Pi 自动发现，无需重复添加。Pi 自带 MCP；若选择独立 adapter，可安装当前稳定版：

```sh
pi install npm:pi-mcp-adapter@7.0.1
pi list
```

adapter 7 在安装或更新时会关闭 Pi 内建 MCP，避免两者同时运行；安装后重启 Pi。已有服务器配置可通过 `/mcp-adapter setup` 预览并选择导入。移除 adapter 后，若需恢复内建 MCP，在 `pi config` 的 Built-in 中重新启用。已有登录和插件无需重复配置；本包不自动修改设备上的 MCP 配置。[adapter 配置说明](https://github.com/nicobailon/pi-mcp-adapter/blob/main/docs/configuration.md)

模型尚未登录时，运行 `pi`，在 Pi 内输入 `/login` 并按提示认证。

[生命周期与工具选择](pi-workflow.md) · [三语言工程样板](../pi/skills/quality-tooling/templates/README.md) · [各语言的发版流程](../pi/skills/release-engineering/references/languages.md)

## 更新与移除

使用本地工作副本时，先在 Agent Stack 仓库确认并保存自己的改动，再更新源码和依赖：

```sh
git pull --ff-only
pnpm install --prod --frozen-lockfile --ignore-scripts
```

重启业务项目里的 Pi，使新的资源和插件生效。使用不锁版本的 Git 源或 npm 源时，日常直接运行 `pi update --extensions`（或 `pi update --all`）即可自动升级，并用 `pi list` 核对来源。移除应在原登记范围执行，详见[选择加载范围](#选择加载范围)。移除包登记不会删除业务代码、Pi 登录信息或会话。

[任务示例](usage.md) · [Skills 与快捷入口](resources.md) · [常见问题](troubleshooting.md)
