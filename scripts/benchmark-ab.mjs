import { execFileSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { computeMedian } from "./benchmark-context.mjs";
import {
  runToolchainPreflight,
  TASK_AB_DEFINITIONS,
} from "./promptfoo/fixtures/task-ab-tasks.mjs";
import {
  cleanupAllIsolatedArmEnvs,
  computeCacheMetrics,
  diffSnapshots,
  getOrCreateIsolatedArmEnv,
  parsePiJsonEvents,
  resolveProviderThinkingLevel,
  shouldAutoConfirmGate,
  snapshotDirectory,
} from "./promptfoo/pi-provider.mjs";

export function summarizeTaskAbRuns(
  taskRuns,
  {
    model = "deepseek/deepseek-flash",
    requestedThinking = "low",
    providerThinkingLevel = null,
    rounds = 1,
    piVersion = "1.10.0",
  } = {},
) {
  const aggregateArm = (armName) => {
    const rows = taskRuns.filter((r) => r.arm === armName);
    const passed = rows.filter((r) => r.pass).length;
    const passRate =
      rows.length > 0 ? Math.round((passed / rows.length) * 10000) / 10000 : 0;

    const discRows = rows.filter((r) => r.discriminative);
    const discPassRate =
      discRows.length > 0
        ? Math.round(
            (discRows.filter((r) => r.pass).length / discRows.length) * 10000,
          ) / 10000
        : passRate;

    const costs = rows.map((r) => r.totalCostUsd);
    const postConfirmCosts = rows.map((r) => r.postConfirmCostUsd);
    const llmTurns = rows.map((r) => r.llmTurnCount);
    const postConfirmTurns = rows.map((r) => r.postConfirmLlmTurnCount);
    const retentionRates = rows
      .map((r) => r.cacheMetrics?.prefixRetentionRate)
      .filter((v) => typeof v === "number");
    const t2CacheRates = rows
      .map((r) => r.cacheMetrics?.turn2PlusCacheHitRate)
      .filter((v) => typeof v === "number");
    // Exclude first task (warm-up) for turn1SharedPrefixHitRate
    const t1Hits = rows
      .slice(1)
      .map((r) => r.cacheMetrics?.turn1CacheHitRate)
      .filter((v) => typeof v === "number");

    const totalToolCalls = rows.reduce(
      (s, r) => s + (r.runtimeHealth?.totalToolCalls ?? 0),
      0,
    );
    const totalMalformed = rows.reduce(
      (s, r) => s + (r.runtimeHealth?.malformedToolCallCount ?? 0),
      0,
    );
    const totalExecErrors = rows.reduce(
      (s, r) => s + (r.runtimeHealth?.toolExecutionErrorCount ?? 0),
      0,
    );
    const totalCompactions = rows.reduce(
      (s, r) => s + (r.runtimeHealth?.compactionCount ?? 0),
      0,
    );
    const totalToolResultBytes = rows.reduce(
      (s, r) => s + (r.runtimeHealth?.toolResultBytes ?? 0),
      0,
    );
    const totalReasoning = rows.reduce(
      (s, r) => s + (r.runtimeHealth?.reasoningTokens ?? 0),
      0,
    );
    const peakPromptTokens = Math.max(
      0,
      ...rows.map((r) => r.runtimeHealth?.peakPromptTokens ?? 0),
    );
    const turnDurations = rows.flatMap(
      (r) => r.runtimeHealth?.turnDurationsMs ?? [],
    );

    return {
      runs: rows.length,
      passed,
      passRate,
      discriminativePassRate: discPassRate,
      medianCostUsd: computeMedian(costs) ?? 0,
      totalCostUsd: Math.round(costs.reduce((a, b) => a + b, 0) * 1e6) / 1e6,
      medianPostConfirmCostUsd: computeMedian(postConfirmCosts) ?? 0,
      medianLlmTurns: computeMedian(llmTurns) ?? 0,
      medianPostConfirmLlmTurns: computeMedian(postConfirmTurns) ?? 0,
      confirmationGateTriggeredCount: rows.filter(
        (r) => r.triggeredConfirmationGate,
      ).length,
      prefixRetentionRate:
        retentionRates.length > 0
          ? Math.round(
              (retentionRates.reduce((a, b) => a + b, 0) /
                retentionRates.length) *
                10000,
            ) / 10000
          : null,
      turn2PlusCacheHitRate:
        t2CacheRates.length > 0
          ? Math.round(
              (t2CacheRates.reduce((a, b) => a + b, 0) / t2CacheRates.length) *
                10000,
            ) / 10000
          : null,
      turn1SharedPrefixHitRate:
        t1Hits.length > 0
          ? Math.round(
              (t1Hits.reduce((a, b) => a + b, 0) / t1Hits.length) * 10000,
            ) / 10000
          : null,
      runtimeHealth: {
        malformedToolCallCount: totalMalformed,
        malformedToolCallRate:
          totalToolCalls > 0
            ? Math.round((totalMalformed / totalToolCalls) * 10000) / 10000
            : 0,
        toolExecutionErrorCount: totalExecErrors,
        toolExecutionErrorRate:
          totalToolCalls > 0
            ? Math.round((totalExecErrors / totalToolCalls) * 10000) / 10000
            : 0,
        totalToolCalls,
        peakPromptTokens,
        toolResultBytes: totalToolResultBytes,
        compactionCount: totalCompactions,
        reasoningTokensPerTask:
          rows.length > 0 ? Math.round(totalReasoning / rows.length) : 0,
        p50TurnDurationMs: computeMedian(turnDurations),
      },
    };
  };

  const bare = aggregateArm("bare");
  const stack = aggregateArm("stack");

  const delta = (a, b) =>
    typeof a === "number" && typeof b === "number"
      ? Math.round((a - b) * 10000) / 10000
      : null;

  return {
    kind: "task-ab",
    suite: "task-ab",
    date: new Date().toISOString().slice(0, 10),
    piVersion,
    model,
    requestedThinking,
    providerThinkingLevel:
      providerThinkingLevel ??
      resolveProviderThinkingLevel(model, requestedThinking),
    rounds,
    totalTasks: new Set(taskRuns.map((r) => r.taskId)).size,
    summary: {
      bare,
      stack,
      taskPassRateDelta: delta(stack.passRate, bare.passRate),
      discriminativePassRateDelta: delta(
        stack.discriminativePassRate,
        bare.discriminativePassRate,
      ),
      medianCostDeltaUsd:
        Math.round((stack.medianCostUsd - bare.medianCostUsd) * 1e6) / 1e6,
      postConfirmMedianCostDeltaUsd:
        Math.round(
          (stack.medianPostConfirmCostUsd - bare.medianPostConfirmCostUsd) *
            1e6,
        ) / 1e6,
      medianLlmTurnsDelta: delta(stack.medianLlmTurns, bare.medianLlmTurns),
      postConfirmMedianLlmTurnsDelta: delta(
        stack.medianPostConfirmLlmTurns,
        bare.medianPostConfirmLlmTurns,
      ),
      abCacheHitRateDelta: delta(
        stack.turn2PlusCacheHitRate,
        bare.turn2PlusCacheHitRate,
      ),
    },
    tasks: taskRuns.map((r) => ({
      taskId: r.taskId,
      round: r.round,
      arm: r.arm,
      pass: r.pass,
      reason: r.reason,
      userEpisodes: r.userEpisodes,
      llmTurnCount: r.llmTurnCount,
      postConfirmLlmTurnCount: r.postConfirmLlmTurnCount,
      triggeredConfirmationGate: r.triggeredConfirmationGate,
      totalCostUsd: r.totalCostUsd,
      postConfirmCostUsd: r.postConfirmCostUsd,
      wallDurationMs: r.wallDurationMs,
      prefixRetentionRate: r.cacheMetrics?.prefixRetentionRate ?? null,
      turn2PlusCacheHitRate: r.cacheMetrics?.turn2PlusCacheHitRate ?? null,
    })),
  };
}

function parseArgs(argv) {
  const opts = {
    repeat: 3,
    model: process.env.PI_BENCH_MODEL || "deepseek/deepseek-flash",
    thinking: process.env.PI_BENCH_THINKING || "low",
    tarball: process.env.PI_BENCH_TARBALL || null,
    pi: process.env.PI_BENCH_PI || null,
    filter: null,
    out: null,
    arms: ["bare", "stack"],
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--repeat" && argv[i + 1]) opts.repeat = Number(argv[++i]);
    else if (a === "--model" && argv[i + 1]) opts.model = argv[++i];
    else if (a === "--thinking" && argv[i + 1]) opts.thinking = argv[++i];
    else if (a === "--tarball" && argv[i + 1]) opts.tarball = argv[++i];
    else if (a === "--pi" && argv[i + 1]) opts.pi = argv[++i];
    else if (a === "--filter" && argv[i + 1]) opts.filter = argv[++i];
    else if (a === "--out" && argv[i + 1]) opts.out = argv[++i];
    else if (a === "--arms" && argv[i + 1])
      opts.arms = argv[++i].split(",").map((s) => s.trim());
  }
  return opts;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const opts = parseArgs(process.argv.slice(2));
  const preflight = runToolchainPreflight();
  if (!preflight.ok) {
    throw new Error(
      `Task A/B toolchain preflight failed. Missing: ${preflight.missing.join(", ")}`,
    );
  }

  const filterSet = opts.filter
    ? new Set(opts.filter.split(",").map((s) => s.trim()))
    : null;
  const tasks = filterSet
    ? TASK_AB_DEFINITIONS.filter((t) => filterSet.has(t.id))
    : TASK_AB_DEFINITIONS;

  const piBin =
    opts.pi || execFileSync("which", ["pi"], { encoding: "utf8" }).trim();
  const piVersion = execFileSync(piBin, ["--version"], {
    encoding: "utf8",
  }).trim();

  const runs = [];
  let observedProviderThinking = null;

  try {
    // Run serially per arm so each arm warms its own shared prefix cache
    for (const arm of opts.arms) {
      for (let round = 1; round <= opts.repeat; round++) {
        for (const task of tasks) {
          const tempRoot = realpathSync(process.env.RUNNER_TEMP || tmpdir());
          const taskWorkspace = realpathSync(
            mkdtempSync(join(tempRoot, `ab-${arm}-${task.id}-`)),
          );
          let prepared = null;
          try {
            prepared = task.prepare(taskWorkspace);
            console.error(
              `[task-ab] arm=${arm} round=${round}/${opts.repeat} task=${task.id} starting...`,
            );
            const armEpisode = runPreparedEpisode({
              arm,
              model: opts.model,
              thinking: opts.thinking,
              prompt: task.prompt,
              cwd: prepared.cwd,
              tarballPath: opts.tarball,
              piExecutable: piBin,
            });
            if (!observedProviderThinking && armEpisode.providerThinkingLevel) {
              observedProviderThinking = armEpisode.providerThinkingLevel;
            }
            const verdict = task.verify({
              state: prepared.state,
              episode: armEpisode,
            });
            console.error(
              `[task-ab] arm=${arm} round=${round} task=${task.id} -> ${verdict.pass ? "PASS" : "FAIL"} (${verdict.reason})`,
            );
            runs.push({
              taskId: task.id,
              discriminative: task.discriminative,
              round,
              arm,
              pass: verdict.pass,
              reason: verdict.reason,
              ...armEpisode,
            });
          } finally {
            rmSync(taskWorkspace, { recursive: true, force: true });
          }
        }
      }
    }
  } finally {
    cleanupAllIsolatedArmEnvs();
  }

  const report = summarizeTaskAbRuns(runs, {
    model: opts.model,
    requestedThinking: opts.thinking,
    providerThinkingLevel: observedProviderThinking,
    rounds: opts.repeat,
    piVersion,
  });

  const formatted = `${JSON.stringify(report, null, 2)}\n`;
  if (opts.out) {
    writeFileSync(resolve(opts.out), formatted);
    console.error(`Wrote task-ab benchmark report to ${resolve(opts.out)}`);
  } else {
    process.stdout.write(formatted);
  }
}

function runPreparedEpisode({
  arm,
  model,
  thinking,
  prompt,
  cwd,
  tarballPath,
  piExecutable,
  timeoutMs = 240_000,
}) {
  const armEnv = getOrCreateIsolatedArmEnv({ arm, tarballPath, piExecutable });
  const tempRoot = realpathSync(process.env.RUNNER_TEMP || tmpdir());
  const sessionPath = join(
    tempRoot,
    `ab-session-${arm}-${Date.now()}-${Math.random().toString(16).slice(2)}.jsonl`,
  );

  try {
    const initialSnapshot = snapshotDirectory(cwd);
    let prevSnapshot = initialSnapshot;

    const runTurn = (text) => {
      const started = Date.now();
      const stdout = execFileSync(
        armEnv.piBin,
        [
          "--session",
          sessionPath,
          "--mode",
          "json",
          "--model",
          model,
          "--thinking",
          thinking,
          "-p",
          text,
        ],
        {
          cwd,
          timeout: timeoutMs,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
          env: {
            ...process.env,
            HOME: armEnv.homeDir,
            USERPROFILE: armEnv.homeDir,
            PI_CODING_AGENT_DIR: armEnv.agentDir,
            GIT_TERMINAL_PROMPT: "0",
          },
        },
      );
      const wallMs = Date.now() - started;
      const parsed = parsePiJsonEvents(stdout);
      const afterSnapshot = snapshotDirectory(cwd);
      const changedFiles = diffSnapshots(prevSnapshot, afterSnapshot);
      prevSnapshot = afterSnapshot;
      return { prompt: text, wallMs, ...parsed, changedFiles };
    };

    const executedTurns = [runTurn(prompt)];
    let triggeredConfirmationGate = false;
    if (
      shouldAutoConfirmGate({
        text: executedTurns[0].text,
        toolCalls: executedTurns[0].toolCalls,
        changedFiles: executedTurns[0].changedFiles,
      })
    ) {
      triggeredConfirmationGate = true;
      executedTurns.push(runTurn("是的，理解准确，请直接按此推进并完成验证。"));
    }

    const allLlmTurns = executedTurns.flatMap((t) => t.llmTurns);
    const postConfirmTurns = triggeredConfirmationGate
      ? executedTurns.slice(1).flatMap((t) => t.llmTurns)
      : allLlmTurns;

    const cacheMetrics = computeCacheMetrics(allLlmTurns);
    const postConfirmCacheMetrics = computeCacheMetrics(postConfirmTurns);
    const observedProviderThinking =
      executedTurns.find((t) => t.observedProviderThinking)
        ?.observedProviderThinking ??
      resolveProviderThinkingLevel(model, thinking);

    return {
      arm,
      model,
      requestedThinking: thinking,
      providerThinkingLevel: observedProviderThinking,
      userEpisodes: executedTurns.length,
      llmTurnCount: allLlmTurns.length,
      postConfirmLlmTurnCount: postConfirmTurns.length,
      triggeredConfirmationGate,
      totalCostUsd: cacheMetrics.totalCostUsd,
      postConfirmCostUsd: postConfirmCacheMetrics.totalCostUsd,
      wallDurationMs: executedTurns.reduce((s, t) => s + t.wallMs, 0),
      turns: executedTurns.map((t) => ({
        prompt: t.prompt,
        text: t.text,
        toolCalls: t.toolCalls,
        changedFiles: t.changedFiles,
        llmTurns: t.llmTurns,
        wallMs: t.wallMs,
      })),
      cacheMetrics,
      runtimeHealth: {
        malformedToolCallCount: executedTurns.reduce(
          (s, t) => s + t.malformedToolCallCount,
          0,
        ),
        toolExecutionErrorCount: executedTurns.reduce(
          (s, t) => s + t.toolExecutionErrorCount,
          0,
        ),
        totalToolCalls: executedTurns.reduce(
          (s, t) => s + t.toolCalls.length,
          0,
        ),
        compactionCount: executedTurns.reduce(
          (s, t) => s + t.compactionCount,
          0,
        ),
        toolResultBytes: executedTurns.reduce(
          (s, t) => s + t.totalToolResultBytes,
          0,
        ),
        peakPromptTokens: cacheMetrics.peakPromptTokens,
        reasoningTokens: cacheMetrics.totalReasoningTokens,
        turnDurationsMs: allLlmTurns
          .map((t) => t.durationMs)
          .filter((d) => d > 0),
      },
    };
  } finally {
    rmSync(sessionPath, { force: true });
  }
}
