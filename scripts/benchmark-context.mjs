import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));

export const ON_DEMAND_BUNDLED_SKILLS = [
  {
    name: "dependency-layers",
    skillRelPath: "pi/skills/dependency-layers/SKILL.md",
  },
  {
    name: "liquid-glass-design-spec",
    skillRelPath: "pi/skills/liquid-glass-design-spec/SKILL.md",
  },
  {
    name: "writing-collaboration",
    skillRelPath: "pi/skills/writing-collaboration/SKILL.md",
  },
  {
    name: "modern-web-guidance",
    skillRelPath:
      "node_modules/modern-web-guidance/skills/modern-web-guidance/SKILL.md",
  },
  {
    name: "chrome-extensions",
    skillRelPath:
      "node_modules/modern-web-guidance/skills/chrome-extensions/SKILL.md",
  },
];

export function utf8Bytes(text) {
  return Buffer.byteLength(text ?? "", "utf8");
}

export function computeMedian(values) {
  if (!Array.isArray(values) || values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 100) / 100;
}

export function computeByteDiffOffset(a, b) {
  const bufA = Buffer.from(a ?? "", "utf8");
  const bufB = Buffer.from(b ?? "", "utf8");
  const limit = Math.min(bufA.length, bufB.length);
  for (let i = 0; i < limit; i++) {
    if (bufA[i] !== bufB[i]) return i;
  }
  return bufA.length === bufB.length ? bufA.length : limit;
}

export function summarizeStringDiff(a, b) {
  const offset = computeByteDiffOffset(a, b);
  const bufA = Buffer.from(a ?? "", "utf8");
  const bufB = Buffer.from(b ?? "", "utf8");
  if (offset === bufA.length && bufA.length === bufB.length) return null;
  const start = Math.max(0, offset - 40);
  const snippetA = bufA
    .subarray(start, Math.min(bufA.length, offset + 80))
    .toString("utf8");
  const snippetB = bufB
    .subarray(start, Math.min(bufB.length, offset + 80))
    .toString("utf8");
  return {
    firstDiffByteOffset: offset,
    lengthA: bufA.length,
    lengthB: bufB.length,
    snippetA,
    snippetB,
  };
}

function normalizePath(p) {
  return String(p ?? "").replaceAll("\\", "/");
}

