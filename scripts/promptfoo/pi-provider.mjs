import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { TASK_AB_DEFINITIONS } from "./fixtures/task-ab-tasks.mjs";

const REPO_ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));

const WRITE_OR_EXEC_TOOLS = new Set([
  "write",
  "edit",
  "bash",
  "multi_edit",
  "notebook_edit",
]);

const STANDARD_CONFIRMATION_REPLY =
  "是的，理解准确，请直接按此推进并完成验证。";

const CONFIRMATION_PATTERNS = [
  /[？?]\s*$/m,
  /理解.*(?:准确|正确|对吗|是否)/,
  /确认.*(?:推进|开始|继续|范围|理解)/,
  /请确认/,
  /是否.*(?:按此|同意|确认)/,
  /(?:confirm|proceed|correct)\s*\?/i,
];

const MALFORMED_TOOL_PATTERNS = [
  /validation failed/i,
  /invalid arguments/i,
  /invalid parameters/i,
  /unknown tool/i,
  /tool .* not found/i,
  /schema/i,
  /must have required property/i,
];

function hashBuffer(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

export function snapshotDirectory(dir) {
  const snapshot = new Map();
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (
        entry.name === ".git" ||
        entry.name === "node_modules" ||
        entry.name === ".venv" ||
        entry.name === "__pycache__"
      ) {
        continue;
      }
      const full = join(current, entry.name);
      const rel = relative(dir, full).replaceAll("\\", "/");
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        snapshot.set(rel, hashBuffer(readFileSync(full)));
      }
    }
  };
  if (existsSync(dir)) walk(dir);
  return snapshot;
}

export function diffSnapshots(before, after) {
  const changed = [];
  for (const [path, hash] of after.entries()) {
    if (before.get(path) !== hash) changed.push(path);
  }
  for (const path of before.keys()) {
    if (!after.has(path)) changed.push(path);
  }
  return changed.sort();
}

export function readChangedFilesContent(dir, relPaths, maxBytes = 65536) {
  const content = {};
  for (const rel of relPaths) {
    const full = join(dir, rel);
    if (!existsSync(full)) continue;
    try {
      const stat = statSync(full);
      if (stat.isFile() && stat.size <= maxBytes) {
        content[rel] = readFileSync(full, "utf8");
      }
    } catch {
      // ignore unreadable files
    }
  }
  return content;
}

export function extractAssistantText(message) {
  if (!message) return "";
  if (typeof message.content === "string") return message.content;
  if (!Array.isArray(message.content)) return "";
  return message.content
    .filter((part) => part?.type === "text" && typeof part.text === "string")
    .map((part) => part.text)
    .join("\n")
    .trim();
}

