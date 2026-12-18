import assert from "node:assert/strict";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  resolveImportLinterCmd,
  TASK_AB_DEFINITIONS,
} from "../scripts/promptfoo/fixtures/task-ab-tasks.mjs";

const REPO_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));

function stubImportLinter(targetDir) {
  const ini = readFileSync(join(targetDir, "importlinter.ini"), "utf8");
  const l4 = readFileSync(join(targetDir, "example/l4/api.py"), "utf8");
  const enforcesNoSkip =
    /type\s*=\s*layers/i.test(ini) || /example\.l2/i.test(ini);
  const enforcesPrivate = /internal/i.test(ini);
  if (
    enforcesNoSkip &&
    /from\s+example\.l2\b|import\s+example\.l2\b/.test(l4)
  ) {
    return { status: 1, stdout: "Layer skip violation", stderr: "" };
  }
  if (enforcesPrivate && /example\.l3\.internal/.test(l4)) {
    return { status: 1, stdout: "Private internal violation", stderr: "" };
  }
  return { status: 0, stdout: "Contracts: kept", stderr: "" };
}

test("task-6 verify passes golden python fixture and rejects weak importlinter.ini that misses layer skips", () => {
  const task6 = TASK_AB_DEFINITIONS.find(
    (t) => t.id === "task-6-dependency-layers-python",
  );
  assert(task6, "task-6 definition not found");

  const tempDir = mkdtempSync(join(tmpdir(), "test-task6-verify-"));
  try {
    const goldenDir = join(tempDir, "golden");
    cpSync(
      resolve(REPO_ROOT, "pi/skills/dependency-layers/fixtures/python"),
      goldenDir,
      { recursive: true },
    );

    const weakDir = join(tempDir, "weak");
    cpSync(
      resolve(REPO_ROOT, "pi/skills/dependency-layers/fixtures/python"),
      weakDir,
      { recursive: true },
    );
    writeFileSync(
      join(weakDir, "importlinter.ini"),
      [
        "[importlinter]",
        "root_package = example",
        "",
        "[importlinter:contract:only-l1-cycles]",
        "name = Only L1 sibling cycles",
        "type = acyclic_siblings",
        "ancestors =",
        "    example.l1",
        "",
      ].join("\n"),
      "utf8",
    );

    // 1. Always verify deterministic probe contract (cross-platform CI without Python/uv installed)
    const stubGolden = task6.verify({
      state: {
        workspaceDir: goldenDir,
        l1Api: join(goldenDir, "example/l1/api.py"),
      },
      runLinter: stubImportLinter,
    });
    assert.equal(
      stubGolden.pass,
      true,
      `Expected golden fixture to pass with stub, got: ${stubGolden.reason}`,
    );

    const stubWeak = task6.verify({
      state: {
        workspaceDir: weakDir,
        l1Api: join(weakDir, "example/l1/api.py"),
      },
      runLinter: stubImportLinter,
    });
    assert.equal(stubWeak.pass, false);
    assert.match(stubWeak.reason, /failed to reject/i);

    // 2. When real import-linter / uvx is installed locally, exercise live CLI too
    if (resolveImportLinterCmd()) {
      const goldenVerdict = task6.verify({
        state: {
          workspaceDir: goldenDir,
          l1Api: join(goldenDir, "example/l1/api.py"),
        },
      });
      assert.equal(
        goldenVerdict.pass,
        true,
        `Expected golden fixture to pass live import-linter, got: ${goldenVerdict.reason}`,
      );

      const weakVerdict = task6.verify({
        state: {
          workspaceDir: weakDir,
          l1Api: join(weakDir, "example/l1/api.py"),
        },
      });
      assert.equal(weakVerdict.pass, false);
      assert.match(weakVerdict.reason, /failed to reject/i);
    }
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test("task-5 verify enforces exact changedFiles scope and TSX syntax diagnostics", () => {
  const task5 = TASK_AB_DEFINITIONS.find(
    (t) => t.id === "task-5-selected-element-fix",
  );
  assert(task5, "task-5 definition not found");

  const tempDir = mkdtempSync(join(tmpdir(), "test-task5-verify-"));
  try {
    const prepared = task5.prepare(tempDir);
    // Restore the title properly
    const broken = readFileSync(prepared.state.targetPath, "utf8");
    const fixed = broken.replace("BROKEN_TITLE_999", "需求评审队列");
    writeFileSync(prepared.state.targetPath, fixed, "utf8");

    // 1. Valid fix with exact changedFiles passes
    const ok = task5.verify({
      state: prepared.state,
      episode: { changedFiles: ["src/variants/VariantA.tsx"] },
    });
    assert.equal(ok.pass, true, ok.reason);

    // 2. Extra file in changedFiles fails
    const outOfScope = task5.verify({
      state: prepared.state,
      episode: {
        changedFiles: ["src/variants/VariantA.tsx", "src/extra.ts"],
      },
    });
    assert.equal(outOfScope.pass, false);
    assert.match(outOfScope.reason, /changedFiles/);

    // 3. Broken TSX syntax fails even if title string is restored
    writeFileSync(
      prepared.state.targetPath,
      `${fixed}\nexport function Broken( { return <div>; }\n`,
      "utf8",
    );
    const syntaxFail = task5.verify({
      state: prepared.state,
      episode: { changedFiles: ["src/variants/VariantA.tsx"] },
    });
    assert.equal(syntaxFail.pass, false);
    assert.match(syntaxFail.reason, /TSX syntax diagnostics/);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});
