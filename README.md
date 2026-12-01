# Agent Stack

在已有 Python、TypeScript 或 Rust 项目里用 Pi 做增量开发。比如先写一个 worker，等它开始承载业务，再单独加 lint；需要拆出第二个包时再迁 workspace。项目继续持有自己的工具、锁文件和 CI。包内附有三种语言的样板。许可为 `UNLICENSED`。

## 快速开始

本地工作副本需要 Node.js 24+、pnpm 12.15.0 和 Pi。在 **Agent Stack 仓库根目录**安装插件依赖并登记工作副本：

```sh
pnpm install --prod --frozen-lockfile --ignore-scripts
pi install .
```

以后在**要开发的业务项目目录**打开终端，直接启动：

```sh
pi
```

发布包内置 Figma、桌面操作、子 Agent、上下文压缩、网页访问、结构化提问和文件搜索插件。桌面操作需要 macOS。各插件入口和旧安装的迁移见[随包插件](docs/quickstart.md#随包插件)。

进入 Pi 后可以先试一条只读请求：

```text
看看这个项目已经用什么做 lint，告诉我从哪个目录运行哪条命令。这次只读配置。
```

预期得到成员名称、命令及其来源；如果没有入口，Pi 应指出缺口。需要登录模型时在 Pi 内输入 `/login`。安装 Pi、仅在一个项目使用或单次试用，见[使用指南](docs/quickstart.md)

## 开发中怎样使用

提出新需求时，Agent 会先用自己的话复述目标、预期结果和你给出的限制，等你确认后再拆解或动手。例如：

> **你**：让运营能批量导入客户，这轮只做需求拆解。
>
> **Agent**：你希望运营一次导入多位客户。这一轮要交付的是需求拆解，代码留到以后。这样理解对吗？
>
> **你**：只导入企业客户。
>
> **Agent**：明白，使用者是运营，导入对象限于企业客户，这轮只做需求拆解。对吗？
>
> **你**：对，继续拆。

像和同事结对一样接着说。例如，先问「只看 Python worker，怎么跑 lint？先别改配置」，看过命令后再说「那就跑一次」。两轮都针对同一个 worker，第二轮才执行命令。

想显式使用 Agent Stack 时可以输入 `/stack 加一个 Rust 成员`，也可以在已有任务中输入 `/stack` 继续。要复盘一次开发决策，可以直接说「复盘一下刚才的改动」，或输入 `/retro`。

| 对 Pi 说                                                | 验收时看什么                                                                                   |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| “先做原型，暂时跳过 lint。”                             | 继续当前功能，工作树没有新增 lint 配置。                                                       |
| “只给 Python worker 加 Ruff，用 just lint，先别接 CI。” | 在 worker 运行原生检查。未使用导入触发 F401，恢复后通过；Web 保留原入口。                      |
| “把这个 TS 单包迁到 pnpm workspace，再加一个成员。”     | 从原目录还能启动旧包，能枚举新成员，并从消费方解析到本地依赖。                                 |
| “Rust 用例不应依赖 CLI，只加这一条边界。”               | 按 crate 或模块选择检查器，合法调用通过，指定的反向依赖失败。                                  |
| “这个 SDK 要发候选版，先建议版本并本地演练。”           | 交付版本理由、迁移说明和独立消费者验证结果。正式上传 registry 与 GitHub Release 需要单独授权。 |

## 一次请求经过哪里

下图沿 Pi 1.7.0 的生命周期标出工具选择时机。包注册的事件处理器在 `before_agent_start` 追加开发约定。lint、测试和打包由 Agent 在仍能调用工具的编码回合中按需执行。

```mermaid
flowchart TD
    open["session_start → resources_discover"] --> input["input：收到用户请求"]
    input -->|自然语言| hook["before_agent_start：追加开发约定"]
    input -->|/stack 或 /retro| expand["Pi 展开 prompt 模板"]
    expand --> hook
    hook --> run["agent_start"]
    run --> turn["turn_start：确定任务和成员"]
    turn -->|新需求或范围有修正| confirm["复述整体需求，请用户确认"]
    confirm --> done
    turn -->|只问怎么跑| explain["读取配置，报告目录和命令"]
    explain --> done
    turn -->|已确认范围内的执行或接入| tools["调用成员命令，取得结果"]
    turn -->|出现尚未采用的约束| ask["说明具体影响，让用户选择查一次、接入或暂缓"]
    turn -->|原型或讨论| answer["按约定范围答复"]
    tools --> done["turn_end"]
    ask --> done
    answer --> done
    done -->|继续处理工具结果| turn
    done -->|本次运行结束| ended["agent_end"]
    ended -->|排队消息或重试| run
    ended -->|正常收尾| settle["agent_before_settle → agent_settled"]
    ended -->|中止| stopped["agent_settled"]
    settle -->|用户回复选择或提出新任务| input
```

收尾自动 lint 仍是设计提案。要复盘刚才的开发决策，可在会话中输入 `/retro`。[完整生命周期与收尾提案](docs/pi-workflow.md)

[三语言样板](pi/skills/quality-tooling/templates/README.md) · [L0–L4 架构夹具](pi/skills/dependency-layers/fixtures/README.md) · [各语言发版流程](pi/skills/release-engineering/references/languages.md)
