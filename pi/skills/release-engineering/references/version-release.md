# 版本决策与 GitHub Release

| 从最近一次发布到本次候选的变化                                | 决策依据                                                                   |
| ------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 修复既有约定中的错误                                          | 稳定 API 通常升 patch。复现旧故障并验证修复。                              |
| 新增向后兼容的能力、公开弃用旧 API                            | 通常升 minor。在旧消费者和新入口上分别验收。                               |
| 删除导出、移除 CLI 参数、改变默认行为、提高已承诺的运行时下限 | 对稳定 API 升 major，列出迁移示例。私有重构看可观察行为。                  |
| 仍在 0.x、预发布或只有内部变更                                | 按项目已有兼容和发版策略处理。没有策略时明确提出候选，解释消费者需做什么。 |

从公开承诺和已发布的接口推导版本。Conventional Commits 的 fix、feat、! 与 BREAKING CHANGE 可供 Cocogitto 生成候选和 changelog，再人工核对实际影响。本仓可在干净 release checkout 用 `just version-plan` 预览。发布说明应包括变更、弃用、迁移、兼容范围与产物。[SemVer](https://semver.org/) · [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/)

## 单包与多成员

先确定上一版的 tag、发布分支和版本权威，例如 pyproject、package.json、Cargo workspace.package 或从 tag 动态生成的 metadata。一次修改权威源并更新锁和内部版本范围。从生成物再次读取版本。统一版本的成员共同使用同一候选；独立发版的库分别计算影响，沿用已有包名 tag 前缀。遇到跨成员依赖，先验本地联调，再用已打包的依赖验下游；同 registry 上先发布依赖并等待索引能解析，再发布消费者。

例如同一 RC 在 SemVer 工具中可写为 1.4.0-rc.1，Python 的 PEP 440 metadata 为 1.4.0rc1。仅对约定映射的预发布标识做转换。npm 的预发布选择 next 等约定 dist-tag；GitHub Release 勾选 prerelease。稳定版升渠道前再次核对候选。不要用字符串排序决定最新版本，也不要把 Python 的 post/dev/local 版本直接塞进三种生态共用的 tag。[Python 版本规范](https://packaging.python.org/en/latest/specifications/version-specifiers/)

## 本包的发布顺序

本仓使用 Cocogitto、裸 SemVer tag、GitHub Packages 和 GitHub Release（GHR）。从旧 CLI 迁到 Pi package 涉及命令入口消失，发布说明需写明新版加载方式，并按 0.x 策略明确兼容性决策。在约定的合入与发布流程中准备版本和 changelog；确认 tag 指向审核过的 commit 且可从发布分支到达。tag、事件 SHA 与 manifest 通过后才构建。本地 dry-run 只产生候选和验收记录。对本包而言，受支持的发布 tag 不带 v 前缀或 build metadata。

1. 构建并冻结产物，在干净环境验证消费者，记录不可变 commit、文件名、版本和 SHA-256。将原件和校验清单交给后续 job。以实际 registry 决定授权方式；具备支持时使用受限环境和可信发布，凭证仅在发布步骤注入。
2. 发布到批准的 registry。本包跨 tag 排队。在同一发布队列中比较候选版本与当前 latest 或 next；迟到的旧版本可通过精确版本或 version-版本号 安装，两条推荐渠道继续指向原版本，对应的 GHR 也不会标为最新。其他拥有 registry 写权限的发布者应沿用同一交付入口。[GitHub Actions 发布排队](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)

   同版本已存在时，核对下载文件摘要或 registry 完整性字段。摘要一致且目标 dist-tag 已就位才记完成。若文件一致但渠道尚未就位，本包只补登记标签；写入后回读 registry 验证摘要和标签。若内容不同，保留证据并重新评估版本。HTTP 拒绝、超时和索引延迟分别记录。双 registry 分别核对，只有已完成的目标可跳过。
3. 用已有 tag 创建 GHR，指明稳定或预发布、变更说明及资产。本仓使用 gh release 的 verify-tag；上传已验 tarball 和 SHA256SUMS。下载资产并复核后再声明交付。重复执行时对照 tag、预发布标记和资产。已发布但冲突的资产需要人工裁决；草稿或缺失上传需先核对归属再补齐。[gh release create](https://cli.github.com/manual/gh_release_create)
4. 回退已经分发的坏版本时按生态撤回推荐渠道、yank 或 deprecate，并发修复版；保留原 tag 与可审计记录。手动回退 latest 或 next 后，先核对期望版本再重跑旧发布任务：重跑会重新交付原候选，可能把渠道再次指向已回退的版本。GitHub 已有 release 不能证明每个 registry 都已发布。发布报告按目标写实测结果。
