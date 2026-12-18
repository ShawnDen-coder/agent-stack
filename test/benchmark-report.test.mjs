import assert from "node:assert/strict";
import { test } from "node:test";
import {
  evaluateScorecard,
  renderScorecardMarkdown,
} from "../scripts/benchmark-report.mjs";

test("evaluateScorecard flags P0 prefix cache and A/B regression breaches accurately", () => {
  const unhealthy = evaluateScorecard({
    contextSnapshot: {
      piVersion: "1.10.0",
      bare: { totalBytes: 5000, activeToolCount: 4 },
      stack: { totalBytes: 30000, activeToolCount: 20 },
      firstTurnOverheadBytes: 25000,
      netOnDemandSavingsBytes: -100,
      byExtensionContextRank: [
        {
          shortName: "heavy-ext",
          activeToolCount: 10,
          activeToolSchemaBytes: 12000,
          promptGuidelinesBytes: 0,
          systemPromptAddedBytes: 0,
          totalExtensionContextBytes: 12000,
          commandCount: 0,
        },
      ],
      prefixStability: {
        intraSessionPrefixStable: false,
        crossSessionPrefixStable: true,
      },
    },
    routingRun: {
      model: "deepseek/deepseek-flash",
      requestedThinking: "low",
      providerThinkingLevel: "low",
      rounds: 3,
      metrics: {
        skillRecall: 0.8,
        falseTriggerRate: 0.25,
        gateConsistencyPassHatK: 0.5,
        startAndUiRoutingAccuracy: 1,
      },
      runtimeHealth: { malformedToolCallRate: 0.05 },
    },
    taskAbRun: {
      model: "deepseek/deepseek-flash",
      requestedThinking: "low",
      providerThinkingLevel: "low",
      rounds: 3,
      summary: {
        bare: {
          passRate: 0.8,
          discriminativePassRate: 0.8,
          medianCostUsd: 0.01,
        },
        stack: {
          passRate: 0.5,
          discriminativePassRate: 0.5,
          medianCostUsd: 0.03,
          medianPostConfirmCostUsd: 0.025,
          prefixRetentionRate: 0.7,
          runtimeHealth: { malformedToolCallRate: 0 },
        },
      },
    },
  });

  assert.equal(unhealthy.overallStatus, "BLOCKED_P0");
  const byId = new Map(unhealthy.signals.map((s) => [s.id, s]));
  assert.equal(byId.get("context-budget").status, "BREACH");
  assert.equal(byId.get("on-demand-roi").status, "BREACH");
  assert.equal(byId.get("prefix-cache").status, "BREACH");
  assert.equal(byId.get("prefix-cache").severity, "P0");
  assert.equal(byId.get("tool-schema-health").status, "BREACH");
  assert.equal(byId.get("routing-and-gates").status, "BREACH");
  assert.equal(byId.get("task-ab-roi").status, "BREACH");
  assert.equal(byId.get("task-ab-roi").severity, "P0");

  const md = renderScorecardMarkdown({
    version: "0.8.0",
    contextSnapshot: {
      piVersion: "1.10.0",
      bare: { totalBytes: 5000, activeToolCount: 4 },
      stack: { totalBytes: 30000, activeToolCount: 20 },
      firstTurnOverheadBytes: 25000,
      netOnDemandSavingsBytes: -100,
      byExtensionContextRank: [
        {
          shortName: "heavy-ext",
          activeToolCount: 10,
          activeToolSchemaBytes: 12000,
          promptGuidelinesBytes: 0,
          systemPromptAddedBytes: 0,
          totalExtensionContextBytes: 12000,
          commandCount: 0,
        },
      ],
    },
    scorecard: unhealthy,
  });
  assert(md.includes("BLOCKED_P0"));
  assert(md.includes("heavy-ext"));
});
