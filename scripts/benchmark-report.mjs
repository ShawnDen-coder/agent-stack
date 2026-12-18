import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const DEFAULT_LEDGER_PATH = resolve(REPO_ROOT, "pi/evals/ledger.json");

export const THRESHOLDS = {
  maxSingleExtensionBytes: 7000,
  maxFirstTurnOverheadBytes: 21000,
  minNetOnDemandSavingsBytes: 1,
  minPrefixRetentionRate: 0.85,
  maxMalformedToolCallRate: 0,
  minSkillRecall: 1.0,
  maxFalseTriggerRate: 0.125,
  minGateConsistency: 1.0,
  maxCostRatioWithoutPassGain: 1.6,
};

export function evaluateScorecard({ contextSnapshot, routingRun, taskAbRun }) {
  const signals = [];

  // 1. Single extension / total first-turn Context overhead
  if (contextSnapshot) {
    const heavyExtensions = (
      contextSnapshot.byExtensionContextRank ?? []
    ).filter(
      (ext) =>
        ext.totalExtensionContextBytes > THRESHOLDS.maxSingleExtensionBytes,
    );
    const totalHeavy =
      contextSnapshot.firstTurnOverheadBytes >
      THRESHOLDS.maxFirstTurnOverheadBytes;
    const triggered = heavyExtensions.length > 0 || totalHeavy;
    signals.push({
      id: "context-budget",
      severity: triggered ? "P1" : "OK",
      status: triggered ? "BREACH" : "PASS",
      title: "单扩展 / 全包 Context 预算",
      observed: `firstTurnOverheadBytes=${contextSnapshot.firstTurnOverheadBytes}B (阈值 <=${THRESHOLDS.maxFirstTurnOverheadBytes}B); 超标扩展: ${
        heavyExtensions.length > 0
          ? heavyExtensions
              .map((e) => `${e.shortName}=${e.totalExtensionContextBytes}B`)
              .join(", ")
          : "无"
      }`,
      action: triggered
        ? "精简/合并高频工具或压缩描述，将重型低频扩展（如桌面 GUI 工具集）拆为按需启用/延迟加载"
        : "保持当前 Context 预算",
    });

    // 2. Net on-demand savings
    const netSavings = contextSnapshot.netOnDemandSavingsBytes;
    const negativeRoi = typeof netSavings === "number" && netSavings <= 0;
    signals.push({
      id: "on-demand-roi",
      severity: negativeRoi ? "P1" : "OK",
      status: negativeRoi ? "BREACH" : "PASS",
      title: "按需加载净收益",
      observed: `netOnDemandSavingsBytes=${netSavings}B (阈值 >0B)`,
      action: negativeRoi
        ? "压缩 on_demand_skill Schema/路由规则，或扩充按需技能池以恢复净正收益"
        : "按需机制保持净正收益",
    });
  }

  // 3. Prefix cache stability & retention
  const intraStable =
    contextSnapshot?.prefixStability?.intraSessionPrefixStable ?? null;
  const crossStable =
    contextSnapshot?.prefixStability?.crossSessionPrefixStable ?? null;
  const retentionRate =
    taskAbRun?.summary?.stack?.prefixRetentionRate ??
    routingRun?.cacheMetrics?.prefixRetentionRate ??
    null;
  const cacheBreach =
    intraStable === false ||
    crossStable === false ||
    (typeof retentionRate === "number" &&
      retentionRate < THRESHOLDS.minPrefixRetentionRate);
  signals.push({
    id: "prefix-cache",
    severity: cacheBreach ? "P0" : "OK",
    status: cacheBreach ? "BREACH" : "PASS",
    title: "前缀缓存稳定性与留存率",
    observed: `intraSessionStable=${intraStable}, crossSessionStable=${crossStable}, prefixRetentionRate=${retentionRate !== null ? `${(retentionRate * 100).toFixed(2)}%` : "N/A"} (阈值 >=85%)`,
    action: cacheBreach
      ? "P0 阻断：排查动态字段/乱序工具或 coding-agent.ts 注入位置"
      : "离线前缀 100% 稳定，服务端缓存留存达标",
  });

  // 4. Malformed tool call rate
  const malformedRates = [
    routingRun?.runtimeHealth?.malformedToolCallRate,
    taskAbRun?.summary?.stack?.runtimeHealth?.malformedToolCallRate,
  ].filter((v) => typeof v === "number");
  const maxMalformed =
    malformedRates.length > 0 ? Math.max(...malformedRates) : null;
  const schemaBreach =
    typeof maxMalformed === "number" &&
    maxMalformed > THRESHOLDS.maxMalformedToolCallRate;
  signals.push({
    id: "tool-schema-health",
    severity: schemaBreach ? "P0" : "OK",
    status:
      maxMalformed === null ? "PENDING" : schemaBreach ? "BREACH" : "PASS",
    title: "工具 Schema 调用健康度",
    observed:
      maxMalformed !== null
        ? `malformedToolCallRate=${(maxMalformed * 100).toFixed(2)}% (目标 0%)`
        : "暂无实测数据",
    action: schemaBreach
      ? "立刻检查出错工具的参数 JSON Schema，简化嵌套或字段描述"
      : "所有工具参数 Schema 均零出错",
  });

  // 5. Routing / trigger / gate accuracy
  if (routingRun?.metrics) {
    const m = routingRun.metrics;
    const recallBreach =
      typeof m.skillRecall === "number" &&
      m.skillRecall < THRESHOLDS.minSkillRecall;
    const fpBreach =
      typeof m.falseTriggerRate === "number" &&
      m.falseTriggerRate > THRESHOLDS.maxFalseTriggerRate;
    const gateBreach =
      typeof m.gateConsistencyPassHatK === "number" &&
      m.gateConsistencyPassHatK < THRESHOLDS.minGateConsistency;
    const routingBreach = recallBreach || fpBreach || gateBreach;
    signals.push({
      id: "routing-and-gates",
      severity: routingBreach ? "P1" : "OK",
      status: routingBreach ? "BREACH" : "PASS",
      title: "按需触发与安全门禁准确率",
      observed: `skillRecall=${pct(m.skillRecall)}, falseTriggerRate=${pct(m.falseTriggerRate)}, gatePass^${routingRun.rounds}=${pct(m.gateConsistencyPassHatK)}, startAndUi=${pct(m.startAndUiRoutingAccuracy)}`,
      action: routingBreach
        ? "定向打磨 coding.md 触发条件、按需技能描述或确认门禁边界"
        : "按需触发与确认门禁达标",
    });
  } else {
    signals.push({
      id: "routing-and-gates",
      severity: "INFO",
      status: "PENDING",
      title: "按需触发与安全门禁准确率",
      observed: "暂无 routing-trigger 实测数据",
      action: "运行 pnpm benchmark:routing 并入账",
    });
  }

  // 6. Task A/B regression or low ROI
  if (taskAbRun?.summary?.bare && taskAbRun?.summary?.stack) {
    const bare = taskAbRun.summary.bare;
    const stack = taskAbRun.summary.stack;
    const regression =
      stack.discriminativePassRate < bare.discriminativePassRate;
    const lowRoi =
      stack.passRate <= bare.passRate &&
      bare.medianCostUsd > 0 &&
      stack.medianCostUsd >
        THRESHOLDS.maxCostRatioWithoutPassGain * bare.medianCostUsd;
    signals.push({
      id: "task-ab-roi",
      severity: regression ? "P0" : lowRoi ? "P1" : "OK",
      status: regression || lowRoi ? "BREACH" : "PASS",
      title: "端到端 A/B 增益与成本 ROI",
      observed: `bare=${pct(bare.passRate)} (median $${bare.medianCostUsd.toFixed(4)}) vs stack=${pct(stack.passRate)} (median $${stack.medianCostUsd.toFixed(4)}, postConfirm $${stack.medianPostConfirmCostUsd.toFixed(4)})`,
      action:
        regression || lowRoi
          ? "结合 reasoningTokensPerTask 与 toolResultBytes 定位根因，优先重构/裁撤低效能力"
          : "本包在真实任务上保持正向或稳健 ROI",
    });
  } else {
    signals.push({
      id: "task-ab-roi",
      severity: "INFO",
      status: "PENDING",
      title: "端到端 A/B 增益与成本 ROI",
      observed: "暂无 task-ab 实测数据",
      action: "运行 pnpm benchmark:ab 并入账",
    });
  }

  const p0Breaches = signals.filter(
    (s) => s.status === "BREACH" && s.severity === "P0",
  );
  const p1Breaches = signals.filter(
    (s) => s.status === "BREACH" && s.severity === "P1",
  );

  return {
    overallStatus:
      p0Breaches.length > 0
        ? "BLOCKED_P0"
        : p1Breaches.length > 0
          ? "ACTION_NEEDED_P1"
          : "HEALTHY",
    signals,
  };
}

