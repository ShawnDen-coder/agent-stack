import assert from "node:assert/strict";
import { test } from "node:test";
import {
  analyzeContextCaptures,
  computeByteDiffOffset,
  computeExtensionContextRank,
  computeMedian,
  computeNetOnDemandSavings,
  extractCodingMdOnDemandRuleBytes,
  extractFrontmatterDescription,
  extractRenderedToolSnippets,
  summarizeStringDiff,
} from "../scripts/benchmark-context.mjs";

test("computeMedian and computeByteDiffOffset handle UTF-8 boundaries", () => {
  assert.equal(computeMedian([30, 10, 20]), 20);
  assert.equal(computeMedian([40, 10, 20, 30]), 25);
  assert.equal(computeMedian([]), null);

  assert.equal(computeByteDiffOffset("abcdef", "abcXef"), 3);
  assert.equal(computeByteDiffOffset("相同前缀A", "相同前缀B"), 12);
  assert.equal(computeByteDiffOffset("exact", "exact"), 5);
  assert.equal(summarizeStringDiff("exact", "exact"), null);
  const diff = summarizeStringDiff("prefix-a", "prefix-b");
  assert.equal(diff.firstDiffByteOffset, 7);
});

test("extractFrontmatterDescription and coding.md rule extraction work on folded YAML", () => {
  const md = `---
name: sample
description: >
  Line one
  line two.
---
Body text`;
  assert.equal(extractFrontmatterDescription(md), "Line one line two.");

  const coding =
    "Para 1.\n\nCall on_demand_skill with action='load'.\n\nPara 3.";
  assert.equal(
    extractCodingMdOnDemandRuleBytes(coding),
    Buffer.byteLength("Call on_demand_skill with action='load'.", "utf8"),
  );
});

test("computeExtensionContextRank attributes coding.md and active tools while keeping commandCount metadata-only", () => {
  const pkgRoot = "/tmp/fake-pkg";
  const codingMd = "Shared coding rules.\n";
  const stackCapture = {
    systemPrompt: `Pi base\n\n${codingMd}`,
    activeTools: [
      { name: "on_demand_skill", description: "load", parameters: {} },
    ],
    allTools: [
      {
        name: "on_demand_skill",
        promptSnippet: "Load bundled skills.",
        promptGuidelines: ["Use load for offline skills."],
        sourceInfo: { path: `${pkgRoot}/pi/extensions/dynamic-skills.ts` },
      },
      {
        name: "deferred_tool",
        promptSnippet: "Not active",
        promptGuidelines: [],
        sourceInfo: {
          path: `${pkgRoot}/node_modules/pi-subagents/bundle/index.js`,
        },
      },
    ],
    commands: [
      {
        name: "addon",
        sourceInfo: { path: `${pkgRoot}/pi/extensions/dynamic-skills.ts` },
      },
    ],
  };

  const rank = computeExtensionContextRank({
    declaredExtensions: [
      "./pi/extensions/coding-agent.ts",
      "./pi/extensions/dynamic-skills.ts",
      "./node_modules/pi-subagents/bundle/index.js",
    ],
    pkgRoot,
    codingMd,
    stackCapture,
  });

  const dynamicRow = rank.find((r) => r.shortName === "dynamic-skills.ts");
  const codingRow = rank.find((r) => r.shortName === "coding-agent.ts");
  const subagentsRow = rank.find((r) => r.shortName === "pi-subagents");

  assert.equal(dynamicRow.activeToolCount, 1);
  assert.equal(dynamicRow.commandCount, 1);
  assert(dynamicRow.activeToolSchemaBytes > 0);
  assert(dynamicRow.promptSnippetBytes > 0);
  assert(dynamicRow.promptGuidelinesBytes > 0);
  assert.equal(
    dynamicRow.totalExtensionContextBytes,
    dynamicRow.activeToolSchemaBytes +
      dynamicRow.promptSnippetBytes +
      dynamicRow.promptGuidelinesBytes,
  );

  assert.equal(codingRow.activeToolCount, 0);
  assert.equal(
    codingRow.systemPromptAddedBytes,
    Buffer.byteLength(`\n\n${codingMd}`, "utf8"),
  );
  assert.equal(
    codingRow.totalExtensionContextBytes,
    codingRow.systemPromptAddedBytes,
  );

  assert.equal(subagentsRow.activeToolCount, 0);
  assert.equal(subagentsRow.inactiveToolCount, 1);
  assert.equal(subagentsRow.totalExtensionContextBytes, 0);
});

