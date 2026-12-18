import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const DEFAULT_LEDGER_PATH = resolve(
  import.meta.dirname,
  "../pi/evals/ledger.json",
);

function assertCanonicalMatch({
  standard,
  piVersion,
  model,
  requestedThinking,
  providerThinkingLevel,
  rounds,
  protocol,
  requireProtocol = false,
  allowNonCanonical = false,
}) {
  const expectedRequested = standard.requestedThinking ?? standard.thinking;
  const expectedProvider = standard.providerThinkingLevel ?? expectedRequested;
  const isCanonical =
    model === standard.model &&
    requestedThinking === expectedRequested &&
    providerThinkingLevel === expectedProvider &&
    rounds === standard.roundsPerCase &&
    piVersion === standard.piVersion &&
    (!requireProtocol || protocol === standard.writingProtocol);

  if (!isCanonical && !allowNonCanonical) {
    throw new Error(
      `Run (${piVersion}, ${model}, requestedThinking=${requestedThinking}, providerThinkingLevel=${providerThinkingLevel}${requireProtocol ? `, protocol=${protocol}` : ""}, rounds=${rounds}) does not match canonicalStandard (${standard.piVersion}, ${standard.model}, requestedThinking=${expectedRequested}, providerThinkingLevel=${expectedProvider}${requireProtocol ? `, protocol=${standard.writingProtocol}` : ""}, rounds=${standard.roundsPerCase}). Pass --allow-non-canonical to record as an exploratory run.`,
    );
  }
  return isCanonical;
}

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
  const requestedThinking =
    report.requestedThinking ?? report.thinking ?? "off";
  const providerThinkingLevel =
    report.providerThinkingLevel ?? requestedThinking;
  const protocol = report.protocolVersion ?? report.protocol;
  const rounds = report.rounds;

  const isCanonical = assertCanonicalMatch({
    standard,
    piVersion,
    model,
    requestedThinking,
    providerThinkingLevel,
    rounds,
    protocol,
    requireProtocol: true,
    allowNonCanonical,
  });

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
    thinking: requestedThinking,
    requestedThinking,
    providerThinkingLevel,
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

export function buildContextSnapshotEntry({
  report,
  version,
  piVersion,
  date = new Date().toISOString().slice(0, 10),
}) {
  if (!version || typeof version !== "string") {
    throw new Error("version is required (e.g. 0.8.0)");
  }
  if (!report || typeof report !== "object") {
    throw new Error("Expected a parsed context benchmark report JSON object");
  }
  if (
    typeof report.firstTurnOverheadBytes !== "number" ||
    !Array.isArray(report.byExtensionContextRank) ||
    !report.prefixStability
  ) {
    throw new Error(
      "Context report missing required fields (firstTurnOverheadBytes, byExtensionContextRank, prefixStability)",
    );
  }

  return {
    version,
    date: report.date ?? date,
    piVersion: piVersion ?? report.piVersion ?? "1.10.0",
    bare: report.bare,
    stack: report.stack,
    firstTurnOverheadBytes: report.firstTurnOverheadBytes,
    measuredTokens: report.measuredTokens ?? null,
    systemPromptBreakdown: report.systemPromptBreakdown,
    netOnDemandSavingsBytes: report.netOnDemandSavingsBytes,
    onDemandBreakdown: report.onDemandBreakdown ?? null,
    byExtensionContextRank: report.byExtensionContextRank.map((row) => ({
      extension: row.extension,
      shortName: row.shortName,
      activeToolCount: row.activeToolCount,
      inactiveToolCount: row.inactiveToolCount,
      activeToolSchemaBytes: row.activeToolSchemaBytes,
      promptSnippetBytes: row.promptSnippetBytes,
      promptGuidelinesBytes: row.promptGuidelinesBytes,
      systemPromptAddedBytes: row.systemPromptAddedBytes,
      totalExtensionContextBytes: row.totalExtensionContextBytes,
      commandCount: row.commandCount,
    })),
    prefixStability: {
      intraSessionPrefixStable: report.prefixStability.intraSessionPrefixStable,
      intraSessionTurnsChecked: report.prefixStability.intraSessionTurnsChecked,
      crossSessionPrefixStable: report.prefixStability.crossSessionPrefixStable,
      crossProjectStaticPrefixPct:
        report.prefixStability.crossProjectStaticPrefixPct,
      firstDynamicByteOffset: report.prefixStability.firstDynamicByteOffset,
    },
    startupTiming: report.startupTiming ?? null,
  };
}

export function buildRoutingEvalEntry({
  ledger,
  report,
  version,
  baselineRef = "bare-pi",
  piVersion,
  date = new Date().toISOString().slice(0, 10),
  allowNonCanonical = false,
}) {
  if (!version || typeof version !== "string") {
    throw new Error("version is required (e.g. 0.8.0)");
  }
  if (!report || typeof report !== "object") {
    throw new Error("Expected a parsed routing-trigger report JSON object");
  }
  const standard = ledger.canonicalStandard;
  const model = report.model;
  const requestedThinking =
    report.requestedThinking ?? report.thinking ?? "off";
  const providerThinkingLevel =
    report.providerThinkingLevel ?? requestedThinking;
  const rounds = report.rounds ?? report.repeat ?? 1;
  const resolvedPiVersion = piVersion ?? report.piVersion ?? standard.piVersion;

  const isCanonical = assertCanonicalMatch({
    standard,
    piVersion: resolvedPiVersion,
    model,
    requestedThinking,
    providerThinkingLevel,
    rounds,
    allowNonCanonical,
  });

  return {
    version,
    baselineRef,
    date: report.date ?? date,
    suite: "routing-trigger",
    canonical: isCanonical,
    piVersion: resolvedPiVersion,
    model,
    thinking: requestedThinking,
    requestedThinking,
    providerThinkingLevel,
    rounds,
    datasetSha256: report.datasetSha256 ?? null,
    totalCases: report.totalCases,
    metrics: report.metrics,
    cacheMetrics: report.cacheMetrics ?? null,
    runtimeHealth: report.runtimeHealth ?? null,
    costUsd: report.costUsd ?? null,
  };
}

