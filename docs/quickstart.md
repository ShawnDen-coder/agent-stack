# Quickstart

在业务目录中运行 `pi -e "/绝对路径/agent-stack/stack"`，Pi 在当前 shell 前台运行，退出回到同一 shell。它按次加载 checkout 的 package，不进行 `pi install`，不写业务项目 `.pi`；其他普通启动仍使用原有配置。如果之前已经持久安装本 package，普通启动仍会加载那份登记。

默认继续使用 Pi 原生 settings、认证和会话目录；按次加载不等于临时登录或不保存会话。若需要独立的 agent 目录，可仅为本次进程设置：

```sh
PI_CODING_AGENT_DIR="$HOME/.local/state/agent-stack/pi" \
  pi -e "/绝对路径/agent-stack/stack"
```

该目录的登录和设置与默认 agent 目录分开，Pi 仍可能发现 `~/.agents/skills` 和业务项目资源；不要把凭证或会话放入 checkout。需要持久登记时可运行 `pi install "/绝对路径/agent-stack/stack"`；`pi list`、`pi config`、`pi remove` 管理原生 package。manifest 的 `pi.skills` 是两条入口的共享资源清单。

Agent hook，不安装或更新其他 packages；用户配置的 `pi-mcp-adapter`、个人 skills、模型及凭证仍由 Pi 管理。

Agent hook 把共享约定追加到 Pi 已组装的 system prompt，保留 Pi 自身及用户已有指令。同一份约定已经在 prompt 中时不会再追加，兼容现有 `run coding` 的 Agent 参数。Pi 对相同资源路径的去重依赖 Pi 本身；同名但不同路径的 skills 由 Pi 的冲突规则处理。`dependency-layers` 不自动启用。

Herdr 官方状态扩展由 Herdr 或受管 setup 安装；本 package 不安装第二份扩展。

若曾运行受管 setup，原先写入 settings 的 checkout skill 路径仍由原回执管理；Pi 1.1.0 对同一路径去重。原有 Herdr 扩展和受管 `run coding` 继续可用，无需移除或重新安装。迁移到不同 checkout 时，旧路径和新路径是不同资源：先用原受管 setup 迁移或手动检查原生 settings，再移除不再使用的路径，避免同名 skills 冲突。更换 local package 路径时，使用 `pi remove` 移除旧路径后再安装新路径。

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

## 受管 coding

在原生 macOS Apple Silicon 或 Intel 上，checkout 自带 Pi 1.5.2、Herdr 0.9.5、pnpm 12.15.0 和 uv 0.13.8 的双架构共享锁。首次 setup 需要 Git、Node.js 24+、npm 11.12.1 和网络。构建后：

```sh
npm exec --yes --package=pnpm@12.15.0 -- pnpm install --frozen-lockfile --ignore-scripts
npm run build
node dist/cli.js validate --repo . --lock
mkdir -p "$HOME/.agent-stack/bin"
export PATH="$HOME/.agent-stack/bin:$PATH"
node dist/cli.js setup --repo . --profile coding --dry-run
node dist/cli.js setup --repo . --profile coding
node dist/cli.js doctor --repo . --profile coding
```

检查计划后在 setup 中确认。已有外部 Pi 或 pnpm 不会被接管，会阻塞完整 setup；如需受管安装，可在独立 shell PATH 中使用受管 bin、Node/npm、Git 和系统命令。原有安装无需卸载。在业务项目的 Herdr pane 中运行 `node /path/to/agent-stack/dist/cli.js run --repo /path/to/agent-stack coding --cwd "$PWD"`。

更新 checkout 并重新构建后，可重新预览和运行 setup。此前由项目导入的扩展声明、角色偏好、模型默认值与 Reui 项，仅在同一目标中仍与旧回执匹配时撤回；用户新增或改动的值和扩展安装目录保留。配置修改沿用备份与中断恢复流程。

[架构与分工](architecture.md) · [锁的来源与更新](../test/fixtures/coding-lock/README.md) · [开发与分发](development.md)
