import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export const cases = JSON.parse(
  readFileSync(new URL("./cases.json", import.meta.url), "utf8"),
);
export const digest = (text) => createHash("sha256").update(text).digest("hex");
export const suiteHash = digest(JSON.stringify(cases));
export const protocol = 1;

function blankRating(answer) {
  assert(typeof answer === "string" && answer.trim(), "Missing Pi answer");
  return { answer, correct: null, clarity: null, evidence: "" };
}

export function blindReview(run) {
  assert.equal(
    run.config.protocol,
    protocol,
    "Use the matching scoring protocol",
  );
  assert(Number.isSafeInteger(run.config.rounds) && run.config.rounds > 0);
  assert.equal(run.config.suiteHash, suiteHash, "Use the matching case suite");
  assert.equal(run.trials.length, cases.length * run.config.rounds);
  const rows = run.trials.map((trial, index) => {
    const item = cases[index % cases.length];
    assert.equal(trial.caseId, item.id);
    assert.equal(trial.round, Math.floor(index / cases.length) + 1);
    assert(["A", "B"].includes(trial.candidateLabel));
    const { baseline, candidate } = trial.answers;
    return {
      caseId: item.id,
      round: trial.round,
      task: item.task,
      correctness: item.correctness,
      clarity: item.clarity,
      A: blankRating(trial.candidateLabel === "A" ? candidate : baseline),
      B: blankRating(trial.candidateLabel === "B" ? candidate : baseline),
    };
  });
  return { runId: run.id, rows };
}

function gradedAnswer(rating, original, item) {
  assert.equal(rating.answer, original.answer, "Review text was edited");
  assert.equal(typeof rating.correct, "boolean", "Grade correctness first");
  assert([0, 1, 2].includes(rating.clarity), "Grade clarity from 0 to 2");
  assert(
    typeof rating.evidence === "string" && rating.evidence.trim(),
    "Cite evidence for each answer",
  );
  const missing = item.required.filter((term) => !rating.answer.includes(term));
  return { ...rating, correct: rating.correct && !missing.length, missing };
}

export function score(run, review) {
  const original = blindReview(run);
  assert.equal(review.runId, run.id, "Review belongs to another run");
  assert.equal(review.rows.length, original.rows.length, "Incomplete review");
  const results = cases.map(({ id }) => ({
    id,
    wins: 0,
    ties: 0,
    losses: 0,
    baselineCorrect: 0,
    candidateCorrect: 0,
  }));
  const failures = [];
  let correctnessRegression = false;
  for (const [index, row] of review.rows.entries()) {
    const { A, B, ...context } = row;
    const {
      A: originalA,
      B: originalB,
      ...originalContext
    } = original.rows[index];
    assert.deepEqual(context, originalContext, "Task or rubric changed");
    const item = cases[index % cases.length];
    const ratedA = gradedAnswer(A, originalA, item);
    const ratedB = gradedAnswer(B, originalB, item);
    if (A.answer === B.answer) {
      assert(
        A.correct === B.correct && A.clarity === B.clarity,
        "Identical answers need consistent grades",
      );
    }
    const [candidate, baseline] =
      run.trials[index].candidateLabel === "A"
        ? [ratedA, ratedB]
        : [ratedB, ratedA];
    const result = results[index % cases.length];
    result.baselineCorrect += Number(baseline.correct);
    result.candidateCorrect += Number(candidate.correct);
    if (!candidate.correct || !baseline.correct) {
      failures.push({
        caseId: item.id,
        round: row.round,
        baseline: {
          correct: baseline.correct,
          missing: baseline.missing,
          evidence: baseline.evidence,
        },
        candidate: {
          correct: candidate.correct,
          missing: candidate.missing,
          evidence: candidate.evidence,
        },
      });
    }
    if (baseline.correct && !candidate.correct) correctnessRegression = true;
    // A correct answer outranks an incorrect answer at every clarity grade.
    const value = (answer) => (answer.correct ? 1 + answer.clarity : 0);
    const change = value(candidate) - value(baseline);
    if (change > 0) result.wins++;
    else if (change < 0) result.losses++;
    else result.ties++;
  }
  const { rounds } = run.config;
  const positiveCases = results.filter((row) => row.wins > row.losses).length;
  let verdict = "no-demonstrated-gain";
  if (correctnessRegression) verdict = "correctness-regression";
  else if (results.some((row) => row.candidateCorrect < rounds))
    verdict = "correctness-failure";
  else if (rounds < 3) verdict = "pilot";
  else if (results.some((row) => row.losses > row.wins))
    verdict = "case-regression";
  else if (positiveCases >= Math.ceil(cases.length / 2))
    verdict = "improved-on-suite";
  return { runId: run.id, ...run.config, verdict, cases: results, failures };
}
