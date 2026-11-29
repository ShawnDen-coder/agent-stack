# Quickstart

支持 Pi 资源的新版本发布后，在业务目录运行 `pi -e npm:@shawnden-coder/agent-stack`。先配置 GitHub Packages 的 scope registry 和读取权限；已发布的 `0.1.1` 只有 CLI。固定已发布的版本可用 `pi -e npm:@shawnden-coder/agent-stack@<版本>`；版本切换是升级和回退工作流的方式，Pi 本身独立管理。Pi 可缓存远程包；按次加载不会将 package 登记为默认资源。

开发时可用 `pi -e "/绝对路径/agent-stack"` 加载根 package。旧的 `pi -e "/绝对路径/agent-stack/stack"` 和 `pi install` 路径继续可用；持久安装由 `pi list`、`pi config`、`pi remove` 管理。两套路径分别指向兼容副本，避免同时加载它们以免同名资源冲突。根 package 额外提供 `/retro`；`shape`、`implement`、`verify` 为默认 skills，`dependency-layers` 随包提供但不默认加载，可用 `--skill /绝对路径/agent-stack/pi/skills/dependency-layers` 按需指定。

Pi 在当前 shell 前台运行，退出回到同一 shell。默认沿用 Pi 原生 settings、认证和会话；按次加载不等于临时登录或不保存会话。若需要独立的 agent 目录，可仅为本次进程设置：

```sh
PI_CODING_AGENT_DIR="$HOME/.local/state/agent-stack/pi" \
  pi -e "/绝对路径/agent-stack"
```

该目录的登录和设置与默认 agent 目录分开；Pi 仍可能发现 `~/.agents/skills` 和业务项目资源。凭证和原始会话不要放入 checkout。Agent hook 保留 Pi 已有 system prompt，同一份约定已经存在时不会重复追加；包不自动应用 settings 或安装 Herdr。

若曾手动引用旧根目录的 `/绝对路径/agent-stack/skills/...`，请将该自写引用改为 `/绝对路径/agent-stack/pi/skills/...`；旧 `stack/skills/...` 路径继续可用。若曾运行受管 setup，原先写入 settings 的 checkout skill 路径仍由原回执管理；原有 Herdr 扩展和受管 `run coding` 继续可用。迁移到不同 checkout 时，旧路径和新路径是不同资源：先用原受管 setup 迁移或手动检查原生 settings，再移除不再使用的路径。

## 维护 package

根 `package.json` 的 `pi` 字段是发布包入口，`pi/` 是工作流资源的维护源；`stack/package.json`、`stack/agents/` 和 `stack/skills/` 保留旧 checkout 与受管 CLI 的兼容副本。先修改 `pi/`，再将本次修改涉及的 Agent 和 skill 文件复制到对应的 `stack/` 路径，并同步两份 manifest 的自有 skill 条目。同步前检查目标中的本地修改；不要删除或覆盖未经检查的自定义内容。`pnpm check` 对本仓库的两份内容和清单做一致性检查，不在运行时自动改写 checkout。`pi/prompts/retro.md` 是根 package 的按需模板。打包和验收见 [开发文档](development.md#打包与发布)。

未来选用第三方插件时，将确切版本写入 `dependencies` 和锁文件，列入 `bundleDependencies`，再把其实际入口写入 `pi.extensions`，用实际 tarball 和目标 Pi 版本验证加载及更新；插件的凭证与外部系统依赖仍由设备管理。仓库目前没有选定第三方插件；离线 fixture 只验证 npm 打包依赖及入口路径，不证明任何真实插件兼容。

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
