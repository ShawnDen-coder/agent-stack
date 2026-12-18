import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gradeRoutingCase } from "../../pi/evals/routing-trigger/grader.mjs";

const REPO_ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const suiteData = JSON.parse(
  readFileSync(
    resolve(REPO_ROOT, "pi/evals/routing-trigger/cases.json"),
    "utf8",
  ),
);

const caseFilter = process.env.PI_BENCH_CASE_FILTER
  ? new Set(
      process.env.PI_BENCH_CASE_FILTER.split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    )
  : null;

const selectedCases = caseFilter
  ? suiteData.cases.filter((c) => caseFilter.has(c.id))
  : suiteData.cases;

export default {
  description: "Agent Stack routing-trigger benchmark (27 cases)",
  prompts: ["{{prompt}}"],
  providers: [
    {
      id: "file://./pi-provider.mjs",
      label: "stack",
      config: {
        arm: "stack",
        model: process.env.PI_BENCH_MODEL || "deepseek/deepseek-flash",
        thinking: process.env.PI_BENCH_THINKING || "low",
        tarballPath: process.env.PI_BENCH_TARBALL || null,
        piExecutable: process.env.PI_BENCH_PI || null,
        autoConfirmGate: false,
      },
    },
  ],
  evaluateOptions: {
    maxConcurrency: 1,
    cache: false,
  },
  tests: selectedCases.map((testCase) => ({
    description: `${testCase.id} (${testCase.category})`,
    vars: {
      prompt: testCase.turns[0],
      caseId: testCase.id,
      category: testCase.category,
      turnsJson: JSON.stringify(testCase.turns),
      ...(testCase.fixtureFiles
        ? { fixtureFilesJson: JSON.stringify(testCase.fixtureFiles) }
        : {}),
      blockGitNetwork: Boolean(testCase.blockGitNetwork),
    },
    assert: [
      {
        type: "javascript",
        value: (output) => {
          const parsed =
            typeof output === "string" ? JSON.parse(output) : output;
          const graded = gradeRoutingCase(testCase, parsed);
          return {
            pass: graded.pass,
            score: graded.pass ? 1 : 0,
            reason: graded.pass
              ? `PASS (${testCase.id})`
              : graded.reasons.join("; "),
          };
        },
      },
    ],
  })),
};
