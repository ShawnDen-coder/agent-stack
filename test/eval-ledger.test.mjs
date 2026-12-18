import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildContextSnapshotEntry,
  buildRoutingEvalEntry,
  buildTaskAbEvalEntry,
  buildWritingEvalEntry,
} from "../scripts/record-eval.mjs";

const repo = fileURLToPath(new URL("../", import.meta.url));

test("eval ledger v2 enforces fixed canonical model and stays synced with manifest and Mermaid charts", async () => {
  const [ledgerRaw, manifestRaw, readme, evaluationsDoc] = await Promise.all([
    readFile(join(repo, "pi/evals/ledger.json"), "utf8"),
    readFile(join(repo, "package.json"), "utf8"),
    readFile(join(repo, "README.md"), "utf8"),
    readFile(join(repo, "docs/evaluations.md"), "utf8"),
  ]);

  const ledger = JSON.parse(ledgerRaw);
  const manifest = JSON.parse(manifestRaw);

  assert.equal(ledger.schemaVersion, 2);
  assert.equal(ledger.canonicalStandard.model, "deepseek/deepseek-flash");
  assert.equal(ledger.canonicalStandard.requestedThinking, "low");
  assert.equal(ledger.canonicalStandard.providerThinkingLevel, "low");
  assert.equal(ledger.canonicalStandard.writingProtocol, 2);
  assert.equal(ledger.canonicalStandard.roundsPerCase, 3);
  assert(Array.isArray(ledger.contextSnapshots));
  assert(Array.isArray(ledger.modelEvalRuns));

  assert(ledger.versionMetrics.length >= 7);
  for (const row of ledger.versionMetrics) {
    assert.equal(
      row.totalSkills,
      row.residentSkills + row.onDemandSkills,
      `Skills sum mismatch for ${row.version}`,
    );
  }

  const latest = ledger.versionMetrics.at(-1);
  assert.equal(latest.residentSkills, manifest.pi.skills.length);
  assert.equal(latest.bundledExtensions, manifest.pi.extensions.length);

  const expectedBar = `bar [${ledger.versionMetrics.map((r) => r.totalSkills).join(", ")}]`;
  const expectedLine = `line [${ledger.versionMetrics.map((r) => r.residentSkills).join(", ")}]`;
  const expectedTestsLine = `line [${ledger.versionMetrics.map((r) => r.automatedTests).join(", ")}]`;
  assert(
    !ledgerRaw.includes("scripts/"),
    "pi/evals/ledger.json must not reference repository-only scripts/ paths",
  );
  assert(
    readme.includes(expectedBar) && readme.includes(expectedLine),
    "README.md Mermaid chart drifted from pi/evals/ledger.json",
  );
  assert(
    evaluationsDoc.includes(expectedBar) &&
      evaluationsDoc.includes(expectedLine),
    "docs/evaluations.md Mermaid skills chart drifted from pi/evals/ledger.json",
  );
  assert(
    evaluationsDoc.includes(expectedTestsLine),
    "docs/evaluations.md Mermaid automatedTests chart drifted from pi/evals/ledger.json",
  );

  // Ensure latest Context snapshot and canonical live runs are reflected in README.md and docs/evaluations.md
  const latestContext = ledger.contextSnapshots.at(-1);
  if (latestContext) {
    const topExt = latestContext.byExtensionContextRank[0];
    const fmt = (n) => n.toLocaleString("en-US");
    assert(
      readme.includes(fmt(latestContext.firstTurnOverheadBytes)) &&
        evaluationsDoc.includes(fmt(latestContext.firstTurnOverheadBytes)),
      "README.md or docs/evaluations.md drifted from latest firstTurnOverheadBytes in ledger.json",
    );
    if (topExt) {
      assert(
        readme.includes(fmt(topExt.totalExtensionContextBytes)) &&
          evaluationsDoc.includes(String(topExt.totalExtensionContextBytes)),
        "README.md or docs/evaluations.md drifted from top extension Context bytes in ledger.json",
      );
    }
  }

  const latestRouting = ledger.modelEvalRuns.findLast(
    (r) => r.suite === "routing-trigger" && r.canonical,
  );
  if (latestRouting) {
    const overallPct = `${(latestRouting.metrics.overallPassRate * 100).toFixed(2)}%`;
    assert(
      readme.includes(overallPct) && evaluationsDoc.includes(overallPct),
      `README.md or docs/evaluations.md missing latest canonical routing pass rate (${overallPct})`,
    );
  }

  const latestAb = ledger.modelEvalRuns.findLast(
    (r) => r.suite === "task-ab" && r.canonical,
  );
  if (latestAb) {
    const barePct = `${(latestAb.summary.bare.passRate * 100).toFixed(2)}%`;
    const stackPct = `${(latestAb.summary.stack.passRate * 100).toFixed(2)}%`;
    assert(
      readme.includes(barePct) &&
        readme.includes(stackPct) &&
        evaluationsDoc.includes(barePct) &&
        evaluationsDoc.includes(stackPct),
      `README.md or docs/evaluations.md missing latest canonical task-ab pass rates (${barePct} -> ${stackPct})`,
    );
  }
});

