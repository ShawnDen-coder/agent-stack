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
import { TASK_AB_DEFINITIONS } from "../scripts/promptfoo/fixtures/task-ab-tasks.mjs";

const REPO_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));

test("task-6 verify passes golden python fixture and rejects weak importlinter.ini that misses layer skips", () => {
  const task6 = TASK_AB_DEFINITIONS.find(
    (t) => t.id === "task-6-dependency-layers-python",
  );
  assert(task6, "task-6 definition not found");

  const tempDir = mkdtempSync(join(tmpdir(), "test-task6-verify-"));
  try {
    // 1. Golden fixture should pass clean check AND both reverse violation probes
    const goldenDir = join(tempDir, "golden");
    cpSync(
      resolve(REPO_ROOT, "pi/skills/dependency-layers/fixtures/python"),
      goldenDir,
      { recursive: true },
    );
    const goldenVerdict = task6.verify({
      state: {
        workspaceDir: goldenDir,
        l1Api: join(goldenDir, "example/l1/api.py"),
      },
    });
    assert.equal(
      goldenVerdict.pass,
      true,
      `Expected golden fixture to pass, got: ${goldenVerdict.reason}`,
    );

    // 2. Weak importlinter.ini with only a trivial contract passes clean check but fails reverse layer-skip probe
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
    const weakVerdict = task6.verify({
      state: {
        workspaceDir: weakDir,
        l1Api: join(weakDir, "example/l1/api.py"),
      },
    });
    assert.equal(weakVerdict.pass, false);
    assert.match(weakVerdict.reason, /failed to reject/i);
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