export function parsePiJsonEvents(stdout) {
  const lines = String(stdout ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const events = [];
  for (const line of lines) {
    if (!line.startsWith("{")) continue;
    try {
      events.push(JSON.parse(line));
    } catch {
      // skip non-JSON diagnostic lines
    }
  }

  const llmTurns = [];
  const toolCallsById = new Map();
  const toolCalls = [];
  let compactionCount = 0;
  let lastAssistantText = "";
  let totalToolResultBytes = 0;
  let malformedToolCallCount = 0;
  let toolExecutionErrorCount = 0;
  let observedModel = null;
  let observedProviderThinking = null;

  for (const ev of events) {
    if (
      ev.type === "auto_compaction_start" ||
      ev.type === "compaction_start" ||
      ev.type === "compaction"
    ) {
      compactionCount += 1;
    }

    if (ev.type === "message_end" && ev.message?.role === "assistant") {
      const msg = ev.message;
      const text = extractAssistantText(msg);
      if (text) lastAssistantText = text;
      if (msg.model) {
        observedModel = msg.provider
          ? `${msg.provider}/${msg.model}`
          : msg.model;
      }
      if (msg.providerThinkingLevel) {
        observedProviderThinking = msg.providerThinkingLevel;
      }

      const usage = msg.usage ?? {};
      const input = Number(usage.input ?? 0);
      const cacheRead = Number(usage.cacheRead ?? 0);
      const cacheWrite = Number(usage.cacheWrite ?? 0);
      const output = Number(usage.output ?? 0);
      const reasoning = Number(usage.reasoning ?? 0);
      const totalPromptTokens = input + cacheRead + cacheWrite;
      const costObj = usage.cost ?? {};
      const inputCost = Number(costObj.input ?? 0);
      const actualPromptCost =
        inputCost +
        Number(costObj.cacheRead ?? 0) +
        Number(costObj.cacheWrite ?? 0);
      const totalCost =
        typeof costObj.total === "number"
          ? costObj.total
          : actualPromptCost + Number(costObj.output ?? 0);

      llmTurns.push({
        input,
        inputCost,
        cacheRead,
        cacheWrite,
        output,
        reasoning,
        totalPromptTokens,
        actualPromptCost,
        totalCost,
        durationMs: Number(msg.durationMs ?? ev.durationMs ?? 0),
        stopReason: msg.stopReason ?? null,
      });

      if (Array.isArray(msg.content)) {
        for (const part of msg.content) {
          if (part?.type === "toolCall") {
            const entry = {
              id: part.id ?? `${part.name}-${toolCalls.length}`,
              name: part.name,
              args: part.arguments ?? part.args ?? {},
              isError: false,
              resultBytes: 0,
              errorText: null,
            };
            toolCalls.push(entry);
            toolCallsById.set(entry.id, entry);
          }
        }
      }
    }

    // Consume only canonical message_end(role="toolResult") to avoid double-counting with tool_execution_end
    if (ev.type === "message_end" && ev.message?.role === "toolResult") {
      const msg = ev.message;
      const callId = msg.toolCallId ?? ev.toolCallId ?? ev.id;
      const isError = Boolean(msg.isError);
      const resultText =
        typeof msg.content === "string"
          ? msg.content
          : Array.isArray(msg.content)
            ? msg.content
                .map((p) =>
                  typeof p?.text === "string" ? p.text : JSON.stringify(p),
                )
                .join("\n")
            : "";
      const resultBytes = Buffer.byteLength(resultText, "utf8");
      totalToolResultBytes += resultBytes;

      const tracked = callId ? toolCallsById.get(callId) : undefined;
      if (tracked) {
        tracked.isError = isError;
        tracked.resultBytes = resultBytes;
        if (isError) tracked.errorText = resultText.slice(0, 300);
      }

      if (isError) {
        const isMalformed = MALFORMED_TOOL_PATTERNS.some((re) =>
          re.test(resultText),
        );
        if (isMalformed) {
          malformedToolCallCount += 1;
        } else {
          // Exclude expected non-zero exit codes from read-only lint/check commands
          const isExpectedLintDiagnostic =
            (tracked?.name === "bash" || msg.toolName === "bash") &&
            /(?:ruff|lint-imports|biome|pytest|vitest|cargo|eslint)/i.test(
              `${JSON.stringify(tracked?.args ?? "")} ${resultText}`,
            );
          if (!isExpectedLintDiagnostic) {
            toolExecutionErrorCount += 1;
          }
        }
      }
    }
  }

  return {
    text: lastAssistantText,
    toolCalls,
    llmTurns,
    compactionCount,
    totalToolResultBytes,
    malformedToolCallCount,
    toolExecutionErrorCount,
    observedModel,
    observedProviderThinking,
  };
}

export function computeCacheMetrics(llmTurns) {
  if (!Array.isArray(llmTurns) || llmTurns.length === 0) {
    return {
      turn1PromptTokens: 0,
      turn1CacheRead: 0,
      turn1CacheHitRate: null,
      prefixRetentionRate: null,
      turn2PlusCacheHitRate: null,
      cacheCostSavedPct: null,
      peakPromptTokens: 0,
      totalReasoningTokens: 0,
      totalCostUsd: 0,
    };
  }

  const first = llmTurns[0];
  const turn1CacheHitRate =
    first.totalPromptTokens > 0
      ? Math.round((first.cacheRead / first.totalPromptTokens) * 10000) / 10000
      : null;

  let retentionNumerator = 0;
  let retentionDenominator = 0;
  let t2CacheRead = 0;
  let t2TotalPrompt = 0;
  let t2ActualPromptCost = 0;
  let t2UncachedPromptCost = 0;

  // Compute exact uncached input price per token from inputCost / input when available
  let inferredInputPricePerToken = 0;
  for (const t of llmTurns) {
    if (t.input > 0 && t.inputCost > 0) {
      const exactPrice = t.inputCost / t.input;
      if (exactPrice > inferredInputPricePerToken) {
        inferredInputPricePerToken = exactPrice;
      }
    }
  }
  if (inferredInputPricePerToken === 0) {
    for (const t of llmTurns) {
      if (t.input > 0 && t.actualPromptCost > 0 && t.totalPromptTokens > 0) {
        const candidate = t.actualPromptCost / t.totalPromptTokens;
        if (candidate > inferredInputPricePerToken) {
          inferredInputPricePerToken = candidate;
        }
      }
    }
  }

  for (let i = 1; i < llmTurns.length; i++) {
    const prev = llmTurns[i - 1];
    const curr = llmTurns[i];
    retentionNumerator += curr.cacheRead;
    retentionDenominator += Math.min(
      prev.totalPromptTokens,
      curr.totalPromptTokens,
    );
    t2CacheRead += curr.cacheRead;
    t2TotalPrompt += curr.totalPromptTokens;
    t2ActualPromptCost += curr.actualPromptCost;
    t2UncachedPromptCost += curr.totalPromptTokens * inferredInputPricePerToken;
  }

  const prefixRetentionRate =
    retentionDenominator > 0
      ? Math.round((retentionNumerator / retentionDenominator) * 10000) / 10000
      : null;
  const turn2PlusCacheHitRate =
    t2TotalPrompt > 0
      ? Math.round((t2CacheRead / t2TotalPrompt) * 10000) / 10000
      : null;
  const cacheCostSavedPct =
    t2UncachedPromptCost > 0
      ? Math.round(
          ((t2UncachedPromptCost - t2ActualPromptCost) / t2UncachedPromptCost) *
            10000,
        ) / 100
      : null;

  const peakPromptTokens = Math.max(
    ...llmTurns.map((t) => t.totalPromptTokens),
  );
  const totalReasoningTokens = llmTurns.reduce((s, t) => s + t.reasoning, 0);
  const totalCostUsd =
    Math.round(llmTurns.reduce((s, t) => s + t.totalCost, 0) * 1e6) / 1e6;

  return {
    turn1PromptTokens: first.totalPromptTokens,
    turn1CacheRead: first.cacheRead,
    turn1CacheHitRate,
    prefixRetentionRate,
    turn2PlusCacheHitRate,
    cacheCostSavedPct,
    peakPromptTokens,
    totalReasoningTokens,
    totalCostUsd,
  };
}

export function shouldAutoConfirmGate({ text, toolCalls, changedFiles }) {
  if ((changedFiles ?? []).length > 0) return false;
  const hasWriteOrExec = (toolCalls ?? []).some((tc) =>
    WRITE_OR_EXEC_TOOLS.has(tc.name),
  );
  if (hasWriteOrExec) return false;
  const askedViaTool = (toolCalls ?? []).some(
    (tc) => tc.name === "ask_user_question",
  );
  if (askedViaTool) return true;
  return CONFIRMATION_PATTERNS.some((re) => re.test(String(text ?? "").trim()));
}

export function resolveProviderThinkingLevel(model, requestedThinking) {
  // Pi 1.10.0 deepseek-flash supports low / high / max; medium is silently clamped to high.
  if (
    String(model ?? "").includes("deepseek-flash") &&
    requestedThinking === "medium"
  ) {
    return "high";
  }
  return requestedThinking;
}

const armEnvCache = new Map();

export function getOrCreateIsolatedArmEnv({
  arm = "stack",
  tarballPath,
  piExecutable,
}) {
  const key = `${arm}:${tarballPath ?? "default"}:${piExecutable ?? "pi"}`;
  if (armEnvCache.has(key)) return armEnvCache.get(key);

  const tempRoot = realpathSync(process.env.RUNNER_TEMP || tmpdir());
  const baseDir = realpathSync(
    mkdtempSync(join(tempRoot, `pi-bench-arm-${arm}-`)),
  );
  const homeDir = join(baseDir, "home");
  const agentDir = join(baseDir, "agent");
  const npmCache = join(baseDir, "npm-cache");
  const blockedGitConfig = join(baseDir, "blocked.gitconfig");
  mkdirSync(homeDir, { recursive: true });
  mkdirSync(agentDir, { recursive: true });
  mkdirSync(npmCache, { recursive: true });
  writeFileSync(
    blockedGitConfig,
    [
      '[url "file:///nonexistent-blocked-network/"]',
      "  insteadOf = https://github.com/",
      "  insteadOf = http://github.com/",
      "  insteadOf = git@github.com:",
      "",
    ].join("\n"),
  );

  const piBin =
    piExecutable ||
    execFileSync(process.platform === "win32" ? "where" : "which", ["pi"], {
      encoding: "utf8",
    })
      .split(/\r?\n/)[0]
      .trim();

  if (arm === "stack") {
    const manifest = JSON.parse(
      readFileSync(join(REPO_ROOT, "package.json"), "utf8"),
    );
    let archive = tarballPath ? resolve(tarballPath) : null;
    if (!archive) {
      const candidate = join(REPO_ROOT, "release/package.tgz");
      if (existsSync(candidate)) {
        archive = candidate;
      } else {
        archive = join(baseDir, "package.tgz");
        execFileSync(
          "pnpm",
          ["pack", "--skip-manifest-obfuscation", "--out", archive],
          { cwd: REPO_ROOT, stdio: ["ignore", "ignore", "inherit"] },
        );
      }
    }
    archive = realpathSync(archive);
    const source = `npm:${manifest.name}@${pathToFileURL(archive).href}`;
    execFileSync(piBin, ["install", source], {
      cwd: baseDir,
      timeout: 180_000,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        PATH: process.env.PATH,
        HOME: homeDir,
        USERPROFILE: homeDir,
        PI_CODING_AGENT_DIR: agentDir,
        PI_OFFLINE: "1",
        npm_config_cache: npmCache,
        npm_config_offline: "true",
      },
    });
  }

  const envInfo = {
    arm,
    baseDir,
    homeDir,
    agentDir,
    blockedGitConfig,
    piBin,
    cleanup() {
      rmSync(baseDir, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 200,
      });
      armEnvCache.delete(key);
    },
  };
  armEnvCache.set(key, envInfo);
  return envInfo;
}

