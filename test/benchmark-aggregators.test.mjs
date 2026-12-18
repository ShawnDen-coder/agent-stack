import assert from "node:assert/strict";
import { test } from "node:test";
import { summarizeTaskAbRuns } from "../scripts/benchmark-ab.mjs";
import { aggregatePromptfooRoutingOutput } from "../scripts/benchmark-routing.mjs";

test("aggregatePromptfooRoutingOutput excludes warm-up case from turn1SharedPrefixHitRate", () => {
  const pfOutput = {
    results: {
      results: [
        {
          vars: { caseId: "recall-dependency-layers", category: "skillRecall" },
          success: true,
          response: {
            output: JSON.stringify({
              providerThinkingLevel: "low",
              totalCostUsd: 0.001,
              turns: [
                {
                  llmTurns: [
                    { totalPromptTokens: 5000, cacheRead: 0, durationMs: 1000 },
                    {
                      totalPromptTokens: 5200,
                      cacheRead: 4900,
                      durationMs: 700,
                    },
                  ],
                },
              ],
              cacheMetrics: { turn1CacheHitRate: 0 },
              runtimeHealth: {
                malformedToolCallCount: 0,
                toolExecutionErrorCount: 0,
                totalToolCalls: 1,
                compactionCount: 0,
                toolResultBytes: 400,
                peakPromptTokens: 5200,
                reasoningTokens: 40,
                turnDurationsMs: [1000, 700],
              },
            }),
          },
        },
        {
          vars: { caseId: "neg-commit-summary", category: "skillPrecision" },
          success: true,
          response: {
            output: JSON.stringify({
              providerThinkingLevel: "low",
              totalCostUsd: 0.0005,
              turns: [
                {
                  llmTurns: [
                    {
                      totalPromptTokens: 5000,
                      cacheRead: 4500,
                      durationMs: 600,
                    },
                  ],
                },
              ],
              cacheMetrics: { turn1CacheHitRate: 0.9 },
              runtimeHealth: {
                malformedToolCallCount: 0,
                toolExecutionErrorCount: 0,
                totalToolCalls: 0,
                compactionCount: 0,
                toolResultBytes: 0,
                peakPromptTokens: 5000,
                reasoningTokens: 20,
                turnDurationsMs: [600],
              },
            }),
          },
        },
      ],
    },
  };

  const report = aggregatePromptfooRoutingOutput(pfOutput, {
    model: "deepseek/deepseek-flash",
    requestedThinking: "low",
    rounds: 1,
  });

  assert.equal(report.totalCases, 2);
  assert.equal(report.metrics.skillRecall, 1);
  assert.equal(report.metrics.falseTriggerRate, 0);
  // Warm-up case 0 had 0.0, case 1 had 0.9 -> shared prefix hit rate should be 0.9
  assert.equal(report.cacheMetrics.turn1SharedPrefixHitRate, 0.9);
  assert.equal(report.cacheMetrics.prefixRetentionRate, 0.98);
  assert.equal(report.runtimeHealth.malformedToolCallRate, 0);
  assert.equal(report.runtimeHealth.p50TurnDurationMs, 700);
});

test("summarizeTaskAbRuns separates total vs post-confirm cost and computes bare-vs-stack deltas", () => {
  const report = summarizeTaskAbRuns(
    [
      {
        taskId: "t1",
        discriminative: true,
        round: 1,
        arm: "bare",
        pass: false,
        reason: "edited wrong file",
        userEpisodes: 1,
        llmTurnCount: 3,
        postConfirmLlmTurnCount: 3,
        triggeredConfirmationGate: false,
        totalCostUsd: 0.01,
        postConfirmCostUsd: 0.01,
        wallDurationMs: 3000,
        cacheMetrics: {
          prefixRetentionRate: 0.9,
          turn2PlusCacheHitRate: 0.8,
          turn1CacheHitRate: 0,
        },
        runtimeHealth: {
          totalToolCalls: 2,
          malformedToolCallCount: 0,
          toolExecutionErrorCount: 0,
          compactionCount: 0,
          toolResultBytes: 500,
          reasoningTokens: 100,
          peakPromptTokens: 4000,
          turnDurationsMs: [1000],
        },
      },
      {
        taskId: "t1",
        discriminative: true,
        round: 1,
        arm: "stack",
        pass: true,
        reason: "ok",
        userEpisodes: 2,
        llmTurnCount: 4,
        postConfirmLlmTurnCount: 3,
        triggeredConfirmationGate: true,
        totalCostUsd: 0.015,
        postConfirmCostUsd: 0.011,
        wallDurationMs: 4000,
        cacheMetrics: {
          prefixRetentionRate: 0.95,
          turn2PlusCacheHitRate: 0.9,
          turn1CacheHitRate: 0,
        },
        runtimeHealth: {
          totalToolCalls: 3,
          malformedToolCallCount: 0,
          toolExecutionErrorCount: 0,
          compactionCount: 0,
          toolResultBytes: 700,
          reasoningTokens: 120,
          peakPromptTokens: 12000,
          turnDurationsMs: [1200],
        },
      },
    ],
    { rounds: 1 },
  );

  assert.equal(report.summary.taskPassRateDelta, 1);
  assert.equal(report.summary.discriminativePassRateDelta, 1);
  assert.equal(report.summary.medianCostDeltaUsd, 0.005);
  assert.equal(report.summary.postConfirmMedianCostDeltaUsd, 0.001);
  assert.equal(report.summary.abCacheHitRateDelta, 0.1);
  assert.equal(report.summary.stack.confirmationGateTriggeredCount, 1);
});
