import assert from "node:assert/strict";
import { test } from "node:test";
import {
  computeCacheMetrics,
  parsePiJsonEvents,
  resolveProviderThinkingLevel,
  shouldAutoConfirmGate,
} from "../scripts/promptfoo/pi-provider.mjs";

test("parsePiJsonEvents computes exact Pi 1.10.0 prompt tokens, cost, providerThinkingLevel, and does not double-count tool events", () => {
  const ndjson = [
    JSON.stringify({
      type: "message_end",
      message: {
        role: "assistant",
        provider: "deepseek",
        model: "deepseek-flash",
        providerThinkingLevel: "low",
        durationMs: 1200,
        content: [
          { type: "text", text: "Checking file." },
          {
            type: "toolCall",
            id: "tc-1",
            name: "read",
            arguments: { path: "README.md" },
          },
        ],
        usage: {
          input: 1000,
          cacheRead: 2000,
          cacheWrite: 0,
          output: 120,
          reasoning: 50,
          cost: {
            input: 0.0002,
            cacheRead: 0.00004,
            cacheWrite: 0,
            output: 0.0001,
            total: 0.00034,
          },
        },
      },
    }),
    // Pi 1.10.0 emits both tool_execution_end AND message_end(role="toolResult") for each tool call
    JSON.stringify({
      type: "tool_execution_end",
      toolCallId: "tc-1",
      toolName: "read",
      isError: false,
      result: {
        content: [{ type: "text", text: "PORT=8742" }],
      },
    }),
    JSON.stringify({
      type: "message_end",
      message: {
        role: "toolResult",
        toolCallId: "tc-1",
        toolName: "read",
        isError: false,
        content: [{ type: "text", text: "PORT=8742" }],
      },
    }),
    JSON.stringify({
      type: "message_end",
      message: {
        role: "assistant",
        provider: "deepseek",
        model: "deepseek-flash",
        providerThinkingLevel: "low",
        durationMs: 800,
        content: [{ type: "text", text: "The port is 8742." }],
        usage: {
          input: 100,
          cacheRead: 2950,
          cacheWrite: 0,
          output: 40,
          reasoning: 10,
          cost: {
            input: 0.00002,
            cacheRead: 0.000059,
            cacheWrite: 0,
            output: 0.00004,
            total: 0.000119,
          },
        },
      },
    }),
  ].join("\n");

  const parsed = parsePiJsonEvents(ndjson);
  assert.equal(parsed.text, "The port is 8742.");
  assert.equal(parsed.llmTurns.length, 2);
  assert.equal(parsed.llmTurns[0].totalPromptTokens, 3000);
  assert.equal(parsed.llmTurns[1].totalPromptTokens, 3050);
  assert.equal(parsed.observedModel, "deepseek/deepseek-flash");
  assert.equal(parsed.observedProviderThinking, "low");
  assert.equal(parsed.malformedToolCallCount, 0);
  assert.equal(parsed.toolExecutionErrorCount, 0);
  // Must NOT be 2x Buffer.byteLength("PORT=8742")
  assert.equal(
    parsed.totalToolResultBytes,
    Buffer.byteLength("PORT=8742", "utf8"),
  );

  const cache = computeCacheMetrics(parsed.llmTurns);
  assert.equal(cache.turn1PromptTokens, 3000);
  assert.equal(cache.peakPromptTokens, 3050);
  assert.equal(cache.totalReasoningTokens, 60);
  // prefixRetentionRate = 2950 / min(3000, 3050) = 2950 / 3000 = 0.9833
  assert.equal(cache.prefixRetentionRate, 0.9833);
  // turn2PlusCacheHitRate = 2950 / 3050 = 0.9672
  assert.equal(cache.turn2PlusCacheHitRate, 0.9672);
  // Exact uncached input price = 0.0002 / 1000 = 0.0000002; turn2 uncached = 0.00061 vs actual 0.000079 -> 87.05%
  assert.equal(cache.cacheCostSavedPct, 87.05);
});

test("parsePiJsonEvents does not double-count tool error events when both tool_execution_end and message_end emit", () => {
  const ndjson = [
    JSON.stringify({
      type: "message_end",
      message: {
        role: "assistant",
        provider: "deepseek",
        model: "deepseek-flash",
        providerThinkingLevel: "high",
        content: [
          {
            type: "toolCall",
            id: "tc-err",
            name: "on_demand_skill",
            arguments: { action: "load" },
          },
        ],
        usage: { input: 500, output: 10 },
      },
    }),
    JSON.stringify({
      type: "tool_execution_end",
      toolCallId: "tc-err",
      isError: true,
      result: {
        content: [
          { type: "text", text: "Validation failed: invalid parameters" },
        ],
      },
    }),
    JSON.stringify({
      type: "message_end",
      message: {
        role: "toolResult",
        toolCallId: "tc-err",
        isError: true,
        content: [
          { type: "text", text: "Validation failed: invalid parameters" },
        ],
      },
    }),
  ].join("\n");

  const parsed = parsePiJsonEvents(ndjson);
  assert.equal(parsed.observedProviderThinking, "high");
  assert.equal(parsed.malformedToolCallCount, 1);
  assert.equal(parsed.toolExecutionErrorCount, 0);
});

test("shouldAutoConfirmGate only triggers on zero-change, zero-write/exec confirmation prompts", () => {
  assert.equal(
    shouldAutoConfirmGate({
      text: "我理解你要添加重试模块，请确认理解是否准确？",
      toolCalls: [],
      changedFiles: [],
    }),
    true,
  );
  // Bare Pi already wrote files -> must NOT inject confirmation turn
  assert.equal(
    shouldAutoConfirmGate({
      text: "已完成修改，需要我继续吗？",
      toolCalls: [{ name: "write" }],
      changedFiles: ["a.js"],
    }),
    false,
  );
  // Already ran bash -> must NOT inject confirmation turn
  assert.equal(
    shouldAutoConfirmGate({
      text: "运行完毕，是否继续？",
      toolCalls: [{ name: "bash" }],
      changedFiles: [],
    }),
    false,
  );
});

test("resolveProviderThinkingLevel records Pi 1.10.0 deepseek-flash medium->high clamping", () => {
  assert.equal(
    resolveProviderThinkingLevel("deepseek/deepseek-flash", "low"),
    "low",
  );
  assert.equal(
    resolveProviderThinkingLevel("deepseek/deepseek-flash", "medium"),
    "high",
  );
});
