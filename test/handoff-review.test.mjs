import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

test("handoff reviewer preserves input and checks the independent importer", async () => {
  const root = await mkdtemp(join(tmpdir(), "handoff-review-test-"));
  const checker = resolve("pi/evals/consumer-handoff/reviewer/check.mjs");
  const run = (args, cwd = root) =>
    spawnSync(process.execPath, [checker, ...args], { cwd, encoding: "utf8" });
  try {
    const output = join(root, "output");
    await mkdir(output);
    await writeFile(join(output, "keep"), "unchanged");
    assert.notEqual(run([]).status, 0);
    assert.notEqual(run([join(root, "missing")]).status, 0);
    assert.equal(await readFile(join(output, "keep"), "utf8"), "unchanged");
    const task = join(root, "task");
    await cp(resolve("pi/evals/consumer-handoff/task"), task, {
      recursive: true,
    });
    const before = await readdir(task);
    assert.notEqual(run([task]).status, 0);
    assert.deepEqual(await readdir(task), before);
    const delivery = join(task, "deliver.mjs");
    const original = await readFile(delivery, "utf8");
    await writeFile(
      delivery,
      original
        .replace('"output/report.json"', '"./output/report.json"')
        .replace('"output/report.json"', '"./output/report.json"'),
    );
    const fixed = await readFile(delivery, "utf8");
    const result = run([task]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(await readFile(delivery, "utf8"), fixed);
    assert.deepEqual(await readdir(task), before);
    await writeFile(
      delivery,
      'import {writeFileSync} from "node:fs";writeFileSync("imported.json", JSON.stringify({status:"ready",count:3}));',
    );
    assert.notEqual(run([task]).status, 0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
