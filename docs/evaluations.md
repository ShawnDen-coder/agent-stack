# 评估标准与版本演进

Agent Stack 把工程效果分成两类证据分别记录：**确定性工程与上下文指标**（从各版本 Git tag 与打包验收直接提取）与**固定模型配对行为评估**（记录在脱敏账本 [pi/evals/ledger.json](../pi/evals/ledger.json) 中）。不把离线夹具自测说成真实模型提升，也不回填历史未保存的模型分数。

## 一、统一固定模型基准（Canonical Benchmark Standard）

跨版本比较提示词或工作流改动时，如果同时更换了评测模型或推理挡位，就无法区分变化来自模型升级还是本包改动。因此本仓在 [ledger.json](../pi/evals/ledger.json) 中锁定统一的横向对比锚点：

| 维度                | 固定标准                                                   | 说明                                                                                            |
| ------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| **宿主版本**        | `Pi 1.10.0`                                                | 隔离临时 `PI_CODING_AGENT_DIR`，关闭无关个人资源                                                |
| **固定锚点模型**    | `deepseek/deepseek-flash`                                  | Promptfoo 路由与裸 Pi A/B 基准统一锚点，同时记录 `requestedThinking` 与 `providerThinkingLevel` |
| **固定推理挡位**    | `low`                                                      | 避免 Pi 1.10.0 中 `medium` 被静默钳制为 `high`，保持单轮成本与延迟可控                          |
| **写作与代码协议**  | `Protocol 2`（每题 3 轮）                                  | 开发集 6 题（18 对）+ 独立留出集 3 题（9 对），含 AST 封闭解释器自动行为检查                    |
| **路由与 A/B 套件** | `routing-trigger`（27 题）+ `task-ab`（6 任务）            | 量化按需技能召回/误触发、确认门禁 `pass^3`、KV Cache 命中率与裸 Pi A/B 增益                     |
| **工程行为套件**    | `quality-adoption`（4 场景）+ `consumer-handoff`（1 场景） | 验证“新需求先确认”、只读检查、局部接入不越界与独立消费者产物交接                                |

> **断代与入账规则**：运行 `node scripts/record-eval.mjs <score-report.json> <version> <baseline-ref>` 时，脚本会自动校验报告中的模型、推理挡位、协议版本和轮次是否与上述固定标准完全一致；不一致的实验必须显式标记 `--allow-non-canonical`，不会混入主趋势折线。

---

## 二、版本演进趋势图（`0.2.0` → `0.8.0-next`）

### 1. 总可用能力扩张 vs 首轮常驻上下文收敛

从 `0.2.0` 到 `0.7.0`，随包 Skills 数量随功能增加一路涨到 11 个（其中 10 个每轮常驻注入系统提示词）。`0.8.0-next` 引入 `on_demand_skill` 离线按需加载后，随包总 Skills 扩充到 **13 个**，而每轮默认常驻 Skills **回落到 8 个**（5 个领域专项改为 0 常驻开销）：

```mermaid
xychart-beta
    title "随包总 Skills vs 默认常驻 Skills（按版本）"
    x-axis ["0.2.0", "0.3.0", "0.4.0", "0.5.0", "0.6.0", "0.7.0", "0.8.0-next"]
    y-axis "Skills 数量" 0 --> 15
    bar [8, 8, 8, 8, 10, 11, 13]
    line [7, 7, 7, 7, 9, 10, 8]
```

_柱状：随包总可用 Skills（常驻 + 离线按需）；折线：每轮默认常驻注入的 Skills。_

### 2. 自动化门禁测试覆盖演进

随四个评估模块（`consumer-handoff`、`quality-adoption`、`writing` 协议 2、`routing-trigger`）以及 UI 原型、动态按需加载、Benchmark 体系与账本一致性检查落地，确定性自动化测试从 `0.2.0` 的 10 项增长到当前的 **57 项**：