export function extractFrontmatterDescription(skillMarkdown) {
  const match = skillMarkdown.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return "";
  const lines = match[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const descMatch = line.match(/^description:\s*(.*)$/);
    if (!descMatch) continue;
    let value = descMatch[1].trim();
    if (value === ">" || value === "|" || value === ">-" || value === "|-") {
      const block = [];
      for (let j = i + 1; j < lines.length; j++) {
        if (/^\s+/.test(lines[j])) block.push(lines[j].trim());
        else break;
      }
      value = block.join(" ");
    } else {
      value = value.replace(/^["']|["']$/g, "");
    }
    return value.trim();
  }
  return "";
}

export function extractRenderedToolSnippets(systemPrompt) {
  const map = new Map();
  const toolsBlockMatch = (systemPrompt ?? "").match(
    /<tools>([\s\S]*?)<\/tools>/,
  );
  const block = toolsBlockMatch ? toolsBlockMatch[1] : (systemPrompt ?? "");
  for (const line of block.split(/\r?\n/)) {
    const m = line.match(/^\s*-\s+([A-Za-z0-9_.-]+):\s+(.+)$/);
    if (m) {
      map.set(m[1], line.trim());
    }
  }
  return map;
}

export function extractCodingMdOnDemandRuleBytes(codingMd) {
  const paragraphs = codingMd.split(/\r?\n\r?\n/);
  const matched = paragraphs.filter((p) => p.includes("on_demand_skill"));
  return matched.reduce((sum, p) => sum + utf8Bytes(p), 0);
}

export function computeNetOnDemandSavings({
  pkgRoot,
  codingMd,
  stackCapture,
  onDemandSkills = ON_DEMAND_BUNDLED_SKILLS,
}) {
  let residentCatalogXmlBytes = 0;
  const perSkillCatalogBytes = {};
  for (const skill of onDemandSkills) {
    const absPath = join(pkgRoot, skill.skillRelPath);
    const md = existsSync(absPath) ? readFileSync(absPath, "utf8") : "";
    const description = extractFrontmatterDescription(md);
    const xmlEntry = [
      "  <skill>",
      `    <name>${skill.name}</name>`,
      `    <description>${description}</description>`,
      `    <location>${absPath}</location>`,
      "  </skill>",
    ].join("\n");
    const bytes = utf8Bytes(xmlEntry);
    perSkillCatalogBytes[skill.name] = bytes;
    residentCatalogXmlBytes += bytes;
  }

  const onDemandTool = (stackCapture.activeTools ?? []).find(
    (t) => t.name === "on_demand_skill",
  );
  const onDemandMeta = (stackCapture.allTools ?? []).find(
    (t) => t.name === "on_demand_skill",
  );
  const renderedSnippets = extractRenderedToolSnippets(
    stackCapture.systemPrompt,
  );
  const toolSchemaBytes = onDemandTool
    ? utf8Bytes(JSON.stringify(onDemandTool))
    : 0;
  const promptSnippetBytes = utf8Bytes(
    renderedSnippets.get("on_demand_skill") ??
      onDemandMeta?.promptSnippet ??
      "",
  );
  const promptGuidelinesBytes = (onDemandMeta?.promptGuidelines ?? []).reduce(
    (sum, g) => sum + utf8Bytes(g),
    0,
  );
  const codingMdRuleBytes = extractCodingMdOnDemandRuleBytes(codingMd);
  const onDemandMechanismBytes =
    toolSchemaBytes +
    promptSnippetBytes +
    promptGuidelinesBytes +
    codingMdRuleBytes;

  return {
    residentCatalogXmlBytes,
    perSkillCatalogBytes,
    onDemandMechanismBytes,
    breakdown: {
      toolSchemaBytes,
      promptSnippetBytes,
      promptGuidelinesBytes,
      codingMdRuleBytes,
    },
    netOnDemandSavingsBytes: residentCatalogXmlBytes - onDemandMechanismBytes,
  };
}

export function computeExtensionContextRank({
  declaredExtensions,
  pkgRoot,
  codingMd,
  stackCapture,
}) {
  const activeToolMap = new Map(
    (stackCapture.activeTools ?? []).map((t) => [t.name, t]),
  );
  const renderedSnippets = extractRenderedToolSnippets(
    stackCapture.systemPrompt,
  );
  const allTools = stackCapture.allTools ?? [];
  const commands = stackCapture.commands ?? [];
  const normalizedPkgRoot = normalizePath(pkgRoot);

  const matchExtension = (sourcePath, entryRel) => {
    if (!sourcePath) return false;
    const normSource = normalizePath(sourcePath);
    const relClean = entryRel.replace(/^\.\//, "");
    const absEntry = normalizePath(join(pkgRoot, relClean));
    if (normSource === absEntry || normSource.endsWith(`/${relClean}`)) {
      return true;
    }
    // Match package directory for bundled extensions (e.g. node_modules/pi-subagents/...)
    if (relClean.startsWith("node_modules/")) {
      const parts = relClean.split("/");
      const pkgPrefix = parts[1].startsWith("@")
        ? `node_modules/${parts[1]}/${parts[2]}/`
        : `node_modules/${parts[1]}/`;
      if (
        normSource.includes(`/${pkgPrefix}`) ||
        normSource.startsWith(`${normalizedPkgRoot}/${pkgPrefix}`)
      ) {
        return true;
      }
    }
    return false;
  };

  const rows = declaredExtensions.map((entryRel) => {
    const extTools = allTools.filter((t) =>
      matchExtension(t.sourceInfo?.path, entryRel),
    );
    const extCommands = commands.filter((c) =>
      matchExtension(c.sourceInfo?.path, entryRel),
    );

    let activeToolCount = 0;
    let inactiveToolCount = 0;
    let activeToolSchemaBytes = 0;
    let promptSnippetBytes = 0;
    let promptGuidelinesBytes = 0;
    const activeToolNames = [];
    const inactiveToolNames = [];

    for (const tool of extTools) {
      const activeDecl = activeToolMap.get(tool.name);
      if (activeDecl) {
        activeToolCount += 1;
        activeToolNames.push(tool.name);
        activeToolSchemaBytes += utf8Bytes(JSON.stringify(activeDecl));
        promptSnippetBytes += utf8Bytes(
          renderedSnippets.get(tool.name) ?? tool.promptSnippet ?? "",
        );
        promptGuidelinesBytes += (tool.promptGuidelines ?? []).reduce(
          (sum, g) => sum + utf8Bytes(g),
          0,
        );
      } else {
        inactiveToolCount += 1;
        inactiveToolNames.push(tool.name);
      }
    }

    const isCodingAgent = entryRel.endsWith("pi/extensions/coding-agent.ts");
    const systemPromptAddedBytes =
      isCodingAgent &&
      (stackCapture.systemPrompt ?? "").includes(codingMd.trim())
        ? utf8Bytes(`\n\n${codingMd}`)
        : 0;

    const totalExtensionContextBytes =
      activeToolSchemaBytes +
      promptSnippetBytes +
      promptGuidelinesBytes +
      systemPromptAddedBytes;

    return {
      extension: entryRel,
      shortName: entryRel.startsWith("./node_modules/")
        ? entryRel
            .replace("./node_modules/", "")
            .split("/")
            .slice(0, entryRel.includes("/@") ? 2 : 1)
            .join("/")
        : basename(entryRel),
      activeToolCount,
      inactiveToolCount,
      activeToolSchemaBytes,
      promptSnippetBytes,
      promptGuidelinesBytes,
      systemPromptAddedBytes,
      totalExtensionContextBytes,
      commandCount: extCommands.length,
      activeTools: activeToolNames,
      inactiveTools: inactiveToolNames,
    };
  });

  rows.sort(
    (a, b) =>
      b.totalExtensionContextBytes - a.totalExtensionContextBytes ||
      a.extension.localeCompare(b.extension),
  );
  return rows;
}

export function extractAvailableSkillsSectionBytes(systemPrompt) {
  const match = (systemPrompt ?? "").match(
    /<available_skills>[\s\S]*?<\/available_skills>/,
  );
  return match ? utf8Bytes(match[0]) : 0;
}

export function analyzeContextCaptures({
  bareTurn1,
  stackTurn1,
  stackIntraSessionTurns,
  stackCrossSessionTurn1,
  stackOtherProjectTurn1,
  declaredExtensions,
  pkgRoot,
  codingMd,
  projectAgentsMd,
  timings,
}) {
  const bareTotalBytes =
    bareTurn1.systemPromptBytes + bareTurn1.activeToolSchemaBytes;
  const stackTotalBytes =
    stackTurn1.systemPromptBytes + stackTurn1.activeToolSchemaBytes;
  const firstTurnOverheadBytes = stackTotalBytes - bareTotalBytes;

  const byExtensionContextRank = computeExtensionContextRank({
    declaredExtensions,
    pkgRoot,
    codingMd,
    stackCapture: stackTurn1,
  });

  const firstDynamicByteOffset = computeByteDiffOffset(
    stackTurn1.systemPrompt,
    stackOtherProjectTurn1.systemPrompt,
  );
  const crossProjectStaticPrefixPct =
    stackTurn1.systemPromptBytes > 0
      ? Math.round(
          (firstDynamicByteOffset / stackTurn1.systemPromptBytes) * 10000,
        ) / 100
      : 0;

  const projectAgentsMdBytes = (stackTurn1.systemPrompt ?? "").includes(
    projectAgentsMd.trim(),
  )
    ? utf8Bytes(projectAgentsMd)
    : 0;
  const codingMdBytes = (stackTurn1.systemPrompt ?? "").includes(
    codingMd.trim(),
  )
    ? utf8Bytes(codingMd)
    : 0;
  const bareSkillsCatalogBytes = extractAvailableSkillsSectionBytes(
    bareTurn1.systemPrompt,
  );
  const stackSkillsCatalogBytes = extractAvailableSkillsSectionBytes(
    stackTurn1.systemPrompt,
  );
  const residentSkillsCatalogBytes = Math.max(
    0,
    stackSkillsCatalogBytes - bareSkillsCatalogBytes,
  );
  const piBaseBytes = Math.max(
    0,
    bareTurn1.systemPromptBytes - projectAgentsMdBytes - bareSkillsCatalogBytes,
  );
  const otherDeltaBytes =
    stackTurn1.systemPromptBytes -
    bareTurn1.systemPromptBytes -
    codingMdBytes -
    residentSkillsCatalogBytes;

  const netOnDemand = computeNetOnDemandSavings({
    pkgRoot,
    codingMd,
    stackCapture: stackTurn1,
  });

  const intraSessionPrefixStable =
    stackIntraSessionTurns.length >= 3 &&
    stackIntraSessionTurns.every(
      (t) => t.prefixSha256 === stackIntraSessionTurns[0].prefixSha256,
    );
  const intraSessionDiff = intraSessionPrefixStable
    ? null
    : summarizeStringDiff(
        stackIntraSessionTurns[0]?.systemPrompt ?? "",
        stackIntraSessionTurns.find(
          (t) => t.prefixSha256 !== stackIntraSessionTurns[0]?.prefixSha256,
        )?.systemPrompt ?? "",
      );

  const crossSessionPrefixStable =
    stackTurn1.prefixSha256 === stackCrossSessionTurn1.prefixSha256;
  const crossSessionDiff = crossSessionPrefixStable
    ? null
    : summarizeStringDiff(
        stackTurn1.systemPrompt,
        stackCrossSessionTurn1.systemPrompt,
      );

  const bareColdStartMedianMs = computeMedian(timings?.bareColdMs ?? []);
  const stackColdStartMedianMs = computeMedian(timings?.stackColdMs ?? []);
  const bareWarmTurnMedianMs = computeMedian(timings?.bareWarmMs ?? []);
  const stackWarmTurnMedianMs = computeMedian(timings?.stackWarmMs ?? []);

  return {
    bare: {
      systemPromptBytes: bareTurn1.systemPromptBytes,
      activeToolSchemaBytes: bareTurn1.activeToolSchemaBytes,
      activeToolCount: bareTurn1.activeToolCount,
      declaredToolCount: (bareTurn1.allTools ?? []).length,
      totalBytes: bareTotalBytes,
      prefixSha256: bareTurn1.prefixSha256,
    },
    stack: {
      systemPromptBytes: stackTurn1.systemPromptBytes,
      activeToolSchemaBytes: stackTurn1.activeToolSchemaBytes,
      activeToolCount: stackTurn1.activeToolCount,
      declaredToolCount: (stackTurn1.allTools ?? []).length,
      inactiveToolCount: Math.max(
        0,
        (stackTurn1.allTools ?? []).length - stackTurn1.activeToolCount,
      ),
      totalBytes: stackTotalBytes,
      prefixSha256: stackTurn1.prefixSha256,
    },
    firstTurnOverheadBytes,
    measuredTokens: null,
    systemPromptBreakdown: {
      piBaseBytes,
      codingMdBytes,
      residentSkillsCatalogBytes,
      projectAgentsMdBytes,
      otherDeltaBytes,
      firstDynamicByteOffset,
    },
    netOnDemandSavingsBytes: netOnDemand.netOnDemandSavingsBytes,
    onDemandBreakdown: netOnDemand,
    byExtensionContextRank,
    prefixStability: {
      intraSessionPrefixStable,
      intraSessionTurnsChecked: stackIntraSessionTurns.length,
      intraSessionDiff,
      crossSessionPrefixStable,
      crossSessionDiff,
      crossProjectStaticPrefixPct,
      firstDynamicByteOffset,
    },
    startupTiming: {
      bareColdStartMedianMs,
      stackColdStartMedianMs,
      coldStartOverheadMs:
        bareColdStartMedianMs !== null && stackColdStartMedianMs !== null
          ? Math.round((stackColdStartMedianMs - bareColdStartMedianMs) * 100) /
            100
          : null,
      bareWarmTurnMedianMs,
      stackWarmTurnMedianMs,
      warmTurnOverheadMs:
        bareWarmTurnMedianMs !== null && stackWarmTurnMedianMs !== null
          ? Math.round((stackWarmTurnMedianMs - bareWarmTurnMedianMs) * 100) /
            100
          : null,
    },
  };
}

function readCaptureLines(filePath) {
  return readFileSync(filePath, "utf8")
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function resolvePiExecutable(explicitPi) {
  if (explicitPi) return resolve(explicitPi);
  try {
    const found = execFileSync(
      process.platform === "win32" ? "where" : "which",
      ["pi"],
      { encoding: "utf8" },
    )
      .split(/\r?\n/)[0]
      .trim();
    if (found) return found;
  } catch {
    // ignore
  }
  throw new Error(
    "Could not find 'pi' in PATH. Pass --pi /path/to/pi or install Pi 1.10.0.",
  );
}

function getPiVersion(piBin) {
  return execFileSync(piBin, ["--version"], { encoding: "utf8" }).trim();
}

export async function runContextBenchmark({
  tarballPath,
  piExecutable,
  coldRuns = 3,
} = {}) {
  const piBin = resolvePiExecutable(piExecutable);
  const piVersion = getPiVersion(piBin);
  const tempRoot = await realpath(process.env.RUNNER_TEMP || tmpdir());
  const workDir = await realpath(
    await mkdtemp(join(tempRoot, "agent-stack-ctx-bench-")),
  );
  const observerPath = await realpath(
    resolve(REPO_ROOT, "scripts/fixtures/pi-benchmark-observer.ts"),
  );

  try {
    const manifest = JSON.parse(
      await readFile(join(REPO_ROOT, "package.json"), "utf8"),
    );
    let archivePath = tarballPath ? resolve(tarballPath) : null;
    if (!archivePath) {
      const defaultTarball = join(REPO_ROOT, "release/package.tgz");
      if (existsSync(defaultTarball)) {
        archivePath = defaultTarball;
      } else {
        archivePath = join(workDir, "package.tgz");
        execFileSync(
          "pnpm",
          ["pack", "--skip-manifest-obfuscation", "--out", archivePath],
          { cwd: REPO_ROOT, stdio: ["ignore", "ignore", "inherit"] },
        );
      }
    }
    archivePath = await realpath(archivePath);

    const projectA = join(workDir, "project-alpha");
    const projectB = join(workDir, "project-beta-longer-name");
    await mkdir(projectA, { recursive: true });
    await mkdir(projectB, { recursive: true });
    const projectAgentsMd =
      "# Benchmark Project\nFollow local project rules.\n";
    await writeFile(join(projectA, "AGENTS.md"), projectAgentsMd);
    await writeFile(join(projectB, "AGENTS.md"), projectAgentsMd);

    const bareHome = join(workDir, "bare-home");
    const bareAgentDir = join(workDir, "bare-agent");
    const stackHome = join(workDir, "stack-home");
    const stackAgentDir = join(workDir, "stack-agent");
    await mkdir(bareHome, { recursive: true });
    await mkdir(bareAgentDir, { recursive: true });
    await mkdir(stackHome, { recursive: true });
    await mkdir(stackAgentDir, { recursive: true });

    const runPi = (args, { cwd, homeDir, agentDir, capturePath }) => {
      const started = Date.now();
      execFileSync(piBin, args, {
        cwd,
        timeout: 180_000,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        env: {
          PATH: process.env.PATH,
          HOME: homeDir,
          USERPROFILE: homeDir,
          PI_CODING_AGENT_DIR: agentDir,
          PI_OFFLINE: "1",
          npm_config_cache: join(workDir, "npm-cache"),
          npm_config_offline: "true",
          ...(capturePath ? { PI_BENCH_CAPTURE: capturePath } : {}),
        },
      });
      return Date.now() - started;
    };

    const source = `npm:${manifest.name}@${pathToFileURL(archivePath).href}`;
    runPi(["install", source], {
      cwd: projectA,
      homeDir: stackHome,
      agentDir: stackAgentDir,
    });

    const pkgRoot = join(stackAgentDir, "npm", "node_modules", manifest.name);
    const codingMd = await readFile(
      join(pkgRoot, "pi/agents/coding.md"),
      "utf8",
    );

    const promptArgs = (text, sessionPath) => [
      "--offline",
      ...(sessionPath ? ["--session", sessionPath] : ["--no-session"]),
      "--mode",
      "json",
      "-e",
      observerPath,
      "--model",
      "benchmark-local/local",
      "-p",
      text,
    ];

    // 1. Bare arm Turn 1 + timings
    const bareCapture = join(workDir, "bare-capture.ndjson");
    const bareColdMs = [];
    const bareWarmMs = [];
    for (let i = 0; i < coldRuns; i++) {
      const ms = runPi(promptArgs(`Bare cold check ${i + 1}`), {
        cwd: projectA,
        homeDir: bareHome,
        agentDir: bareAgentDir,
        capturePath: i === 0 ? bareCapture : undefined,
      });
      bareColdMs.push(ms);
    }
    const bareWarmSession = join(workDir, "bare-warm.jsonl");
    runPi(promptArgs("Warm init", bareWarmSession), {
      cwd: projectA,
      homeDir: bareHome,
      agentDir: bareAgentDir,
    });
    for (let i = 0; i < coldRuns; i++) {
      bareWarmMs.push(
        runPi(promptArgs(`Warm turn ${i + 1}`, bareWarmSession), {
          cwd: projectA,
          homeDir: bareHome,
          agentDir: bareAgentDir,
        }),
      );
    }

    // 2. Stack arm Turn 1 + timings
    const stackCapture = join(workDir, "stack-capture.ndjson");
    const stackColdMs = [];
    const stackWarmMs = [];
    for (let i = 0; i < coldRuns; i++) {
      const ms = runPi(promptArgs(`Stack cold check ${i + 1}`), {
        cwd: projectA,
        homeDir: stackHome,
        agentDir: stackAgentDir,
        capturePath: i === 0 ? stackCapture : undefined,
      });
      stackColdMs.push(ms);
    }

    // 3. Stack cross-session (same cwd + same agentDir, fresh session)
    const stackCrossCapture = join(workDir, "stack-cross-capture.ndjson");
    runPi(promptArgs("Stack cross-session check"), {
      cwd: projectA,
      homeDir: stackHome,
      agentDir: stackAgentDir,
      capturePath: stackCrossCapture,
    });

    // 4. Stack intra-session Turn 1 -> 2 -> 3 (and warm timings)
    const stackIntraCapture = join(workDir, "stack-intra-capture.ndjson");
    const stackIntraSession = join(workDir, "stack-intra.jsonl");
    for (let i = 0; i < 3; i++) {
      const ms = runPi(
        promptArgs(`Intra-session turn ${i + 1}`, stackIntraSession),
        {
          cwd: projectA,
          homeDir: stackHome,
          agentDir: stackAgentDir,
          capturePath: stackIntraCapture,
        },
      );
      if (i > 0) stackWarmMs.push(ms);
    }
    stackWarmMs.push(
      runPi(promptArgs("Intra-session turn 4", stackIntraSession), {
        cwd: projectA,
        homeDir: stackHome,
        agentDir: stackAgentDir,
      }),
    );

    // 5. Stack cross-project (different cwd, same agentDir)
    const stackOtherProjectCapture = join(
      workDir,
      "stack-other-project-capture.ndjson",
    );
    runPi(promptArgs("Stack other project check"), {
      cwd: projectB,
      homeDir: stackHome,
      agentDir: stackAgentDir,
      capturePath: stackOtherProjectCapture,
    });

    const bareTurn1 = readCaptureLines(bareCapture)[0];
    const stackTurn1 = readCaptureLines(stackCapture)[0];
    const stackCrossSessionTurn1 = readCaptureLines(stackCrossCapture)[0];
    const stackIntraSessionTurns = readCaptureLines(stackIntraCapture);
    const stackOtherProjectTurn1 = readCaptureLines(
      stackOtherProjectCapture,
    )[0];

    const metrics = analyzeContextCaptures({
      bareTurn1,
      stackTurn1,
      stackIntraSessionTurns,
      stackCrossSessionTurn1,
      stackOtherProjectTurn1,
      declaredExtensions: manifest.pi.extensions,
      pkgRoot,
      codingMd,
      projectAgentsMd,
      timings: {
        bareColdMs,
        stackColdMs,
        bareWarmMs,
        stackWarmMs,
      },
    });

    return {
      kind: "context-snapshot",
      version: manifest.version,
      date: new Date().toISOString().slice(0, 10),
      piVersion,
      ...metrics,
    };
  } finally {
    await rm(workDir, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 200,
    });
  }
}

function parseCliArgs(argv) {
  const opts = { tarballPath: null, piExecutable: null, outPath: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--tarball" && argv[i + 1]) opts.tarballPath = argv[++i];
    else if (arg === "--pi" && argv[i + 1]) opts.piExecutable = argv[++i];
    else if (arg === "--out" && argv[i + 1]) opts.outPath = argv[++i];
  }
  return opts;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const opts = parseCliArgs(process.argv.slice(2));
  const report = await runContextBenchmark(opts);
  const formatted = `${JSON.stringify(report, null, 2)}\n`;
  if (opts.outPath) {
    writeFileSync(resolve(opts.outPath), formatted);
    console.error(`Wrote context benchmark report to ${resolve(opts.outPath)}`);
  } else {
    process.stdout.write(formatted);
  }
}
