# Pi 生命周期与工程工具

当前包提供两个原生扩展：[coding-agent.ts](../pi/extensions/coding-agent.ts) 在 `before_agent_start` 追加共享开发约定；[ui-prototype.ts](../pi/extensions/ui-prototype.ts) 在 `session_start` / `session_shutdown` 管理本地原型预览服务，并提供 `/proto` 命令与 `ui_prototype_preview` 工具以常驻展示真实 URL 与 `react-grab` 提示。编码期间的提醒、选型与验收由 coding Agent 按任务选择；第三张图描述拟议的收尾扩展。事件顺序依据 [Pi 1.7.0 官方扩展文档](https://github.com/earendil-works/pi/blob/v1.7.0/packages/coding-agent/docs/extensions.md#understand-the-lifecycle)。

维护端的 `just pi-check` 对 1.10.0 另跑一个离线回合，以本地确定性 provider 记录真实事件顺序，确认 provider 同时收到项目约定和一次共享 Agent 指引。验收还通过测试扩展主动中止回合，核对它跳过 agent_before_settle；已启动 lint 进程的取消与诊断续跑属于下方提案。

## 一次请求经过哪些事件

图中是普通编码请求的主路径。输入 `/start` 可看到规划、实施、验收和复盘四个动作。Pi 展开同一个 prompt 模板，Agent 再按请求选择相应的工作阶段。自然语言请求也能沿用当前上下文，原有的 `/retro` 仍可单独调用。[命令速查](resources.md#快捷入口)

扩展自己注册的斜杠命令有独立分支。图中虚线标出提案中的续跑。会话重载或切换成功后，新的运行环境再次进入 `session_start`。

```mermaid
flowchart TD
    boot["session_start → resources_discover"] --> idle["等待用户输入"]
    idle --> inputNode["input：扩展可处理、转换输入"]
    inputNode -->|自然语言| inject["before_agent_start：coding-agent.ts 追加 coding.md"]
    inputNode -->|显式快捷入口| expand["Pi 展开 /start 动作、/retro 或 /skill:name"]
    expand --> inject
    inject --> run["agent_start"]
    run --> turn["turn_start：模型选择下一步"]
    turn --> skills["按需读取 shape、ui-prototype、implement、quality-tooling、verify 或 release-engineering"]
    skills -->|需要操作| tool["tool_call → 执行 read、edit、write 或 bash → tool_result"]
    skills -->|直接回复| turnEnd["turn_end"]
    tool --> turnEnd
    turnEnd -->|还需模型处理| turn
    turnEnd -->|本次运行结束| runEnd["agent_end"]
    runEnd -->|有重试或排队消息| run
    runEnd -->|正常收尾| before["agent_before_settle"]
    runEnd -->|用户中止| settled["agent_settled"]
    before -->|无续跑请求| settled
    before -.->|拟议 lint hook 请求一次修复| run
    settled --> idle
    idle -->|退出或切换会话| shutdown["session_shutdown"]
```

## Agent 在编码回合中如何选择工具

这段逻辑发生在模型回合内。图中“请用户选择”的后续分支按用户实际回复进入。若通过对话提问，回复会成为新的输入；未选择接入时继续原任务。每个成员独立选型，现有检查有缺口时可以只补一项。`shape` 可用于梳理验收条件，`dependency-layers` 由 `quality-tooling` 按需读取。图中的语言工具是按需候选；点击或加载 skill 本身不会安装它们。

```mermaid
flowchart TD
    inspect["quality-tooling：读受影响成员的 manifest、锁、任务和 CI"] --> intent{"用户要知道怎么跑，还是要执行或接入？"}
    intent -->|只看配置| explain["报告成员目录、命令及来源或缺口，结束本次检查"]
    intent -->|执行或接入| decision{"现有入口覆盖本次要求吗？"}
    decision -->|覆盖| existing["复用成员原有命令与工具版本"]
    decision -->|有缺口| scope{"已有采用决定或用户明确要求？"}
    scope -->|没有| signal{"发生了值得提醒的具体变化？"}
    signal -->|原型、小改动或已暂缓| resume["继续业务任务"]
    signal -->|新成员、第二个入口或反向依赖| ask{"说明影响，请用户选择范围"}
    ask -->|暂缓| resume
    ask -->|只查一次| audit["使用已准备好的环境审查并报告"]
    ask -->|持续接入| choose["按成员语言与交付物选工具"]
    scope -->|已要求接入| choose
    scope -->|只要求审查| audit
    choose --> py["Python：uv 或现有环境；Ruff、pytest；分层用 Import Linter"]
    choose --> ts["TypeScript：现有包管理器；Biome 或 ESLint；分层用 dependency-cruiser"]
    choose --> rs["Rust：Cargo、rustfmt、Clippy、cargo test；分层用 ArchUnitRust"]
    py --> apply["implement：合并缺少的原生配置"]
    ts --> apply
    rs --> apply
    choose -->|需要生成新包| scaffold["沿用项目已有入口，缺少约定时读取包内成员样板"]
    scaffold --> apply
    apply -->|分层约束| fixture["dependency-layers 夹具验证 L4 → L3 合法、L4 → L2 默认违规"]
    fixture --> verify["verify：用业务项目真实入口复验；按约定接入本地任务或 CI"]
    apply -->|其他实践| verify
    existing --> verify
```

## 拟议的收尾 lint 如何触发

目前项目仍通过 `verify` 主动调用检查。下图是 Pi 1.7.0 的实现位置设计：只有项目显式采用时才记录基线、判断路径并执行；修复预算按用户任务共享。用户在运行中提前中止时，Pi 直接从 `agent_end` 进入 `agent_settled`。

```mermaid
flowchart TD
    base["请求开始：已启用成员记录改动基线"] --> gate{"agent_before_settle：启用、命中且本次未跳过？"}
    gate -->|否| finish["agent_settled"]
    gate -->|是| check["复用同状态检查结果，或运行该成员的只读命令"]
    check -->|通过| finish
    check -->|环境错误、历史违规或归属不明| report["报告原因和剩余诊断"]
    check -->|本次引入且可修| budget{"本任务还有一次修复机会？"}
    budget -->|无| report
    budget -->|有| next["附上诊断并请求继续：agent_start"]
    next --> fix["implement 修复，正常收尾时复检"]
    fix --> gate
    report --> finish
    check -->|用户取消| cancel["停止检查，取消续跑"]
    cancel --> finish
```

[已注册的扩展](../pi/extensions/coding-agent.ts) · [项目选型规则](../pi/skills/quality-tooling/SKILL.md) · [三语言分层夹具](../pi/skills/dependency-layers/fixtures/README.md) · [收尾 hook 设计与验收场景](quality-hooks.md)

## 从编码回合到发版

下图以一个需要先规划的需求为例。已有改动可以直接用 `/start verify` 验收。只有业务项目已有发布配置并批准向目标交付时，才进入 tag 驱动的 CI。本仓采用 GitHub Packages 和 GitHub Release。[随包的会话阶段说明](../pi/skills/quality-tooling/references/lifecycle.md)

规划时先写下可观察的结果。实施前，取消与回调的先后顺序可以用 TLA+ 建模，让 TLC 查找反例。实现有明确数学性质的规则时，可以用 Lean 检查证明。功能可运行后，Web 或移动流程可用项目已有的端到端测试验收，例如用 e2e.com 验证保存设置并刷新后仍保留选择。[工具选择与验收示例](../pi/skills/verify/references/verification-paths.md)

```mermaid
flowchart TD
    turn["/start plan 确定交付物与验收条件"] --> change["/start implement 按确认的方案修改并检查"]
    change --> verify["/start verify 从项目入口验收指定行为"]
    verify --> request{"本次交付要求"}
    request -->|功能验收| handoff["交付检查结果与未验证项"]
    request -->|版本建议| semver["release-engineering：审查兼容性、版本与迁移"]
    request -->|本地发版演练| semver
    semver -->|仅建议| handoff
    semver -->|演练| pack["just pack：Python sdist 与 wheel、npm tgz 或 Cargo crate"]
    pack --> consumer["从独立消费者验版本、导入、类型或 CLI"]
    handoff -->|需要复盘| retro["/start retro 回顾决策与遗漏"]
    consumer --> handoff
    consumer -->|获准交付| tag["审核过的 commit 与 tag 触发 CI"]
    tag --> registry["核对 manifest 与摘要，按依赖顺序发布到选定 registry"]
    registry --> ghr["GHR：核对 tag、渠道，下载并比对资产"]
    registry -->|部分成功| retry["复核每个目标的版本与摘要，重试缺少的步骤"]
    retry --> registry
```