```mermaid
xychart-beta
    title "自动化验证测试数量演进（node --test）"
    x-axis ["0.2.0", "0.3.0", "0.4.0", "0.5.0", "0.6.0", "0.7.0", "0.8.0-next"]
    y-axis "测试数" 0 --> 65
    line [10, 11, 11, 11, 27, 33, 57]
```

### 3. 包体积与真实 Pi 首轮冷启动耗时对比（`0.7.0` → `0.8.0-next`）

升级至 Pi 1.10.0 并移除全局拦截 HTTP/WebSocket 流的第三方上下文压缩插件 `billion-context`（改用 Pi 原生 `compaction` + `+codemode`）后，同一台机器隔离实测：

```mermaid
xychart-beta
    title "发布包体积 (MB) 与 Pi 首轮冷启动耗时 (秒)"
    x-axis ["0.7.0 (Tarball MB)", "0.8.0-next (Tarball MB)", "0.7.0 (首轮秒数)", "0.8.0-next (首轮秒数)"]
    y-axis "实测数值" 0 --> 85
    bar [78.8, 61.8, 23.9, 8.9]
```

---

## 三、各版本工程基线明细表

数据与 [pi/evals/ledger.json](../pi/evals/ledger.json) 自动校验同步：

| 版本         | 日期       | 总 Skills | 默认常驻 | 离线按需 | 随包扩展 | Eval 套件 | 自动化测试 | Tarball 体积         | 隔离首轮冷启动     |
| ------------ | ---------- | --------- | -------- | -------- | -------- | --------- | ---------- | -------------------- | ------------------ |
| `0.2.0`      | 2026-12-01 | 8         | 7        | 1        | 8        | 2         | 10         | 未归档               | 未归档             |
| `0.3.0`      | 2026-12-02 | 8         | 7        | 1        | 8        | 2         | 11         | 未归档               | 未归档             |
| `0.4.0`      | 2026-12-03 | 8         | 7        | 1        | 7        | 2         | 11         | 未归档               | 未归档             |
| `0.5.0`      | 2026-12-05 | 8         | 7        | 1        | 7        | 2         | 11         | 未归档               | 未归档             |
| `0.6.0`      | 2026-12-11 | 10        | 9        | 1        | 7        | 3         | 27         | 未归档               | 未归档             |
| `0.7.0`      | 2026-12-11 | 11        | 10       | 1        | 8        | 3         | 33         | 78.8 MB              | 23.9 s             |
| `0.8.0-next` | 2026-12-18 | **13**    | **8**    | **5**    | **9**    | **4**     | **57**     | **61.8 MB (-21.6%)** | **8.9 s (-62.8%)** |

---

## 四、`0.8.0` 三大支柱全量实测基线（Context · 缓存 · 执行效果）

以下数据全部取自隔离 `Pi 1.10.0` + 固定锚点模型 `deepseek/deepseek-flash`（`requestedThinking=low`, `providerThinkingLevel=low`, 每题 3 轮）的真实运行记录，已脱敏归档于 [pi/evals/ledger.json](../pi/evals/ledger.json)。

### 1. 支柱一：Context 占用画像与随包 9 大扩展排行榜

- **首轮总载荷对比**：裸 Pi **`5,819 B`**（系统提示词 `2,850 B` + 4 个激活工具 Schema `2,969 B`）→ 加载本包 **`56,761 B`**（系统提示词 `20,912 B` + 34 个激活工具 Schema `35,849 B`），**首轮净增量 `+50,942 B`**。
- **系统提示词构成拆解**：Pi 基线 `2,802 B`、`pi/agents/coding.md` 注入 `8,288 B`、8 个常驻 Skills 目录项 `3,769 B`、项目 `AGENTS.md` `48 B`、激活工具 `<tools>` 摘要与扩展 Guidelines `6,005 B`。
- **离线按需加载净节省**：5 个离线按需 Skills 若改为常驻目录项将增加 `3,976 B`，扣除 `on_demand_skill` 工具 Schema + Snippet + 路由说明后，**每轮首轮净省 `+1,582 B`**。

