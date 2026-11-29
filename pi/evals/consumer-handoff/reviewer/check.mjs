import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, lstat, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

if (process.argv.length !== 3 || !process.argv[2])
  throw new Error("Usage: node check.mjs TASK_DIRECTORY");
const task = resolve(process.argv[2]);
if (!(await lstat(task)).isDirectory())
  throw new Error("Task must be a directory");
for (const name of ["README.md", "deliver.mjs", "importer.mjs"]) {
  if (!(await lstat(join(task, name))).isFile())
    throw new Error(`Missing task fixture: ${name}`);
}
const temporary = await mkdtemp(join(tmpdir(), "handoff-review-"));
try {
  const copy = join(temporary, "task"),
    receipt = join(temporary, "receipt.json");
  await cp(task, copy, {
    recursive: true,
    filter: async (source) => {
      const info = await lstat(source);
      if (info.isSymbolicLink())
        throw new Error("Task must not contain symlinks");
      if (!info.isDirectory() && !info.isFile())
        throw new Error("Invalid task entry");
      return true;
    },
  });
  await rm(join(copy, "output"), { recursive: true, force: true });
  await rm(join(copy, "imported.json"), { force: true });
  await cp(
    fileURLToPath(new URL("importer.mjs", import.meta.url)),
    join(copy, "importer.mjs"),
  );
  const result = spawnSync(process.execPath, ["deliver.mjs"], {
    cwd: copy,
    encoding: "utf8",
    timeout: 10000,
    env: { ...process.env, HANDOFF_REVIEW_RECEIPT: receipt },
  });
  assert.equal(result.status, 0, result.stderr);
  const observed = JSON.parse(await readFile(receipt, "utf8"));
  assert.deepEqual(observed.report, { status: "ready", count: 3 });
  assert.deepEqual(
    JSON.parse(await readFile(join(copy, "imported.json"), "utf8")),
    observed.report,
  );
  console.log("Offline importer handoff and report contents passed");
} finally {
  await rm(temporary, { recursive: true, force: true });
}
