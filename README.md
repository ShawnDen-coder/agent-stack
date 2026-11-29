# Agent Stack

Agent Stack 是以 Pi 为核心的个人 AI 协作流程 package，包含 Agent、skills 和复盘模板。项目许可为 `UNLICENSED`。

## 在业务项目启动

已有 Pi 时，在业务项目的当前 shell 按次加载。支持 Pi 资源的版本发布到 GitHub Packages **之后**，配置该 scope 的 registry 和读取权限，即可运行：

```sh
pi -e npm:@shawnden-coder/agent-stack
```

省略版本使用 registry 的默认 tag；需要多台机器使用同一版本时，追加已发布的确切版本，例如 `pi -e npm:@shawnden-coder/agent-stack@<版本>`。当前已发布的 `0.1.1` 只包含 CLI，不能用它加载本次新增的 Pi 资源。切换版本即可升级或回退 package；Pi 自身独立升级。

开发或未发布时可从 checkout 按次加载：

```sh
git clone https://github.com/ShawnDen-coder/agent-stack.git
# 切换到业务项目目录后，将路径改为 checkout 的绝对路径
pi -e "/绝对路径/agent-stack"
```

Pi 保留当前终端、业务 cwd 和原有登录、设置及会话；`-e` 不持久登记 package，也不需要 Herdr。用户可输入 `/retro` 发起复盘，或按任务使用默认 skills。已登记的 package 和其他资源仍按 Pi 原有规则加载。需要独立 agent 状态目录或旧 checkout 路径的说明见 [Quickstart](docs/quickstart.md)。[真实纠正与可重跑评估](pi/evals/consumer-handoff/README.md)区分确定性检查和模型行为。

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