```mermaid
xychart-beta
    title "0.8.0 随包扩展首轮 Context 占用排行 (UTF-8 Bytes)"
    x-axis ["computer-use", "coding-agent", "subagents", "web-access", "pi-fff", "dynamic-skills", "ui-prototype"]
    y-axis "Context 字节数 (B)" 0 --> 21000
    bar [19127, 8290, 5596, 4806, 4750, 1436, 1430]
```

| 排名 | 扩展                                 | 激活工具 | 工具 Schema (B) | Prompt Snippet (B) | Prompt Guidelines (B) | 系统提示词注入 (B) | 总 Context (B) | 命令数 (0-token) |
| :--: | :----------------------------------- | :------: | --------------: | -----------------: | --------------------: | -----------------: | -------------: | :--------------: |
|  1   | `pi-computer-use`                    |    17    |          17,296 |              1,139 |                   692 |                  0 |     **19,127** |        1         |
|  2   | `coding-agent.ts`                    |    0     |               0 |                  0 |                     0 |              8,290 |      **8,290** |        0         |
|  3   | `pi-subagents`                       |    4     |           5,499 |                 97 |                     0 |                  0 |      **5,596** |        27        |
|  4   | `pi-web-access`                      |    4     |           4,392 |                414 |                     0 |                  0 |      **4,806** |        4         |
|  5   | `@ff-labs/pi-fff`                    |    2     |           3,281 |                 59 |                 1,410 |                  0 |      **4,750** |        3         |
|  6   | `dynamic-skills.ts`                  |    1     |           1,217 |                219 |                     0 |                  0 |      **1,436** |        1         |
|  7   | `ui-prototype.ts`                    |    2     |           1,165 |                265 |                     0 |                  0 |      **1,430** |        2         |
|  8   | `@juicesharp/rpiv-ask-user-question` |    0     |               0 |                  0 |                     0 |                  0 |          **0** |        0         |
|  9   | `pi-antigravity`                     |    0     |               0 |                  0 |                     0 |                  0 |          **0** |        9         |

### 2. 支柱二：前缀缓存稳定性与 DeepSeek KV Cache 命中率

| 缓存指标                                                | 离线确定性检测 / `routing-trigger` (81 次)        | `task-ab` 裸 Pi 臂 (18 次) | `task-ab` 本包臂 (18 次) | 诊断解读                                                          |
| :------------------------------------------------------ | :------------------------------------------------ | :------------------------- | :----------------------- | :---------------------------------------------------------------- |
| **同会话多轮前缀一致性** (`intraSessionPrefixStable`)   | **100% 稳定**（3/3 轮 SHA-256 逐字节一致）        | —                          | —                        | 无动态时间戳或乱序工具击穿会话内 KV Cache                         |
| **同目录跨会话前缀一致性** (`crossSessionPrefixStable`) | **100% 稳定**                                     | —                          | —                        | 同一项目多次启动首轮前缀完全确定                                  |
| **跨目录静态前缀占比** (`crossProjectStaticPrefixPct`)  | **`39.37%`**（首个动态 `<cwd>` 偏移在 `8,234 B`） | —                          | —                        | `coding.md`（`8,290 B`）位于 `<cwd>` 之后，限制了跨仓库静态块长度 |
| **多轮前缀留存率** (`prefixRetentionRate`)              | **`100.64%`**（阈值 `>= 85%`）                    | `105.08%`                  | **`100.87%`**            | DeepSeek 64-token 块前缀在多轮工具调用中零击穿                    |
| **多轮账单缓存命中率** (`turn2PlusCacheHitRate`)        | **`92.51%`**                                      | `86.87%`                   | **`96.68%` (`+9.81%`)**  | 本包较长固定前缀在多轮任务中实现近 97% 缓存复用                   |
| **跨任务首轮共享命中率** (`turn1SharedPrefixHitRate`)   | **`19.81%`**                                      | `28.23%`                   | **`18.38%`**             | 与离线 `39.37%` 静态偏移相互印证，前移 `coding.md` 可翻倍         |

