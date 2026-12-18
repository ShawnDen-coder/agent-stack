import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { summarizeRoutingResults } from "../pi/evals/routing-trigger/grader.mjs";
import { computeMedian } from "./benchmark-context.mjs";
import { resolveProviderThinkingLevel } from "./promptfoo/pi-provider.mjs";

const REPO_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));

export function aggregatePromptfooRoutingOutput(
  promptfooJson,
  {
    model = "deepseek/deepseek-flash",
    requestedThinking = "low",
    rounds = 1,
    piVersion = "1.10.0",
    datasetSha256 = null,
  } = {},
) {
  const results = promptfooJson?.results?.results ?? [];
  const gradedRows = [];
  const episodeOutputs = [];
  let observedProviderThinking = null;

  for (const row of results) {
    const vars = row.vars ?? {};
    const pass = Boolean(row.success);
    gradedRows.push({
      caseId: vars.caseId ?? row.testCase?.description ?? "unknown",
      category: vars.category ?? "unknown",
      pass,
      reason: row.gradingResult?.reason ?? "",
    });
    const rawOut = row.response?.output;
    if (rawOut) {
      try {
        const parsed = typeof rawOut === "string" ? JSON.parse(rawOut) : rawOut;
        episodeOutputs.push({
          caseId: vars.caseId,
          category: vars.category,
          pass,
          ...parsed,
        });
        if (!observedProviderThinking && parsed.providerThinkingLevel) {
          observedProviderThinking = parsed.providerThinkingLevel;
        }
      } catch {
        // ignore unparseable output
      }
    }
  }

  const metrics = summarizeRoutingResults(gradedRows);

  // Aggregate cache & runtime health metrics across episodes
  // Exclude first episode (warm-up) for turn1SharedPrefixHitRate
  const postWarmup = episodeOutputs.slice(1);
  const t1Hits = postWarmup
    .map((e) => e.cacheMetrics?.turn1CacheHitRate)
    .filter((v) => typeof v === "number");
  const turn1SharedPrefixHitRate =
    t1Hits.length > 0
      ? Math.round(
          (t1Hits.reduce((a, b) => a + b, 0) / t1Hits.length) * 10000,
        ) / 10000
      : null;

  let retentionNum = 0;
  let retentionDen = 0;
  let t2CacheRead = 0;
  let t2TotalPrompt = 0;
  let totalCostUsd = 0;
  let totalMalformed = 0;
  let totalExecErrors = 0;
  let totalToolCalls = 0;
  let totalCompactions = 0;
  let totalToolResultBytes = 0;
  let totalReasoningTokens = 0;
  let peakPromptTokens = 0;
  const allTurnDurations = [];

  for (const ep of episodeOutputs) {
    totalCostUsd += Number(ep.totalCostUsd ?? 0);
    const rh = ep.runtimeHealth ?? {};
    totalMalformed += Number(rh.malformedToolCallCount ?? 0);
    totalExecErrors += Number(rh.toolExecutionErrorCount ?? 0);
    totalToolCalls += Number(rh.totalToolCalls ?? 0);
    totalCompactions += Number(rh.compactionCount ?? 0);
    totalToolResultBytes += Number(rh.toolResultBytes ?? 0);
    totalReasoningTokens += Number(rh.reasoningTokens ?? 0);
    peakPromptTokens = Math.max(
      peakPromptTokens,
      Number(rh.peakPromptTokens ?? 0),
    );
    for (const d of rh.turnDurationsMs ?? []) allTurnDurations.push(d);

    const turns = (ep.turns ?? []).flatMap((t) => t.llmTurns ?? []);
    for (let i = 1; i < turns.length; i++) {
      retentionNum += turns[i].cacheRead;
      retentionDen += Math.min(
        turns[i - 1].totalPromptTokens,
        turns[i].totalPromptTokens,
      );
      t2CacheRead += turns[i].cacheRead;
      t2TotalPrompt += turns[i].totalPromptTokens;
    }
  }

  const prefixRetentionRate =
    retentionDen > 0
      ? Math.round((retentionNum / retentionDen) * 10000) / 10000
      : null;
  const turn2PlusCacheHitRate =
    t2TotalPrompt > 0
      ? Math.round((t2CacheRead / t2TotalPrompt) * 10000) / 10000
      : null;

  const caseCount = new Set(gradedRows.map((r) => r.caseId)).size;

  return {
    kind: "routing-trigger",
    suite: "routing-trigger",
    date: new Date().toISOString().slice(0, 10),
    piVersion,
    model,
    requestedThinking,
    providerThinkingLevel:
      observedProviderThinking ??
      resolveProviderThinkingLevel(model, requestedThinking),
    rounds,
    datasetSha256,
    totalCases: caseCount,
    metrics,
    cacheMetrics: {
      prefixRetentionRate,
      turn2PlusCacheHitRate,
      turn1SharedPrefixHitRate,
    },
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
        episodeOutputs.length > 0
          ? Math.round(totalReasoningTokens / episodeOutputs.length)
          : 0,
      p50TurnDurationMs: computeMedian(allTurnDurations),
    },
    costUsd: Math.round(totalCostUsd * 1e6) / 1e6,
    failures: gradedRows
      .filter((r) => !r.pass)
      .map((r) => ({
        caseId: r.caseId,
        category: r.category,
        reason: r.reason,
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
  }
  return opts;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const opts = parseArgs(process.argv.slice(2));
  const casesPath = resolve(REPO_ROOT, "pi/evals/routing-trigger/cases.json");
  const datasetSha256 = createHash("sha256")
    .update(readFileSync(casesPath))
    .digest("hex");

  const tempDir = mkdtempSync(join(tmpdir(), "pf-routing-"));
  const pfConfigDir = join(tempDir, "pf-config");
  const pfOutFile = join(tempDir, "promptfoo-output.json");

  try {
    const promptfooCli = resolve(
      REPO_ROOT,
      "node_modules/promptfoo/dist/src/entrypoint.js",
    );
    const piBin =
      opts.pi ||
      execFileSync(process.platform === "win32" ? "where" : "which", ["pi"], {
        encoding: "utf8",
      })
        .split(/\r?\n/)[0]
        .trim();
    const piVersion = execFileSync(piBin, ["--version"], {
      encoding: "utf8",
    }).trim();

    try {
      execFileSync(
        process.execPath,
        [
          promptfooCli,
          "eval",
          "--config",
          resolve(REPO_ROOT, "scripts/promptfoo/routing.promptfooconfig.mjs"),
          "--no-cache",
          "--max-concurrency",
          "1",
          "--repeat",
          String(opts.repeat),
          "--output",
          pfOutFile,
        ],
        {
          cwd: REPO_ROOT,
          stdio: ["ignore", "inherit", "inherit"],
          env: {
            ...process.env,
            PROMPTFOO_DISABLE_TELEMETRY: "1",
            PROMPTFOO_NO_UPDATE: "1",
            PROMPTFOO_CONFIG_DIR: pfConfigDir,
            PI_BENCH_MODEL: opts.model,
            PI_BENCH_THINKING: opts.thinking,
            ...(opts.tarball
              ? { PI_BENCH_TARBALL: resolve(opts.tarball) }
              : {}),
            ...(opts.pi ? { PI_BENCH_PI: resolve(opts.pi) } : {}),
            ...(opts.filter ? { PI_BENCH_CASE_FILTER: opts.filter } : {}),
          },
        },
      );
    } catch (error) {
      // Promptfoo exits with code 100 when one or more test assertions fail,
      // after writing the complete JSON output file.
      if (error?.status !== 100 || !existsSync(pfOutFile)) {
        throw error;
      }
    }

    const raw = JSON.parse(readFileSync(pfOutFile, "utf8"));
    const report = aggregatePromptfooRoutingOutput(raw, {
      model: opts.model,
      requestedThinking: opts.thinking,
      rounds: opts.repeat,
      piVersion,
      datasetSha256,
    });

    const formatted = `${JSON.stringify(report, null, 2)}\n`;
    if (opts.out) {
      writeFileSync(resolve(opts.out), formatted);
      console.error(`Wrote routing benchmark report to ${resolve(opts.out)}`);
    } else {
      process.stdout.write(formatted);
    }
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}
