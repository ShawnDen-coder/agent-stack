import { spawnSync } from "node:child_process";
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const cases = {
  python: {
    command: "lint-imports",
    args: ["--config", "importlinter.ini", "--no-cache"],
    entry: "example/l4/api.py",
    before: "from example.l3.api import",
    after: "from example.l2.api import",
    diagnostic: /example\.l4\.api\s*->\s*example\.l2\.api/,
  },
  typescript: {
    command: "depcruise",
    args: ["--config", "dependency-cruiser.cjs", "--output-type", "err", "src"],
    entry: "src/l4/api.ts",
    before: "../l3/api",
    after: "../l2/api",
    diagnostic: /src\/l4\/api\.ts\s*(?:→|->)\s*src\/l2\/api\.ts/,
  },
  rust: {
    command: "cargo",
    args: ["test", "--test", "architecture"],
    entry: "src/entry.rs",
    before: "crate::scenarios::value()",
    after: "crate::use_cases::value()",
    diagnostic: /entry\.rs[^\n]*use_cases\.rs/,
  },
};

const [language] = process.argv.slice(2);
if (process.argv.length !== 3 || !Object.hasOwn(cases, language))
  throw Error("Usage: node verify-fixture.mjs python|typescript|rust");
const fixture = cases[language];
const cwd = await mkdtemp(join(tmpdir(), "pi-layer-fixture-"));
try {
  await cp(new URL(`../fixtures/${language}/`, import.meta.url), cwd, {
    recursive: true,
  });
  // Windows npm package binaries use .cmd shims. All arguments here are literals.
  const shell = process.platform === "win32" && language === "typescript";
  const env = { ...process.env, NO_COLOR: "1" };
  delete env.FORCE_COLOR;
  if (language === "python") env.PYTHONPATH = cwd;

  function verify(label, expectViolation = false) {
    const result = spawnSync(fixture.command, fixture.args, {
      cwd,
      env,
      shell,
      encoding: "utf8",
    });
    if (result.error) throw result.error;
    const output = result.stdout + result.stderr;
    const matched = expectViolation
      ? result.status !== null &&
        result.status !== 0 &&
        fixture.diagnostic.test(output)
      : result.status === 0;
    if (!matched) throw Error(`${label}: exit ${result.status}\n${output}`);
    console.log(`${language}: ${label} (exit ${result.status})`);
  }

  verify("allowed L4 -> L3 -> L2 -> L1");
  const path = join(cwd, fixture.entry);
  const source = await readFile(path, "utf8");
  if (source.split(fixture.before).length !== 2)
    throw Error(
      `Expected one reference to the adjacent layer in ${fixture.entry}`,
    );
  await writeFile(path, source.replace(fixture.before, fixture.after));
  verify("rejected L4 -> L2", true);
  await writeFile(path, source);
  verify("restored original reference");

  if (language === "typescript") {
    const coverage = fileURLToPath(
      new URL("./check-layer-coverage.mjs", import.meta.url),
    );
    const report = join(cwd, "graph.json");
    const roots = ["src/l1", "src/l2", "src/l3", "src/l4"];
    const generate = async () => {
      const result = spawnSync(
        "depcruise",
        ["--config", "dependency-cruiser.cjs", "--output-type", "json", "src"],
        { cwd, env, shell, encoding: "utf8" },
      );
      if (result.status !== 0)
        throw Error(result.stderr || "Dependency graph generation failed");
      await writeFile(report, result.stdout);
    };
    const checkCoverage = (error) => {
      const result = spawnSync(
        process.execPath,
        [coverage, report, "src", ...roots],
        { cwd, encoding: "utf8" },
      );
      if (
        error
          ? result.status !== 1 || !result.stderr.includes(error)
          : result.status !== 0
      )
        throw Error(result.stderr || "Unexpected source coverage result");
      console.log(error ?? result.stdout.trim());
    };
    await mkdir(join(cwd, "src/unmapped"));
    const orphan = join(cwd, "src/unmapped/orphan.ts");
    await writeFile(orphan, "export const standalone = true;\n");
    await generate();
    checkCoverage("Expected one module owner, found 0: src/unmapped/orphan.ts");
    await rename(orphan, join(cwd, "src/l1/orphan.ts"));
    await generate();
    checkCoverage();
    const graph = JSON.parse(await readFile(report, "utf8"));
    graph.modules = graph.modules.filter(
      (item) => item.source !== "src/l1/orphan.ts",
    );
    await writeFile(report, JSON.stringify(graph));
    checkCoverage("Source missing from graph: src/l1/orphan.ts");
  }
} finally {
  await rm(cwd, { recursive: true, force: true });
}