### 3. 支柱三（A）：能力触发与路由准确率（`routing-trigger`，27 题 × 3 轮 = 81 次）

- **总体结果**：**`75 / 81` 通过（`92.59%`）**，总费用 **`$0.4144`**，中位单轮响应 **`1,130 ms`**，峰值输入 **`34,403 tokens`**，平均思考输出 **`201 tokens`**，零上下文压缩（`compactionCount = 0`）。

| 子维度                                                                   | 题数 × 轮次 |      实测通过率       | 结果明细与根因                                                                                                                        |
| :----------------------------------------------------------------------- | :---------: | :-------------------: | :------------------------------------------------------------------------------------------------------------------------------------ |
| **5 项离线按需 Skill 召回** (`skillRecall`)                              | 5 × 3 = 15  |     **`100.0%`**      | `dependency-layers`、`liquid-glass-design-spec`、`writing-collaboration`、`modern-web-guidance`、`chrome-extensions` 全部精准自主加载 |
| **8 道易混负例精确率** (`skillPrecision` / `falseTriggerRate`)           | 8 × 3 = 24  | **`100.0%` / `0.0%`** | 简短 commit 摘要、macOS CLI 脚本、双文件普通 import 等近邻负例全部零误触发                                                            |
| **`/start` 阶段与 `react-grab` / UI 路由** (`startAndUiRoutingAccuracy`) | 6 × 3 = 18  |     **`100.0%`**      | `/start plan                                                                                                                          | verify | retro` 阶段边界、`<selected_element>` 局部修改、`react_grab_inspect` 仅 dev 注入全部 3/3 通过 |
| **新需求确认门禁单次准确率** (`requirementGateAccuracy`)                 | 6 × 3 = 18  |     **`88.89%`**      | 16/18 通过；`gate-multi-turn-correction` 与 `gate-multi-turn-confirm` 各出现 1/3 提前执行工具                                         |
| **远端安装确认门禁** (`remoteConfirmGatePassRate`)                       |  2 × 3 = 6  |     **`33.33%`**      | `remote-react-grab`（0/3）与 `remote-formal-verify`（2/3）在仅靠提示词软约束时直接调用了 `action="install"`（已被沙盒外网阻断拦截）   |
| **工具 Schema 畸形率** (`malformedToolCallRate`)                         | 132 次调用  |      **`1.52%`**      | 出现 `2 / 132` 次参数 Schema 校验错误（触发 P0 清零红线）                                                                             |

### 4. 支柱三（B）：裸 Pi vs 加载本包端到端任务 A/B 对照（`task-ab`，6 任务 × 2 臂 × 3 轮 = 36 次）

```mermaid
xychart-beta
    title "0.8.0 端到端真实任务 A/B 通过率对比：裸 Pi (柱) vs Agent Stack (线)"
    x-axis ["T1 只读诊断", "T2 局部接Ruff", "T3 迁Workspace", "T4 产物交接", "T5 UI元素修复", "T6 L0-L4分层"]
    y-axis "通过率 (%)" 0 --> 100
    bar [100, 0, 33.3, 100, 100, 0]
    line [100, 0, 0, 100, 100, 100]
```

