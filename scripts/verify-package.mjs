import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as tar from "tar";
import { validatePiPackageEntries } from "./lib/pi-package.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
if (process.platform === "win32") {
  throw new Error("Package verification currently requires macOS or Linux");
}
const npm = "npm";
const temp = mkdtempSync(join(tmpdir(), "agent-stack-pack-"));
const run = (command, args, cwd) =>
  execFileSync(command, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
try {
  const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const supplied = process.argv[2];
  if (process.argv.length > 3)
    throw new Error("Expected at most one tarball path");
  let tarball;
  if (supplied) tarball = resolve(supplied);
  else {
    tarball = join(temp, "package.tgz");
    execFileSync(
      "pnpm",
      ["pack", "--skip-manifest-obfuscation", "--out", tarball],
      { cwd: root, stdio: ["ignore", "ignore", "inherit"] },
    );
  }
  const files = [];
  await tar.list({
    file: tarball,
    onentry: (entry) => {
      if (entry.type === "File" || entry.type === "OldFile")
        files.push(entry.path);
    },
  });
  validatePiPackageEntries(manifest, files);
  for (const arch of ["x64", "arm64"]) {
    const ffi = `ffi-rs-win32-${arch}-msvc`;
    assert(
      files.includes(
        `package/node_modules/@ff-labs/fff-bin-win32-${arch}/fff_c.dll`,
      ),
      `Missing Windows ${arch} FFF library`,
    );
    assert(
      files.includes(
        `package/node_modules/@yuuang/${ffi}/ffi-rs.win32-${arch}-msvc.node`,
      ),
      `Missing Windows ${arch} FFI binding`,
    );
  }
  for (const required of [
    "CHANGELOG.md",
    "pi/agents/coding.md",
    "pi/extensions/coding-agent.ts",
    ...manifest.pi.prompts.map((path) => path.slice(2)),
    "pi/skills/dependency-layers/SKILL.md",
    "pi/skills/liquid-glass-design-spec/SKILL.md",
    "pi/skills/liquid-glass-design-spec/references/tokens.json",
    "pi/skills/writing-collaboration/SKILL.md",
    "pi/evals/ledger.json",
    "pi/extensions/dynamic-skills.ts",
    "pi/evals/consumer-handoff/README.md",
    ...manifest.pi.skills
      .filter((path) => path.startsWith("./pi/skills/"))
      .map((path) => `${path.slice(2)}/SKILL.md`),
  ])
    assert(
      files.includes(`package/${required}`),
      `Missing Pi resource: ${required}`,
    );
  assert(!manifest.pi.skills.includes("./pi/skills/dependency-layers"));
  assert(
    !files.some((file) => /^package\/(dist|src|stack)\//.test(file)),
    "Retired CLI files found in tarball",
  );
  const install = join(temp, "install");
  mkdirSync(install);
  writeFileSync(join(install, "package.json"), '{"private":true}\n');
  run(
    npm,
    [
      "install",
      "--global=false",
      "--prefix",
      install,
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      tarball,
    ],
    install,
  );
  const installedManifest = JSON.parse(
    readFileSync(
      join(install, "node_modules", manifest.name, "package.json"),
      "utf8",
    ),
  );
  assert.equal(installedManifest.name, manifest.name);
  assert.equal(installedManifest.version, manifest.version);
  assert.equal(Object.hasOwn(installedManifest, "bin"), false);
  assert.deepEqual(installedManifest.publishConfig, manifest.publishConfig);
  assert.deepEqual(installedManifest.pi, manifest.pi);
  const installedRoot = join(install, "node_modules", manifest.name);
  for (const relative of [
    "pi/agents/coding.md",
    "pi/extensions/coding-agent.ts",
    ...manifest.pi.prompts.map((path) => path.slice(2)),
    ...manifest.pi.skills
      .filter((path) => path.startsWith("./pi/skills/"))
      .map((path) => `${path.slice(2)}/SKILL.md`),
  ])
    assert.deepEqual(
      readFileSync(join(installedRoot, relative)),
      readFileSync(join(root, relative)),
      `Changed resource: ${relative}`,
    );
  const verifyTree = (relative) => {
    for (const entry of readdirSync(join(root, relative), {
      withFileTypes: true,
    })) {
      const name = join(relative, entry.name);
      if (entry.isDirectory()) verifyTree(name);
      else if (entry.isFile()) {
        assert(
          files.includes(`package/${name.replaceAll("\\", "/")}`),
          `Missing package file: ${name}`,
        );
        assert.deepEqual(
          readFileSync(join(installedRoot, name)),
          readFileSync(join(root, name)),
          `Changed package file: ${name}`,
        );
      } else throw Error(`Unsupported package source: ${name}`);
    }
  };
  verifyTree("pi");
  // Exercise bundled guidance and the scoring entry from an independent consumer.
  const guidance = join(
    installedRoot,
    "node_modules/modern-web-guidance/skills/modern-web-guidance",
  );
  const skill = readFileSync(join(guidance, "SKILL.md"), "utf8");
  assert.match(skill, /name: modern-web-guidance/);
  assert.match(
    readFileSync(
      join(
        installedRoot,
        "node_modules/modern-web-guidance/skills/chrome-extensions/SKILL.md",
      ),
      "utf8",
    ),
    /name: chrome-extensions/,
  );
  const search = JSON.parse(
    execFileSync(
      process.execPath,
      [
        join(guidance, "modern-web.mjs"),
        "search",
        "confirmation modal dialog",
        "--telemetry=false",
      ],
      {
        cwd: install,
        env: { ...process.env, DISABLE_TELEMETRY: "1" },
        encoding: "utf8",
      },
    ),
  );
  assert(search.some((item) => item.id === "dialog"));
  const guide = execFileSync(
    process.execPath,
    [
      join(guidance, "modern-web.mjs"),
      "retrieve",
      "dialog",
      "--telemetry=false",
    ],
    {
      cwd: install,
      env: { ...process.env, DISABLE_TELEMETRY: "1", TMPDIR: temp },
      encoding: "utf8",
    },
  );
  const saved = guide.match(/saved to (.+?) to prevent/);
  const guideText = saved ? readFileSync(saved[1], "utf8") : guide;
  assert(guideText.toLowerCase().includes("dialog"));
  console.log(
    "Installed guidance: both skills readable; offline dialog search and retrieve passed",
  );

  const evalRoot = join(installedRoot, "pi/evals/writing");
  const reviewModule = await import(
    pathToFileURL(join(evalRoot, "review.mjs"))
  );
  for (const suite of ["development", "holdout"]) {
    const items = reviewModule.suites[suite];
    const runData = {
      id: `packaged-${suite}`,
      config: {
        protocol: reviewModule.currentProtocol,
        suite,
        suiteHash: reviewModule.suiteHashes[suite],
        rounds: 3,
      },
      trials: [],
    };
    for (let round = 1; round <= 3; round++)
      for (const item of items) {
        const answer =
          item.id === "retry-code"
            ? "```js\nfunction shouldRetry(a,b,c,d){return a<b && c<d}\n```"
            : item.id === "code-flow"
              ? "```js\nexport async function deliver(x,f,g){for(const a of x)if(a.ready)await g(await f(a))}\n```"
              : item.required.join(" ") || "answer";
        runData.trials.push({
          round,
          caseId: item.id,
          candidateLabel: "A",
          answers: { baseline: answer, candidate: `${answer}\ncandidate` },
        });
      }
    const review = reviewModule.blindReview(runData);
    for (const row of review.rows) {
      Object.assign(row.A, { correct: true, clarity: 2, evidence: "fixture" });
      Object.assign(row.B, { correct: true, clarity: 1, evidence: "fixture" });
    }
    const fixtureDir = join(temp, suite);
    mkdirSync(fixtureDir);
    writeFileSync(join(fixtureDir, "run.json"), JSON.stringify(runData));
    writeFileSync(join(fixtureDir, "review.json"), JSON.stringify(review));
    const report = JSON.parse(
      run(
        process.execPath,
        [join(evalRoot, "eval.mjs"), "score", fixtureDir],
        install,
      ),
    );
    assert.equal(report.verdict, "improved-on-suite");
    assert(
      report.behaviorChecks.every(
        (check) =>
          check.baseline.status === "pass" && check.candidate.status === "pass",
      ),
    );
    console.log(`Installed writing evaluator: ${suite} fixture passed`);
  }
  const unpacked = join(temp, "unpacked");
  mkdirSync(unpacked);
  await tar.x({ file: tarball, cwd: unpacked, strict: true });
  const piRoot = join(unpacked, "package");
  let handler;
  const extension = await import(
    pathToFileURL(join(piRoot, "pi/extensions/coding-agent.ts"))
  );
  extension.default({
    on(name, callback) {
      assert.equal(name, "before_agent_start");
      handler = callback;
    },
  });
  assert.equal(typeof handler, "function");
  const agent = readFileSync(join(piRoot, "pi/agents/coding.md"), "utf8");
  const injected = await handler({ systemPrompt: "Pi context" });
  assert.equal(injected.systemPrompt, `Pi context\n\n${agent}`);
  assert.equal(
    await handler({ systemPrompt: injected.systemPrompt }),
    undefined,
  );
  assert.deepEqual(installedManifest.repository, manifest.repository);
  assert.equal(
    installedManifest.repository?.url,
    "git+https://github.com/ShawnDen-coder/agent-stack.git",
  );
  console.log(`Verified Pi package ${manifest.version}: ${tarball}`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