test("extractRenderedToolSnippets attributes <tools> promptSnippet lines per active tool", () => {
  const prompt = [
    "Base prompt",
    "<tools>",
    "- on_demand_skill: Load bundled offline skills autonomously.",
    "- react_grab_inspect: Inspect frontend project for react-grab.",
    "</tools>",
  ].join("\n");
  const snippets = extractRenderedToolSnippets(prompt);
  assert.equal(
    snippets.get("on_demand_skill"),
    "- on_demand_skill: Load bundled offline skills autonomously.",
  );
  assert.equal(
    snippets.get("react_grab_inspect"),
    "- react_grab_inspect: Inspect frontend project for react-grab.",
  );
});

test("analyzeContextCaptures detects prefix stability and cross-project static prefix", () => {
  const codingMd = "Rule with on_demand_skill.\n";
  const projectAgentsMd = "Project rules.\n";
  const barePrompt = `Static base prompt\nWorking dir: /tmp/a\n${projectAgentsMd}`;
  const stackPromptA = `Static base prompt\nWorking dir: /tmp/a\n<available_skills><skill>x</skill></available_skills>\n${projectAgentsMd}\n\n${codingMd}`;
  const stackPromptB = `Static base prompt\nWorking dir: /tmp/b\n<available_skills><skill>x</skill></available_skills>\n${projectAgentsMd}\n\n${codingMd}`;

  const makeCap = (prompt, tools, sha) => ({
    systemPrompt: prompt,
    systemPromptBytes: Buffer.byteLength(prompt, "utf8"),
    activeTools: tools,
    activeToolCount: tools.length,
    activeToolSchemaBytes: Buffer.byteLength(JSON.stringify(tools), "utf8"),
    prefixSha256: sha,
    allTools: [],
    commands: [],
  });

  const bareTurn1 = makeCap(barePrompt, [{ name: "read" }], "bare-sha");
  const stackTurn1 = makeCap(
    stackPromptA,
    [{ name: "read" }, { name: "on_demand_skill" }],
    "stack-sha",
  );
  const stackOther = makeCap(
    stackPromptB,
    [{ name: "read" }, { name: "on_demand_skill" }],
    "stack-sha-b",
  );

  const result = analyzeContextCaptures({
    bareTurn1,
    stackTurn1,
    stackIntraSessionTurns: [stackTurn1, stackTurn1, stackTurn1],
    stackCrossSessionTurn1: stackTurn1,
    stackOtherProjectTurn1: stackOther,
    declaredExtensions: ["./pi/extensions/coding-agent.ts"],
    pkgRoot: "/nonexistent",
    codingMd,
    projectAgentsMd,
    timings: {
      bareColdMs: [100, 120, 110],
      stackColdMs: [200, 240, 220],
      bareWarmMs: [50, 60, 55],
      stackWarmMs: [80, 90, 85],
    },
  });

  assert.equal(result.prefixStability.intraSessionPrefixStable, true);
  assert.equal(result.prefixStability.crossSessionPrefixStable, true);
  assert.equal(
    result.prefixStability.firstDynamicByteOffset,
    Buffer.byteLength("Static base prompt\nWorking dir: /tmp/", "utf8"),
  );
  assert(result.prefixStability.crossProjectStaticPrefixPct > 0);
  assert.equal(result.startupTiming.coldStartOverheadMs, 110);
  assert.equal(result.startupTiming.warmTurnOverheadMs, 30);

  const savings = computeNetOnDemandSavings({
    pkgRoot: "/nonexistent",
    codingMd,
    stackCapture: stackTurn1,
    onDemandSkills: [{ name: "demo", skillRelPath: "missing.md" }],
  });
  assert.equal(typeof savings.netOnDemandSavingsBytes, "number");
});