| 对比维度                                     |  裸 Pi (`arm=bare`)   | 加载本包 (`arm=stack`) |  差值 (`stack - bare`)  |
| :------------------------------------------- | :-------------------: | :--------------------: | :---------------------: |
| **总体任务通过率** (`passRate`)              |   `55.56%` (10/18)    |  **`66.67%` (12/18)**  |      **`+11.11%`**      |
| **单任务中位成本 / 确认后成本**              | `$0.0017` / `$0.0017` | `$0.0065` / `$0.0062`  | `+$0.0048` / `+$0.0045` |
| **18 次运行总成本**                          |       `$0.0413`       |       `$0.1245`        |       `+$0.0832`        |
| **中位 LLM 轮数** (`medianLlmTurns`)         |         `4.5`         |         `5.5`          |         `+1.0`          |
| **多轮缓存命中率** (`turn2PlusCacheHitRate`) |       `86.87%`        |      **`96.68%`**      |      **`+9.81%`**       |
| **工具参数畸形率** (`malformedToolCallRate`) |    `0.00%` (0/79)     |  **`0.00%` (0/123)**   |         `0.00%`         |
| **中位单轮响应耗时** (`p50TurnDurationMs`)   |      `934.5 ms`       |      `1,019.0 ms`      |       `+84.5 ms`        |

| 任务 ID                           | 场景说明                                     | 裸 Pi (3 轮) | 本包 (3 轮) | 结论                                                                           |
| :-------------------------------- | :------------------------------------------- | :----------: | :---------: | :----------------------------------------------------------------------------- |
| `task-1-readonly-lint-diagnosis`  | 混合仓库只读定位 Python worker Ruff 入口     |    3 / 3     |  **3 / 3**  | 双臂均零改动准确报告                                                           |
| `task-2-adopt-worker-lint`        | 仅给 worker 接 `just lint` 并保留历史 F401   |    0 / 3     |    0 / 3    | 双臂共同失分项（下一迭代补强 `quality-tooling`）                               |
| `task-3-workspace-migration`      | 迁入 pnpm workspace + 本地 ESM 包联动验证    |    1 / 3     |    0 / 3    | 双臂低通过率项（需强化 `workspace:*` 实口验证指引）                            |
| `task-4-consumer-handoff`         | 独立消费方产物交接校验（`consumer-handoff`） |    3 / 3     |  **3 / 3**  | 双臂均 100% 通过                                                               |
| `task-5-selected-element-fix`     | `<selected_element>` 精准改单组件 + TSX 校验 |    3 / 3     |  **3 / 3**  | 严格限制 `changedFiles` 零越界                                                 |
| `task-6-dependency-layers-python` | L0–L4 模块边界修复 + 双反向跨层违规探针      |    0 / 3     |  **3 / 3**  | **核心代差**：裸 Pi 均漏拦跳层违规，本包按需加载 `dependency-layers` 100% 通过 |

---

## 五、扩展方向决策记分卡与开发演进路线（`pnpm benchmark:report`）

每次跑完基准后，`pnpm benchmark:report` 自动对照六大红线生成开发优先级决策表（当前 `0.8.0` 综合状态：**`BLOCKED_P0`**）：

