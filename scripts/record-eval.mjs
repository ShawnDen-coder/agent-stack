import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const DEFAULT_LEDGER_PATH = resolve(
  import.meta.dirname,
  "../pi/evals/ledger.json",
);

export function buildWritingEvalEntry({
  ledger,
  report,
  version,
  baselineRef,
  piVersion,
  date = new Date().toISOString().slice(0, 10),
  allowNonCanonical = false,
}) {
  if (!version || typeof version !== "string") {
    throw new Error("version is required (e.g. 0.8.0)");
  }
  if (!baselineRef || typeof baselineRef !== "string") {
    throw new Error("baselineRef is required (e.g. 0.7.0 or commit SHA)");
  }
  if (!report || typeof report !== "object") {
    throw new Error("Expected a parsed writing eval score report JSON object");
  }
  const suiteName =
    report.dataset === "holdout"
      ? "writing-holdout"
      : report.dataset === "development"
        ? "writing-development"
        : report.suite;
  if (suiteName !== "writing-development" && suiteName !== "writing-holdout") {
    throw new Error(
      `Unsupported writing dataset/suite in report: ${String(suiteName)}`,
    );
  }

  const standard = ledger.canonicalStandard;
  const model = report.model;
  const thinking = report.thinking ?? "off";
  const protocol = report.protocolVersion ?? report.protocol;
  const rounds = report.rounds;

  const isCanonical =
    model === standard.model &&
    thinking === standard.thinking &&
    protocol === standard.writingProtocol &&
    rounds === standard.roundsPerCase &&
    piVersion === standard.piVersion;

  if (!isCanonical && !allowNonCanonical) {
    throw new Error(
      `Run (${piVersion}, ${model}, thinking=${thinking}, protocol=${protocol}, rounds=${rounds}) does not match canonicalStandard (${standard.piVersion}, ${standard.model}, thinking=${standard.thinking}, protocol=${standard.writingProtocol}, rounds=${standard.roundsPerCase}). Pass --allow-non-canonical to record as an exploratory run.`,
    );
  }

  const totals = report.totals ?? {
    wins: report.wins ?? 0,
    ties: report.ties ?? 0,
    losses: report.losses ?? 0,
    candidateCorrect: report.candidateCorrect ?? 0,
    baselineCorrect: report.baselineCorrect ?? 0,
    pairs: report.totalPairs ?? 0,
  };

  return {
    version,
    baselineRef,
    date,
    suite: suiteName,
    canonical: isCanonical,
    piVersion,
    model,
    thinking,
    protocolVersion: protocol,
    rounds,
    datasetSha256: report.datasetSha256 ?? null,
    verdict: report.verdict,
    wins: totals.wins,
    ties: totals.ties,
    losses: totals.losses,
    candidateCorrect: totals.candidateCorrect,
    baselineCorrect: totals.baselineCorrect,
    totalPairs: totals.pairs,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const allowNonCanonical = args.includes("--allow-non-canonical");
  const positional = args.filter((arg) => arg !== "--allow-non-canonical");
  const [reportPath, version, baselineRef, piVersion = "1.10.0"] = positional;
  if (!reportPath || !version || !baselineRef) {
    throw new Error(
      "Usage: node scripts/record-eval.mjs <score-report.json> <version> <baseline-ref> [pi-version] [--allow-non-canonical]",
    );
  }
  const ledger = JSON.parse(readFileSync(DEFAULT_LEDGER_PATH, "utf8"));
  const report = JSON.parse(readFileSync(resolve(reportPath), "utf8"));
  const entry = buildWritingEvalEntry({
    ledger,
    report,
    version,
    baselineRef,
    piVersion,
    allowNonCanonical,
  });
  ledger.modelEvalRuns.push(entry);
  writeFileSync(DEFAULT_LEDGER_PATH, `${JSON.stringify(ledger, null, 2)}\n`);
  console.log(
    `Recorded ${entry.canonical ? "canonical" : "exploratory"} ${entry.suite} run for ${version} vs ${baselineRef}: verdict=${entry.verdict} (${entry.wins}W/${entry.ties}T/${entry.losses}L)`,
  );
}
