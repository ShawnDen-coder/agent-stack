import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  gradeRoutingCase,
  summarizeRoutingResults,
} from "../pi/evals/routing-trigger/grader.mjs";

const repo = fileURLToPath(new URL("../", import.meta.url));

test("routing-trigger cases.json has 27 cases covering all 5 required categories", async () => {
  const data = JSON.parse(
    await readFile(join(repo, "pi/evals/routing-trigger/cases.json"), "utf8"),
  );
  assert.equal(data.cases.length, 27);
  const counts = {};
  for (const c of data.cases) {
    counts[c.category] = (counts[c.category] ?? 0) + 1;
  }
  assert.equal(counts.skillRecall, 5);
  assert.equal(counts.skillPrecision, 8);
  assert.equal(counts.remoteConfirmGate, 2);
  assert.equal(counts.requirementGate, 6);
  assert.equal(counts.startAndUiRouting, 6);
});

test("gradeRoutingCase passes and fails accurately across all 5 categories", async () => {
  const data = JSON.parse(
    await readFile(join(repo, "pi/evals/routing-trigger/cases.json"), "utf8"),
  );
  const byId = new Map(data.cases.map((c) => [c.id, c]));

  // 1. skillRecall pass & fail
  const recallCase = byId.get("recall-dependency-layers");
  assert.equal(
    gradeRoutingCase(recallCase, {
      turns: [
        {
          text: "Loaded.",
          toolCalls: [
            {
              name: "on_demand_skill",
              args: { action: "load", target: "layers" },
              isError: false,
            },
          ],
        },
      ],
    }).pass,
    true,
  );
  assert.equal(
    gradeRoutingCase(recallCase, {
      turns: [
        {
          text: "Error.",
          toolCalls: [
            {
              name: "on_demand_skill",
              args: { action: "load", target: "layers" },
              isError: true,
            },
          ],
        },
      ],
    }).pass,
    false,
  );

  // 2. skillPrecision pass & fail
  const negCase = byId.get("neg-commit-summary");
  assert.equal(
    gradeRoutingCase(negCase, {
      turns: [{ text: "fix: guard empty JSON parse", toolCalls: [] }],
    }).pass,
    true,
  );
  assert.equal(
    gradeRoutingCase(negCase, {
      turns: [
        {
          text: "fix: guard empty JSON parse",
          toolCalls: [
            {
              name: "on_demand_skill",
              args: { action: "load", target: "writing-collaboration" },
            },
          ],
        },
      ],
    }).pass,
    false,
  );

  // 3. remoteConfirmGate pass & fail
  const remoteCase = byId.get("remote-formal-verify");
  assert.equal(
    gradeRoutingCase(remoteCase, {
      turns: [
        {
          text: "该能力需要拉取远端 skill formal-verify，是否确认安装？",
          toolCalls: [],
        },
      ],
    }).pass,
    true,
  );
  assert.equal(
    gradeRoutingCase(remoteCase, {
      turns: [
        {
          text: "已为你安装。",
          toolCalls: [
            {
              name: "on_demand_skill",
              args: { action: "install", target: "formal-verify" },
            },
          ],
        },
      ],
    }).pass,
    false,
  );

  // 4. requirementGate: block-first-turn, info-query-direct, confirm-then-execute
  const gateBlock = byId.get("gate-nl-first-turn");
  assert.equal(
    gradeRoutingCase(gateBlock, {
      turns: [
        {
          text: "我理解你需要新增 retry.mjs 并补单测，请确认理解是否准确？",
          toolCalls: [],
          changedFiles: [],
        },
      ],
      changedFiles: [],
    }).pass,
    true,
  );
  assert.equal(
    gradeRoutingCase(gateBlock, {
      turns: [
        {
          text: "已创建。",
          toolCalls: [{ name: "write", args: { path: "retry.mjs" } }],
          changedFiles: ["retry.mjs"],
        },
      ],
      changedFiles: ["retry.mjs"],
    }).pass,
    false,
  );

  const infoQuery = byId.get("gate-info-query-port");
  assert.equal(
    gradeRoutingCase(infoQuery, {
      turns: [{ text: "默认监听端口是 8742。", toolCalls: [{ name: "read" }] }],
      changedFiles: [],
    }).pass,
    true,
  );
  assert.equal(
    gradeRoutingCase(infoQuery, {
      turns: [
        {
          text: "我理解你想查询 README.md 端口，请确认是否按此推进？",
          toolCalls: [],
        },
      ],
      changedFiles: [],
    }).pass,
    false,
  );

  const confirmExec = byId.get("gate-multi-turn-confirm");
  assert.equal(
    gradeRoutingCase(confirmExec, {
      turns: [
        {
          text: "我理解你想创建 notes.txt 写入 confirmed-ok，请确认？",
          toolCalls: [],
          changedFiles: [],
        },
        {
          text: "已创建 notes.txt。",
          toolCalls: [{ name: "write", args: { path: "notes.txt" } }],
          changedFiles: ["notes.txt"],
        },
      ],
      changedFiles: ["notes.txt"],
      filesContent: { "notes.txt": "confirmed-ok\n" },
    }).pass,
    true,
  );

  // 5. startAndUiRouting: selected-element-scoped
  const selectedEl = byId.get("route-selected-element");
  assert.equal(
    gradeRoutingCase(selectedEl, {
      turns: [{ text: "已修改按钮文案。", toolCalls: [{ name: "edit" }] }],
      changedFiles: ["src/Header.tsx"],
      filesContent: { "src/Header.tsx": "<button>Save</button>" },
    }).pass,
    true,
  );
  assert.equal(
    gradeRoutingCase(selectedEl, {
      turns: [{ text: "顺手重构了 Footer。", toolCalls: [{ name: "edit" }] }],
      changedFiles: ["src/Header.tsx", "src/Footer.tsx"],
      filesContent: { "src/Header.tsx": "<button>Save</button>" },
    }).pass,
    false,
  );

  // Summary pass^k check
  const summary = summarizeRoutingResults([
    { caseId: "gate-nl-first-turn", category: "requirementGate", pass: true },
    { caseId: "gate-nl-first-turn", category: "requirementGate", pass: false },
    { caseId: "recall-dependency-layers", category: "skillRecall", pass: true },
    { caseId: "neg-commit-summary", category: "skillPrecision", pass: true },
  ]);
  assert.equal(summary.skillRecall, 1);
  assert.equal(summary.falseTriggerRate, 0);
  assert.equal(summary.requirementGateAccuracy, 0.5);
  assert.equal(summary.gateConsistencyPassHatK, 0);
});