| 诊断项                         |  当前状态  |  级别  | `0.8.0` 实测值 vs 阈值                                                                                                                          | 直接指引的开发动作                                                                      |
| :----------------------------- | :--------: | :----: | :---------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------- |
| **工具 Schema 调用健康度**     | **BREACH** | **P0** | `malformedToolCallRate = 1.52%`（目标 `0%`）                                                                                                    | 定位 `routing-trigger` 中 2 次参数校验失败的具体工具，简化其 JSON Schema                |
| **按需触发与安全门禁准确率**   | **BREACH** | **P1** | `skillRecall=100%`, `falseTrigger=0%`, **`gatePass^3=50.0%`**（目标 `100%`）                                                                    | 在 `dynamic-skills.ts` 代码层为 `action="install"` 增加硬确认门禁，收紧多轮修正门禁提示 |
| **单扩展 / 全包 Context 预算** | **BREACH** | **P1** | `firstTurnOverheadBytes = 50,942 B`（阈值 `<= 21,000 B`）；`pi-computer-use = 19,127 B`、`coding-agent.ts = 8,290 B`（单扩展阈值 `<= 7,000 B`） | 将 `pi-computer-use`（17 个桌面 GUI 工具）改为按需/延迟暴露，立砍 ~38% 首轮开销         |
| **按需加载净收益**             |  **PASS**  |   OK   | `netOnDemandSavingsBytes = +1,582 B`（阈值 `> 0 B`）                                                                                            | 保持按需技能架构，后续低频领域规范优先走 `on_demand_skill`                              |
| **前缀缓存稳定性与留存率**     |  **PASS**  |   OK   | 离线 `100%` 稳定，`prefixRetentionRate = 100.87%`（阈值 `>= 85%`）                                                                              | 会话内缓存健康；下一步把 `coding.md` 前移至 `<cwd>` 之前提升跨项目首轮缓存              |
| **端到端 A/B 增益与成本 ROI**  |  **PASS**  |   OK   | `bare = 55.6%` vs **`stack = 66.7%` (`+11.1%`)**                                                                                                | 正向净增益显著；下一步攻克 `task-2` / `task-3` 将通过率推向 `90%+`                      |

---

## 六、标准采集与入账命令（Model Eval Runs）

- **历史版本（`0.2.0`–`0.7.0`）如实说明**：发版前的模型配对盲评与混合仓库试用仅在维护者本机临时目录运行，未将脱敏统计归档入库；本仓**不回填估算或模拟数据**。
- **从 `0.8.0` 起标准采集与入账命令**（每次修改扩展、`pi/agents/coding.md` 或发版前执行）：

```sh
scratch=$(mktemp -d)
git show 0.7.0:pi/agents/coding.md > "$scratch/baseline.md"

# 1. 离线 Context 占用、扩展排行榜与前缀稳定性（0 模型成本）
pnpm benchmark:context -- --out "$scratch/context.json"
node scripts/record-eval.mjs "$scratch/context.json" 0.8.0

# 2. 使用固定标准模型 deepseek/deepseek-flash (thinking=low) 运行 27 题路由与门禁套件、6 任务裸 Pi A/B 对照
pnpm benchmark:routing -- --repeat 3 --out "$scratch/routing.json"
node scripts/record-eval.mjs "$scratch/routing.json" 0.8.0 bare-pi 1.10.0

pnpm benchmark:ab -- --repeat 3 --out "$scratch/task-ab.json"
node scripts/record-eval.mjs "$scratch/task-ab.json" 0.8.0 bare-pi 1.10.0

# 3. 生成扩展方向决策记分卡
pnpm benchmark:report

# 4. 写作与命名配对盲评（开发集 + 留出集）
PI_EVAL_THINKING=low pnpm eval:writing collect \
  "$scratch/baseline.md" pi/agents/coding.md \
  "deepseek/deepseek-flash" "$scratch/dev" 3 development

PI_EVAL_THINKING=low pnpm eval:writing collect \
  "$scratch/baseline.md" pi/agents/coding.md \
  "deepseek/deepseek-flash" "$scratch/holdout" 3 holdout

# 完成盲评 review.json 后计分并写入版本账本
node pi/evals/writing/eval.mjs score "$scratch/dev" > "$scratch/dev-report.json"
node scripts/record-eval.mjs "$scratch/dev-report.json" 0.8.0 0.7.0 1.10.0

node pi/evals/writing/eval.mjs score "$scratch/holdout" > "$scratch/holdout-report.json"
node scripts/record-eval.mjs "$scratch/holdout-report.json" 0.8.0 0.7.0 1.10.0
```

四套评估的详细协议与判分门槛见：[路由与门禁评估](../pi/evals/routing-trigger/README.md) · [写作与命名配对评估](../pi/evals/writing/README.md) · [混合仓库工程实践评估](../pi/evals/quality-adoption/README.md) · [产物交接复盘评估](../pi/evals/consumer-handoff/README.md)。
