import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { buildWritingEvalEntry } from "../scripts/record-eval.mjs";

const repo = fileURLToPath(new URL("../", import.meta.url));

test("eval ledger enforces fixed canonical model and stays synced with manifest and Mermaid charts", async () => {
  const [ledgerRaw, manifestRaw, readme, evaluationsDoc] = await Promise.all([
    readFile(join(repo, "pi/evals/ledger.json"), "utf8"),
    readFile(join(repo, "package.json"), "utf8"),
    readFile(join(repo, "README.md"), "utf8"),
    readFile(join(repo, "docs/evaluations.md"), "utf8"),
  ]);

  const ledger = JSON.parse(ledgerRaw);
  const manifest = JSON.parse(manifestRaw);

  assert.equal(ledger.canonicalStandard.model, "google-ai-ultra/gemini-4-neon");
  assert.equal(ledger.canonicalStandard.thinking, "medium");
  assert.equal(ledger.canonicalStandard.writingProtocol, 2);
  assert.equal(ledger.canonicalStandard.roundsPerCase, 3);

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
  assert(
    readme.includes(expectedBar) && readme.includes(expectedLine),
    "README.md Mermaid chart drifted from pi/evals/ledger.json",
  );
  assert(
    evaluationsDoc.includes(expectedBar) &&
      evaluationsDoc.includes(expectedLine),
    "docs/evaluations.md Mermaid chart drifted from pi/evals/ledger.json",
  );
});

test("buildWritingEvalEntry enforces fixed canonical model and rejects drifted model or thinking level", async () => {
  const ledger = JSON.parse(
    await readFile(join(repo, "pi/evals/ledger.json"), "utf8"),
  );

  const canonicalReport = {
    dataset: "development",
    model: "google-ai-ultra/gemini-4-neon",
    thinking: "medium",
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
    report: canonicalReport,
    version: "0.8.0",
    baselineRef: "0.7.0",
    piVersion: "1.10.0",
    date: "2026-12-18",
  });
  assert.equal(entry.canonical, true);
  assert.equal(entry.wins, 10);
  assert.equal(entry.verdict, "improved-on-suite");

  assert.throws(
    () =>
      buildWritingEvalEntry({
        ledger,
        report: {
          ...canonicalReport,
          model: "google-ai-ultra/gemini-4-carbon",
        },
        version: "0.8.0",
        baselineRef: "0.7.0",
        piVersion: "1.10.0",
      }),
    /does not match canonicalStandard/,
  );

  const exploratory = buildWritingEvalEntry({
    ledger,
    report: { ...canonicalReport, thinking: "high" },
    version: "0.8.0",
    baselineRef: "0.7.0",
    piVersion: "1.10.0",
    allowNonCanonical: true,
  });
  assert.equal(exploratory.canonical, false);
});
