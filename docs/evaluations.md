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

## 四、真实模型配对评估账本（Model Eval Runs）

- **历史版本（`0.2.0`–`0.7.0`）如实说明**：发版前的模型配对盲评与混合仓库试用仅在维护者本机临时目录运行，未将脱敏统计归档入库；本表**不回填估算或模拟数据**。
- **从 `0.8.0` 起标准采集与入账命令**（每次修改 `pi/agents/coding.md` 核心表达/命名约定或发版前执行）：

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