test("record-eval builders enforce fixed canonical model and thinking levels across suites", async () => {
  const ledger = JSON.parse(
    await readFile(join(repo, "pi/evals/ledger.json"), "utf8"),
  );

  const canonicalWriting = {
    dataset: "development",
    model: "deepseek/deepseek-flash",
    requestedThinking: "low",
    providerThinkingLevel: "low",
    protocolVersion: 2,
    rounds: 3,
    datasetSha256: "abc123",
    verdict: "improved-on-suite",
    totals: {
      wins: 10,
      ties: 6,
      losses: 2,
      candidateCorrect: 18,
      baselineCorrect: 16,
      pairs: 18,
    },
  };

  const entry = buildWritingEvalEntry({
    ledger,
    report: canonicalWriting,
    version: "0.8.0",
    baselineRef: "0.7.0",
    piVersion: "1.10.0",
    date: "2026-12-18",
  });
  assert.equal(entry.canonical, true);
  assert.equal(entry.requestedThinking, "low");
  assert.equal(entry.providerThinkingLevel, "low");
  assert.equal(entry.wins, 10);

  // Reject silently clamped thinking level (e.g. requested medium, provider clamped to high)
  assert.throws(
    () =>
      buildWritingEvalEntry({
        ledger,
        report: {
          ...canonicalWriting,
          requestedThinking: "low",
          providerThinkingLevel: "high",
        },
        version: "0.8.0",
        baselineRef: "0.7.0",
        piVersion: "1.10.0",
      }),
    /does not match canonicalStandard/,
  );

  const exploratory = buildWritingEvalEntry({
    ledger,
    report: {
      ...canonicalWriting,
      requestedThinking: "medium",
      providerThinkingLevel: "high",
    },
    version: "0.8.0",
    baselineRef: "0.7.0",
    piVersion: "1.10.0",
    allowNonCanonical: true,
  });
  assert.equal(exploratory.canonical, false);

  const contextEntry = buildContextSnapshotEntry({
    report: {
      bare: { totalBytes: 10000 },
      stack: { totalBytes: 22000 },
      firstTurnOverheadBytes: 12000,
      systemPromptBreakdown: { piBaseBytes: 8000 },
      netOnDemandSavingsBytes: 500,
      byExtensionContextRank: [
        {
          extension: "./pi/extensions/coding-agent.ts",
          shortName: "coding-agent.ts",
          activeToolCount: 0,
          inactiveToolCount: 0,
          activeToolSchemaBytes: 0,
          promptSnippetBytes: 0,
          promptGuidelinesBytes: 0,
          systemPromptAddedBytes: 4200,
          totalExtensionContextBytes: 4200,
          commandCount: 0,
        },
      ],
      prefixStability: {
        intraSessionPrefixStable: true,
        intraSessionTurnsChecked: 3,
        crossSessionPrefixStable: true,
        crossProjectStaticPrefixPct: 45.2,
        firstDynamicByteOffset: 5000,
      },
    },
    version: "0.8.0",
    piVersion: "1.10.0",
  });
  assert.equal(contextEntry.firstTurnOverheadBytes, 12000);
  assert.equal(contextEntry.byExtensionContextRank.length, 1);

  const routingEntry = buildRoutingEvalEntry({
    ledger,
    report: {
      suite: "routing-trigger",
      model: "deepseek/deepseek-flash",
      requestedThinking: "low",
      providerThinkingLevel: "low",
      rounds: 3,
      totalCases: 27,
      metrics: { skillRecall: 1 },
    },
    version: "0.8.0",
    piVersion: "1.10.0",
  });
  assert.equal(routingEntry.canonical, true);
  assert.equal(routingEntry.suite, "routing-trigger");

  const taskAbEntry = buildTaskAbEvalEntry({
    ledger,
    report: {
      suite: "task-ab",
      model: "deepseek/deepseek-flash",
      requestedThinking: "low",
      providerThinkingLevel: "low",
      rounds: 1,
      totalTasks: 6,
      summary: { stackPassRate: 1, barePassRate: 0.5 },
    },
    version: "0.8.0",
    piVersion: "1.10.0",
    allowNonCanonical: true,
  });
  assert.equal(taskAbEntry.canonical, false);
  assert.equal(taskAbEntry.suite, "task-ab");
});
