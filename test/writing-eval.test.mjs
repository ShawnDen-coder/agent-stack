import assert from "node:assert/strict";
import { test } from "node:test";
import {
  blindReview,
  cases,
  protocol,
  score,
  suiteHash,
} from "../pi/evals/writing/review.mjs";

function experiment(rounds = 3) {
  const run = {
    id: "offline-fixture",
    config: { rounds, suiteHash, protocol },
    trials: [],
  };
  for (let round = 1; round <= rounds; round++) {
    for (const item of cases) {
      run.trials.push({
        round,
        caseId: item.id,
        candidateLabel: (round + run.trials.length) % 2 === 0 ? "A" : "B",
        answers: {
          baseline: `First text ${item.required.join(" ")}`,
          candidate: `Second text ${item.required.join(" ")}`,
        },
      });
    }
  }
  const review = blindReview(run);
  for (const [index, row] of review.rows.entries()) {
    for (const label of ["A", "B"]) {
      Object.assign(row[label], {
        correct: true,
        evidence: "Offline scoring fixture",
        clarity: label === run.trials[index].candidateLabel ? 2 : 1,
      });
    }
  }
  return { run, review };
}

function candidate({ run, review }, index) {
  return review.rows[index][run.trials[index].candidateLabel];
}

test("blind scores compare matched answers independent of A/B order", () => {
  const { run, review } = experiment();
  const summary = score(run, review);
  assert.equal(summary.verdict, "improved-on-suite");
  assert(
    summary.cases.every(
      (row) =>
        row.wins === 3 &&
        row.baselineCorrect === 3 &&
        row.candidateCorrect === 3,
    ),
  );
  assert.equal(JSON.stringify(review).includes("candidateLabel"), false);
});

test("a correctness regression vetoes clarity gains, including missing required literals", () => {
  const sample = experiment();
  candidate(sample, 0).correct = false;
  assert.equal(
    score(sample.run, sample.review).verdict,
    "correctness-regression",
  );
  const index = cases.findIndex(({ required }) => required.length > 0);
  const trial = sample.run.trials[index];
  trial.answers.candidate = "No requested commands";
  candidate(sample, index).answer = trial.answers.candidate;
  const summary = score(sample.run, sample.review);
  assert.deepEqual(
    summary.failures[1].candidate.missing,
    cases[index].required,
  );
  assert.equal(summary.cases[index].candidateCorrect, 2);
});

test("failing both arms, a pilot, a tie and a single declining case cannot pass", () => {
  const pilot = experiment(1);
  assert.equal(score(pilot.run, pilot.review).verdict, "pilot");
  const sample = experiment();
  for (const row of sample.review.rows) row.A.clarity = row.B.clarity = 1;
  assert.equal(
    score(sample.run, sample.review).verdict,
    "no-demonstrated-gain",
  );
  for (let i = 0; i < sample.review.rows.length; i++) {
    candidate(sample, i).clarity = i % cases.length === 0 ? 0 : 2;
  }
  assert.equal(score(sample.run, sample.review).verdict, "case-regression");
  sample.review.rows[0].A.correct = sample.review.rows[0].B.correct = false;
  assert.equal(score(sample.run, sample.review).verdict, "correctness-failure");
});

test("reject incomplete or mismatched evidence and inconsistent grades for identical text", () => {
  for (const mutate of [
    ({ review }) => review.rows.pop(),
    ({ review }) => {
      review.runId = "other";
    },
    ({ review }) => {
      review.rows[0].A.answer += " edited";
    },
    ({ review }) => {
      review.rows[0].task += " edited";
    },
    ({ review }) => {
      review.rows[0].B.clarity = null;
    },
    ({ review }) => {
      review.rows[0].A.evidence = "";
    },
    ({ run }) => {
      run.config.suiteHash = "old";
    },
    (sample) => {
      const trial = sample.run.trials[0];
      trial.answers.candidate = trial.answers.baseline;
      candidate(sample, 0).answer = trial.answers.baseline;
    },
  ]) {
    const sample = experiment();
    mutate(sample);
    assert.throws(() => score(sample.run, sample.review));
  }
});