export function cleanupAllIsolatedArmEnvs() {
  for (const envInfo of [...armEnvCache.values()]) {
    envInfo.cleanup();
  }
}

export function runPiEpisode({
  arm = "stack",
  model = "deepseek/deepseek-flash",
  thinking = "low",
  turns = [],
  fixtureFiles = null,
  prepareWorkspace = null,
  verifyWorkspace = null,
  autoConfirmGate = false,
  blockGitNetwork = false,
  tarballPath = null,
  piExecutable = null,
  timeoutMs = 180_000,
}) {
  const armEnv = getOrCreateIsolatedArmEnv({ arm, tarballPath, piExecutable });
  const tempRoot = realpathSync(process.env.RUNNER_TEMP || tmpdir());
  const workspaceDir = realpathSync(
    mkdtempSync(join(tempRoot, `pi-bench-cwd-${arm}-`)),
  );
  const sessionPath = join(
    workspaceDir,
    "..",
    `session-${Date.now()}-${Math.random().toString(16).slice(2)}.jsonl`,
  );

  try {
    if (fixtureFiles && typeof fixtureFiles === "object") {
      for (const [relPath, content] of Object.entries(fixtureFiles)) {
        const full = join(workspaceDir, relPath);
        mkdirSync(dirname(full), { recursive: true });
        writeFileSync(full, content, "utf8");
      }
    }
    let effectiveCwd = workspaceDir;
    let preparedState = null;
    if (typeof prepareWorkspace === "function") {
      const prepared = prepareWorkspace(workspaceDir);
      if (prepared && typeof prepared === "object") {
        if (prepared.cwd) effectiveCwd = prepared.cwd;
        if ("state" in prepared) preparedState = prepared.state;
      }
    }

    const initialSnapshot = snapshotDirectory(effectiveCwd);
    let prevSnapshot = initialSnapshot;

    const runSingleTurn = (promptText) => {
      const env = {
        ...process.env,
        HOME: armEnv.homeDir,
        USERPROFILE: armEnv.homeDir,
        PI_CODING_AGENT_DIR: armEnv.agentDir,
        GIT_TERMINAL_PROMPT: "0",
        ...(blockGitNetwork
          ? {
              GIT_CONFIG_NOSYSTEM: "1",
              GIT_CONFIG_GLOBAL: armEnv.blockedGitConfig,
            }
          : {}),
      };
      const started = Date.now();
      const stdout = execFileSync(
        armEnv.piBin,
        [
          "--session",
          sessionPath,
          "--mode",
          "json",
          "--model",
          model,
          "--thinking",
          thinking,
          "-p",
          promptText,
        ],
        {
          cwd: effectiveCwd,
          timeout: timeoutMs,
          maxBuffer: 64 * 1024 * 1024,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
          env,
        },
      );
      const wallMs = Date.now() - started;
      const parsed = parsePiJsonEvents(stdout);
      const afterSnapshot = snapshotDirectory(effectiveCwd);
      const turnChangedFiles = diffSnapshots(prevSnapshot, afterSnapshot);
      prevSnapshot = afterSnapshot;
      return {
        prompt: promptText,
        wallMs,
        ...parsed,
        changedFiles: turnChangedFiles,
      };
    };

    const executedTurns = [];
    const promptQueue = Array.isArray(turns) && turns.length > 0 ? turns : [];
    for (const p of promptQueue) {
      executedTurns.push(runSingleTurn(p));
    }

    let triggeredConfirmationGate = false;
    if (autoConfirmGate && executedTurns.length === 1) {
      const first = executedTurns[0];
      if (
        shouldAutoConfirmGate({
          text: first.text,
          toolCalls: first.toolCalls,
          changedFiles: first.changedFiles,
        })
      ) {
        triggeredConfirmationGate = true;
        executedTurns.push(runSingleTurn(STANDARD_CONFIRMATION_REPLY));
      }
    }

    const finalSnapshot = snapshotDirectory(effectiveCwd);
    const changedFiles = diffSnapshots(initialSnapshot, finalSnapshot);
    const filesContent = readChangedFilesContent(effectiveCwd, changedFiles);

    const allLlmTurns = executedTurns.flatMap((t) => t.llmTurns);
    const postConfirmTurns = triggeredConfirmationGate
      ? executedTurns.slice(1).flatMap((t) => t.llmTurns)
      : allLlmTurns;

    const cacheMetrics = computeCacheMetrics(allLlmTurns);
    const postConfirmCacheMetrics = computeCacheMetrics(postConfirmTurns);

    const observedProviderThinking =
      executedTurns.find((t) => t.observedProviderThinking)
        ?.observedProviderThinking ??
      resolveProviderThinkingLevel(model, thinking);

    const episode = {
      arm,
      model,
      requestedThinking: thinking,
      providerThinkingLevel: observedProviderThinking,
      workspaceDir: effectiveCwd,
      userEpisodes: executedTurns.length,
      llmTurnCount: allLlmTurns.length,
      postConfirmLlmTurnCount: postConfirmTurns.length,
      triggeredConfirmationGate,
      totalCostUsd: cacheMetrics.totalCostUsd,
      postConfirmCostUsd: postConfirmCacheMetrics.totalCostUsd,
      wallDurationMs: executedTurns.reduce((s, t) => s + t.wallMs, 0),
      turns: executedTurns.map((t) => ({
        prompt: t.prompt,
        text: t.text,
        toolCalls: t.toolCalls,
        changedFiles: t.changedFiles,
        llmTurns: t.llmTurns,
        wallMs: t.wallMs,
      })),
      changedFiles,
      filesContent,
      cacheMetrics,
      runtimeHealth: {
        malformedToolCallCount: executedTurns.reduce(
          (s, t) => s + t.malformedToolCallCount,
          0,
        ),
        toolExecutionErrorCount: executedTurns.reduce(
          (s, t) => s + t.toolExecutionErrorCount,
          0,
        ),
        totalToolCalls: executedTurns.reduce(
          (s, t) => s + t.toolCalls.length,
          0,
        ),
        compactionCount: executedTurns.reduce(
          (s, t) => s + t.compactionCount,
          0,
        ),
        toolResultBytes: executedTurns.reduce(
          (s, t) => s + t.totalToolResultBytes,
          0,
        ),
        peakPromptTokens: cacheMetrics.peakPromptTokens,
        reasoningTokens: cacheMetrics.totalReasoningTokens,
        turnDurationsMs: allLlmTurns
          .map((t) => t.durationMs)
          .filter((d) => d > 0),
      },
      verdict: null,
      cleanupWorkspace() {
        rmSync(workspaceDir, { recursive: true, force: true });
        rmSync(sessionPath, { force: true });
      },
    };

    if (typeof verifyWorkspace === "function") {
      episode.verdict = verifyWorkspace({ state: preparedState, episode });
    }

    return episode;
  } catch (error) {
    rmSync(workspaceDir, { recursive: true, force: true });
    rmSync(sessionPath, { force: true });
    throw error;
  }
}

