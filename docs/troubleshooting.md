# 常见问题

先记录 `node --version`、`pi --version`、`pi list`，以及启动 Pi 的工作目录。排查时区分包的加载、设备上的插件依赖和业务项目自己的检查环境。

## 找不到 pi 命令

本包要求 Node.js 24+。按[使用指南](quickstart.md#第一次在业务项目中加载)安装 Pi，再开一个终端运行 `pi --version`。如果 npm 已安装成功而命令仍不可用，检查 npm 全局可执行文件目录是否在当前终端的 PATH 中。

## 看不到 start 或 retro

先在输入框键入 `/start`，看补全说明是否列出 `plan`、`implement`、`verify` 和 `retro`。验收时把动作和目标写在同一行，例如 `/start verify 取消后不会再重试`。单独的 `/retro` 也能复盘。[命令速查](resources.md#快捷入口)

如果找不到上述命令或说明仍是旧版，在登记包的范围运行 `pi list`，核对加载来源和版本。使用本地工作副本时，来源应指向 Agent Stack 仓库根目录。旧安装路径末尾的 `/stack` 已失效。更新工作副本后，在仓库根运行 `pnpm install --prod --frozen-lockfile --ignore-scripts`，然后重启 Pi。

项目级安装还受项目信任状态影响。Pi 1.7.0 在未受信任的项目中可能显示空列表；只在你愿意信任当前目录时，按[加载范围](quickstart.md#选择加载范围)处理信任提示。

## 插件被重复加载

用 `pi list` 查找独立安装和 Agent Stack 随包版本是否同时存在。决定使用随包版本后，在原来的用户级或项目级范围移除重复来源，再重启 Pi。保留个人配置与凭证；具体例子见[随包插件](quickstart.md#随包插件)。

## 没有可用模型或网页搜索失败

模型登录由 Pi 管理，在交互界面运行 `/login`。网页搜索则由 `pi-web-access` 所选服务提供，按该服务配置凭证。两者使用不同的认证入口；安装 Agent Stack 不会自动登录任何服务。

## 桌面操作不可用

`pi-computer-use` 当前使用 macOS 后端，需要 Xcode Command Line Tools、屏幕录制与辅助功能权限。Windows 上不要把桌面工具缺失误判为整个 Pi 包加载失败；先检查 `/start`、`/retro` 和其他资源。文件搜索可用 `/fff-health` 检查。

## lint 命令不存在或检查范围不对

让 Agent 先读取受影响成员的 manifest、锁文件、任务入口和 CI，报告命令与工作目录。工程样板提供配置参考，加载包不会安装 Ruff、Clippy 等工具。已有入口优先复用；接入新工具时说明目标成员以及是否要修改 CI。

“只查一次”“持续接入”和“先跳过”是不同范围，详见[任务示例](usage.md)和[采用规则](../pi/skills/quality-tooling/references/adoption.md)。

## 为什么收尾没有自动跑 lint

当前实现通过 `verify` 在编码回合主动调用检查，自动收尾 hook 仍是[设计提案](quality-hooks.md)。需要执行时直接说清命令或验收范围，并检查 Agent 的交付报告是否包含实际结果。

## 发布包认证失败

发布源是 GitHub Packages，按[发布版安装](quickstart.md#使用发布版本与自动更新)配置 scope 和具备读取权限的账户（或直接改用免 npm 令牌的 `pi install git:github.com/ShawnDen-coder/agent-stack`）。确认包名、版本以及当前账户的包访问权限。不要把凭证写进业务仓库或问题报告。