function pct(v) {
  return typeof v === "number" ? `${(v * 100).toFixed(1)}%` : "N/A";
}

export function renderScorecardMarkdown({
  version,
  contextSnapshot,
  routingRun,
  taskAbRun,
  scorecard,
}) {
  const lines = [];
  lines.push(`# Agent Stack ${version} 扩展方向决策记分卡`);
  lines.push("");
  lines.push(`- **综合判定**：\`${scorecard.overallStatus}\``);
  if (contextSnapshot) {
    lines.push(
      `- **Context 基线**（Pi ${contextSnapshot.piVersion}）：裸 Pi \`${contextSnapshot.bare.totalBytes} B\` → 本包 \`${contextSnapshot.stack.totalBytes} B\`（净增量 **\`+${contextSnapshot.firstTurnOverheadBytes} B\`**，激活工具 \`${contextSnapshot.bare.activeToolCount} → ${contextSnapshot.stack.activeToolCount}\`，按需净节省 \`${contextSnapshot.netOnDemandSavingsBytes} B\`）`,
    );
  }
  if (routingRun) {
    lines.push(
      `- **路由套件（\`routing-trigger\`）**：\`${routingRun.model}\` (\`requested=${routingRun.requestedThinking}\`, \`provider=${routingRun.providerThinkingLevel}\`, \`rounds=${routingRun.rounds}\`, \`${routingRun.canonical ? "canonical" : "exploratory"}\`)`,
    );
  }
  if (taskAbRun) {
    lines.push(
      `- **A/B 套件（\`task-ab\`）**：\`${taskAbRun.model}\` (\`requested=${taskAbRun.requestedThinking}\`, \`provider=${taskAbRun.providerThinkingLevel}\`, \`rounds=${taskAbRun.rounds}\`, \`${taskAbRun.canonical ? "canonical" : "exploratory"}\`)`,
    );
  }
  lines.push("");
  lines.push("## 一、六大红线诊断信号");
  lines.push("");
  lines.push("| 诊断项 | 状态 | 级别 | 实测数据 | 建议动作 |");
  lines.push("| :--- | :---: | :---: | :--- | :--- |");
  for (const s of scorecard.signals) {
    lines.push(
      `| ${s.title} | **${s.status}** | ${s.severity} | ${s.observed} | ${s.action} |`,
    );
  }

  if (contextSnapshot?.byExtensionContextRank?.length) {
    lines.push("");
    lines.push("## 二、随包 9 大扩展 Context 占用排行榜");
    lines.push("");
    lines.push(
      "| 排名 | 扩展 | 激活工具 | 工具 Schema (B) | Prompt Snippet (B) | Prompt Guidelines (B) | 系统提示词注入 (B) | 总 Context (B) | 命令数 (0-token) |",
    );
    lines.push("| :-: | :--- | :-: | -: | -: | -: | -: | -: | :-: |");
    contextSnapshot.byExtensionContextRank.forEach((ext, idx) => {
      lines.push(
        `| ${idx + 1} | \`${ext.shortName}\` | ${ext.activeToolCount} | ${ext.activeToolSchemaBytes} | ${ext.promptSnippetBytes ?? 0} | ${ext.promptGuidelinesBytes} | ${ext.systemPromptAddedBytes} | **${ext.totalExtensionContextBytes}** | ${ext.commandCount} |`,
      );
    });
  }

  return `${lines.join("\n")}\n`;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const args = process.argv.slice(2);
  let ledgerPath = DEFAULT_LEDGER_PATH;
  let versionFilter = null;
  let jsonMode = false;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--ledger" && args[i + 1]) ledgerPath = resolve(args[++i]);
    else if (args[i] === "--version" && args[i + 1]) versionFilter = args[++i];
    else if (args[i] === "--json") jsonMode = true;
  }

  const ledger = JSON.parse(readFileSync(ledgerPath, "utf8"));
  const contextSnapshots = ledger.contextSnapshots ?? [];
  const modelEvalRuns = ledger.modelEvalRuns ?? [];

  const contextSnapshot = versionFilter
    ? contextSnapshots.filter((s) => s.version === versionFilter).at(-1)
    : contextSnapshots.at(-1);
  const targetVersion = versionFilter ?? contextSnapshot?.version ?? "0.8.0";

  const routingRun = modelEvalRuns
    .filter(
      (r) =>
        r.suite === "routing-trigger" &&
        (!versionFilter || r.version === versionFilter),
    )
    .at(-1);
  const taskAbRun = modelEvalRuns
    .filter(
      (r) =>
        r.suite === "task-ab" &&
        (!versionFilter || r.version === versionFilter),
    )
    .at(-1);

  const scorecard = evaluateScorecard({
    contextSnapshot,
    routingRun,
    taskAbRun,
  });

  if (jsonMode) {
    process.stdout.write(
      `${JSON.stringify({ version: targetVersion, scorecard }, null, 2)}\n`,
    );
  } else {
    process.stdout.write(
      renderScorecardMarkdown({
        version: targetVersion,
        contextSnapshot,
        routingRun,
        taskAbRun,
        scorecard,
      }),
    );
  }
}
