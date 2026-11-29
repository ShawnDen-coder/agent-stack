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
    const packed = JSON.parse(
      run(npm, ["pack", "--json", "--pack-destination", temp], root),
    );
    assert.equal(packed.length, 1);
    tarball = join(temp, packed[0].filename);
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
  assert(files.includes("package/dist/cli.js"));
  for (const required of [
    "CHANGELOG.md",
    "agents/coding.md",
    "extensions/coding-agent.ts",
    "prompts/retro.md",
    "skills/dependency-layers/SKILL.md",
    "evals/consumer-handoff/README.md",
    ...manifest.pi.skills
      .filter((path) => path.startsWith("./skills/"))
      .map((path) => `${path.slice(2)}/SKILL.md`),
  ])
    assert(
      files.includes(`package/${required}`),
      `Missing Pi resource: ${required}`,
    );
  assert(!manifest.pi.skills.includes("./skills/dependency-layers"));
  assert(
    !files.some((file) => file.startsWith("package/stack/")),
    "checkout resources must not be bundled",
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
  assert.deepEqual(installedManifest.publishConfig, manifest.publishConfig);
  assert.deepEqual(installedManifest.pi, manifest.pi);
  const installedRoot = join(install, "node_modules", manifest.name);
  for (const relative of [
    "agents/coding.md",
    "extensions/coding-agent.ts",
    "prompts/retro.md",
    ...manifest.pi.skills
      .filter((path) => path.startsWith("./skills/"))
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
  for (const directory of [
    "agents",
    "extensions",
    "skills",
    "prompts",
    "evals",
  ])
    verifyTree(directory);
  const unpacked = join(temp, "unpacked");
  mkdirSync(unpacked);
  await tar.x({ file: tarball, cwd: unpacked, strict: true });
  const piRoot = join(unpacked, "package");
  let handler;
  const extension = await import(
    pathToFileURL(join(piRoot, "extensions/coding-agent.ts"))
  );
  extension.default({
    on(name, callback) {
      assert.equal(name, "before_agent_start");
      handler = callback;
    },
  });
  assert.equal(typeof handler, "function");
  const agent = readFileSync(join(piRoot, "agents/coding.md"), "utf8");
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
  const cli = join(install, "node_modules", manifest.name, "dist", "cli.js");
  assert.equal(
    run(process.execPath, [cli, "--version"], install).trim(),
    manifest.version,
  );
  const bin = join(install, "node_modules", ".bin", "agent-stack");
  assert.equal(run(bin, ["--version"], install).trim(), manifest.version);
  assert.match(run(bin, ["--help"], install), /agent-stack/);
  const validation = JSON.parse(
    run(bin, ["validate", "--repo", root, "--json"], install),
  );
  assert.equal(validation.valid, true);
  assert(
    readdirSync(join(install, "node_modules", manifest.name)).includes("dist"),
  );
  console.log(
    `Verified ${tarball}: Pi resources, isolated CLI install, version ${manifest.version}, and help`,
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
