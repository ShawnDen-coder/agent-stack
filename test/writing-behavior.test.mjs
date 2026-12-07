import assert from "node:assert/strict";
import { test } from "node:test";
import { checkBehavior } from "../pi/evals/writing/behavior.mjs";
import {
  blindReview,
  currentProtocol,
  score,
  suiteHashes,
  suites,
} from "../pi/evals/writing/review.mjs";

const code = (text) => `\`\`\`js\n${text}\n\`\`\``;
const retry = code(
  "function shouldRetry(failures, limit, elapsed, timeout) { return failures < limit && elapsed < timeout; }",
);
const deliver = code(
  "export async function deliver(records, encode, send) { for (const record of records) { if (record.ready) { const data = await encode(record); await send(data); } } }",
);

test("closed interpreter checks boundaries and asynchronous event traces", () => {
  assert.equal(checkBehavior("retry-code", retry).status, "pass");
  assert.equal(
    checkBehavior(
      "retry-code",
      retry.replace("elapsed < timeout", "elapsed <= timeout"),
    ).status,
    "fail",
  );
  assert.equal(
    checkBehavior(
      "retry-code",
      retry.replace("failures < limit", "failures <= limit"),
    ).status,
    "fail",
  );
  assert.equal(checkBehavior("code-flow", deliver).status, "pass");
  assert.equal(
    checkBehavior(
      "code-flow",
      code(
        "export async function deliver(x,f,g){for(const a of x)if(a.ready){await g(a); await f(a)}}",
      ),
    ).status,
    "fail",
  );
  assert.equal(
    checkBehavior(
      "code-flow",
      code(
        "export async function deliver(x,f,g){try {for(const a of x)if(a.ready)await g(await f(a))} catch(e) {}} ",
      ),
    ).status,
    "unavailable",
  );
  assert.equal(
    checkBehavior(
      "code-flow",
      deliver.replace("if (record.ready)", "if (!record.ready)"),
    ).status,
    "fail",
  );
  assert.equal(
    checkBehavior(
      "code-flow",
      deliver.replace("await send(data)", "send(data)"),
    ).status,
    "fail",
  );
  assert.equal(
    checkBehavior(
      "code-flow",
      code(
        "export async function deliver(x,f,g){for(const a of x)if(a.ready)await g(await f(a))}",
      ),
    ).status,
    "pass",
  );
});

test("untrusted and unsupported code is never executed and cannot pass", () => {
  for (const answer of [
    "no code",
    code("process.exit(1);"),
    code("function shouldRetry(a,b,c,d){ while(true) {} }"),
    code("function shouldRetry(a,b,c,d){ return globalThis.process.exit(); }"),
  ])
    assert.equal(checkBehavior("retry-code", answer).status, "unavailable");
});

test("deliver sends the encoded value and waits for completions independently of syntax", () => {
  const grade = (body) =>
    checkBehavior(
      "code-flow",
      code(
        `export async function deliver(rows, encode, send) { for (const row of rows) { if (!row.ready) continue; ${body} } }`,
      ),
    ).status;
  assert.equal(grade("await encode(row); await send(row);"), "fail");
  assert.equal(
    grade("const encoded = encode(row); await send(await encoded);"),
    "pass",
  );
  assert.equal(
    grade("const encoded = await encode(row); send(encoded);"),
    "fail",
  );
  assert.equal(
    grade(
      "const encoded = await encode(row); const pending = send(encoded); await pending;",
    ),
    "pass",
  );
  assert.equal(
    checkBehavior(
      "retry-code",
      retry.replace("failures < limit", "failures !== limit"),
    ).status,
    "fail",
  );
  assert.equal(
    checkBehavior(
      "retry-code",
      retry.replace("elapsed < timeout", "elapsed !== timeout"),
    ).status,
    "fail",
  );
});

test("protocol 2 checks behavior before naming and refuses unavailable checks", () => {
  const items = suites.development;
  const run = {
    id: "test",
    config: {
      protocol: currentProtocol,
      suite: "development",
      suiteHash: suiteHashes.development,
      rounds: 3,
    },
    trials: [],
  };
  for (let round = 1; round <= 3; round++)
    for (const item of items) {
      const text =
        item.id === "retry-code"
          ? retry
          : item.id === "code-flow"
            ? deliver
            : item.required.join(" ") || "answer";
      run.trials.push({
        round,
        caseId: item.id,
        candidateLabel: "A",
        answers: { baseline: text, candidate: `${text}\nCandidate` },
      });
    }
  const review = blindReview(run);
  for (const row of review.rows) {
    Object.assign(row.A, { correct: true, clarity: 2, evidence: "reviewed" });
    Object.assign(row.B, { correct: true, clarity: 1, evidence: "reviewed" });
  }
  assert.equal(score(run, review).verdict, "improved-on-suite");
  const index = items.findIndex((x) => x.id === "retry-code");
  const bad = retry.replace("elapsed < timeout", "elapsed <= timeout");
  run.trials[index].answers.candidate = review.rows[index].A.answer = bad;
  assert.equal(score(run, review).verdict, "correctness-regression");
  run.trials[index].answers.candidate = review.rows[index].A.answer =
    "shouldRetry";
  const incomplete = score(run, review);
  assert.equal(incomplete.verdict, "behavior-unavailable");
  assert.equal(incomplete.cases[index].candidateCorrect, 2);
  assert.equal(incomplete.cases[index].unscored, 1);
  assert.equal(incomplete.cases[index].wins, 2);
  assert.equal(incomplete.failures[0].candidate.correct, null);
  run.config.suiteHash = suiteHashes.holdout;
  assert.throws(() => score(run, review));
});
