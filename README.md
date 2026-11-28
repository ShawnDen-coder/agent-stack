# Agent Stack

Agent Stack 是以 Pi 为核心的个人 AI 协作流程仓库，用 Git checkout 管理 Agent、skills 和从真实任务中提炼的工作方法。可执行命令为 `agent-stack`，CLI 包使用 GitHub Packages 分发。项目许可为 `UNLICENSED`。

## 配置已有 Pi

准备 Git 和已安装的 Pi，先在稳定位置克隆：

```sh
git clone https://github.com/ShawnDen-coder/agent-stack.git
```

在业务项目的当前 shell 中按次加载（将路径替换为刚克隆的 checkout 绝对路径）：

```sh
pi -e "/绝对路径/agent-stack/stack"
```

Pi 在当前终端和业务目录运行；这次加载不登记全局 package，也不修改业务项目的 `.pi`。退出后普通 `pi` 启动不受本次加载影响；已安装或配置的其他资源仍按 Pi 原有规则加载。默认复用 Pi 的 settings、登录和会话；如需独立的 Pi agent 目录，可为单次进程设置 `PI_CODING_AGENT_DIR`，详见 [Quickstart](docs/quickstart.md)。

若希望每次启动都加载，可选用 `pi install "/绝对路径/agent-stack/stack"` 持久登记，并使用 `pi list`、`pi config` 和 `pi remove` 管理。Herdr 原生集成及受管 setup/run 继续可用。[真实纠正与可重跑评估](evals/consumer-handoff/README.md)展示如何把一次返工提炼为跨项目判断。

## CLI 与受管安装

CLI 可校验 checkout 中的声明、创建共享锁和按锁准备受管工具。使用 Node.js 24+ 和有包读取权限的 GitHub 账号安装首版。在登录提示中输入 GitHub 用户名，并用含 `read:packages` 权限的 personal access token (classic) 作为密码。[GitHub Packages 认证说明](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-npm-registry#authenticating-to-github-packages)

```sh
npm login --scope=@shawnden-coder --auth-type=legacy --registry=https://npm.pkg.github.com
npm install --global @shawnden-coder/agent-stack@0.1.1
agent-stack --version
agent-stack validate --repo . --lock
```

在 checkout 中运行 `validate`，也可以用 `--repo` 指向该 checkout。

完整 `setup --profile coding` 目前仅支持原生 macOS arm64/x64；已有外部 Pi 或 pnpm 会阻塞受管安装。`run coding` 要求受管环境和 Herdr pane。静态校验不等于工具运行验收。

- [Quickstart](docs/quickstart.md)：原生 Pi、受管 setup 与迁移。
- [CLI 行为与验收](docs/cli-acceptance.md)：命令边界与证据范围。
- [架构与声明](docs/architecture.md)、[开发与发布](docs/development.md)、[后续路线](docs/roadmap.md)。