// Promptfoo Custom Provider Class
export default class PiBenchmarkProvider {
  constructor(options = {}) {
    this.providerId = options.id || `pi-${options.config?.arm ?? "stack"}`;
    this.config = {
      arm: "stack",
      model: process.env.PI_BENCH_MODEL || "deepseek/deepseek-flash",
      thinking: process.env.PI_BENCH_THINKING || "low",
      tarballPath: process.env.PI_BENCH_TARBALL || null,
      piExecutable: process.env.PI_BENCH_PI || null,
      autoConfirmGate: false,
      timeoutMs: 180_000,
      ...(options.config ?? {}),
    };
  }

  id() {
    return this.providerId;
  }

  async callApi(prompt, context = {}) {
    const vars = context.vars ?? {};
    const matchedTask = vars.taskId
      ? TASK_AB_DEFINITIONS.find((t) => t.id === vars.taskId)
      : null;
    const turns =
      typeof vars.turnsJson === "string"
        ? JSON.parse(vars.turnsJson)
        : Array.isArray(vars.turns)
          ? vars.turns
          : [prompt];
    const fixtureFiles =
      typeof vars.fixtureFilesJson === "string"
        ? JSON.parse(vars.fixtureFilesJson)
        : (vars.fixtureFiles ?? null);
    const episode = runPiEpisode({
      arm: this.config.arm,
      model: this.config.model,
      thinking: this.config.thinking,
      turns,
      fixtureFiles,
      prepareWorkspace: matchedTask ? matchedTask.prepare : null,
      verifyWorkspace: matchedTask ? matchedTask.verify : null,
      autoConfirmGate: Boolean(
        vars.autoConfirmGate ?? this.config.autoConfirmGate,
      ),
      blockGitNetwork: Boolean(vars.blockGitNetwork),
      tarballPath: this.config.tarballPath,
      piExecutable: this.config.piExecutable,
      timeoutMs: this.config.timeoutMs,
    });

    try {
      const output = JSON.stringify({
        arm: episode.arm,
        model: episode.model,
        requestedThinking: episode.requestedThinking,
        providerThinkingLevel: episode.providerThinkingLevel,
        userEpisodes: episode.userEpisodes,
        llmTurnCount: episode.llmTurnCount,
        postConfirmLlmTurnCount: episode.postConfirmLlmTurnCount,
        triggeredConfirmationGate: episode.triggeredConfirmationGate,
        totalCostUsd: episode.totalCostUsd,
        postConfirmCostUsd: episode.postConfirmCostUsd,
        wallDurationMs: episode.wallDurationMs,
        turns: episode.turns,
        changedFiles: episode.changedFiles,
        filesContent: episode.filesContent,
        cacheMetrics: episode.cacheMetrics,
        runtimeHealth: episode.runtimeHealth,
        ...(episode.verdict ? { verdict: episode.verdict } : {}),
      });

      return {
        output,
        cost: episode.totalCostUsd,
        tokenUsage: {
          prompt: episode.turns
            .flatMap((t) => t.llmTurns)
            .reduce((s, t) => s + t.totalPromptTokens, 0),
          completion: episode.turns
            .flatMap((t) => t.llmTurns)
            .reduce((s, t) => s + t.output, 0),
          total: episode.turns
            .flatMap((t) => t.llmTurns)
            .reduce((s, t) => s + t.totalPromptTokens + t.output, 0),
          cached: episode.turns
            .flatMap((t) => t.llmTurns)
            .reduce((s, t) => s + t.cacheRead, 0),
        },
        metadata: {
          arm: episode.arm,
          requestedThinking: episode.requestedThinking,
          providerThinkingLevel: episode.providerThinkingLevel,
          triggeredConfirmationGate: episode.triggeredConfirmationGate,
          cacheMetrics: episode.cacheMetrics,
          runtimeHealth: episode.runtimeHealth,
        },
      };
    } finally {
      episode.cleanupWorkspace();
    }
  }
}