export function buildTaskAbEvalEntry({
  ledger,
  report,
  version,
  baselineRef = "bare-pi",
  piVersion,
  date = new Date().toISOString().slice(0, 10),
  allowNonCanonical = false,
}) {
  if (!version || typeof version !== "string") {
    throw new Error("version is required (e.g. 0.8.0)");
  }
  if (!report || typeof report !== "object") {
    throw new Error("Expected a parsed task-ab report JSON object");
  }
  const standard = ledger.canonicalStandard;
  const model = report.model;
  const requestedThinking =
    report.requestedThinking ?? report.thinking ?? "off";
  const providerThinkingLevel =
    report.providerThinkingLevel ?? requestedThinking;
  const rounds = report.rounds ?? report.repeat ?? 1;
  const resolvedPiVersion = piVersion ?? report.piVersion ?? standard.piVersion;

  const isCanonical = assertCanonicalMatch({
    standard,
    piVersion: resolvedPiVersion,
    model,
    requestedThinking,
    providerThinkingLevel,
    rounds,
    allowNonCanonical,
  });

  return {
    version,
    baselineRef,
    date: report.date ?? date,
    suite: "task-ab",
    canonical: isCanonical,
    piVersion: resolvedPiVersion,
    model,
    thinking: requestedThinking,
    requestedThinking,
    providerThinkingLevel,
    rounds,
    totalTasks: report.totalTasks,
    summary: report.summary,
    tasks: report.tasks ?? [],
  };
}

function detectReportType(report, explicitType) {
  if (explicitType) return explicitType;
  if (report.kind === "context-snapshot") return "context";
  if (report.suite === "routing-trigger" || report.kind === "routing-trigger") {
    return "routing-trigger";
  }
  if (report.suite === "task-ab" || report.kind === "task-ab") {
    return "task-ab";
  }
  return "writing";
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const args = process.argv.slice(2);
  let explicitType = null;
  let allowNonCanonical = false;
  let ledgerPath = DEFAULT_LEDGER_PATH;
  const positional = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--allow-non-canonical") allowNonCanonical = true;
    else if (arg === "--type" && args[i + 1]) explicitType = args[++i];
    else if (arg === "--ledger" && args[i + 1]) ledgerPath = resolve(args[++i]);
    else positional.push(arg);
  }

  const [reportPath, version, baselineRef = "bare-pi", piVersion = "1.10.0"] =
    positional;
  if (!reportPath || !version) {
    throw new Error(
      "Usage: node scripts/record-eval.mjs <report.json> <version> [baseline-ref] [pi-version] [--type context|routing-trigger|task-ab|writing] [--allow-non-canonical]",
    );
  }

  const ledger = JSON.parse(readFileSync(ledgerPath, "utf8"));
  if (!Array.isArray(ledger.contextSnapshots)) ledger.contextSnapshots = [];
  if (!Array.isArray(ledger.modelEvalRuns)) ledger.modelEvalRuns = [];

  const report = JSON.parse(readFileSync(resolve(reportPath), "utf8"));
  const reportType = detectReportType(report, explicitType);

  if (reportType === "context") {
    const entry = buildContextSnapshotEntry({
      report,
      version,
      piVersion,
    });
    const existingIdx = ledger.contextSnapshots.findIndex(
      (s) => s.version === entry.version && s.piVersion === entry.piVersion,
    );
    if (existingIdx >= 0) {
      ledger.contextSnapshots[existingIdx] = entry;
    } else {
      ledger.contextSnapshots.push(entry);
    }
    writeFileSync(ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
    console.log(
      `Recorded context snapshot for ${version} (Pi ${entry.piVersion}): overhead=${entry.firstTurnOverheadBytes}B, netOnDemandSavings=${entry.netOnDemandSavingsBytes}B`,
    );
  } else if (reportType === "routing-trigger") {
    const entry = buildRoutingEvalEntry({
      ledger,
      report,
      version,
      baselineRef,
      piVersion,
      allowNonCanonical,
    });
    ledger.modelEvalRuns.push(entry);
    writeFileSync(ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
    console.log(
      `Recorded ${entry.canonical ? "canonical" : "exploratory"} routing-trigger run for ${version} (${entry.model}, rounds=${entry.rounds})`,
    );
  } else if (reportType === "task-ab") {
    const entry = buildTaskAbEvalEntry({
      ledger,
      report,
      version,
      baselineRef,
      piVersion,
      allowNonCanonical,
    });
    ledger.modelEvalRuns.push(entry);
    writeFileSync(ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
    console.log(
      `Recorded ${entry.canonical ? "canonical" : "exploratory"} task-ab run for ${version} (${entry.model}, rounds=${entry.rounds})`,
    );
  } else {
    const entry = buildWritingEvalEntry({
      ledger,
      report,
      version,
      baselineRef,
      piVersion,
      allowNonCanonical,
    });
    ledger.modelEvalRuns.push(entry);
    writeFileSync(ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
    console.log(
      `Recorded ${entry.canonical ? "canonical" : "exploratory"} ${entry.suite} run for ${version} vs ${baselineRef}: verdict=${entry.verdict} (${entry.wins}W/${entry.ties}T/${entry.losses}L)`,
    );
  }
}
