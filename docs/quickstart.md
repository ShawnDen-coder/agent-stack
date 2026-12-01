# 使用 Agent Stack

## 第一次在业务项目中加载

先在终端运行 `node --version` 和 `pi --version`。本包使用 Node.js 24+。如果还没有 Pi，可用 npm 安装已在本包验收的版本：

```sh
npm install --global @earendil-works/pi-coding-agent@1.7.0
pi --version
```

准备一个含根 `package.json`、`pi/extensions/` 和 `pi/skills/` 的 Agent Stack 工作副本。若当前终端在套件目录，先切换到要开发的业务项目目录，再加载套件的绝对路径：

```sh
pi -e "/绝对路径/agent-stack"
```

这会保留业务项目的工作目录与 Pi 的原有配置。如果 Pi 提示没有可用模型，可在交互界面输入 `/login` 完成登录。直接描述任务，Agent 会按需读取包内 skill。想显式调用时，可以输入 `/stack 只看 worker 的配置，告诉我怎么跑 lint`。单独输入 `/stack` 会让 Agent 继续已约定且未完成的任务。新会话、只有待选建议或任务已结束时，它会先问你接下来想做什么。

## 从只读检查走到持续采用

1. 先问「只读 worker 的配置，告诉我现在怎么跑 lint」。预期是工作目录、工具版本的来源和命令，或缺少哪一项。
2. 如果只想看一次结果，再说「在准备好的环境跑一次，先别改配置」。如果想保留一个命令，则说「只给 worker 接入 Ruff，用 just lint，先别改根 CI」。接入后在临时副本中检查一个合法文件，再用未使用的 import 验证 F401。
3. 遇到架构问题可以只选一条规则，例如「订单用例不可引用 CLI」。Agent 会按需读取随包的分层规范，先验证你点名的依赖边。
4. 做完功能后可输入 `/retro` 草拟可复用的经验。发版也可以直接说「给 Python SDK 建议下个版本，本地构建 wheel 并验一次安装」。

## 按次使用或持久登记

只试一次时使用上面的 `pi -e`。若要让当前业务项目以后的普通 Pi 会话都加载它，在**业务项目根目录**运行：

```sh
pi install --local "/绝对路径/agent-stack"
```

这一步将包来源写入业务项目的 `.pi/settings.json`。重新启动交互式 Pi，检查项目资源并在信任提示中选择是否加载。在受信任项目里用 `pi list` 查看 Project packages。Pi 1.7.0 在未受信任的项目中可能显示空列表；确认愿意为本次命令信任当前目录时，可用 `pi list --approve` 复核。撤销时在同一受信任的目录运行 `pi remove --local "/绝对路径/agent-stack"`；若只授予单次信任，撤销命令也需要 `--approve`。不带 `--local` 的持久登记会修改用户级配置。

## 从旧 CLI 或 checkout 路径迁移

1. 原来用 `agent-stack run … coding` 启动的，在相同业务目录直接运行上面的 `pi -e` 命令。用 `pi --version` 确认当前 shell 可以找到 Pi。
2. 原来用 `-e /路径/agent-stack/stack` 的，删去路径末尾的 `/stack`。若曾持久登记旧 package，用 `pi list` 找到对应来源，执行 `pi remove <旧来源>`。需要持久加载时，再用 `pi install "/绝对路径/agent-stack"` 登记根目录。操作项目级登记时沿用原来的 `--local` 范围。
3. 若曾用旧 setup 写入独立资源路径，检查 Pi settings 中指向旧 checkout 的 skills 和 extensions，移除已失效或重复的条目。保留个人资源和登录、会话数据。新包只提供工作流资源；升级包不会卸载设备上的旧工具。

## 使用发布版本

首个包含 `pi/` 的版本发布后，将 `@shawnden-coder` scope 指向 GitHub Packages，使用具备包读取权限的账户登录，然后在业务目录加载确切版本：

```sh
npm login --scope=@shawnden-coder --auth-type=legacy --registry=https://npm.pkg.github.com
pi -e "npm:@shawnden-coder/agent-stack@已发布版本号"
```

将版本占位符替换为实际版本号。已发布的 `0.1.1` 仅提供历史 CLI。[GitHub Packages 认证说明](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-npm-registry#authenticating-to-github-packages)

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
  "skills": ["~/.codex/skills"],
  "extensions": ["-builtin:mcp"]
}
```

`~/.agents/skills` 由 Pi 自动发现，无需重复添加；上述 `-builtin:mcp` 关闭 Pi 内建 MCP，以免与下述 adapter 竞争。只在新设备选择使用该 adapter、且尚未安装时执行：

```sh
pi install npm:pi-mcp-adapter@5.1.0
pi list
```

模型尚未登录时，运行 `pi`，在 Pi 内输入 `/login` 并按提示认证。已有登录和插件无需重复配置。

[生命周期与工具选择](pi-workflow.md) · [三语言工程样板](../pi/skills/quality-tooling/templates/README.md) · [各语言的发版流程](../pi/skills/release-engineering/references/languages.md)
