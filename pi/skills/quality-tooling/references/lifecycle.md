# Pi 会话里何时使用工程能力

| Pi 1.7.0 的位置                               | 触发条件                           | 部件与产出                                                                                                                                     |
| --------------------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| session_start、resources_discover             | 打开或切换项目                     | Pi 发现 manifest 声明的扩展、skills 和 /retro。业务项目无需预先生成配置。                                                                      |
| input、before_agent_start                     | 用户提出请求或显式调用 skill       | coding-agent 扩展追加共享指引，保留原项目约定。设计、原型或暂缓请求直接进入当前任务。                                                          |
| agent_start → turn_start                      | 用户要功能设计、迁移、补工具或发版 | shape 确定消费者与验收条件。quality-tooling 找受影响成员和现有命令。release-engineering 在涉及公共契约时记录版本影响，在请求发版时才准备候选。 |
| tool_call → tool_result → turn_end，可重复    | 用户选择接入能力或项目已有相应契约 | implement 合并原生配置。已有 justfile 时复用其 recipe。分层只审查一次或持续采用一条规则时，按所选范围调用 dependency-layers。                  |
| 最后一个编码回合，仍能调用工具                | 功能或成员调整完成                 | verify 用原消费者与项目入口复验，已采用的新护栏要跑合法和违规样例。发版演练从精确产物做同样的消费者检查。                                      |
| agent_end、agent_before_settle、agent_settled | Pi 处理重试、排队消息及正常收尾    | 当前包在模型回合内执行上述检查。拟议自动 lint 使用 agent_before_settle，成员启用且本次命中时才检查；中止跳过它。agent_settled 只标记结束。     |
| 用户显式复盘、批准发布                        | 从新的请求或现有发布流程进入       | /retro 记录可复用的约定。发布按已验证 tag 和授权 CI 执行，远端 registry 与 GitHub Release 的状态逐项复核。                                     |

例如，用户说“先讨论订单服务”时只需要 shape；“只给 worker 加 lint”只在该成员引入规则并跑反例；“发布 SDK 候选版”会进入[发版工作流](../../release-engineering/SKILL.md)。会话生命周期和 tag 驱动的交付流水线各有自己的触发条件。[Pi 1.7.0 扩展生命周期](https://github.com/earendil-works/pi/blob/v1.7.0/packages/coding-agent/docs/extensions.md#understand-the-lifecycle)
