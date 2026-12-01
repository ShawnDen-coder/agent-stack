---
name: release-engineering
description: 为 Python、TypeScript 和 Rust 项目评估版本影响、规划发布、演练真实包的消费入口，处理 registry 与 GitHub Release 的部分成功和重试。
---

# 发版

功能讨论涉及公共接口时，记下受影响的消费者、兼容性和迁移方式。用户要求版本建议时给出候选与依据；要求本地演练时构建并验证产物；要求发布时确认目标成员、版本、仓库、registry 和渠道。会话结束、CI 通过或用户同意 lint 均不会自行触发上线。

1. 读取受影响成员的 manifest、最近一次发布 tag、变更范围、锁、任务和 CI。确认交付物（库、CLI、服务、二进制或 Pi 资源），以及独立或统一版本策略。私有 worker 可以只部署服务或交付二进制。
2. 按[版本与 GitHub Release](references/version-release.md)评估公共接口和下游，列出上一版、候选版、tag、各语言 manifest 值、依赖顺序和发布说明。沿用项目的版本权威。
3. 从[语言发版入口](references/languages.md)选本成员的构建和消费检查。已有 justfile 时合并相关 recipe，读取命令正文。样板的 `just pack` 仅执行本地构建。先验证实际包里的导入、类型、命令或测试，再把产物摘要绑定到候选 commit。
4. 在获准的发布流水线中，按先依赖后消费者、先 registry 后 GHR 的顺序执行约定目标。逐项目标记录版本、渠道、commit、产物、摘要、run 和下载复核结果。部分成功时从已确认的步骤恢复。

早期原型沿用本地开发入口。讨论发版或只跑检查时，业务仓库的版本、tag、凭证和远端状态均保持原状。
